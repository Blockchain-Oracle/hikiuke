/**
 * Wall-clock time in a named time zone, without a date library. People say "Tuesday at 14:00";
 * calendars need an instant. Every conversion goes through Intl, so daylight saving is handled.
 */

const MS_PER_MINUTE = 60_000;
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Minutes the zone is ahead of UTC at that instant. */
export function zoneOffsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  );
  return Math.round((asUtc - at.getTime()) / MS_PER_MINUTE);
}

export function isLocalDateTime(value: string): boolean {
  return LOCAL_PATTERN.test(value);
}

/** "2026-12-01T14:00" in Africa/Lagos -> the instant. */
export function localToInstant(local: string, timeZone: string): Date {
  const match = LOCAL_PATTERN.exec(local);
  if (!match) throw new Error(`Expected YYYY-MM-DDTHH:MM, got "${local}"`);
  const [, y, mo, d, h, mi] = match.map(Number) as [number, number, number, number, number, number];
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  // Two passes so a time next to a daylight-saving change lands on the right offset.
  const first = naive - zoneOffsetMinutes(new Date(naive), timeZone) * MS_PER_MINUTE;
  return new Date(naive - zoneOffsetMinutes(new Date(first), timeZone) * MS_PER_MINUTE);
}

/** The instant as "YYYY-MM-DDTHH:MM" in the zone. */
export function instantToLocal(at: Date, timeZone: string): string {
  const shifted = new Date(at.getTime() + zoneOffsetMinutes(at, timeZone) * MS_PER_MINUTE);
  return shifted.toISOString().slice(0, 16);
}

/** RFC 3339 with the zone's offset, e.g. "2026-12-01T14:00:00+01:00". */
export function toRfc3339(local: string, timeZone: string): string {
  const offset = zoneOffsetMinutes(localToInstant(local, timeZone), timeZone);
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${local}:00${sign}${hh}:${mm}`;
}

export function addMinutesLocal(local: string, minutes: number, timeZone: string): string {
  return instantToLocal(
    new Date(localToInstant(local, timeZone).getTime() + minutes * MS_PER_MINUTE),
    timeZone,
  );
}

/** "Tue 1 Dec, 14:00–14:30" in the zone. */
export function describeSlot(startLocal: string, endLocal: string, timeZone: string): string {
  const start = localToInstant(startLocal, timeZone);
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(start);
  return `${day}, ${startLocal.slice(11)}–${endLocal.slice(11)}`;
}
