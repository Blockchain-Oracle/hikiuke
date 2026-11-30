/**
 * Creates Hikiuke's voice agent in your ElevenLabs account (Claude as the brain, two client tools,
 * end call, a silence timeout) and prints its id. Put it in ELEVENLABS_AGENT_ID.
 *
 *   pnpm voice:agent
 *
 * The key comes from this project's .env even when the shell already has an ELEVENLABS_API_KEY
 * (an env file never overrides the shell, so the agent would land in that other account).
 */

import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createVoiceAgent } from '../packages/integrations/src/elevenlabs.ts';

const ENV_FILE = new URL('../.env', import.meta.url);

const projectKey = existsSync(ENV_FILE)
  ? parseEnv(readFileSync(ENV_FILE, 'utf8')).ELEVENLABS_API_KEY
  : undefined;
if (projectKey) process.env.ELEVENLABS_API_KEY = projectKey;

const agentId = await createVoiceAgent();
console.log(`ELEVENLABS_AGENT_ID=${agentId}`);
