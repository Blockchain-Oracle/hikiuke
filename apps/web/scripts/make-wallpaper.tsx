/**
 * Builds the doodle wallpaper tile (messenger.md §12): Lucide line icons (ISC) for the jobs
 * Hikiuke does, scattered on a seamless square with a fixed seed so every build is identical.
 * The tile is drawn in black on transparent; the app uses it as a mask, so the colour comes from
 * the theme. Run: `pnpm --filter @hikiuke/web wallpaper`.
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Bell,
  BookOpen,
  Calendar,
  Camera,
  Check,
  Clock,
  Cloud,
  Coffee,
  FileText,
  Gift,
  GitBranch,
  Globe,
  GraduationCap,
  House,
  Leaf,
  Lightbulb,
  type LucideIcon,
  Mail,
  MapPin,
  MessageCircle,
  Music,
  Paperclip,
  Phone,
  Plane,
  Receipt,
  Search,
  ShoppingBag,
  Sprout,
  TrainFront,
  Umbrella,
} from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

const TILE = 480;
const COLUMNS = 8;
const ROWS = 8;
const CELL = TILE / COLUMNS;
const SIZE_MIN = 22;
const SIZE_MAX = 30;
const JITTER = 0.28;
const MAX_TILT_DEG = 28;
const STROKE_WIDTH = 1.5;
const SEED = 20261130;

const ICONS: LucideIcon[] = [
  Mail,
  Calendar,
  Search,
  Globe,
  FileText,
  GitBranch,
  Phone,
  Plane,
  Receipt,
  ShoppingBag,
  BookOpen,
  GraduationCap,
  Bell,
  Clock,
  MapPin,
  Paperclip,
  Coffee,
  TrainFront,
  Umbrella,
  Gift,
  Leaf,
  Cloud,
  Lightbulb,
  House,
  Music,
  Camera,
  MessageCircle,
  Check,
  Sprout,
];

/** Mulberry32: small, fast and deterministic. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function iconMarkup(Icon: LucideIcon, size: number): string {
  return renderToStaticMarkup(
    <Icon size={size} color="#000" strokeWidth={STROKE_WIDTH} absoluteStrokeWidth />,
  );
}

const next = random(SEED);
const parts: string[] = [];
let index = 0;
for (let row = 0; row < ROWS; row += 1) {
  for (let col = 0; col < COLUMNS; col += 1) {
    const Icon = ICONS[index % ICONS.length] as LucideIcon;
    index += 1;
    const size = Math.round(SIZE_MIN + next() * (SIZE_MAX - SIZE_MIN));
    // Odd rows shift half a cell so the pattern doesn't read as a grid.
    const offset = row % 2 === 1 ? CELL / 2 : 0;
    const x = (col * CELL + offset + CELL / 2 + (next() - 0.5) * CELL * JITTER) % TILE;
    const y = row * CELL + CELL / 2 + (next() - 0.5) * CELL * JITTER;
    const tilt = Math.round((next() - 0.5) * 2 * MAX_TILT_DEG);
    const svg = iconMarkup(Icon, size).replace('<svg', `<svg x="${-size / 2}" y="${-size / 2}"`);
    // Repeat across the right and bottom edges so the tile is seamless.
    for (const dx of [0, -TILE, TILE]) {
      for (const dy of [0, -TILE, TILE]) {
        const px = x + dx;
        const py = y + dy;
        if (px < -SIZE_MAX || px > TILE + SIZE_MAX || py < -SIZE_MAX || py > TILE + SIZE_MAX) {
          continue;
        }
        parts.push(
          `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${tilt})">${svg}</g>`,
        );
      }
    }
  }
}

// Small fillers between the icons (dots, rings and crosses), like a hand-drawn doodle sheet.
const FILLER_RADIUS = 1.6;
const RING_RADIUS = 3;
const CROSS_HALF = 3;
for (let row = 0; row < ROWS; row += 1) {
  for (let col = 0; col < COLUMNS; col += 1) {
    const x = (col * CELL + (row % 2 === 1 ? 0 : CELL / 2) + next() * 8) % TILE;
    const y = row * CELL + (next() - 0.5) * 8;
    const pick = next();
    if (pick < 0.4) {
      parts.push(
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${FILLER_RADIUS}" fill="#000"/>`,
      );
    } else if (pick < 0.7) {
      parts.push(
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${RING_RADIUS}" fill="none" stroke="#000" stroke-width="${STROKE_WIDTH}"/>`,
      );
    } else {
      parts.push(
        `<path d="M${x - CROSS_HALF} ${y}h${CROSS_HALF * 2}M${x} ${y - CROSS_HALF}v${CROSS_HALF * 2}" stroke="#000" stroke-width="${STROKE_WIDTH}" stroke-linecap="round"/>`,
      );
    }
  }
}

const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}">${parts.join('')}</svg>\n`;
const out = join(import.meta.dirname, '..', 'public', 'wallpaper', 'doodles.svg');
writeFileSync(out, tile);
console.log(`Wrote ${out} (${parts.length} icons, ${Math.round(tile.length / 1024)} KB)`);
