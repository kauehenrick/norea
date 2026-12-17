import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import notifee, { EventType } from '@notifee/react-native';
import { useFonts } from 'expo-font';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, AppState, Linking, Platform, Vibration } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import ViewShot, { captureRef, type ViewShotRef } from 'react-native-view-shot';
import { NameModal } from './src/components/NameModal';
import {
  POMODORO_DURATION_KEYS,
  type PomodoroDraft,
  PomodoroSettingsModal,
} from './src/components/PomodoroSettingsModal';
import { SessionDetailModal } from './src/components/SessionDetailModal';
import { SummaryShareCard } from './src/components/SummaryShareCard';
import { TabBar } from './src/components/TabBar';
import { MAX_LONG_BREAK_INTERVAL, MAX_NAME_LENGTH, MAX_TASK_LENGTH } from './src/constants';
import { useProgress } from './src/hooks/useProgress';
import { useScreenTransition } from './src/hooks/useScreenTransition';
import { translations } from './src/i18n/translations';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { TimerScreen } from './src/screens/TimerScreen';
import { createBackup, pickBackup, saveBackupToDevice, shareBackup } from './src/services/backup';
import {
  clearLockScreenTimer,
  consumeLockScreenCommand,
  handleLockScreenAction,
  isLockAction,
  lockActions,
  saveLockScreenTimer,
  showLockScreenTimer,
} from './src/services/lockScreenTimer';
import {
  deleteAllSessions,
  deletePeriod,
  deleteSession,
  initDatabase,
  insertSession,
  replaceAllSessions,
} from './src/storage/database';
import {
  clearActiveTimer,
  clearAllPreferences,
  clearLegacySessions,
  loadActiveTimer,
  loadLegacySessions,
  loadSettings,
  persistSettings,
  saveActiveTimer,
} from './src/storage/preferences';
import { createStyles } from './src/theme/styles';
import { darkColors, lightColors } from './src/theme/tokens';
import type { Language, Session, Settings, Tab, TimerMode, TimerStatus } from './src/types';
import { formatDuration, periodLabel } from './src/utils/date';
import { parsePomodoroMinutes } from './src/utils/duration';
import { getDeviceLanguage } from './src/utils/language';
import { isTimerMode, nextBreakMode, TIMER_MODES } from './src/utils/pomodoro';
import { BackupError, createSessionId, sanitizeSettings } from './src/utils/sanitize';

const DEFAULT_SETTINGS = sanitizeSettings({});

const toDraft = (settings: Settings): PomodoroDraft => ({
  focusMinutes: String(settings.focusMinutes),
  shortBreakMinutes: String(settings.shortBreakMinutes),
  longBreakMinutes: String(settings.longBreakMinutes),
  longBreakInterval: String(settings.longBreakInterval),
});

