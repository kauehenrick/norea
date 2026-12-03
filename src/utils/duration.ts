export const parsePomodoroMinutes = (value: unknown) => {
  const normalized = String(value ?? '').trim();
  if (!/^\d+$/.test(normalized)) return null;

  const minutes = Number(normalized);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 180 ? minutes : null;
};
