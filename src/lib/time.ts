/**
 * Time and duration helpers.
 *
 * Ported verbatim from the original `main.js` so the preview timeline
 * computes exactly the same values as before.
 */

/** Parse "9:00 am" or "19:00" into minutes from midnight. */
export function parseTime(timeStr: string | undefined): number {
  if (!timeStr) return 0;
  const [time, modifier] = timeStr.toLowerCase().split(' ');
  const [hoursStr, minutesStr] = time.split(':');
  let hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (Number.isNaN(hours)) return 0;
  if (modifier === 'pm' && hours < 12) hours += 12;
  if (modifier === 'am' && hours === 12) hours = 0;
  return hours * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

/** Format minutes from midnight into "h:mm am/pm". */
export function formatTime(minutes: number): string {
  let hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const modifier = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${hours}:${mins.toString().padStart(2, '0')} ${modifier}`;
}

/**
 * Extract minutes from a duration string like "25 Min" or "10-15 minutes".
 * If a range is given, the last number (the maximum) is used.
 */
export function parseDuration(durationStr: string | undefined): number {
  if (!durationStr) return 0;
  const matches = durationStr.match(/(\d+)/g);
  if (!matches) return 0;
  return parseInt(matches[matches.length - 1], 10);
}
