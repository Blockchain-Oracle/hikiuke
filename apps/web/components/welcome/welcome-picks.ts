import { Globe, type LucideIcon, Mail, Sunrise } from 'lucide-react';

/** What a new account can hand over on day one. Only jobs that work today are offered. */
export type PickId = 'inbox' | 'digest' | 'errands';
export type WelcomeProvider = 'gmail' | 'googlecalendar';
export type RoutinePick = 'inbox' | 'digest';

export interface Pick {
  readonly id: PickId;
  readonly icon: LucideIcon;
  readonly title: string;
  readonly body: string;
  /** Accounts the job can't run without. */
  readonly needs: readonly WelcomeProvider[];
  /** Accounts that make the job better but aren't required. */
  readonly helps: readonly WelcomeProvider[];
  /** A routine runs by itself; an errand is handed over from Home when you need it. */
  readonly routine: boolean;
}

export const PICKS: readonly Pick[] = [
  {
    id: 'inbox',
    icon: Mail,
    title: 'New email',
    body: 'I read each new email, reply when it needs one and leave the rest alone. Replies ask you first.',
    needs: ['gmail'],
    helps: [],
    routine: true,
  },
  {
    id: 'digest',
    icon: Sunrise,
    title: 'A morning brief',
    body: "Every morning: what came in, what needs you today and what's on your calendar.",
    needs: ['gmail'],
    helps: ['googlecalendar'],
    routine: true,
  },
  {
    id: 'errands',
    icon: Globe,
    title: 'Errands on the web',
    body: 'Compare prices, fill in forms, check pages. You can watch live, and anything that submits asks you first.',
    needs: [],
    helps: [],
    routine: false,
  },
];

export const PICK_BY_ID: Record<PickId, Pick> = Object.fromEntries(
  PICKS.map((pick) => [pick.id, pick]),
) as Record<PickId, Pick>;

export const PROVIDER_INFO: Record<
  WelcomeProvider,
  { readonly name: string; readonly logo: string }
> = {
  gmail: { name: 'Gmail', logo: '/logos/gmail.svg' },
  googlecalendar: { name: 'Google Calendar', logo: '/logos/googlecalendar.svg' },
};

export function isPickId(value: unknown): value is PickId {
  return PICKS.some((pick) => pick.id === value);
}

/** The accounts the picked jobs use: required first, then the optional ones. */
export function providersFor(
  picks: readonly PickId[],
): Array<{ provider: WelcomeProvider; required: boolean }> {
  const required = new Set(picks.flatMap((id) => PICK_BY_ID[id].needs));
  const optional = new Set(picks.flatMap((id) => PICK_BY_ID[id].helps));
  return [
    ...[...required].map((provider) => ({ provider, required: true })),
    ...[...optional]
      .filter((p) => !required.has(p))
      .map((provider) => ({ provider, required: false })),
  ];
}