export default function App() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [tab, setTab] = useState<Tab>('timer');
  const [task, setTask] = useState('');
  const [remaining, setRemaining] = useState(DEFAULT_SETTINGS.focusMinutes * 60);
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [timerMode, setTimerMode] = useState<TimerMode>(TIMER_MODES.focus);
  const [completedFocusCount, setCompletedFocusCount] = useState(0);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [pomodoroSettingsOpen, setPomodoroSettingsOpen] = useState(false);
  const [pomodoroDraft, setPomodoroDraft] = useState(() => toDraft(DEFAULT_SETTINGS));
  const [nameDraft, setNameDraft] = useState('');
  const [isNameEditorOpen, setIsNameEditorOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const isTransitioningTimer = useRef(false);
  const remainingRef = useRef(remaining);
  // When the running phase reached zero; the next phase is timed from it, not from when JS resumed.
  const endedAtRef = useRef<number | null>(null);
  const summaryCardRef = useRef<ViewShotRef>(null);

  const progress = useProgress();
  const { reloadProgress, resetProgress } = progress;
  const screen = useScreenTransition(tab);
  const {
    focusMinutes,
    isDark,
    language,
    longBreakInterval,
    longBreakMinutes,
    shortBreakMinutes,
    userName,
    vibrateOnFinish,
  } = settings;
  const colors = isDark ? darkColors : lightColors;
  const t = translations[language];
  const styles = useMemo(() => createStyles(colors), [colors]);
  const focusSeconds = focusMinutes * 60;
  const studiedSeconds =
    timerMode === TIMER_MODES.focus ? Math.max(0, focusSeconds - remaining) : 0;
  const summaryDuration = useMemo(
    () => formatDuration(progress.periodSeconds),
    [progress.periodSeconds],
  );
  const summaryPeriod = useMemo(
    () => periodLabel(progress.selectedDate, progress.periodMode, t.locale),
    [progress.periodMode, progress.selectedDate, t.locale],
  );

  const saveSettings = useCallback(
    async (changes: Partial<Settings>) => {
      const next = sanitizeSettings({ ...settings, ...changes });
      setSettings(next);
      await persistSettings(next);
    },
    [settings],
  );

  const resetTimer = useCallback((seconds: number) => {
    setTimerMode(TIMER_MODES.focus);
    setRemaining(seconds);
    setTask('');
    setStatus('idle');
  }, []);

  const recordSession = useCallback(
    async (taskName: string, duration: number, breakMode?: TimerMode, completedAt = Date.now()) => {
      await insertSession({
        id: createSessionId(),
        task: taskName.trim() || t.defaultTask,
        duration,
        completedAt: new Date(completedAt).toISOString(),
        shortBreaks: breakMode === TIMER_MODES.shortBreak ? 1 : 0,
        longBreaks: breakMode === TIMER_MODES.longBreak ? 1 : 0,
      });
      await reloadProgress();
    },
    [reloadProgress, t.defaultTask],
  );

  useEffect(() => {
    const startFromShortcut = ({ url }: { url: string }) => {
      if (url === 'norea://focus') {
        setTab('timer');
        setStatus((current) => (current === 'idle' ? 'running' : current));
      }
    };
    Linking.getInitialURL().then((url) => url && startFromShortcut({ url }));
    const subscription = Linking.addEventListener('url', startFromShortcut);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const load = async () => {
      const [legacy, savedSettings, activeTimer] = await Promise.all([
        loadLegacySessions(),
        loadSettings(),
        loadActiveTimer(),
      ]);
      const wasEmpty = await initDatabase(legacy.sessions);
      if (wasEmpty && legacy.hasLegacy) await clearLegacySessions();
      setSettings(savedSettings);
      if (activeTimer) {
        setSettings({ ...savedSettings, focusMinutes: activeTimer.focusMinutes });
        setTask(activeTimer.task);
        setTimerMode(activeTimer.timerMode);
        setCompletedFocusCount(activeTimer.completedFocusCount);
        setRemaining(activeTimer.remaining);
        setStatus(activeTimer.status);
        endedAtRef.current = activeTimer.endedAt ?? null;
      } else setRemaining(savedSettings.focusMinutes * 60);
    };
    load()
      .catch(() => Alert.alert(translations.pt.loadError))
      .finally(() => setIsReady(true));
  }, []);

  useEffect(() => {
    if (!isReady) return;
    reloadProgress().catch(() => Alert.alert(translations.pt.loadError));
  }, [isReady, reloadProgress]);

  // Declared before the ticking effect so it already sees the remaining time of a phase just started.
  useEffect(() => {
    remainingRef.current = remaining;
  }, [remaining]);

  // Counts against the wall clock: Android suspends JS timers with the screen off or in background.
  useEffect(() => {
    if (status !== 'running') return undefined;
    const endsAt = Date.now() + remainingRef.current * 1000;
    const tick = () => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0) {
        endedAtRef.current = endsAt;
        setStatus('paused');
      }
    };
    const timer = setInterval(tick, 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [status]);

  // Persist only on timer transitions, never per tick; the remaining time is recovered from savedAt.
  useEffect(() => {
    if (!isReady) return;
    if (status === 'idle') {
      clearActiveTimer().catch(() => {});
      clearLockScreenTimer().catch(() => {});
      return;
    }
    const snapshot = {
      status,
      remaining: remainingRef.current,
      task: task.slice(0, MAX_TASK_LENGTH),
      focusMinutes,
      timerMode,
      completedFocusCount,
    };
    const breakMode = nextBreakMode(completedFocusCount + 1, longBreakInterval);
    const breakSeconds =
      (breakMode === TIMER_MODES.longBreak ? longBreakMinutes : shortBreakMinutes) * 60;
    const breakDone = {
      title: t.breakDoneTitle,
      body: t.breakDoneBody,
      afterEnd: 0,
      vibrate: vibrateOnFinish,
    };
    const alerts =
      timerMode === TIMER_MODES.focus
        ? [
            { ...breakDone, title: t.focusDoneTitle, body: t.focusDoneBody },
            { ...breakDone, afterEnd: breakSeconds },
          ]
        : [breakDone];
    saveActiveTimer(snapshot).catch(() => {});
    saveLockScreenTimer({ ...snapshot, alerts }).catch(() => {});
    // The Android chronometer updates natively; re-displaying its notification every second is unnecessary.
    showLockScreenTimer({ ...snapshot, alerts }).catch(() => {});
  }, [
    completedFocusCount,
    focusMinutes,
    isReady,
    longBreakInterval,
    longBreakMinutes,
    shortBreakMinutes,
    status,
    t,
    task,
    timerMode,
    vibrateOnFinish,
  ]);

  useEffect(() => {
    if (!isReady || status !== 'paused' || remaining !== 0 || isTransitioningTimer.current) return;

    isTransitioningTimer.current = true;
    const advanceCycle = async () => {
      if (timerMode !== TIMER_MODES.focus) {
        resetTimer(focusSeconds);
        isTransitioningTimer.current = false;
        return;
      }

      const nextCount = completedFocusCount + 1;
      const breakMode = nextBreakMode(nextCount, longBreakInterval);
      const endedAt = Math.min(endedAtRef.current ?? Date.now(), Date.now());
      const breakSeconds =
        (breakMode === TIMER_MODES.longBreak ? longBreakMinutes : shortBreakMinutes) * 60;
      // The break started when the focus ended, even if the app only noticed it later.
      const breakRemaining = breakSeconds - Math.floor((Date.now() - endedAt) / 1000);
      try {
        await recordSession(task, focusSeconds, breakMode, endedAt);
        if (vibrateOnFinish) Vibration.vibrate(180);
        setCompletedFocusCount(nextCount);
        if (breakRemaining <= 0) {
          resetTimer(focusSeconds);
          return;
        }
        setTimerMode(breakMode);
        setRemaining(breakRemaining);
        setStatus('running');
      } catch {
        Alert.alert(t.finishErrorTitle, t.finishErrorText);
        setRemaining(focusSeconds);
        setStatus('idle');
      } finally {
        isTransitioningTimer.current = false;
      }
    };

    advanceCycle();
  }, [
    completedFocusCount,
    focusSeconds,
    isReady,
    longBreakInterval,
    longBreakMinutes,
    recordSession,
    remaining,
    resetTimer,
    shortBreakMinutes,
    status,
    t,
    task,
    timerMode,
    vibrateOnFinish,
  ]);

  const toggleTimer = useCallback(
    () => setStatus((current) => (current === 'running' ? 'paused' : 'running')),
    [],
  );

  const finish = useCallback(async () => {
    if (isTransitioningTimer.current) return;
    isTransitioningTimer.current = true;
    try {
      if (timerMode !== TIMER_MODES.focus) {
        resetTimer(focusSeconds);
        await clearActiveTimer();
        await clearLockScreenTimer();
        return;
      }
      if (!studiedSeconds) {
        setRemaining(focusSeconds);
        setStatus('idle');
        return;
      }
      setStatus('paused');
      await recordSession(task, studiedSeconds);
      await clearActiveTimer();
      if (tab !== 'progress') {
        await screen.fadeOut();
        setTab('progress');
      }
      setTask('');
      setRemaining(focusSeconds);
      setStatus('idle');
    } catch {
      Alert.alert(t.finishErrorTitle, t.finishErrorText);
      if (remaining === 0) {
        setRemaining(1);
        setStatus('paused');
      } else setStatus(status);
    } finally {
      isTransitioningTimer.current = false;
    }
  }, [
    focusSeconds,
    recordSession,
    remaining,
    resetTimer,
    screen,
    status,
    studiedSeconds,
    t,
    tab,
    task,
    timerMode,
  ]);

  const removeSession = useCallback(
    (id: string) =>
      Alert.alert(t.deleteRecordTitle, t.deleteRecordText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.delete,
          style: 'destructive',
          onPress: async () => {
            await deleteSession(id);
            setSelectedSession(null);
            await reloadProgress();
          },
        },
      ]),
    [reloadProgress, t],
  );

  const { periodMode, selectedDate } = progress;
  const clearPeriod = useCallback(
    () =>
      Alert.alert(t.clearPeriodTitle, t.clearPeriodText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: periodMode === 'day' ? t.clearDay : t.clearMonth,
          style: 'destructive',
          onPress: async () => {
            await deletePeriod(selectedDate, periodMode);
            setSelectedSession(null);
            await reloadProgress();
          },
        },
      ]),
    [periodMode, reloadProgress, selectedDate, t],
  );

  const clearEverything = useCallback(
    () =>
      Alert.alert(t.deleteAllTitle, t.deleteAllText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.deleteAll,
          style: 'destructive',
          onPress: async () => {
            await deleteAllSessions();
            await Promise.all([clearAllPreferences(), clearLockScreenTimer()]);
            resetProgress();
            setSelectedSession(null);
            setSettings({ ...DEFAULT_SETTINGS, language: getDeviceLanguage() });
            setLanguageMenuOpen(false);
            setNameDraft('');
            setIsNameEditorOpen(false);
            setPomodoroSettingsOpen(false);
            setCompletedFocusCount(0);
            resetTimer(DEFAULT_SETTINGS.focusMinutes * 60);
          },
        },
      ]),
    [resetProgress, resetTimer, t],
  );

  const toggleLanguageMenu = useCallback(() => setLanguageMenuOpen((open) => !open), []);
  const changeLanguage = useCallback(
    (nextLanguage: Language) => {
      saveSettings({ language: nextLanguage });
      setLanguageMenuOpen(false);
    },
    [saveSettings],
  );
  const changeDarkMode = useCallback(
    (value: boolean) => saveSettings({ isDark: value }),
    [saveSettings],
  );
  const changeVibrate = useCallback(
    (value: boolean) => saveSettings({ vibrateOnFinish: value }),
    [saveSettings],
  );

  const openNameEditor = useCallback(() => {
    setNameDraft(userName);
    setIsNameEditorOpen(true);
  }, [userName]);
  const saveName = useCallback(async () => {
    const nextName = nameDraft.trim().slice(0, MAX_NAME_LENGTH);
    if (!nextName) return;

    await saveSettings({ userName: nextName });
    setIsNameEditorOpen(false);
  }, [nameDraft, saveSettings]);

  const openPomodoroSettings = useCallback(() => {
    setPomodoroDraft(toDraft(settings));
    setPomodoroSettingsOpen(true);
  }, [settings]);
  const updatePomodoroDraft = useCallback((key: keyof PomodoroDraft, value: string) => {
    const numericValue = value.replace(/\D/g, '');
    setPomodoroDraft((draft) => ({ ...draft, [key]: numericValue }));
  }, []);
  const savePomodoroSettings = useCallback(async () => {
    const parsed = POMODORO_DURATION_KEYS.map((key) => [
      key,
      parsePomodoroMinutes(pomodoroDraft[key]),
    ]);
    const next = Object.fromEntries(parsed) as Record<keyof PomodoroDraft, number | null>;
    if (
      Object.values(next).some((value) => value === null) ||
      (next.longBreakInterval ?? 0) > MAX_LONG_BREAK_INTERVAL
    ) {
      Alert.alert(t.settings, t.invalidDuration);
      return;
    }

    const valid = next as Record<keyof PomodoroDraft, number>;
    await saveSettings(valid);
    if (status === 'idle') setRemaining(valid.focusMinutes * 60);
    setPomodoroSettingsOpen(false);
  }, [pomodoroDraft, saveSettings, status, t]);

  const shareSummary = useCallback(async () => {
    const message = `${t.summary}\n${summaryDuration} · ${summaryPeriod}\nNorea`;
    try {
      if (!summaryCardRef.current) throw new Error('summary-card-unavailable');
      const uri = await captureRef(summaryCardRef, {
        format: 'png',
        height: 1080,
        quality: 1,
        result: 'tmpfile',
        width: 1080,
      });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: message });
    } catch {
      Alert.alert(t.summary, message);
    }
  }, [summaryDuration, summaryPeriod, t]);

  const showBackupError = useCallback(
    (error: unknown) =>
      Alert.alert(
        t.backupTitle,
        error instanceof BackupError && error.reason === 'too-large'
          ? t.backupTooLarge
          : t.backupError,
      ),
    [t],
  );
  const buildBackup = useCallback(() => createBackup(settings), [settings]);
  const shareBackupFile = useCallback(async () => {
    try {
      await shareBackup(await buildBackup(), t.backupExport);
    } catch (error) {
      showBackupError(error);
    }
  }, [buildBackup, showBackupError, t.backupExport]);
  const saveBackupLocally = useCallback(async () => {
    try {
      if (await saveBackupToDevice(buildBackup)) Alert.alert(t.backupTitle, t.backupSaved);
    } catch (error) {
      showBackupError(error);
    }
  }, [buildBackup, showBackupError, t.backupSaved, t.backupTitle]);
  const exportBackup = useCallback(
    () =>
      Alert.alert(t.backupTitle, t.backupExportPrompt, [
        { text: t.cancel, style: 'cancel' },
        ...(Platform.OS === 'android'
          ? [{ text: t.backupSaveLocal, onPress: saveBackupLocally }]
          : []),
        { text: t.backupShare, onPress: shareBackupFile },
      ]),
    [saveBackupLocally, shareBackupFile, t],
  );
  const importBackup = useCallback(async () => {
    try {
      const backup = await pickBackup();
      if (!backup) return;
      Alert.alert(t.backupImportTitle, t.backupImportText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.backupRestore,
          onPress: async () => {
            await replaceAllSessions(backup.sessions);
            await reloadProgress();
            await persistSettings(backup.settings);
            await clearActiveTimer();
            setSettings(backup.settings);
            setCompletedFocusCount(0);
            resetTimer(backup.settings.focusMinutes * 60);
          },
        },
      ]);
    } catch (error) {
      Alert.alert(
        t.backupTitle,
        error instanceof BackupError && error.reason === 'too-large'
          ? t.backupTooLarge
          : t.backupInvalid,
      );
    }
  }, [reloadProgress, resetTimer, t]);

  const applyLockScreenCommand = useCallback(async () => {
    const command = await consumeLockScreenCommand();
    if (!command || !isLockAction(command.type)) return;
    const commandFocusMinutes = Number.isInteger(command.focusMinutes)
      ? (command.focusMinutes as number)
      : focusMinutes;
    const commandTimerMode = isTimerMode(command.timerMode) ? command.timerMode : TIMER_MODES.focus;
    const commandCompletedFocusCount =
      Number.isInteger(command.completedFocusCount) && (command.completedFocusCount as number) >= 0
        ? (command.completedFocusCount as number)
        : 0;
    // "Play" kept running after the tap; the app may only read the command much later.
    const elapsedSincePlay =
      command.type === lockActions.play && Number.isFinite(command.savedAt)
        ? Math.max(0, Math.floor((Date.now() - (command.savedAt as number)) / 1000))
        : 0;
    const commandRemaining = Math.max(
      0,
      (Number.isInteger(command.remaining)
        ? (command.remaining as number)
        : commandFocusMinutes * 60) - elapsedSincePlay,
    );
    const commandTask = typeof command.task === 'string' ? command.task : '';
    setSettings((current) => ({ ...current, focusMinutes: commandFocusMinutes }));
    setCompletedFocusCount(commandCompletedFocusCount);

    if (command.type === lockActions.pause || command.type === lockActions.play) {
      setTimerMode(commandTimerMode);
      setRemaining(commandRemaining);
      setTask(commandTask.slice(0, MAX_TASK_LENGTH));
      setStatus(command.type === lockActions.pause ? 'paused' : 'running');
      return;
    }

    const duration =
      commandTimerMode === TIMER_MODES.focus
        ? Math.max(0, commandFocusMinutes * 60 - commandRemaining)
        : 0;
    if (duration) await recordSession(commandTask, duration);
    resetTimer(commandFocusMinutes * 60);
    setTab('progress');
    await clearActiveTimer();
    await clearLockScreenTimer();
  }, [focusMinutes, recordSession, resetTimer]);

  useEffect(() => {
    if (!isReady) return undefined;
    applyLockScreenCommand();
    const unsubscribe = notifee.onForegroundEvent(async ({ type, detail }) => {
      const actionId = detail.pressAction?.id;
      if (type === EventType.ACTION_PRESS && isLockAction(actionId)) {
        await handleLockScreenAction(actionId);
        await applyLockScreenCommand();
      }
    });
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') applyLockScreenCommand();
    });
    return () => {
      unsubscribe();
      appStateSubscription.remove();
    };
  }, [applyLockScreenCommand, isReady]);

  if (!isReady) return null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'left']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Animated.View {...screen.layerProps} style={[styles.container, screen.style]}>
        {tab === 'timer' && (
          <TimerScreen
            colors={colors}
            finish={finish}
            onTaskChange={setTask}
            onToggle={toggleTimer}
            remaining={remaining}
            status={status}
            styles={styles}
            t={t}
            task={task}
            timerMode={timerMode}
          />
        )}
        {tab === 'progress' && (
          <ProgressScreen
            hasMoreSessions={progress.hasMoreSessions}
            isNextDisabled={progress.isNextDisabled}
            onClear={clearPeriod}
            onLoadMore={progress.loadMoreSessions}
            onOpenSession={setSelectedSession}
            onRemove={removeSession}
            onSetPeriodMode={progress.setPeriodMode}
            onShareSummary={shareSummary}
            onShiftPeriod={progress.shiftPeriod}
            periodMode={periodMode}
            periodSessionCount={progress.periodSessionCount}
            periodSeconds={progress.periodSeconds}
            selectedDate={selectedDate}
            sessions={progress.sessions}
            streak={progress.streak}
            styles={styles}
            t={t}
          />
        )}
        {tab === 'profile' && (
          <ProfileScreen
            clearEverything={clearEverything}
            colors={colors}
            exportBackup={exportBackup}
            focusMinutes={focusMinutes}
            importBackup={importBackup}
            isDark={isDark}
            language={language}
            languageMenuOpen={languageMenuOpen}
            longBreakMinutes={longBreakMinutes}
            onChangeDark={changeDarkMode}
            onChangeLanguage={changeLanguage}
            onChangeVibrate={changeVibrate}
            onOpenNameEditor={openNameEditor}
            onOpenPomodoro={openPomodoroSettings}
            onToggleLanguageMenu={toggleLanguageMenu}
            shortBreakMinutes={shortBreakMinutes}
            styles={styles}
            t={t}
            totalSeconds={progress.totalSeconds}
            userName={userName}
            vibrateOnFinish={vibrateOnFinish}
          />
        )}
      </Animated.View>
      <ViewShot
        ref={summaryCardRef}
        options={{ format: 'png', quality: 1, result: 'tmpfile' }}
        style={styles.summaryCapture}
      >
        <SummaryShareCard
          duration={summaryDuration}
          period={summaryPeriod}
          styles={styles}
          t={t}
          userName={userName}
        />
      </ViewShot>
      <TabBar tab={tab} onChange={setTab} styles={styles} t={t} />
      <PomodoroSettingsModal
        draft={pomodoroDraft}
        onChange={updatePomodoroDraft}
        onClose={() => setPomodoroSettingsOpen(false)}
        onSave={savePomodoroSettings}
        styles={styles}
        t={t}
        visible={pomodoroSettingsOpen}
      />
      <SessionDetailModal
        longBreakMinutes={longBreakMinutes}
        onClose={() => setSelectedSession(null)}
        session={selectedSession}
        shortBreakMinutes={shortBreakMinutes}
        styles={styles}
        t={t}
      />
      <NameModal
        colors={colors}
        confirmLabel={t.save}
        onChange={setNameDraft}
        onClose={() => setIsNameEditorOpen(false)}
        onSave={saveName}
        placeholder={t.editName}
        prompt={t.editNamePrompt}
        styles={styles}
        title={t.editName}
        value={nameDraft}
        visible={isNameEditorOpen}
      />
      <NameModal
        colors={colors}
        confirmLabel={t.continue}
        onChange={setNameDraft}
        onSave={saveName}
        placeholder={t.namePlaceholder}
        prompt={t.editNamePrompt}
        styles={styles}
        title={t.welcome}
        value={nameDraft}
        visible={!userName}
      />
    </SafeAreaView>
  );
}
