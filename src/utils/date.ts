import type { PeriodMode } from '../types';

const pad = (value: number) => String(value).padStart(2, '0');

export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const monthKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

export const formatTime = (seconds: number) =>
  `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;

export const formatDuration = (seconds: unknown) => {
  const totalSeconds = Number.isFinite(Number(seconds))
    ? Math.max(0, Math.floor(Number(seconds)))
    : 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;

  if (!hours && !minutes) return `${remainingSeconds}s`;
  return hours
    ? `${hours}h ${minutes}min ${remainingSeconds}s`
    : `${minutes}min ${remainingSeconds}s`;
};

export const capitalizeMonth = (formatter: Intl.DateTimeFormat, date: Date, locale: string) =>
  formatter
    .formatToParts(date)
    .map((part) =>
      part.type === 'month'
        ? `${part.value.charAt(0).toLocaleUpperCase(locale)}${part.value.slice(1)}`
        : part.value,
    )
    .join('');

export const sessionLabel = (date: Date, locale: string) =>
  capitalizeMonth(
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    date,
    locale,
  );

export const periodLabel = (date: Date, mode: PeriodMode, locale: string) =>
  capitalizeMonth(
    new Intl.DateTimeFormat(
      locale,
      mode === 'day' ? { dateStyle: 'long' } : { month: 'long', year: 'numeric' },
    ),
    date,
    locale,
  );
