import {
  BACKUP_VERSION,
  DEFAULT_FOCUS_MINUTES,
  DEFAULT_LONG_BREAK_INTERVAL,
  DEFAULT_LONG_BREAK_MINUTES,
  DEFAULT_SHORT_BREAK_MINUTES,
  MAX_BACKUP_CHARS,
  MAX_BACKUP_SESSIONS,
  MAX_BREAKS_PER_SESSION,
  MAX_LONG_BREAK_INTERVAL,
  MAX_NAME_LENGTH,
  MAX_TASK_LENGTH,
} from '../constants';
import { translations } from '../i18n/translations';
import type { Session, Settings } from '../types';
import { dayKey } from './date';

type Unknown = Record<string, unknown> | null | undefined;

const isBreakCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_BREAKS_PER_SESSION;

const intInRange = (value: unknown, min: number, max: number, fallback: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number)
    : fallback;

export const parseJson = <T>(value: string | null | undefined, fallback: T): T => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

export const createSessionId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const studyDayFor = (completedAt: string) => {
  const date = new Date(completedAt);
  return Number.isNaN(date.getTime()) ? '1970-01-01' : dayKey(date);
};

export const sanitizeSession = (value: unknown): Session | null => {
  const item = value as Unknown;
  const duration = Number(item?.duration);
  const completedAt = new Date(item?.completedAt as string);
  if (
    !item ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 86400 ||
    Number.isNaN(completedAt.getTime())
  )
    return null;

  const task = typeof item.task === 'string' ? item.task.trim().slice(0, MAX_TASK_LENGTH) : '';
  return {
    id:
      typeof item.id === 'string' && item.id.length <= 80
        ? item.id
        : `${completedAt.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    task: task || 'Estudo',
    duration,
    completedAt: completedAt.toISOString(),
    shortBreaks: isBreakCount(item.shortBreaks) ? item.shortBreaks : 0,
    longBreaks: isBreakCount(item.longBreaks) ? item.longBreaks : 0,
  };
};

export const sanitizeSessions = (value: unknown): Session[] => {
  if (!Array.isArray(value)) return [];

  const ids = new Set<string>();
  const sessions: Session[] = [];
  for (const valueItem of value) {
    const item = sanitizeSession(valueItem);
    if (item && !ids.has(item.id)) {
      ids.add(item.id);
      sessions.push(item);
    }
  }
  return sessions;
};

export const sanitizeDatabaseRows = (rows: unknown[]) =>
  rows.map(sanitizeSession).filter((item): item is Session => item !== null);

export const isValidBackupSession = (value: unknown) => {
  const item = value as Unknown;
  return (
    typeof item?.id === 'string' &&
    item.id.length > 0 &&
    item.id.length <= 80 &&
    typeof item.task === 'string' &&
    item.task.length <= MAX_TASK_LENGTH &&
    Number.isInteger(item.duration) &&
    (item.duration as number) >= 1 &&
    (item.duration as number) <= 86400 &&
    (item.shortBreaks === undefined || isBreakCount(item.shortBreaks)) &&
    (item.longBreaks === undefined || isBreakCount(item.longBreaks)) &&
    !Number.isNaN(new Date(item.completedAt as string).getTime())
  );
};

export const sanitizeSettings = (input: unknown): Settings => {
  const value = input as Unknown;
  return {
    isDark: Boolean(value?.isDark),
    language:
      typeof value?.language === 'string' && value.language in translations
        ? (value.language as Settings['language'])
        : 'pt',
    focusMinutes: intInRange(value?.focusMinutes, 1, 180, DEFAULT_FOCUS_MINUTES),
    shortBreakMinutes: intInRange(value?.shortBreakMinutes, 1, 180, DEFAULT_SHORT_BREAK_MINUTES),
    longBreakMinutes: intInRange(value?.longBreakMinutes, 1, 180, DEFAULT_LONG_BREAK_MINUTES),
    longBreakInterval: intInRange(
      value?.longBreakInterval,
      1,
      MAX_LONG_BREAK_INTERVAL,
      DEFAULT_LONG_BREAK_INTERVAL,
    ),
    userName:
      typeof value?.userName === 'string' ? value.userName.trim().slice(0, MAX_NAME_LENGTH) : '',
    vibrateOnFinish: value?.vibrateOnFinish !== false,
  };
};

export class BackupError extends Error {
  constructor(public readonly reason: 'invalid' | 'too-large') {
    super(reason);
  }
}

/** Backups are untrusted input: validate everything before anything touches local storage. */
export const parseBackup = (content: string) => {
  if (content.length > MAX_BACKUP_CHARS) throw new BackupError('too-large');

  const data = parseJson<Unknown>(content, null);
  if (
    !data ||
    data.version !== BACKUP_VERSION ||
    !Array.isArray(data.sessions) ||
    data.sessions.length > MAX_BACKUP_SESSIONS ||
    !data.sessions.every(isValidBackupSession) ||
    !data.settings ||
    typeof data.settings !== 'object' ||
    Array.isArray(data.settings)
  )
    throw new BackupError('invalid');

  const sessions = sanitizeSessions(data.sessions);
  if (sessions.length !== data.sessions.length) throw new BackupError('invalid');
  return { sessions, settings: sanitizeSettings(data.settings) };
};
