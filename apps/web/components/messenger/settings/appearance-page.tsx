'use client';

import {
  ACCENT_IDS,
  ACCENTS,
  type AppearanceMode,
  GRADIENT_IDS,
  GRADIENTS,
  type GradientId,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  THEME_IDS,
  THEMES,
  type ThemeId,
  type Wallpaper,
} from '@hikiuke/core/appearance';
import { cn } from 'cn';
import { Check, RotateCcw } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useAppearance } from '@/lib/appearance/provider';
import { Group, GroupLabel } from './settings-ui';

const PLAIN_COLOURS = [
  '#e8ecf2',
  '#d7e8f7',
  '#dff0dc',
  '#f4e6d4',
  '#ecdff5',
  '#1b1d24',
  '#16211c',
  '#221a26',
];

function mesh(c: readonly string[]) {
  return `radial-gradient(at 0% 0%, ${c[0]} 0, transparent 60%), radial-gradient(at 100% 0%, ${c[1]} 0, transparent 60%), radial-gradient(at 0% 100%, ${c[2]} 0, transparent 60%), radial-gradient(at 100% 100%, ${c[3]} 0, transparent 60%), ${c[0]}`;
}

const DOODLES = {
  WebkitMask: 'url(/wallpaper/doodles.svg) repeat',
  mask: 'url(/wallpaper/doodles.svg) repeat',
  WebkitMaskSize: '160px',
  maskSize: '160px',
} as const;

/** A tiny wallpaper with two bubbles on it, like Telegram's theme cards. */
function ThemePreview({ theme }: { theme: ThemeId }) {
  const t = THEMES[theme];
  const accent = ACCENTS[t.accent].color;
  const g = t.gradient ? GRADIENTS[t.gradient] : null;
  const plain = 'plain' in t ? t.plain : undefined;
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: g ? mesh(g.light) : (plain?.light ?? '#eee') }}
    >
      {g && <div className="absolute inset-0 bg-black/15" style={DOODLES} />}
      <div className="absolute top-3 left-2 h-3.5 w-12 rounded-full bg-white shadow-sm" />
      <div
        className="absolute top-8 right-2 h-3.5 w-14 rounded-full shadow-sm"
        style={{ background: accent }}
      />
      <div className="absolute top-13 left-2 h-3.5 w-9 rounded-full bg-white shadow-sm" />
    </div>
  );
}

