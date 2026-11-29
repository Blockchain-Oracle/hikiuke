/**
 * Paints the owner's appearance onto the page as CSS variables (messenger.md §12). Kept free of
 * imports and closures on purpose: the same function is serialised into an inline script that runs
 * before first paint (boot-script.ts), so the wallpaper and accent never flash.
 */

import type { Appearance } from '@hikiuke/core/appearance';

export interface PaintData {
  themes: Record<
    string,
    { accent: string; gradient: string | null; plain?: { light: string; dark: string } }
  >;
  gradients: Record<string, { light: readonly string[]; dark: readonly string[] }>;
  accents: Record<string, { color: string }>;
}

export function paintAppearance(a: Appearance, dark: boolean, data: PaintData): void {
  const DARK_BASE = '#0b0b0e';
  const LIGHT_INK = '#0f1012';
  const root = document.documentElement;
  const theme = data.themes[a.theme] ?? data.themes.hikiuke;
  if (!theme) return;
  const accent =
    (data.accents[a.accent ?? theme.accent] ?? data.accents.violet)?.color ?? '#7c6cf2';

  let gradientId: string | null = null;
  let plain: string | null = null;
  let pattern = true;
  const w = a.wallpaper;
  if (w.kind === 'theme') {
    gradientId = theme.gradient;
    if (!gradientId) {
      pattern = false;
      plain = theme.plain ? (dark ? theme.plain.dark : theme.plain.light) : DARK_BASE;
    }
  } else if (w.kind === 'pattern') {
    gradientId = w.gradient;
  } else if (w.kind === 'gradient') {
    gradientId = w.gradient;
    pattern = false;
  } else {
    plain = w.color;
    pattern = false;
  }

  const mesh = (c: readonly string[]) =>
    `radial-gradient(at 0% 0%, ${c[0]} 0, transparent 60%), radial-gradient(at 100% 0%, ${c[1]} 0, transparent 60%), radial-gradient(at 0% 100%, ${c[2]} 0, transparent 60%), radial-gradient(at 100% 100%, ${c[3]} 0, transparent 60%), ${c[0]}`;
  const dim = (c: readonly string[], amount: number) =>
    c.map((colour) => `color-mix(in oklab, ${colour} ${amount}%, ${DARK_BASE})`);

  const g = gradientId ? data.gradients[gradientId] : null;
  const k = a.patternIntensity / 100;
  let bg: string;
  let ink = LIGHT_INK;
  let inkOpacity = 0;
  if (plain || !g) {
    bg = plain ?? DARK_BASE;
  } else if (dark) {
    bg = pattern ? mesh(dim(g.dark, 12)) : mesh(dim(g.dark, 38));
    ink = mesh(g.dark);
    inkOpacity = pattern ? 0.18 + 0.6 * k : 0;
  } else {
    bg = mesh(g.light);
    inkOpacity = pattern ? 0.04 + 0.2 * k : 0;
  }

  const style = root.style;
  style.setProperty('--accent-color', accent);
  style.setProperty('--wall-bg', bg);
  style.setProperty('--wall-ink', ink);
  style.setProperty('--wall-ink-opacity', String(inkOpacity));
  style.setProperty('--wall-blur', a.blurred ? '2.5px' : '0px');
  style.setProperty('--msg-font-size', `${a.textSize}px`);
  root.dataset.motion = a.motion;
}
