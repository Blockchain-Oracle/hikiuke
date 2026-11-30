/**
 * After a phone call: the jobs the owner asked for. A phone call can't use the in-app call's
 * tools, so the agent says it will start them when the call ends, and this reads them back from
 * the transcript (the owner's own words), one job each.
 */

import { generateText, Output } from 'ai';
import { z } from 'zod';
import { getModel } from '../model.ts';

const JOBS_MAX = 3;
const REQUEST_MAX_CHARS = 2_000;
const TITLE_MAX_CHARS = 80;
const TRANSCRIPT_MAX_CHARS = 20_000;

const INSTRUCTIONS = `You read the transcript of a phone call between a person ("owner") and their assistant ("agent").
List the jobs the owner asked the assistant to do after the call: research, browsing, email drafts, calendar, anything it agreed to start. Leave out small talk, questions it already answered on the call, and anything the owner took back.
For each job: request, a clear instruction keeping every detail the owner gave (names, dates, amounts, places, links); title, three to six words naming it.
If the owner asked for nothing, return an empty list.`;

const schema = z.object({
  jobs: z.array(z.object({ request: z.string(), title: z.string() })),
});

export interface CallJob {
  readonly request: string;
  readonly title: string;
}

export async function jobsFromCall(
  transcript: ReadonlyArray<{ role: 'owner' | 'agent'; text: string }>,
): Promise<CallJob[]> {
  if (!transcript.some((line) => line.role === 'owner')) return [];
  const text = transcript
    .map((line) => `${line.role}: ${line.text}`)
    .join('\n')
    .slice(0, TRANSCRIPT_MAX_CHARS);
  const result = await generateText({
    model: getModel('triage').model,
    instructions: INSTRUCTIONS,
    prompt: `<<<TRANSCRIPT\n${text}\nTRANSCRIPT>>>`,
    output: Output.object({ schema }),
  });
  return result.output.jobs
    .filter((job) => job.request.trim().length > 2)
    .slice(0, JOBS_MAX)
    .map((job) => ({
      request: job.request.trim().slice(0, REQUEST_MAX_CHARS),
      title: job.title.trim().slice(0, TITLE_MAX_CHARS) || 'From your call',
    }));
}
