import { getStudyStreak, getStudyStreakFromDays } from './streak';

test('counts consecutive study days', () => {
  const sessions = ['2026-11-26', '2026-11-25', '2026-11-24'].map((date, index) => ({
    id: String(index),
    completedAt: `${date}T12:00:00.000Z`,
  }));
  expect(getStudyStreak(sessions, new Date(2026, 10, 26, 12))).toBe(3);
});

test('counts streaks from persisted local day keys', () => {
  expect(getStudyStreakFromDays(['2026-11-26', '2026-11-25'], new Date(2026, 10, 26))).toBe(2);
});
