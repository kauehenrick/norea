export const dayKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export const monthKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export const formatTime = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

export const formatDuration = (seconds) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return hours
    ? `${hours}h ${minutes}min ${remainingSeconds}s`
    : `${minutes}min ${remainingSeconds}s`;
};

export const capitalizeMonth = (formatter, date, locale) =>
  formatter
    .formatToParts(date)
    .map((part) =>
      part.type === 'month'
        ? `${part.value.charAt(0).toLocaleUpperCase(locale)}${part.value.slice(1)}`
        : part.value,
    )
    .join('');

export const sessionLabel = (date, locale) =>
  capitalizeMonth(
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    date,
    locale,
  );

export const periodLabel = (date, mode, locale) =>
  capitalizeMonth(
    new Intl.DateTimeFormat(
      locale,
      mode === 'day' ? { dateStyle: 'long' } : { month: 'long', year: 'numeric' },
    ),
    date,
    locale,
  );
