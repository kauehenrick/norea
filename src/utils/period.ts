import type { PeriodMode } from '../types';

export const getPeriodBounds = (date: Date, mode: PeriodMode) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  if (mode === 'month') start.setDate(1);

  const end = new Date(start);
  if (mode === 'month') end.setMonth(end.getMonth() + 1);
  else end.setDate(end.getDate() + 1);

  return { start: start.toISOString(), end: end.toISOString() };
};

export const toSafeSeconds = (value: unknown) => {
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : 0;
};
