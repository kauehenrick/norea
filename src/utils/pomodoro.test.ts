import { isTimerMode, nextBreakMode, TIMER_MODES } from './pomodoro';

describe('pomodoro cycle', () => {
  test('starts a long break after every fourth completed focus', () => {
    expect(nextBreakMode(1)).toBe(TIMER_MODES.shortBreak);
    expect(nextBreakMode(3)).toBe(TIMER_MODES.shortBreak);
    expect(nextBreakMode(4)).toBe(TIMER_MODES.longBreak);
    expect(nextBreakMode(3, 3)).toBe(TIMER_MODES.longBreak);
  });

  test('recognizes only supported timer modes', () => {
    expect(isTimerMode(TIMER_MODES.focus)).toBe(true);
    expect(isTimerMode('paused')).toBe(false);
  });
});
