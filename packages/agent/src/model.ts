/**
 * Which Claude model does what, through which provider (stack-runtime.md §1, claude-api skill).
 * An Anthropic key wins when present (one key for a self-hoster); OpenRouter is the alternative.
 * MODEL_PROVIDER forces one.
 */

import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import type { LanguageModel, LanguageModelUsage, ProviderMetadata } from 'ai';

export type ModelRole = 'loop' | 'triage' | 'deep';
export type ModelProvider = 'anthropic' | 'openrouter';

const ANTHROPIC_IDS: Record<ModelRole, string> = {
  loop: 'claude-sonnet-5-5',
  triage: 'claude-haiku-5-5',
  deep: 'claude-opus-5-5',
};

const OPENROUTER_IDS: Record<ModelRole, string> = {
  loop: 'anthropic/claude-sonnet-5.5',
  triage: 'anthropic/claude-haiku-5.5',
  deep: 'anthropic/claude-opus-5.5',
};

interface Price {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}

/** US dollars per million tokens, Anthropic first-party rates (claude-api skill, 2026-11-03). */
const PRICE_PER_MTOK: Record<ModelRole, Price> = {
  loop: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  triage: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  deep: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};

const MICROS_PER_DOLLAR = 1_000_000;
const TOKENS_PER_MTOK = 1_000_000;

export function modelProvider(): ModelProvider | null {
  const forced = process.env.MODEL_PROVIDER;
  if (forced === 'anthropic' || forced === 'openrouter') return forced;
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  return null;
}

export interface ResolvedModel {
  readonly role: ModelRole;
  readonly provider: ModelProvider;
  readonly id: string;
  readonly model: LanguageModel;
}

export function getModel(role: ModelRole): ResolvedModel {
  const provider = modelProvider();
  if (provider === 'anthropic') {
    const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    return { role, provider, id: ANTHROPIC_IDS[role], model: anthropic(ANTHROPIC_IDS[role]) };
  }
  if (provider === 'openrouter') {
    const openrouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY });
    const id = OPENROUTER_IDS[role];
    return { role, provider, id, model: openrouter(id, { usage: { include: true } }) };
  }
  throw new Error('No model key. Set ANTHROPIC_API_KEY or OPENROUTER_API_KEY in .env.');
}

/** Cost of one call in micro-dollars: OpenRouter's billed cost when given, else list prices. */
export function costMicros(
  role: ModelRole,
  usage: LanguageModelUsage,
  providerMetadata: ProviderMetadata | undefined,
): number {
  const billed = (providerMetadata?.openrouter as { usage?: { cost?: number } } | undefined)?.usage
    ?.cost;
  if (typeof billed === 'number') return Math.round(billed * MICROS_PER_DOLLAR);
  const price = PRICE_PER_MTOK[role];
  const cacheRead = usage.inputTokenDetails?.cacheReadTokens ?? 0;
  const cacheWrite = usage.inputTokenDetails?.cacheWriteTokens ?? 0;
  const plainInput = Math.max(0, (usage.inputTokens ?? 0) - cacheRead - cacheWrite);
  const dollars =
    (plainInput * price.input +
      cacheRead * price.cacheRead +
      cacheWrite * price.cacheWrite +
      (usage.outputTokens ?? 0) * price.output) /
    TOKENS_PER_MTOK;
  return Math.round(dollars * MICROS_PER_DOLLAR);
}
