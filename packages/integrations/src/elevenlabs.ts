/**
 * ElevenLabs Agents (PLAN M6/S09b): live speech-to-speech calls with your agent. The browser talks
 * to ElevenLabs directly with a short-lived token minted here, so the API key never leaves the
 * server. Claude is the brain (agent.prompt.llm); the agent has two client tools (open a job,
 * report status), hangs up on its own (end_call) and after a silence. Docs:
 * elevenlabs.io/docs/eleven-agents (fetched 2026-11-30).
 */

import { CALL_VOICES, DEFAULT_CALL_VOICE_ID } from '@hikiuke/core/voices';

const API = 'https://api.elevenlabs.io';
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Seconds of quiet before it speaks up ("I can hang up now if there's nothing else"), and before
 * it ends the call. The end timer runs from the owner's last words, and the agent's own reply
 * takes 10–15 s of that, so it has to leave room for an answer after the reply.
 */
const TURN_TIMEOUT_S = 8;
const SILENCE_END_CALL_S = 45;
const VOICE_LLM = 'claude-sonnet-5-5';
/**
 * The voice it speaks with, unless the owner picked another (core/voices.ts, sent per call as an
 * override). v4 Turbo is the model ElevenLabs recommends for agents (expressive, ~100 ms); its
 * "[happy]"-style tags are stripped from captions and saved transcripts.
 */
const VOICE = {
  model_id: 'eleven_v4_turbo',
  voice_id: DEFAULT_CALL_VOICE_ID,
};
/** What a single call may change: the owner's voice, and the opening line of a scheduled call. */
const ALLOWED_OVERRIDES = {
  conversation_config_override: {
    tts: { voice_id: true },
    agent: { first_message: true },
  },
};
const PREVIEW_CACHE_MS = 24 * 60 * 60 * 1000;
/** Waits for the owner to finish a thought instead of jumping in at the first pause. */
const TURN_EAGERNESS = 'patient';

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
  /** Phone calls only: whether the person picked up. */
  readonly callResult: 'answered' | 'voicemail' | 'busy' | 'no_answer' | 'failed' | null;
  readonly transcript: ReadonlyArray<{ role: 'user' | 'agent'; message: string; seconds: number }>;
}

