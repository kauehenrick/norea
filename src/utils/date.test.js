import { dayKey, formatDuration, formatTime, monthKey, periodLabel, sessionLabel } from './date';

describe('date utilities', () => {
  const date = new Date(2026, 10, 26, 12, 24, 0);

  test('creates stable keys for day and month', () => {
    expect(dayKey(date)).toBe('2026-11-26');
    expect(monthKey(date)).toBe('2026-11');
  });

  test('formats the timer and studied duration with seconds', () => {
    expect(formatTime(43)).toBe('00:43');
    expect(formatTime(1500)).toBe('25:00');
    expect(formatDuration(39)).toBe('0min 39s');
    expect(formatDuration(3661)).toBe('1h 1min 1s');
  });

  test('capitalizes only the month in Portuguese dates', () => {
    expect(periodLabel(date, 'day', 'pt-BR')).toBe('26 de Novembro de 2026');
    expect(sessionLabel(date, 'pt-BR')).toContain('Nov.');
  });
});
