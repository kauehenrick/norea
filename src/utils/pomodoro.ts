export const TIMER_MODES = {
  focus: 'focus',
  shortBreak: 'shortBreak',
  longBreak: 'longBreak',
} as const;

export type TimerMode = (typeof TIMER_MODES)[keyof typeof TIMER_MODES];

export const isTimerMode = (value: unknown): value is TimerMode =>
  Object.values(TIMER_MODES).includes(value as TimerMode);

export const nextBreakMode = (completedFocusCount: number, longBreakInterval = 4): TimerMode =>
  completedFocusCount % longBreakInterval === 0 ? TIMER_MODES.longBreak : TIMER_MODES.shortBreak;
