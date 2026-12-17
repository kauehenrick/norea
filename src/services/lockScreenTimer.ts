import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AlarmType,
  AndroidImportance,
  AndroidNotificationSetting,
  TriggerType,
} from '@notifee/react-native';
import { AppState, Platform } from 'react-native';
import type { TimerSnapshot } from '../types';

const CHANNEL_ID = 'norea-focus';
const ALERT_CHANNEL_ID = 'norea-alert';
const QUIET_ALERT_CHANNEL_ID = 'norea-alert-quiet';
const NOTIFICATION_ID = 'norea-active-focus';
const ALERT_IDS = ['norea-alert-0', 'norea-alert-1'];
const COMMAND_KEY = '@norea/lock-screen-command';
const STATE_KEY = '@norea/lock-screen-state';

export const lockActions = { pause: 'pause', play: 'play', finish: 'finish' } as const;
export type LockAction = (typeof lockActions)[keyof typeof lockActions];

type LockScreenStatus = TimerSnapshot['status'] | 'finished';
/** Fired by the system when a phase ends, even with the screen off or the app killed. */
export type TimerAlert = {
  title: string;
  body: string;
  /** Seconds after the current phase ends (0 = its end; the break length = the break's end). */
  afterEnd: number;
  vibrate: boolean;
};
type LockScreenState = Omit<TimerSnapshot, 'status'> & {
  status: LockScreenStatus;
  savedAt: number;
  alerts?: TimerAlert[];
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

const cancelAlerts = () => Promise.all(ALERT_IDS.map((id) => notifee.cancelNotification(id)));

async function scheduleAlerts(remaining: number, alerts: TimerAlert[]) {
  const settings = await notifee.getNotificationSettings();
  // Exact alarms keep their time in Doze; without the permission the system may delay the alert.
  const type =
    settings.android.alarm === AndroidNotificationSetting.ENABLED
      ? AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE
      : AlarmType.SET_AND_ALLOW_WHILE_IDLE;
  await Promise.all(
    alerts.slice(0, ALERT_IDS.length).map(async (alert, index) => {
      const channelId = await notifee.createChannel(
        alert.vibrate
          ? {
              id: ALERT_CHANNEL_ID,
              name: 'Fim da sessão',
              importance: AndroidImportance.HIGH,
              vibration: true,
            }
          : {
              id: QUIET_ALERT_CHANNEL_ID,
              name: 'Fim da sessão (sem vibração)',
              importance: AndroidImportance.HIGH,
              vibration: false,
            },
      );
      return notifee.createTriggerNotification(
        {
          id: ALERT_IDS[index],
          title: alert.title,
          body: alert.body,
          android: {
            channelId,
            smallIcon: 'ic_launcher',
            color: '#4F46E5',
            visibility: 1,
            pressAction: { id: 'default' },
          },
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: Date.now() + (remaining + alert.afterEnd) * 1000,
          alarmManager: { type },
        },
      );
    }),
  );
}

export async function showLockScreenTimer({
  remaining,
  status,
  task,
  timerMode = 'focus',
  alerts = [],
}: Pick<LockScreenState, 'remaining' | 'status' | 'task'> &
  Partial<Pick<LockScreenState, 'timerMode' | 'alerts'>>) {
  if (Platform.OS !== 'android') return;
  // requestPermission needs a foreground Activity: from the lock screen it never resolves.
  const permission =
    AppState.currentState === 'active'
      ? await notifee.requestPermission()
      : await notifee.getNotificationSettings();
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
      // A countdown chronometer goes negative after zero; the end alert replaces it instead.
      timeoutAfter: isRunning ? remaining * 1000 : undefined,
      actions: [
        {
          title: isRunning ? 'Pausar' : 'Continuar',
          pressAction: { id: isRunning ? lockActions.pause : lockActions.play },
        },
        { title: 'Finalizar', pressAction: { id: lockActions.finish, launchActivity: 'default' } },
      ],
    },
  });
  await cancelAlerts();
  if (isRunning && remaining > 0) await scheduleAlerts(remaining, alerts);
}

export async function hideLockScreenTimer() {
  if (Platform.OS !== 'android') return;
  await Promise.all([notifee.cancelNotification(NOTIFICATION_ID), cancelAlerts()]);
}

export async function saveLockScreenTimer({
  remaining,
  status,
  task,
  focusMinutes,
  timerMode = 'focus',
  completedFocusCount = 0,
  alerts = [],
}: TimerSnapshot & { alerts?: TimerAlert[] }) {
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
      alerts,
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
