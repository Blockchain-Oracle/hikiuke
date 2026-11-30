/**
 * Creates Hikiuke's voice agent in your ElevenLabs account (Claude as the brain, two client tools,
 * end call, a silence timeout) and prints its id. Put it in ELEVENLABS_AGENT_ID.
 *
 *   pnpm voice:agent
 */

import { createVoiceAgent } from '../packages/integrations/src/elevenlabs.ts';

const agentId = await createVoiceAgent();
console.log(`ELEVENLABS_AGENT_ID=${agentId}`);
