import { getPeriodBounds, toSafeSeconds } from './period';

describe('period utilities', () => {
  test('uses a half-open local day range', () => {
    const { start, end } = getPeriodBounds(new Date(2026, 10, 26, 15), 'day');

    expect(new Date(start).getDate()).toBe(26);
    expect(new Date(start).getHours()).toBe(0);
    expect(new Date(end).getDate()).toBe(27);
    expect(new Date(end).getHours()).toBe(0);
  });

  test('uses the complete local month range', () => {
    const { start, end } = getPeriodBounds(new Date(2026, 10, 26), 'month');

    expect(new Date(start).getDate()).toBe(1);
    expect(new Date(start).getMonth()).toBe(10);
    expect(new Date(end).getDate()).toBe(1);
    expect(new Date(end).getMonth()).toBe(11);
  });

  test('keeps aggregate durations within safe integer precision', () => {
    expect(toSafeSeconds(42)).toBe(42);
    expect(toSafeSeconds(-1)).toBe(0);
    expect(toSafeSeconds(Number.MAX_SAFE_INTEGER + 1)).toBe(0);
  });
});