function WallpaperTile({
  selected,
  onClick,
  style,
  pattern,
  label,
}: {
  selected: boolean;
  onClick: () => void;
  style: React.CSSProperties;
  pattern: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={selected}
      className={cn(
        'relative aspect-square overflow-hidden rounded-xl transition-transform hover:scale-[1.03]',
        selected && 'ring-3 ring-[var(--accent-color)] ring-offset-2 ring-offset-panel',
      )}
      style={style}
    >
      {pattern && <span className="absolute inset-0 bg-black/20" style={DOODLES} />}
      {selected && (
        <span className="absolute right-1.5 bottom-1.5 flex size-5 items-center justify-center rounded-full bg-[var(--accent-color)] text-white">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

function sameWallpaper(a: Wallpaper, b: Wallpaper): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Settings › Appearance (messenger.md §12). Every change shows at once and saves to the account. */
export function AppearancePage() {
  const { appearance, update } = useAppearance();
  const modes: Array<{ id: AppearanceMode; label: string }> = [
    { id: 'system', label: 'Like this device' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ];
  const tiles: Array<{
    key: string;
    wallpaper: Wallpaper;
    style: React.CSSProperties;
    pattern: boolean;
    label: string;
  }> = [
    ...GRADIENT_IDS.map((id: GradientId) => ({
      key: `p-${id}`,
      wallpaper: { kind: 'pattern', gradient: id } as Wallpaper,
      style: { background: mesh(GRADIENTS[id].light) },
      pattern: true,
      label: `${GRADIENTS[id].name} with doodles`,
    })),
    ...GRADIENT_IDS.map((id: GradientId) => ({
      key: `g-${id}`,
      wallpaper: { kind: 'gradient', gradient: id } as Wallpaper,
      style: { background: mesh(GRADIENTS[id].light) },
      pattern: false,
      label: `${GRADIENTS[id].name} gradient`,
    })),
    ...PLAIN_COLOURS.map((color) => ({
      key: `c-${color}`,
      wallpaper: { kind: 'color', color } as Wallpaper,
      style: { background: color },
      pattern: false,
      label: `Plain ${color}`,
    })),
  ];

  return (
    <div className="space-y-5">
      <div>
        <GroupLabel>Colour theme</GroupLabel>
        <Group className="p-3">
          <div className="scrollbar-none -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
            {THEME_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => update({ theme: id, accent: null, wallpaper: { kind: 'theme' } })}
                className="flex shrink-0 flex-col items-center gap-1.5"
                aria-pressed={appearance.theme === id}
              >
                <span
                  className={cn(
                    'block h-[92px] w-[76px] overflow-hidden rounded-2xl ring-1 ring-border transition-transform hover:scale-[1.03]',
                    appearance.theme === id &&
                      'ring-3 ring-[var(--accent-color)] ring-offset-2 ring-offset-panel',
                  )}
                >
                  <ThemePreview theme={id} />
                </span>
                <span className="text-[12.5px] font-medium">{THEMES[id].name}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-0.5">
            {modes.map((m) => (
              <label
                key={m.id}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-1 py-2 hover:bg-foreground/[0.04]"
              >
                <input
                  type="radio"
                  name="mode"
                  checked={appearance.mode === m.id}
                  onChange={() => update({ mode: m.id })}
                  className="size-4.5 accent-[var(--accent-color)]"
                />
                <span className="text-[15px]">{m.label}</span>
              </label>
            ))}
          </div>
        </Group>
      </div>

      <div>
        <GroupLabel>Accent colour</GroupLabel>
        <Group className="flex flex-wrap gap-2.5 p-3.5">
          <button
            type="button"
            onClick={() => update({ accent: null })}
            className={cn(
              'flex h-9 items-center rounded-full px-3 text-[13px] font-medium ring-1 ring-border',
              appearance.accent === null && 'ring-2 ring-[var(--accent-color)]',
            )}
          >
            Theme's
          </button>
          {ACCENT_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => update({ accent: id })}
              aria-label={ACCENTS[id].name}
              aria-pressed={appearance.accent === id}
              className="flex size-9 items-center justify-center rounded-full transition-transform hover:scale-110"
              style={{ background: ACCENTS[id].color }}
            >
              {appearance.accent === id && <Check className="size-4 text-white" strokeWidth={3} />}
            </button>
          ))}
        </Group>
      </div>

      <div>
        <GroupLabel>Chat wallpaper</GroupLabel>
        <Group className="p-3">
          <div className="grid grid-cols-4 gap-2">
            <WallpaperTile
              selected={appearance.wallpaper.kind === 'theme'}
              onClick={() => update({ wallpaper: { kind: 'theme' } })}
              style={{ background: 'var(--wall-bg)' }}
              pattern
              label="The theme's own"
            />
            {tiles.map((tile) => (
              <WallpaperTile
                key={tile.key}
                selected={sameWallpaper(appearance.wallpaper, tile.wallpaper)}
                onClick={() => update({ wallpaper: tile.wallpaper })}
                style={tile.style}
                pattern={tile.pattern}
                label={tile.label}
              />
            ))}
          </div>
          <div className="mt-4 space-y-4 px-1">
            <label className="block">
              <span className="flex items-center justify-between text-[14px]">
                Pattern strength
                <span className="tabular-nums text-muted-foreground">
                  {appearance.patternIntensity}
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={appearance.patternIntensity}
                onChange={(e) => update({ patternIntensity: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-color)]"
              />
            </label>
            <div className="flex items-center justify-between text-[14px]">
              Blur the pattern
              <Switch
                aria-label="Blur the pattern"
                checked={appearance.blurred}
                onCheckedChange={(v) => update({ blurred: v })}
              />
            </div>
            <label className="flex items-center justify-between text-[14px]">
              Your own colour
              <input
                type="color"
                value={
                  appearance.wallpaper.kind === 'color' ? appearance.wallpaper.color : '#e8ecf2'
                }
                onChange={(e) => update({ wallpaper: { kind: 'color', color: e.target.value } })}
                className="h-8 w-12 cursor-pointer rounded-lg border-0 bg-transparent"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                update({ wallpaper: { kind: 'theme' }, patternIntensity: 60, blurred: false })
              }
              className="flex items-center gap-2 text-[14px] font-medium text-[var(--accent-color)]"
            >
              <RotateCcw className="size-4" />
              Back to the theme's wallpaper
            </button>
          </div>
        </Group>
      </div>

      <div>
        <GroupLabel>Text and motion</GroupLabel>
        <Group className="space-y-4 p-4">
          <label className="block">
            <span className="flex items-center justify-between text-[14px]">
              Message text size
              <span className="tabular-nums text-muted-foreground">{appearance.textSize}</span>
            </span>
            <input
              type="range"
              min={TEXT_SIZE_MIN}
              max={TEXT_SIZE_MAX}
              value={appearance.textSize}
              onChange={(e) => update({ textSize: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--accent-color)]"
            />
          </label>
          <div className="flex items-center justify-between text-[14px]">
            Reduce motion
            <Switch
              aria-label="Reduce motion"
              checked={appearance.motion === 'reduced'}
              onCheckedChange={(v) => update({ motion: v ? 'reduced' : 'full' })}
            />
          </div>
        </Group>
        <p className="mt-2 px-3 text-[12.5px] text-muted-foreground">
          Saved to your account, so your phone and other computers look the same.
        </p>
      </div>
    </div>
  );
}
