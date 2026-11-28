import { Activity, Cable, House, Inbox, type LucideIcon, Repeat, Settings } from 'lucide-react';
import type { Route } from 'next';

export interface NavItem {
  href: Route;
  label: string;
  icon: LucideIcon;
  /** Shows the amber Needs you count. */
  showsNeedsYou?: boolean;
}

/** Places come from jobs, not features (surfaces.md). New places join as their stage lands. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/home', label: 'Home', icon: House },
  { href: '/needs-you', label: 'Needs you', icon: Inbox, showsNeedsYou: true },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/routines', label: 'Routines', icon: Repeat },
  { href: '/connections', label: 'Connections', icon: Cable },
  { href: '/settings', label: 'Settings', icon: Settings },
];
