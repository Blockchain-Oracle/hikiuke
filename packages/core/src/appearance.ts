/**
 * Appearance (messenger.md §12): mode, theme, accent, wallpaper, pattern intensity, blur, text size
 * and motion. Saved per account so every device matches. Amber and red are never accents: amber only
 * means "needs you" and red only means Stop or Decline.
 */

export const APPEARANCE_MODES = ['system', 'light', 'dark'] as const;
export type AppearanceMode = (typeof APPEARANCE_MODES)[number];

/** A wallpaper gradient: four pastel stops for light mode, four vivid stops for dark-mode lines. */
export interface WallpaperGradient {
  readonly name: string;
  readonly light: readonly [string, string, string, string];
  readonly dark: readonly [string, string, string, string];
}

export const GRADIENTS = {
  iris: {
    name: 'Iris',
    light: ['#d9d3ff', '#b8c9ff', '#f1d3ff', '#c3e2ff'],
    dark: ['#8b7bff', '#4f8dff', '#d16bff', '#45b8ff'],
  },
  lagoon: {
    name: 'Lagoon',
    light: ['#c3efe9', '#9dd7f4', '#d5f3db', '#a9c8ff'],
    dark: ['#27c8b4', '#2fa6ea', '#4fd27c', '#5a86ff'],
  },
  meadow: {
    name: 'Meadow',
    light: ['#dcedc1', '#a9d6a3', '#f2efb3', '#b4dfc8'],
    dark: ['#8fcf4a', '#3fb36a', '#d6cf3a', '#2fbf9a'],
  },
  dusk: {
    name: 'Dusk',
    light: ['#f5c9de', '#c8b6ff', '#ffd8c4', '#b9c4ff'],
    dark: ['#ee6aa7', '#8f6bff', '#ff9a6b', '#5f7bff'],
  },
  peach: {
    name: 'Peach',
    light: ['#ffe0c7', '#ffc9d2', '#fff1c9', '#f7d1ff'],
    dark: ['#ff9f5a', '#ff6f8f', '#ffd25a', '#c77bff'],
  },
  ocean: {
    name: 'Ocean',
    light: ['#bfe3ff', '#a7c4ff', '#c6f2ff', '#b8b8ff'],
    dark: ['#3aa0ff', '#4a6bff', '#2fd6ff', '#7a6bff'],
  },
  mint: {
    name: 'Mint',
    light: ['#d4f7e6', '#bfeef5', '#e6f7c9', '#c8e8ff'],
    dark: ['#3fe0a0', '#3fc8e0', '#a6e03f', '#4fa8ff'],
  },
  sand: {
    name: 'Sand',
    light: ['#f3e7d3', '#e9dcc7', '#f6efe0', '#e3d9cf'],
    dark: ['#d8b27a', '#c99a6b', '#e6cf95', '#b8a089'],
  },
} as const satisfies Record<string, WallpaperGradient>;

export type GradientId = keyof typeof GRADIENTS;
export const GRADIENT_IDS = Object.keys(GRADIENTS) as GradientId[];

export const ACCENTS = {
  violet: { name: 'Violet', color: '#7c6cf2' },
  blue: { name: 'Blue', color: '#2f6feb' },
  sky: { name: 'Sky', color: '#1f9dd9' },
  teal: { name: 'Teal', color: '#13a89e' },
  green: { name: 'Green', color: '#3a9a48' },
  magenta: { name: 'Magenta', color: '#c2479e' },
  indigo: { name: 'Indigo', color: '#5b5fe0' },
  graphite: { name: 'Graphite', color: '#5f6b7a' },
} as const;

export type AccentId = keyof typeof ACCENTS;
export const ACCENT_IDS = Object.keys(ACCENTS) as AccentId[];

export interface Theme {
  readonly name: string;
  readonly accent: AccentId;
  /** null: no doodles, a plain colour instead. */
  readonly gradient: GradientId | null;
  readonly plain?: { readonly light: string; readonly dark: string };
}

export const THEMES = {
  hikiuke: { name: 'Hikiuke', accent: 'violet', gradient: 'iris' },
  lagoon: { name: 'Lagoon', accent: 'sky', gradient: 'lagoon' },
  meadow: { name: 'Meadow', accent: 'green', gradient: 'meadow' },
  dusk: { name: 'Dusk', accent: 'magenta', gradient: 'dusk' },
  paper: {
    name: 'Paper',
    accent: 'blue',
    gradient: null,
    plain: { light: '#efe9df', dark: '#17150f' },
  },
  midnight: {
    name: 'Midnight',
    accent: 'indigo',
    gradient: null,
    plain: { light: '#e6e8ef', dark: '#050507' },
  },
} as const satisfies Record<string, Theme>;

export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

export type Wallpaper =
  | { kind: 'theme' }
  | { kind: 'pattern'; gradient: GradientId }
  | { kind: 'gradient'; gradient: GradientId }
  | { kind: 'color'; color: string };

export interface Appearance {
  mode: AppearanceMode;
  theme: ThemeId;
  /** null: use the theme's own accent. */
  accent: AccentId | null;
  wallpaper: Wallpaper;
  /** 0–100: how strongly the doodles show. */
  patternIntensity: number;
  blurred: boolean;
  /** Message text size in px. */
  textSize: number;
  motion: 'full' | 'reduced';
}

export const TEXT_SIZE_MIN = 13;
export const TEXT_SIZE_MAX = 19;
export const PATTERN_INTENSITY_DEFAULT = 60;

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'system',
  theme: 'hikiuke',
  accent: null,
  wallpaper: { kind: 'theme' },
  patternIntensity: PATTERN_INTENSITY_DEFAULT,
  blurred: false,
  textSize: 15,
  motion: 'full',
};

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeWallpaper(value: unknown): Wallpaper {
  const w = (value ?? {}) as Record<string, unknown>;
  if ((w.kind === 'pattern' || w.kind === 'gradient') && (w.gradient as string) in GRADIENTS) {
    return { kind: w.kind, gradient: w.gradient as GradientId };
  }
  if (w.kind === 'color' && typeof w.color === 'string' && HEX_COLOUR.test(w.color)) {
    return { kind: 'color', color: w.color.toLowerCase() };
  }
  return { kind: 'theme' };
}

/** Accepts anything (a stored row, a request body, localStorage) and returns a valid appearance. */
export function sanitizeAppearance(value: unknown): Appearance {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    mode: APPEARANCE_MODES.includes(v.mode as AppearanceMode)
      ? (v.mode as AppearanceMode)
      : DEFAULT_APPEARANCE.mode,
    theme: (v.theme as string) in THEMES ? (v.theme as ThemeId) : DEFAULT_APPEARANCE.theme,
    accent: (v.accent as string) in ACCENTS ? (v.accent as AccentId) : null,
    wallpaper: sanitizeWallpaper(v.wallpaper),
    patternIntensity: clamp(v.patternIntensity, 0, 100, DEFAULT_APPEARANCE.patternIntensity),
    blurred: v.blurred === true,
    textSize: clamp(v.textSize, TEXT_SIZE_MIN, TEXT_SIZE_MAX, DEFAULT_APPEARANCE.textSize),
    motion: v.motion === 'reduced' ? 'reduced' : 'full',
  };
}

/** The accent colour in use: the owner's pick, else the theme's. */
export function accentColor(appearance: Appearance): string {
  return ACCENTS[appearance.accent ?? THEMES[appearance.theme].accent].color;
}
