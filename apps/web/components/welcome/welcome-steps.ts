/** The welcome steps, in order. Shared by the server page (reading ?step=) and the client flow. */
export const WELCOME_STEPS = ['pick', 'connect', 'authority', 'enable', 'alerts'] as const;
export type WelcomeStep = (typeof WELCOME_STEPS)[number];

export function toWelcomeStep(value: string | undefined): WelcomeStep {
  return WELCOME_STEPS.includes(value as WelcomeStep) ? (value as WelcomeStep) : 'pick';
}
