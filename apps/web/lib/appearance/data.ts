/** The theme data the paint function needs, taken from @hikiuke/core so there is one source. */

import { ACCENTS, GRADIENTS, THEMES } from '@hikiuke/core/appearance';
import type { PaintData } from './paint.ts';

export const PAINT_DATA: PaintData = { themes: THEMES, gradients: GRADIENTS, accents: ACCENTS };

/** Where each device keeps its copy, so the first paint needs no request. */
export const APPEARANCE_STORAGE_KEY = 'hikiuke.appearance';
