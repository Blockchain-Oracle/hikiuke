/**
 * ElevenLabs Agents (PLAN M6/S09b): live speech-to-speech calls with your agent. The browser talks
 * to ElevenLabs directly with a short-lived token minted here, so the API key never leaves the
 * server. Claude is the brain (agent.prompt.llm); the agent has two client tools (open a job,
 * report status), hangs up on its own (end_call) and after a silence. Docs:
 * elevenlabs.io/docs/eleven-agents (fetched 2026-11-30).
 */

const API = 'https://api.elevenlabs.io';
const REQUEST_TIMEOUT_MS = 20_000;

/** Seconds of silence before it re-engages, and before it ends the call (turn config). */
const TURN_TIMEOUT_S = 8;
const SILENCE_END_CALL_S = 22;
const VOICE_LLM = 'claude-sonnet-5-5';

export function isElevenLabsConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_AGENT_ID);
}

function key(): string {
  const value = process.env.ELEVENLABS_API_KEY;
  if (!value) throw new Error('ELEVENLABS_API_KEY is not set.');
  return value;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('xi-api-key', key());
  if (init.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `ElevenLabs ${path} answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
  }
  return (await response.json()) as T;
}

/** A one-conversation token for the browser (WebRTC), valid for a few minutes to start. */
export async function conversationToken(): Promise<string> {
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) throw new Error('ELEVENLABS_AGENT_ID is not set.');
  const body = await call<{ token: string }>(
    `/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
  );
  return body.token;
}

export interface VoiceConversation {
  readonly status: 'initiated' | 'in-progress' | 'processing' | 'done' | 'failed';
  readonly agentId: string;
  readonly durationSecs: number | null;
  readonly hasAudio: boolean;
  readonly transcript: ReadonlyArray<{ role: 'user' | 'agent'; message: string; seconds: number }>;
}

/** A finished (or finishing) conversation, only if it belongs to our agent. */
export async function getConversation(conversationId: string): Promise<VoiceConversation | null> {
  const body = await call<{
    status: VoiceConversation['status'];
    agent_id: string;
    has_audio?: boolean;
    metadata?: { call_duration_secs?: number };
    transcript?: Array<{
      role: 'user' | 'agent';
      message?: string | null;
      time_in_call_secs?: number;
    }>;
  }>(`/v1/convai/conversations/${encodeURIComponent(conversationId)}`);
  if (body.agent_id !== process.env.ELEVENLABS_AGENT_ID) return null;
  return {
    status: body.status,
    agentId: body.agent_id,
    durationSecs: body.metadata?.call_duration_secs ?? null,
    hasAudio: Boolean(body.has_audio),
    transcript: (body.transcript ?? [])
      .filter((t) => t.message)
      .map((t) => ({ role: t.role, message: t.message ?? '', seconds: t.time_in_call_secs ?? 0 })),
  };
}

/** The call's recording (both sides), as ElevenLabs stores it. */
export async function getConversationAudio(
  conversationId: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const response = await fetch(
    `${API}/v1/convai/conversations/${encodeURIComponent(conversationId)}/audio`,
    { headers: { 'xi-api-key': key() }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
  );
  if (!response.ok) return null;
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    contentType: response.headers.get('content-type') ?? 'audio/mpeg',
  };
}

const AGENT_PROMPT = `You are Hikiuke, {{first_name}}'s personal agent, on a voice call with them. Speak naturally and briefly: one or two short sentences, no lists, no markdown.
When they hand you a job, call create_job with their request in their own words. Then say in a few words what you understood, say it has its own thread in the app where the result will appear and that you'll ping them if you need them, and ask "Anything else?".
If they ask what's going on, call get_status and say it in a sentence.
You cannot approve, send, pay or delete anything on a call; those always wait for them in the app. Say so if asked.
If they go quiet, say once: "I can hang up now if there's nothing else." If they say that's all or goodbye, say a short goodbye and end the call.`;

/** Creates the agent with its two client tools. Run once per ElevenLabs account (pnpm voice:agent). */
export async function createVoiceAgent(): Promise<string> {
  const createJob = await call<{ id: string }>('/v1/convai/tools', {
    method: 'POST',
    body: JSON.stringify({
      tool_config: {
        type: 'client',
        name: 'create_job',
        description:
          "Hand a job to Hikiuke. It opens its own thread and runs in the background. Use the owner's own words.",
        expects_response: true,
        parameters: {
          type: 'object',
          properties: {
            request: { type: 'string', description: "The owner's request, in their own words." },
          },
          required: ['request'],
        },
      },
    }),
  });
  const getStatus = await call<{ id: string }>('/v1/convai/tools', {
    method: 'POST',
    body: JSON.stringify({
      tool_config: {
        type: 'client',
        name: 'get_status',
        description: "What's working right now and what waits on the owner.",
        expects_response: true,
        parameters: { type: 'object', properties: {}, required: [] },
      },
    }),
  });
  const agent = await call<{ agent_id: string }>('/v1/convai/agents/create', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Hikiuke',
      conversation_config: {
        agent: {
          first_message: 'Hi {{first_name}}. What can I take off your hands?',
          language: 'en',
          prompt: {
            prompt: AGENT_PROMPT,
            llm: VOICE_LLM,
            tool_ids: [createJob.id, getStatus.id],
            built_in_tools: {
              end_call: {
                type: 'system',
                name: 'end_call',
                description: '',
                params: { system_tool_type: 'end_call' },
              },
            },
          },
        },
        turn: { turn_timeout: TURN_TIMEOUT_S, silence_end_call_timeout: SILENCE_END_CALL_S },
      },
    }),
  });
  return agent.agent_id;
}
