import { t } from '../strings.js';

export const clockTime = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const dayLabel = ms => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const stamp = ms => t('format.stamp', { date: shortDate(ms), time: clockTime(ms) });
export const count = n => n.toLocaleString('en-GB');

export function duration(ms) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return t('duration.under');
  if (minutes < 60) return t('duration.minutes', { m: minutes });
  return t('duration.hours', { h: Math.floor(minutes / 60), m: minutes % 60 });
}
