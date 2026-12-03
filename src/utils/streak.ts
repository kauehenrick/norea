import { dayKey } from './date';

export const getStudyStreakFromDays = (studyDays: string[], now = new Date()) => {
  const days = new Set(studyDays.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)));
  const cursor = new Date(now);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
};

export const getStudyStreak = (sessions: { completedAt: string }[], now = new Date()) =>
  getStudyStreakFromDays(
    sessions.map((item) => dayKey(new Date(item.completedAt))),
    now,
  );
