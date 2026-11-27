export const TIMER_MODES = {
  focus: 'focus',
  shortBreak: 'shortBreak',
  longBreak: 'longBreak',
};

export const isTimerMode = (value) => Object.values(TIMER_MODES).includes(value);

export const nextBreakMode = (completedFocusCount, longBreakInterval = 4) =>
  completedFocusCount % longBreakInterval === 0 ? TIMER_MODES.longBreak : TIMER_MODES.shortBreak;
