import { BACKUP_VERSION, MAX_BACKUP_CHARS } from '../constants';
import { BackupError, parseBackup, sanitizeSessions, sanitizeSettings } from './sanitize';

const session = {
  id: 'a',
  task: 'Math',
  duration: 1500,
  completedAt: '2026-11-26T12:00:00.000Z',
  shortBreaks: 1,
  longBreaks: 0,
};
const backup = (overrides = {}) =>
  JSON.stringify({ version: BACKUP_VERSION, sessions: [session], settings: {}, ...overrides });
const reasonOf = (content: string) => {
  try {
    parseBackup(content);
    return null;
  } catch (error) {
    return error instanceof BackupError ? error.reason : 'unexpected';
  }
};

describe('sanitize', () => {
  test('falls back to safe defaults for malformed settings', () => {
    expect(
      sanitizeSettings({ language: 'fr', focusMinutes: 999, longBreakInterval: 13, userName: 3 }),
    ).toMatchObject({
      language: 'pt',
      focusMinutes: 25,
      longBreakInterval: 4,
      userName: '',
      vibrateOnFinish: true,
    });
  });

  test('drops invalid and duplicated sessions', () => {
    expect(sanitizeSessions([session, session, { ...session, id: 'b', duration: 0 }])).toEqual([
      session,
    ]);
  });

  test('accepts a valid backup', () => {
    const result = parseBackup(backup({ settings: { isDark: true } }));
    expect(result.sessions).toEqual([session]);
    expect(result.settings.isDark).toBe(true);
  });

  test('rejects malformed, outdated and oversized backups', () => {
    expect(reasonOf('not json')).toBe('invalid');
    expect(reasonOf(backup({ version: 1 }))).toBe('invalid');
    expect(reasonOf(backup({ settings: [] }))).toBe('invalid');
    expect(reasonOf(backup({ sessions: [{ ...session, duration: 86401 }] }))).toBe('invalid');
    expect(reasonOf(backup({ sessions: [session, session] }))).toBe('invalid');
    expect(reasonOf(' '.repeat(MAX_BACKUP_CHARS + 1))).toBe('too-large');
  });
});
