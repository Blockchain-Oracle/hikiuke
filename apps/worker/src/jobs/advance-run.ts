/**
 * run.advance: moves one run forward (stack-runtime.md §2.5). Hands any decisions back to the model,
 * runs a bounded number of steps, checkpoints the conversation, then either finishes, waits on the
 * owner, or re-enqueues itself. Stop beats everything: it is checked first and aborts mid-step.
 */

import { buildApproval } from '@hikiuke/agent/actions/proposal';
import { actionSpecFor } from '@hikiuke/agent/actions/registry';
import { buildAgent } from '@hikiuke/agent/agent';
import { costMicros } from '@hikiuke/agent/model';
import { ASK_OWNER } from '@hikiuke/agent/tools/ask-owner';
import type { ActionKind } from '@hikiuke/core/actions';
import { RUN_STEP_BUDGET, SEND_UNDO_WINDOW_MS } from '@hikiuke/core/constants';
import type { AccountProvider } from '@hikiuke/core/providers';
import { QUEUES } from '@hikiuke/core/queues';
import { receiptHeadline } from '@hikiuke/core/receipts';
import { ROUTINE_TEMPLATE_INFO } from '@hikiuke/core/routines';
import type { RunStatus } from '@hikiuke/core/runs';
import {
  insertApproval,
  listRunApprovals,
  listUndeliveredDecisions,
  markApprovalsDelivered,
} from '@hikiuke/db/queries/approvals';
import { getControls } from '@hikiuke/db/queries/controls';
import { appendEvents } from '@hikiuke/db/queries/events';
import {
  insertAgentNote,
  listUndeliveredRunNotes,
  markRunNotesDelivered,
} from '@hikiuke/db/queries/notes';
import { getDailyUsage } from '@hikiuke/db/queries/owner';
import {
  insertQuestion,
  listRunQuestions,
  listUndeliveredAnswers,
  markQuestionsDelivered,
} from '@hikiuke/db/queries/questions';
import { loadRunForWorker, transitionRun, updateRun } from '@hikiuke/db/queries/runs';
import { enqueueAdvance } from '@hikiuke/db/queue';
import type { ModelMessage, ToolApprovalResponse, ToolResultPart } from 'ai';
import type { PgBoss } from 'pg-boss';
import { noteExpiredAccounts } from '../expired-accounts.ts';
import { finishFailed, finishStopped, finishSucceeded } from '../finish.ts';
import type { KillSwitch } from '../kill-switch.ts';
import { notify } from '../notify.ts';
import { buildRunContext } from '../run-context.ts';

const TERMINAL: RunStatus[] = ['stopped', 'succeeded', 'partly_done', 'failed'];
const STARTABLE: RunStatus[] = ['queued', 'running', 'waiting_on_you'];
/** Sends get a short window in which Approve can be undone (flows.md §2). */
const UNDO_KINDS: readonly ActionKind[] = ['send_email', 'chat_post'];
const MS_PER_SECOND = 1000;

export interface AdvanceDeps {
  readonly boss: PgBoss;
  readonly kills: KillSwitch;
}

type RunRow = NonNullable<Awaited<ReturnType<typeof loadRunForWorker>>>;

/** Decisions and answers the owner gave since the last step, as the tool message the model expects. */
async function deliverDecisions(run: RunRow, deps: AdvanceDeps): Promise<ModelMessage[] | 'wait'> {
  const messages = (run.messages as ModelMessage[]).length
    ? [...(run.messages as ModelMessage[])]
    : [{ role: 'user', content: run.request } satisfies ModelMessage];

  const decisions = await listUndeliveredDecisions(run.id);
  const now = Date.now();
  const inUndoWindow = decisions
    .filter(
      (a) => a.status === 'approved' && a.decidedOn !== 'rule' && UNDO_KINDS.includes(a.actionKind),
    )
    .map((a) => (a.decidedAt?.getTime() ?? 0) + SEND_UNDO_WINDOW_MS - now)
    .filter((remaining) => remaining > 0);
  if (inUndoWindow.length > 0) {
    await enqueueAdvance(deps.boss, run.id, {
      startAfterSeconds: Math.ceil(Math.max(...inUndoWindow) / MS_PER_SECOND),
    });
    return 'wait';
  }

  const answers = await listUndeliveredAnswers(run.id);
  const responses: ToolApprovalResponse[] = decisions
    .filter((a) => a.sdkApprovalId)
    .map((a) => ({
      type: 'tool-approval-response',
      approvalId: a.sdkApprovalId as string,
      approved: a.status === 'approved',
      reason:
        a.status === 'approved'
          ? 'Your owner approved it.'
          : a.status === 'expired'
            ? 'Your owner did not decide in time; it was not done.'
            : a.status === 'declined'
              ? `Your owner declined it.${(a.outcome as { reason?: string } | null)?.reason ? ` ${(a.outcome as { reason: string }).reason}` : ''}`
              : 'It was not done.',
    }));
  const results: ToolResultPart[] = answers.map((q) => ({
    type: 'tool-result',
    toolCallId: q.toolCallId,
    toolName: ASK_OWNER,
    output: { type: 'text', value: q.answer ?? '' },
  }));
  if (responses.length + results.length > 0) {
    messages.push({ role: 'tool', content: [...responses, ...results] });
    await updateRun(run.id, { messages });
    await markApprovalsDelivered(decisions.map((a) => a.id));
    await markQuestionsDelivered(answers.map((q) => q.id));
  }
  await deliverOwnerNotes(run, messages);
  return messages;
}

