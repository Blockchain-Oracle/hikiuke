/**
 * Hikiuke's voice agent in your ElevenLabs account (Claude as the brain, two client tools, end
 * call, a silence timeout).
 *
 *   pnpm voice:agent            creates it and prints its id: put that in ELEVENLABS_AGENT_ID
 *   pnpm voice:agent --update   brings the agent in ELEVENLABS_AGENT_ID up to the code
 *
 * The key and agent id come from this project's .env even when the shell already has its own
 * (an env file never overrides the shell, so the agent would land in that other account).
 */

import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createVoiceAgent, updateVoiceAgent } from '../packages/integrations/src/elevenlabs.ts';

const ENV_FILE = new URL('../.env', import.meta.url);

if (existsSync(ENV_FILE)) {
  const project = parseEnv(readFileSync(ENV_FILE, 'utf8'));
  for (const name of ['ELEVENLABS_API_KEY', 'ELEVENLABS_AGENT_ID'] as const) {
    const value = project[name];
    if (value) process.env[name] = value;
  }
}

if (process.argv.includes('--update')) {
  await updateVoiceAgent();
  console.log('Updated the voice agent.');
} else {
  const agentId = await createVoiceAgent();
  console.log(`ELEVENLABS_AGENT_ID=${agentId}`);
}
