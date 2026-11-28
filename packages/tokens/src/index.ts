/**
 * The same tokens as tokens.css, for React Native (the phone app can't read CSS variables).
 * Keep both files in step; look.md is the source.
 */

export const palette = {
  light: {
    canvas: '#FBFAF8',
    panel: '#FFFFFF',
    panelRaised: '#F4F2EE',
    edge: 'rgba(23,21,17,0.10)',
    edgeStrong: 'rgba(23,21,17,0.16)',
    text: '#161512',
    text2: '#5C5953',
    text3: '#8A8680',
    text4: '#B3AFA8',
    action: '#161512',
    actionText: '#F7F5F2',
    needsYou: '#C2570C',
    running: '#2F6FED',
    done: '#2E7D5B',
    failed: '#C93C37',
  },
  dark: {
    canvas: '#0E0F10',
    panel: '#141516',
    panelRaised: '#1A1B1D',
    edge: 'rgba(255,255,255,0.08)',
    edgeStrong: 'rgba(255,255,255,0.12)',
    text: '#F7F8F8',
    text2: '#B4BAC5',
    text3: '#8A8F98',
    text4: '#62666D',
    action: '#E5E5E6',
    actionText: '#08090A',
    needsYou: '#F2994A',
    running: '#6B9BFF',
    done: '#5FB88F',
    failed: '#FF6B66',
  },
} as const;

export const radius = { panel: 12, control: 8, sheet: 20, pill: 9999 } as const;

export const spacing = [0, 4, 8, 12, 16, 24, 32, 48] as const;

export const typeScale = {
  caption: 12,
  secondary: 13,
  bodyDense: 14,
  body: 15,
  cardTitle: 17,
  pageTitle: 20,
  greeting: 28,
} as const;

export const motionMs = { state: 140, sheet: 240 } as const;

export type ThemeName = keyof typeof palette;
export type Palette = (typeof palette)[ThemeName];
