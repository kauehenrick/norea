import { useCallback, useMemo, useRef, useState } from 'react';
import { getPeriodPage, getProgressSummary } from '../storage/database';
import type { PeriodMode, Session } from '../types';
import { dayKey, monthKey } from '../utils/date';
import { getStudyStreakFromDays } from '../utils/streak';

const periodKey = (date: Date, mode: PeriodMode) =>
  mode === 'day' ? dayKey(date) : monthKey(date);

export function useProgress() {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('day');
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [sessions, setSessions] = useState<Session[]>([]);
  const [hasMoreSessions, setHasMoreSessions] = useState(false);
  const [periodSeconds, setPeriodSeconds] = useState(0);
  const [periodSessionCount, setPeriodSessionCount] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [streak, setStreak] = useState(0);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const reloadProgress = useCallback(async () => {
    const request = ++requestRef.current;
    const [page, summary] = await Promise.all([
      getPeriodPage(selectedDate, periodMode),
      getProgressSummary(selectedDate, periodMode),
    ]);
    // A newer reload started meanwhile; its results win.
    if (request !== requestRef.current) return;

    setSessions(page);
    setHasMoreSessions(page.length < summary.periodSessionCount);
    setPeriodSeconds(summary.periodSeconds);
    setPeriodSessionCount(summary.periodSessionCount);
    setTotalSeconds(summary.totalSeconds);
    setStreak(getStudyStreakFromDays(summary.studyDays));
  }, [periodMode, selectedDate]);

  const loadMoreSessions = useCallback(async () => {
    if (!hasMoreSessions || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    try {
      const request = requestRef.current;
      const page = await getPeriodPage(selectedDate, periodMode, sessions.length);
      if (request !== requestRef.current) return;
      setSessions((current) => {
        const knownIds = new Set(current.map((item) => item.id));
        return [...current, ...page.filter((item) => !knownIds.has(item.id))];
      });
      setHasMoreSessions(sessions.length + page.length < periodSessionCount);
    } finally {
      loadingMoreRef.current = false;
    }
  }, [hasMoreSessions, periodMode, periodSessionCount, selectedDate, sessions.length]);

  const isNextDisabled = useMemo(
    () => periodKey(selectedDate, periodMode) >= periodKey(new Date(), periodMode),
    [periodMode, selectedDate],
  );

  const shiftPeriod = useCallback(
    (direction: number) =>
      setSelectedDate((current) => {
        const next = new Date(current);
        if (periodMode === 'day') next.setDate(next.getDate() + direction);
        else next.setMonth(next.getMonth() + direction);
        const now = new Date();
        return periodKey(next, periodMode) > periodKey(now, periodMode) ? now : next;
      }),
    [periodMode],
  );

  const resetProgress = useCallback(() => {
    setSessions([]);
    setHasMoreSessions(false);
    setPeriodSeconds(0);
    setPeriodSessionCount(0);
    setTotalSeconds(0);
    setStreak(0);
  }, []);

  return {
    hasMoreSessions,
    isNextDisabled,
    loadMoreSessions,
    periodMode,
    periodSeconds,
    periodSessionCount,
    reloadProgress,
    resetProgress,
    selectedDate,
    sessions,
    setPeriodMode,
    shiftPeriod,
    streak,
    totalSeconds,
  };
}
