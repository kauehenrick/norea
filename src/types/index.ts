import type { Language, Translation } from '../i18n/translations';
import type { TimerMode } from '../utils/pomodoro';

export type { Language, Translation, TimerMode };

export type Tab = 'timer' | 'progress' | 'profile';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type PeriodMode = 'day' | 'month';

export type Session = {
  id: string;
  task: string;
  duration: number;
  completedAt: string;
  shortBreaks: number;
  longBreaks: number;
};

export type Settings = {
  isDark: boolean;
  language: Language;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  userName: string;
  vibrateOnFinish: boolean;
};

export type TimerSnapshot = {
  status: TimerStatus;
  remaining: number;
  task: string;
  focusMinutes: number;
  timerMode: TimerMode;
  completedFocusCount: number;
};
