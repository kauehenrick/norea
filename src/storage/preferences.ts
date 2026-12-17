import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  LEGACY_SESSIONS_KEY,
  LEGACY_SETTINGS_KEY,
  MAX_TASK_LENGTH,
  SETTINGS_KEY,
  TIMER_KEY,
} from '../constants';
import type { Settings, TimerSnapshot } from '../types';
import { getDeviceLanguage } from '../utils/language';
import { isTimerMode, TIMER_MODES } from '../utils/pomodoro';
import { parseJson, sanitizeSessions, sanitizeSettings } from '../utils/sanitize';

export const persistSettings = (settings: Settings) =>
  SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));

/** Reads settings, migrating the legacy AsyncStorage copy and seeding first-run defaults. */
export const loadSettings = async () => {
  const [encrypted, legacy] = await Promise.all([
    SecureStore.getItemAsync(SETTINGS_KEY),
    AsyncStorage.getItem(LEGACY_SETTINGS_KEY),
  ]);
  const settings = sanitizeSettings(parseJson(encrypted || legacy, {}));
  if (!encrypted && !legacy) settings.language = getDeviceLanguage();
  if (!encrypted) await persistSettings(settings);
  if (!encrypted && legacy) await AsyncStorage.removeItem(LEGACY_SETTINGS_KEY);
  return settings;
};

export const loadLegacySessions = async () => {
  const raw = await AsyncStorage.getItem(LEGACY_SESSIONS_KEY);
  return { hasLegacy: Boolean(raw), sessions: sanitizeSessions(parseJson(raw, [])) };
};

export const clearLegacySessions = () => AsyncStorage.removeItem(LEGACY_SESSIONS_KEY);

export const saveActiveTimer = (snapshot: TimerSnapshot) =>
  SecureStore.setItemAsync(TIMER_KEY, JSON.stringify({ ...snapshot, savedAt: Date.now() }));

export const clearActiveTimer = () => SecureStore.deleteItemAsync(TIMER_KEY);

/** Restores an interrupted timer, recovering elapsed time from its saved timestamp. */
export const loadActiveTimer = async (): Promise<(TimerSnapshot & { endedAt?: number }) | null> => {
  const saved = parseJson<Record<string, unknown> | null>(
    await SecureStore.getItemAsync(TIMER_KEY),
    null,
  );
  if (
    !saved ||
    typeof saved.task !== 'string' ||
    !Number.isInteger(saved.remaining) ||
    !Number.isInteger(saved.focusMinutes)
  )
    return null;

  const savedAt = Number(saved.savedAt) || Date.now();
  const elapsed =
    saved.status === 'running' ? Math.max(0, Math.floor((Date.now() - savedAt) / 1000)) : 0;
  const remaining = Math.max(0, (saved.remaining as number) - elapsed);
  return {
    task: saved.task.slice(0, MAX_TASK_LENGTH),
    focusMinutes: saved.focusMinutes as number,
    timerMode: isTimerMode(saved.timerMode) ? saved.timerMode : TIMER_MODES.focus,
    completedFocusCount:
      Number.isInteger(saved.completedFocusCount) && (saved.completedFocusCount as number) >= 0
        ? (saved.completedFocusCount as number)
        : 0,
    remaining,
    status: remaining > 0 && saved.status === 'running' ? 'running' : 'paused',
    // Lets the next phase be timed from when this one actually ended while the app was closed.
    endedAt:
      remaining === 0 && saved.status === 'running'
        ? savedAt + (saved.remaining as number) * 1000
        : undefined,
  };
};

export const clearAllPreferences = () =>
  Promise.all([
    AsyncStorage.multiRemove([LEGACY_SESSIONS_KEY, LEGACY_SETTINGS_KEY]),
    SecureStore.deleteItemAsync(SETTINGS_KEY),
    SecureStore.deleteItemAsync(TIMER_KEY),
  ]);