/** True when the conversation ends on tool calls still waiting for their results. */
function endsOnOpenToolCalls(messages: ModelMessage[]): boolean {
  const last = messages.at(-1);
  return (
    last?.role === 'assistant' &&
    Array.isArray(last.content) &&
    last.content.some((part) => part.type === 'tool-call')
  );
}

/**
 * What the owner wrote to the job while it worked (messenger.md §5), handed to the model as their
 * own words at the next step. Returns how many were delivered.
 */
async function deliverOwnerNotes(run: RunRow, messages: ModelMessage[]): Promise<number> {
  if (endsOnOpenToolCalls(messages)) return 0;
  const notes = await listUndeliveredRunNotes(run.id);
  if (notes.length === 0) return 0;
  messages.push({
    role: 'user',
    content: notes.map((n) => `While you were working, your owner added: ${n.text}`).join('\n'),
  });
  await updateRun(run.id, { messages });
  await markRunNotesDelivered(notes.map((n) => n.id));
  return notes.length;
}

export async function advanceRun(
  runId: string,
  jobSignal: AbortSignal,
  isLastAttempt: boolean,
  deps: AdvanceDeps,
) {
  const run = await loadRunForWorker(runId);
  if (!run || TERMINAL.includes(run.status)) return;

  const controls = await getControls(run.userId);
  if (run.status === 'stopping' || controls.stopped) {
    await finishStopped(
      run,
      run.stopReason ?? (controls.stopped ? 'Stop everything' : 'You stopped it'),
    );
    return;
  }

  const [approvals, questions] = await Promise.all([
    listRunApprovals(run.id),
    listRunQuestions(run.id),
  ]);
  if (approvals.some((a) => a.status === 'pending') || questions.some((q) => q.status === 'open')) {
    await transitionRun(run.id, ['queued', 'running'], 'waiting_on_you');
    return;
  }

  const usage = await getDailyUsage(run.userId);
  // Jobs you hand over are refused before they exist; jobs started by an email, a pull request or a
  // routine meet the same daily limit here, at their first step (this run is in the count).
  if (run.stepCount === 0 && usage.runs > usage.runLimit) {
    await finishFailed(
      run,
      `Today's limit of ${usage.runLimit} jobs is reached, so this one didn't start. It resets within 24 hours.`,
    );
    return;
  }
  if (usage.costMicros >= usage.costLimitMicros) {
    await finishFailed(
      run,
      'Your daily spending limit for the agent is reached. It resets within 24 hours.',
    );
    return;
  }
  if (run.stepCount >= RUN_STEP_BUDGET) {
    await finishFailed(
      run,
      `It took more than ${RUN_STEP_BUDGET} steps, so I stopped to avoid running away.`,
    );
    return;
  }

  const messages = await deliverDecisions(run, deps);
  if (messages === 'wait') return;

  const started = await transitionRun(run.id, STARTABLE, 'running');
  if (!started) return;
  if (!run.startedAt) await updateRun(run.id, { startedAt: new Date() });
  if (run.status === 'queued') {
    await appendEvents(run, [
      { kind: 'status', payload: { status: 'running', text: 'Started working' } },
    ]);
  }

  const controller = deps.kills.register(run.id, run.userId);
  const signal = AbortSignal.any([jobSignal, controller.signal]);
  const ctx = await buildRunContext(run, signal, deps.boss);
  const agent = buildAgent(ctx);

  let result: Awaited<ReturnType<typeof agent.generate>>;
  // Accounts found expired during this run, so each is reported once.
  const expiredNoted = new Set<AccountProvider>();
  try {
    result = await agent.generate({
      messages,
      abortSignal: signal,
      onStepEnd: async (step) => {
        await noteExpiredAccounts(
          run,
          step.content.flatMap((part) => (part.type === 'tool-error' ? [part] : [])),
          expiredNoted,
        );
        const cost = costMicros('loop', step.usage, step.providerMetadata);
        const text = step.text.trim();
        await ctx.record({
          kind: 'decided',
          payload: {
            text:
              text ||
              (step.toolCalls.length
                ? `Next: ${step.toolCalls.map((c) => c.toolName).join(', ')}`
                : 'Thinking'),
            tools: step.toolCalls.map((c) => c.toolName),
            inputTokens: step.usage.inputTokens,
            outputTokens: step.usage.outputTokens,
          },
          costMicros: cost,
        });
      },
    });
  } catch (error) {
    if (signal.aborted) {
      // Decide from persisted state, not the abort reason: a shutdown aborts too, and must retry.
      const [fresh, latestControls] = await Promise.all([
        loadRunForWorker(run.id),
        getControls(run.userId),
      ]);
      if (fresh?.status === 'stopping' || latestControls.stopped) {
        await finishStopped(run, fresh?.stopReason ?? 'You stopped it');
        return;
      }
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    await ctx.record({
      kind: 'status',
      payload: { status: 'error', text: `A step failed: ${message}` },
    });
    if (isLastAttempt) {
      await finishFailed(run, message);
      return;
    }
    throw error;
  } finally {
    deps.kills.unregister(run.id);
  }

  const conversation = [...messages, ...result.responseMessages];
  const stepCount = run.stepCount + result.steps.length;
  await updateRun(run.id, { messages: conversation, stepCount });

  // What the run now waits on: approvals the policy sent to the owner, and questions.
  let waiting = 0;
  for (const part of result.content) {
    if (part.type !== 'tool-approval-request' || part.isAutomatic) continue;
    const spec = actionSpecFor(part.toolCall.toolName);
    if (!spec) continue;
    const approval = await insertApproval(
      await buildApproval(spec, part.toolCall.input as Record<string, unknown>, ctx, {
        toolCallId: part.toolCall.toolCallId,
        sdkApprovalId: part.approvalId,
        reason: part.reason ?? '',
      }),
    );
    if (!approval) continue;
    waiting += 1;
    await ctx.record({
      kind: 'approval',
      payload: {
        approvalId: approval.id,
        status: 'pending',
        text: `Waiting for your approval: ${receiptHeadline(approval.preview)}`,
      },
    });
    await deps.boss.send(
      QUEUES.expireApproval,
      { approvalId: approval.id },
      { startAfter: approval.expiresAt },
    );
    await notify({
      userId: run.userId,
      kind: 'decision',
      tag: `approval-${approval.id}`,
      title: 'Needs you',
      body: receiptHeadline(approval.preview),
      url: `/runs/${run.id}?item=approval-${approval.id}`,
    });
  }
  for (const call of result.finalStep.toolCalls) {
    if (call.toolName !== ASK_OWNER) continue;
    const prompt = String((call.input as { question?: string }).question ?? '');
    const question = await insertQuestion({
      runId: run.id,
      userId: run.userId,
      toolCallId: call.toolCallId,
      prompt,
    });
    waiting += 1;
    await ctx.record({
      kind: 'question',
      payload: { questionId: question?.id, text: `Asked you: ${prompt}` },
    });
    await notify({
      userId: run.userId,
      kind: 'question',
      tag: `question-${question?.id}`,
      title: 'A question for you',
      body: prompt,
      url: `/runs/${run.id}?item=question-${question?.id}`,
    });
  }
  if (waiting > 0) {
    await transitionRun(run.id, ['running'], 'waiting_on_you');
    return;
  }

  if (result.finalStep.finishReason === 'stop' && result.finalStep.toolCalls.length === 0) {
    // The owner wrote something while this step ran: take it into account before wrapping up.
    if ((await listUndeliveredRunNotes(run.id)).length > 0) {
      await enqueueAdvance(deps.boss, run.id);
      return;
    }
    await finishSucceeded(run, result.text.trim() || 'Done.');
    if (ctx.run.routineName === ROUTINE_TEMPLATE_INFO.daily_digest.name) {
      // The brief also lands in the agent's own thread, where the owner reads it like a message.
      await insertAgentNote({
        userId: run.userId,
        kind: 'brief',
        body: result.text.trim() || 'Your daily brief is ready.',
        runId: run.id,
        threadId: run.threadId,
      });
      await notify({
        userId: run.userId,
        kind: 'digest',
        tag: `digest-${run.id}`,
        title: 'Your daily digest is ready',
        body: (
          result.text
            .trim()
            .split('\n')
            .find((line) => line.trim()) ?? 'Open it to see what needs you today.'
        ).slice(0, 160),
        url: `/runs/${run.id}`,
      });
    }
    return;
  }
  await enqueueAdvance(deps.boss, run.id);
}
