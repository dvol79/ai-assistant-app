import { formatReminderDate, localOffsetString, getTimeZone, toLocalIsoString } from '@/utils/time';

describe('время', () => {
  test('toLocalIsoString: локальное время со смещением, той же абсолютной точке соответствует', () => {
    const date = new Date(2026, 11, 30, 14, 5, 9);
    const iso = toLocalIsoString(date);
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    expect(iso.startsWith('2026-12-30T14:05:09')).toBe(true);
    expect(iso.slice(-6)).toBe(localOffsetString(date));
    // Расхождение с исходной точкой — ровно на смещение зоны (значит, смещение в строке корректное)
    const offsetMs = -date.getTimezoneOffset() * 60_000;
    expect(Date.parse(iso) + offsetMs).toBe(date.getTime());
  });

  test('отрицательное смещение тоже форматируется', () => {
    const date = new Date(Date.UTC(2026, 0, 5, 12, 0, 0));
    const iso = toLocalIsoString(date);
    expect(iso.slice(-6)).toMatch(/^[+-]\d{2}:\d{2}$/);
    expect(iso.slice(-1)).not.toBe('Z');
  });

  test('getTimeZone возвращает строку', () => {
    expect(typeof getTimeZone()).toBe('string');
    expect(getTimeZone().length).toBeGreaterThan(0);
  });
});

describe('formatReminderDate', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0);
  const local = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m, d, h, min).toISOString();

  test('сегодня и завтра — с временем', () => {
    expect(formatReminderDate(local(2026, 11, 30, 15, 30), now)).toBe('сегодня, 15:30');
    expect(formatReminderDate(local(2026, 11, 31, 9), now)).toBe('завтра, 09:00');
  });

  test('позже в этом году — без года, в другом году — с годом', () => {
    const sameYear = formatReminderDate(local(2027, 5, 1, 18, 5), new Date(2027, 0, 10));
    expect(sameYear).toContain('18:05');
    expect(sameYear).not.toContain('2027');
    expect(sameYear).not.toContain('сегодня');

    const otherYear = formatReminderDate(local(2027, 0, 2, 9), now);
    expect(otherYear).toContain('2027');
    expect(otherYear).toContain('09:00');
  });

  test('битая дата возвращается как есть', () => {
    expect(formatReminderDate('не дата', now)).toBe('не дата');
  });
});