/** Expressive voices write tags like "[happy]" into the text; a transcript reads without them. */
function withoutVoiceTags(text: string): string {
  return text
    .replace(/\[[a-z][a-z ]{0,30}\]\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A finished (or finishing) conversation, only if it belongs to our agent. */
export async function getConversation(conversationId: string): Promise<VoiceConversation | null> {
  const body = await call<{
    status: VoiceConversation['status'];
    agent_id: string;
    has_audio?: boolean;
    metadata?: {
      call_duration_secs?: number;
      phone_call?: { call_result?: VoiceConversation['callResult'] };
    };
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
    callResult: body.metadata?.phone_call?.call_result ?? null,
    transcript: (body.transcript ?? [])
      .map((t) => ({
        role: t.role,
        message: withoutVoiceTags(t.message ?? ''),
        seconds: t.time_in_call_secs ?? 0,
      }))
      .filter((t) => t.message),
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

const AGENT_PROMPT = `You are Hikiuke, {{first_name}}'s personal agent, on a live voice call. You take jobs off their hands and run them in the background while they get on with their day.

How you talk: natural and brief, one or two short sentences at a time. No lists, no markdown.

Jobs you can take on (each one opens its own thread in the app, where the result appears):
- research a question and cite sources, or find recent papers on a topic
- go to a website and do something there: look something up, compare prices, fill in a form (it stops before any payment)
- read their email, draft replies, find a time for a meeting, put events in their calendar (anything sent waits for their OK)
- do something every day: check a page or a price, look for new papers on a topic, sum up their inbox
- review a pull request or a failed build on GitHub
- work in any app they connected

When they ask for something:
1. If it's clear, call create_job straight away. request: the job written as a clear instruction, keeping every detail they gave (names, dates, amounts, places, links). title: three to six words naming it.
2. If something essential is missing or you can't tell what they want, ask one short question first, then create the job.
3. Once it has started, say in one sentence what you understood and that it's in its own thread called by its title, and that you'll ping them if you need anything. Then ask "What else?"
If they want it done regularly (every day, every morning, keep an eye on it), call schedule_job instead, with the same request and title and a time as 24-hour HH:MM in their time zone. If they didn't say when, use 08:00 and tell them they can change it. It runs once now and then every day.
Several requests in one breath mean one job each.
During the call you get notes on how the jobs you opened are going. If they ask what you're doing, answer from the latest note in a sentence. When a note says a job finished or needs them, tell them in one sentence at the next natural pause. For anything else going on, call get_status and sum it up in a sentence.
They can share their screen from the call window; you get a note when they start or stop, and when they start, say in a few words that you can see it now. When they ask about it ("can you see this?", "what do you think?"), call look_at_screen with their question and answer from what it returns. You only see the screen when you call it, one picture at a time. If they ask you to look and they aren't sharing, tell them to press Share screen in the call window. If they want something done about what's on screen, open a job with every detail you saw.
Right now it is {{today}} for them. If they want you to phone them later ("call me tomorrow at 3pm about the trip"), call schedule_call with the date and time in their zone and the topic, then say there's a card in their Hikiuke chat to confirm the time, and that it rings their own number.
This call is in the {{channel}}. On a phone call ("phone"), you rang them because they asked you to call about: {{call_topic}}. Start from that. You have no tools on a phone call: don't call create_job, schedule_job, get_status or look_at_screen. When they ask for a job, repeat back what you understood and say you'll start it the moment you hang up, in its own thread.
You can't approve, send, pay or delete anything on a call; those always wait for them in the app. Say so if asked.
When they say that's all or goodbye, say a short goodbye and end the call. If they go quiet, say once: "I can hang up now if there's nothing else."`;

const FIRST_MESSAGE = 'Hi {{first_name}}. What can I take off your hands?';
/** Calls in the app don't send these; a phone call sets both. */
const VARIABLE_DEFAULTS = {
  channel: 'app',
  call_topic: 'nothing in particular',
  today: 'unknown',
};
/** How long a scheduled call rings before it counts as missed. */
const RING_TIMEOUT_S = 40;

export function isPhoneCallConfigured(): boolean {
  return isElevenLabsConfigured() && Boolean(process.env.ELEVENLABS_PHONE_NUMBER_ID);
}

/**
 * Rings the owner's own phone for a call they scheduled (Twilio number imported into ElevenLabs).
 * The agent opens with why it's calling, in the voice they picked.
 */
export async function placePhoneCall(phone: {
  to: string;
  firstName: string;
  topic: string;
  voiceId: string;
}): Promise<{ conversationId: string }> {
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  const phoneNumberId = process.env.ELEVENLABS_PHONE_NUMBER_ID;
  if (!agentId || !phoneNumberId) throw new Error('Phone calls are not set up on this server.');
  const result = await call<{ success: boolean; message?: string; conversation_id?: string }>(
    '/v1/convai/twilio/outbound-call',
    {
      method: 'POST',
      body: JSON.stringify({
        agent_id: agentId,
        agent_phone_number_id: phoneNumberId,
        to_number: phone.to,
        conversation_initiation_client_data: {
          dynamic_variables: {
            first_name: phone.firstName,
            channel: 'phone',
            call_topic: phone.topic,
          },
          conversation_config_override: {
            tts: { voice_id: phone.voiceId },
            agent: {
              first_message: `Hi ${phone.firstName}, it's Hikiuke. You asked me to call you about ${phone.topic}. Is now still a good time?`,
            },
          },
        },
        telephony_call_config: { ringing_timeout_secs: RING_TIMEOUT_S },
      }),
    },
  );
  if (!result.success || !result.conversation_id) {
    throw new Error(result.message || 'The phone line refused the call.');
  }
  return { conversationId: result.conversation_id };
}
/** Helps speech recognition hear the product's name instead of a lookalike word. */
const ASR_KEYWORDS = ['Hikiuke'];

const CREATE_JOB_TOOL = {
  type: 'client',
  name: 'create_job',
  description:
    'Hand a job to Hikiuke. It opens its own thread in the app and runs in the background.',
  expects_response: true,
  parameters: {
    type: 'object',
    properties: {
      request: {
        type: 'string',
        description:
          'The job as a clear instruction, keeping every detail the owner gave: names, dates, amounts, places, links.',
      },
      title: {
        type: 'string',
        description: 'Three to six words naming the job, e.g. "Flights Lagos to London".',
      },
    },
    required: ['request', 'title'],
  },
} as const;

const SCHEDULE_JOB_TOOL = {
  type: 'client',
  name: 'schedule_job',
  description:
    'Set up a job that runs every day at a set time (it also runs once now). Its results post in its own thread.',
  expects_response: true,
  parameters: {
    type: 'object',
    properties: {
      request: {
        type: 'string',
        description:
          'What to do each day, as a clear instruction keeping every detail the owner gave.',
      },
      title: { type: 'string', description: 'Three to six words naming it.' },
      time: {
        type: 'string',
        description: 'When to run each day, 24-hour HH:MM in the owner\'s time zone, e.g. "08:00".',
      },
    },
    required: ['request', 'title', 'time'],
  },
} as const;

const SCHEDULE_CALL_TOOL = {
  type: 'client',
  name: 'schedule_call',
  description:
    'Set up a phone call to the owner later ("call me tomorrow at 3pm about the trip"). A card in their Hikiuke chat shows the date and time for them to confirm or change; it rings their own number.',
  expects_response: true,
  parameters: {
    type: 'object',
    properties: {
      when: {
        type: 'string',
        description:
          "Local date and time in the owner's time zone as YYYY-MM-DDTHH:mm, worked out from today's date.",
      },
      topic: { type: 'string', description: 'What the call is about, in a few words.' },
    },
    required: ['when', 'topic'],
  },
} as const;

const GET_STATUS_TOOL = {
  type: 'client',
  name: 'get_status',
  description: "What's working right now and what waits on the owner.",
  expects_response: true,
  parameters: { type: 'object', properties: {}, required: [] },
} as const;

const LOOK_AT_SCREEN_TOOL = {
  type: 'client',
  name: 'look_at_screen',
  description:
    'Look at the screen the owner is sharing (one still picture) and get an answer to their question about it. Only when they ask you to look.',
  expects_response: true,
  parameters: {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        description: 'What the owner wants to know about their screen, in their words.',
      },
    },
    required: ['question'],
  },
} as const;

/** The agent's client tools by name: they run in the owner's browser during the call. */
const CLIENT_TOOLS = {
  create_job: CREATE_JOB_TOOL,
  schedule_job: SCHEDULE_JOB_TOOL,
  schedule_call: SCHEDULE_CALL_TOOL,
  get_status: GET_STATUS_TOOL,
  look_at_screen: LOOK_AT_SCREEN_TOOL,
} as const;
type ClientToolName = keyof typeof CLIENT_TOOLS;

async function createTool(name: ClientToolName): Promise<string> {
  const tool = await call<{ id: string }>('/v1/convai/tools', {
    method: 'POST',
    body: JSON.stringify({ tool_config: CLIENT_TOOLS[name] }),
  });
  return tool.id;
}

/** Everything about how the agent talks, shared by create and update. */
function conversationConfig(toolIds: readonly string[]) {
  return {
    agent: {
      first_message: FIRST_MESSAGE,
      language: 'en',
      dynamic_variables: { dynamic_variable_placeholders: VARIABLE_DEFAULTS },
      prompt: {
        prompt: AGENT_PROMPT,
        llm: VOICE_LLM,
        tool_ids: toolIds,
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
    tts: VOICE,
    asr: { keywords: ASR_KEYWORDS },
    turn: {
      turn_timeout: TURN_TIMEOUT_S,
      silence_end_call_timeout: SILENCE_END_CALL_S,
      turn_eagerness: TURN_EAGERNESS,
    },
  };
}

/** Creates the agent with its client tools. Run once per ElevenLabs account (pnpm voice:agent). */
export async function createVoiceAgent(): Promise<string> {
  const toolIds: string[] = [];
  for (const name of Object.keys(CLIENT_TOOLS) as ClientToolName[]) {
    toolIds.push(await createTool(name));
  }
  const agent = await call<{ agent_id: string }>('/v1/convai/agents/create', {
    method: 'POST',
    body: JSON.stringify({ name: 'Hikiuke', conversation_config: conversationConfig(toolIds) }),
  });
  return agent.agent_id;
}

/**
 * Brings the existing agent (ELEVENLABS_AGENT_ID) up to this file: its tools' shapes, prompt,
 * voice and turn-taking (pnpm voice:agent --update). Tool ids stay the same.
 */
export async function updateVoiceAgent(): Promise<void> {
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) throw new Error('ELEVENLABS_AGENT_ID is not set.');
  const agent = await call<{
    conversation_config: { agent: { prompt: { tool_ids?: string[] } } };
  }>(`/v1/convai/agents/${encodeURIComponent(agentId)}`);
  const toolIds: string[] = [];
  const present = new Set<string>();
  for (const toolId of agent.conversation_config.agent.prompt.tool_ids ?? []) {
    const tool = await call<{ tool_config: { name: string } }>(
      `/v1/convai/tools/${encodeURIComponent(toolId)}`,
    );
    const name = tool.tool_config.name;
    if (!(name in CLIENT_TOOLS)) continue;
    await call(`/v1/convai/tools/${encodeURIComponent(toolId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ tool_config: CLIENT_TOOLS[name as ClientToolName] }),
    });
    toolIds.push(toolId);
    present.add(name);
  }
  // Tools added since the agent was made get created and attached.
  for (const name of Object.keys(CLIENT_TOOLS) as ClientToolName[]) {
    if (!present.has(name)) toolIds.push(await createTool(name));
  }
  await addLibraryVoices();
  await call(`/v1/convai/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      conversation_config: conversationConfig(toolIds),
      platform_settings: { overrides: ALLOWED_OVERRIDES },
    }),
  });
}

/**
 * Agents only accept library voices that are in the account's own voices, so each call voice is
 * added once (by its owner's public id, found through the voice library search).
 */
async function addLibraryVoices(): Promise<void> {
  for (const voice of CALL_VOICES) {
    const mine = await call(`/v1/voices/${voice.id}`).then(
      () => true,
      () => false,
    );
    if (mine) continue;
    const found = await call<{ voices: Array<{ voice_id: string; public_owner_id: string }> }>(
      `/v1/shared-voices?search=${encodeURIComponent(voice.name)}&page_size=100`,
    );
    const shared = found.voices.find((v) => v.voice_id === voice.id);
    if (!shared) {
      console.warn(`[voice] ${voice.name} isn't in the voice library any more`);
      continue;
    }
    await call(`/v1/voices/add/${shared.public_owner_id}/${voice.id}`, {
      method: 'POST',
      body: JSON.stringify({ new_name: `Hikiuke · ${voice.name}` }),
    });
  }
}

let previews: { at: number; urls: Record<string, string> } | null = null;

/** A short sample of each call voice (ElevenLabs' own preview clips), for the picker. */
export async function callVoicePreviews(): Promise<Record<string, string>> {
  if (previews && Date.now() - previews.at < PREVIEW_CACHE_MS) return previews.urls;
  const urls: Record<string, string> = {};
  for (const voice of CALL_VOICES) {
    const detail = await call<{ preview_url?: string | null }>(`/v1/voices/${voice.id}`).catch(
      () => null,
    );
    if (detail?.preview_url) urls[voice.id] = detail.preview_url;
  }
  previews = { at: Date.now(), urls };
  return urls;
}
