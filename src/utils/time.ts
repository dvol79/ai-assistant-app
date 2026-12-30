/** Работа со временем: локальное ISO-время со смещением и часовой пояс устройства. */

/** `2026-12-30T14:05:00+03:00` — как Date.toISOString(), но в локальной зоне. n8n получает то же смещение, что видит пользователь. */
export function toLocalIsoString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** IANA-часовой пояс устройства (`Europe/Moscow`); `UTC` — если Intl недоступен. */
export function getTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Часовой пояс устройства как смещение ISO: `+03:00`. */
export function localOffsetString(date: Date): string {
  return toLocalIsoString(date).slice(-6);
}

const DAY_MONTH = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** «сегодня, 09:00» / «завтра, 09:00» / «31 дек, 09:00» / «31 дек 2027, 09:00». */
export function formatReminderDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000);

  if (dayDiff === 0) return `сегодня, ${TIME.format(date)}`;
  if (dayDiff === 1) return `завтра, ${TIME.format(date)}`;
  if (date.getFullYear() === now.getFullYear()) return DAY_MONTH.format(date).replace(',', '') + `, ${TIME.format(date)}`;
  return `${DAY_MONTH.format(date).replace(',', '')} ${date.getFullYear()}, ${TIME.format(date)}`;
}

/** «14:05» для сообщений чата. */
export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : TIME.format(date);
}
