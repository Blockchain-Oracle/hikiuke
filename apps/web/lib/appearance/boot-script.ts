/**
 * The inline script that paints the saved appearance before React loads. It reads this device's
 * copy (or the account's, passed by the server) and resolves light or dark the same way the app
 * does, so nothing flashes.
 */

import { DEFAULT_APPEARANCE } from '@hikiuke/core/appearance';
import { APPEARANCE_STORAGE_KEY, PAINT_DATA } from './data.ts';
import { paintAppearance } from './paint.ts';

export function appearanceBootScript(serverAppearance: unknown): string {
  return `(function(){try{
var data=${JSON.stringify(PAINT_DATA)};
var fallback=${JSON.stringify(DEFAULT_APPEARANCE)};
var server=${JSON.stringify(serverAppearance ?? null)};
var stored=null;try{stored=JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_STORAGE_KEY)})||'null')}catch(e){}
var a=Object.assign({},fallback,server||stored||{});
var dark=a.mode==='dark'||(a.mode==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
(${paintAppearance.toString()})(a,dark,data);
}catch(e){}})();`;
}
