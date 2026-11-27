import { parsePomodoroMinutes } from './duration';

describe('parsePomodoroMinutes', () => {
  test('accepts whole durations within the supported range', () => {
    expect(parsePomodoroMinutes('25')).toBe(25);
    expect(parsePomodoroMinutes(' 180 ')).toBe(180);
  });

  test('rejects empty, partial and out-of-range values', () => {
    ['', '0', '181', '25min', '1.5'].forEach((value) => {
      expect(parsePomodoroMinutes(value)).toBeNull();
    });
  });
});
