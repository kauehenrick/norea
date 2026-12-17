import * as SecureStore from 'expo-secure-store';
import { loadActiveTimer } from './preferences';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({}));

const saved = (value: object) =>
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(JSON.stringify(value));
const base = { task: 'Math', focusMinutes: 25, timerMode: 'focus', completedFocusCount: 0 };

describe('loadActiveTimer', () => {
  test('recovers the elapsed time of a running timer from its timestamp', async () => {
    saved({ ...base, status: 'running', remaining: 600, savedAt: Date.now() - 120_000 });
    const timer = await loadActiveTimer();
    expect(timer?.status).toBe('running');
    expect(timer?.remaining).toBeGreaterThanOrEqual(479);
    expect(timer?.remaining).toBeLessThanOrEqual(480);
    expect(timer?.endedAt).toBeUndefined();
  });

  test('reports when a phase finished while the app was closed', async () => {
    const savedAt = Date.now() - 900_000;
    saved({ ...base, status: 'running', remaining: 300, savedAt });
    const timer = await loadActiveTimer();
    expect(timer).toMatchObject({ status: 'paused', remaining: 0, endedAt: savedAt + 300_000 });
  });

  test('keeps a paused timer as it was', async () => {
    saved({ ...base, status: 'paused', remaining: 300, savedAt: Date.now() - 900_000 });
    expect(await loadActiveTimer()).toMatchObject({ status: 'paused', remaining: 300 });
  });
});
