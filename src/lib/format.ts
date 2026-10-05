const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const numberFormat = new Intl.NumberFormat();

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "Aug 1, 2026, 9:18 AM" in the user's locale and time zone. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

/** "just now", "5 minutes ago", "yesterday", "3 weeks ago". */
export function formatRelativeTime(iso: string, now = Date.now()): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  for (const [unit, unitSeconds] of UNITS) {
    if (Math.abs(seconds) >= unitSeconds) return relativeFormat.format(Math.round(seconds / unitSeconds), unit);
  }
  return 'just now';
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Short durations for dashboards: "under 1 min", "45 min", "2 h 15 min", "3 d 4 h". */
export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return 'under 1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days} d ${hours % 24} h` : `${days} d`;
}

const dayAndTimeFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

const sameLocalDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "Fri, Oct 3, 2:00 PM to 3:00 PM", "from Fri, Oct 3, 2:00 PM", "before ...". Either end may be ''. */
export function formatTimeRange(fromIso: string, toIso: string): string {
  const from = fromIso ? new Date(fromIso) : undefined;
  const to = toIso ? new Date(toIso) : undefined;
  if (from && to) {
    // An hour that ends at midnight still reads as one day.
    const lastMoment = new Date(to.getTime() - 1);
    return `${dayAndTimeFormat.format(from)} to ${sameLocalDay(from, lastMoment) ? timeFormat.format(to) : dayAndTimeFormat.format(to)}`;
  }
  if (from) return `from ${dayAndTimeFormat.format(from)}`;
  if (to) return `before ${dayAndTimeFormat.format(to)}`;
  return 'any time';
}
