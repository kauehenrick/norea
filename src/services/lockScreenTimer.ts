import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance } from '@notifee/react-native';
import { Platform } from 'react-native';
import type { TimerSnapshot } from '../types';

const CHANNEL_ID = 'norea-focus';
const NOTIFICATION_ID = 'norea-active-focus';
const COMMAND_KEY = '@norea/lock-screen-command';
const STATE_KEY = '@norea/lock-screen-state';

export const lockActions = { pause: 'pause', play: 'play', finish: 'finish' } as const;
export type LockAction = (typeof lockActions)[keyof typeof lockActions];

type LockScreenStatus = TimerSnapshot['status'] | 'finished';
type LockScreenState = Omit<TimerSnapshot, 'status'> & {
  status: LockScreenStatus;
  savedAt: number;
};
export type LockScreenCommand = Partial<LockScreenState> & { type?: unknown };

export const isLockAction = (value: unknown): value is LockAction =>
  Object.values(lockActions).includes(value as LockAction);

async function ensureChannel() {
  return notifee.createChannel({
    id: CHANNEL_ID,
    name: 'Sessão de foco',
    importance: AndroidImportance.LOW,
    sound: undefined,
  });
}

export async function showLockScreenTimer({
  remaining,
  status,
  task,
  timerMode = 'focus',
}: Pick<LockScreenState, 'remaining' | 'status' | 'task'> &
  Partial<Pick<LockScreenState, 'timerMode'>>) {
  if (Platform.OS !== 'android') return;
  const permission = await notifee.requestPermission();
  if (permission.authorizationStatus < 1) return;
  const channelId = await ensureChannel();
  const isRunning = status === 'running';
  const isBreak = timerMode !== 'focus';
  const title = isBreak ? 'Norea · Pausa' : task?.trim() || 'Norea';
  await notifee.displayNotification({
    id: NOTIFICATION_ID,
    title,
    body: isRunning ? (isBreak ? 'Pausa em andamento' : 'Foco em andamento') : 'Sessão pausada',
    android: {
      channelId,
      ongoing: true,
      onlyAlertOnce: true,
      smallIcon: 'ic_launcher',
      color: '#4F46E5',
      visibility: 1,
      pressAction: { id: 'default' },
      showChronometer: isRunning,
      chronometerDirection: 'down',
      timestamp: isRunning ? Date.now() + remaining * 1000 : Date.now(),
      actions: [
        {
          title: isRunning ? 'Pausar' : 'Continuar',
          pressAction: { id: isRunning ? lockActions.pause : lockActions.play },
        },
        { title: 'Finalizar', pressAction: { id: lockActions.finish, launchActivity: 'default' } },
      ],
    },
  });
}

export async function hideLockScreenTimer() {
  if (Platform.OS !== 'android') return;
  await notifee.cancelNotification(NOTIFICATION_ID);
}

export async function saveLockScreenTimer({
  remaining,
  status,
  task,
  focusMinutes,
  timerMode = 'focus',
  completedFocusCount = 0,
}: TimerSnapshot) {
  if (Platform.OS !== 'android' || status === 'idle') return;
  await AsyncStorage.setItem(
    STATE_KEY,
    JSON.stringify({
      remaining,
      status,
      task: task || '',
      focusMinutes,
      timerMode,
      completedFocusCount,
      savedAt: Date.now(),
    }),
  );
}

export async function handleLockScreenAction(actionId: string | undefined) {
  if (Platform.OS !== 'android' || !isLockAction(actionId)) return;
  let saved: LockScreenState | null;
  try {
    saved = JSON.parse((await AsyncStorage.getItem(STATE_KEY)) || 'null');
  } catch {
    return;
  }
  if (!saved) return;
  const elapsed =
    saved.status === 'running' ? Math.max(0, Math.floor((Date.now() - saved.savedAt) / 1000)) : 0;
  const remaining = Math.max(0, saved.remaining - elapsed);
  const next: LockScreenState =
    actionId === lockActions.pause
      ? { ...saved, remaining, status: 'paused', savedAt: Date.now() }
      : actionId === lockActions.play
        ? { ...saved, remaining, status: 'running', savedAt: Date.now() }
        : { ...saved, remaining, status: 'finished', savedAt: Date.now() };
  await AsyncStorage.multiSet([
    [STATE_KEY, JSON.stringify(next)],
    [COMMAND_KEY, JSON.stringify({ type: actionId, ...next })],
  ]);
  if (actionId === lockActions.finish) await hideLockScreenTimer();
  else await showLockScreenTimer(next);
}

export async function consumeLockScreenCommand(): Promise<LockScreenCommand | null> {
  const raw = await AsyncStorage.getItem(COMMAND_KEY);
  if (raw) await AsyncStorage.removeItem(COMMAND_KEY);
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearLockScreenTimer() {
  await AsyncStorage.multiRemove([STATE_KEY, COMMAND_KEY]);
  await hideLockScreenTimer();
}
