import * as SQLite from 'expo-sqlite';
import { HISTORY_PAGE_SIZE } from '../constants';
import type { PeriodMode, Session } from '../types';
import { dayKey } from '../utils/date';
import { getPeriodBounds, toSafeSeconds } from '../utils/period';
import { sanitizeDatabaseRows, studyDayFor } from '../utils/sanitize';

const SESSION_SELECT =
  'SELECT id, task, duration, completed_at AS completedAt, short_breaks AS shortBreaks, long_breaks AS longBreaks FROM sessions';
const SESSION_INSERT =
  'INSERT INTO sessions (id, task, duration, completed_at, study_day, short_breaks, long_breaks) VALUES (?, ?, ?, ?, ?, ?, ?)';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;
const getDatabase = () => {
  if (!databasePromise) databasePromise = SQLite.openDatabaseAsync('norea.db');
  return databasePromise;
};

const insertWith = (database: SQLite.SQLiteDatabase, item: Session, orReplace = false) =>
  database.runAsync(
    orReplace ? SESSION_INSERT.replace('INSERT', 'INSERT OR REPLACE') : SESSION_INSERT,
    item.id,
    item.task,
    item.duration,
    item.completedAt,
    studyDayFor(item.completedAt),
    item.shortBreaks,
    item.longBreaks,
  );

const backfillStudyDays = async (database: SQLite.SQLiteDatabase) => {
  while (true) {
    const rows = await database.getAllAsync<{ id: string; completedAt: string }>(
      'SELECT id, completed_at AS completedAt FROM sessions WHERE study_day IS NULL OR study_day = ? LIMIT 500',
      '',
    );
    if (!rows.length) return;

    await database.withTransactionAsync(async () => {
      for (const row of rows)
        await database.runAsync(
          'UPDATE sessions SET study_day = ? WHERE id = ?',
          studyDayFor(row.completedAt),
          row.id,
        );
    });
  }
};

/** Creates/migrates the schema and imports legacy sessions into an empty table. Returns whether it was empty. */
export const initDatabase = async (legacySessions: Session[]) => {
  const database = await getDatabase();
  await database.execAsync(
    'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY NOT NULL, task TEXT NOT NULL, duration INTEGER NOT NULL, completed_at TEXT NOT NULL, study_day TEXT NOT NULL, short_breaks INTEGER NOT NULL DEFAULT 0, long_breaks INTEGER NOT NULL DEFAULT 0); CREATE INDEX IF NOT EXISTS completed_at_index ON sessions(completed_at); CREATE INDEX IF NOT EXISTS study_day_index ON sessions(study_day);',
  );
  // Older installs lack these columns; ALTER fails harmlessly when they already exist.
  await database
    .execAsync('ALTER TABLE sessions ADD COLUMN short_breaks INTEGER NOT NULL DEFAULT 0')
    .catch(() => {});
  await database
    .execAsync('ALTER TABLE sessions ADD COLUMN long_breaks INTEGER NOT NULL DEFAULT 0')
    .catch(() => {});
  await database.execAsync('ALTER TABLE sessions ADD COLUMN study_day TEXT').catch(() => {});

  const count = await database.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM sessions',
  );
  const wasEmpty = !Number(count?.total);
  if (wasEmpty && legacySessions.length)
    await database.withTransactionAsync(async () => {
      for (const item of legacySessions) await insertWith(database, item, true);
    });
  await backfillStudyDays(database);
  await database.execAsync('CREATE INDEX IF NOT EXISTS study_day_index ON sessions(study_day);');
  return wasEmpty;
};

export const insertSession = async (item: Session) => insertWith(await getDatabase(), item);

export const replaceAllSessions = async (sessions: Session[]) => {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.execAsync('DELETE FROM sessions');
    for (const item of sessions) await insertWith(database, item);
  });
};

export const deleteSession = async (id: string) =>
  (await getDatabase()).runAsync('DELETE FROM sessions WHERE id = ?', id);

export const deletePeriod = async (date: Date, mode: PeriodMode) => {
  const { start, end } = getPeriodBounds(date, mode);
  return (await getDatabase()).runAsync(
    'DELETE FROM sessions WHERE completed_at >= ? AND completed_at < ?',
    start,
    end,
  );
};

export const deleteAllSessions = async () =>
  (await getDatabase()).execAsync('DELETE FROM sessions');

export const getAllSessions = async () =>
  sanitizeDatabaseRows(
    await (await getDatabase()).getAllAsync(`${SESSION_SELECT} ORDER BY completed_at DESC`),
  );

export const getPeriodPage = async (date: Date, mode: PeriodMode, offset = 0) => {
  const { start, end } = getPeriodBounds(date, mode);
  const rows = await (
    await getDatabase()
  ).getAllAsync(
    `${SESSION_SELECT} WHERE completed_at >= ? AND completed_at < ? ORDER BY completed_at DESC LIMIT ? OFFSET ?`,
    start,
    end,
    HISTORY_PAGE_SIZE,
    offset,
  );
  return sanitizeDatabaseRows(rows);
};

export const getProgressSummary = async (date: Date, mode: PeriodMode) => {
  const { start, end } = getPeriodBounds(date, mode);
  const database = await getDatabase();
  const [periodSummary, totalSummary, studyDays] = await Promise.all([
    database.getFirstAsync<{ totalSeconds: number; totalSessions: number }>(
      'SELECT COALESCE(SUM(duration), 0) AS totalSeconds, COUNT(*) AS totalSessions FROM sessions WHERE completed_at >= ? AND completed_at < ?',
      start,
      end,
    ),
    database.getFirstAsync<{ totalSeconds: number }>(
      'SELECT COALESCE(SUM(duration), 0) AS totalSeconds FROM sessions',
    ),
    database.getAllAsync<{ day: string }>(
      'SELECT DISTINCT study_day AS day FROM sessions WHERE study_day <= ?',
      dayKey(new Date()),
    ),
  ]);
  return {
    periodSeconds: toSafeSeconds(periodSummary?.totalSeconds),
    periodSessionCount: toSafeSeconds(periodSummary?.totalSessions),
    totalSeconds: toSafeSeconds(totalSummary?.totalSeconds),
    studyDays: studyDays.map((item) => item.day),
  };
};
