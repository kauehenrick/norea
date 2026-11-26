import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts } from 'expo-font';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as SQLite from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import notifee, { EventType } from '@notifee/react-native';
import {
  Alert,
  Animated,
  AppState,
  Easing,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { darkColors, lightColors, radius, spacing } from './src/theme/tokens';
import { languageOptions, translations } from './src/i18n/translations';
import {
  clearLockScreenTimer,
  consumeLockScreenCommand,
  handleLockScreenAction,
  lockActions,
  saveLockScreenTimer,
  showLockScreenTimer,
} from './src/services/lockScreenTimer';
import {
  dayKey,
  formatDuration,
  formatTime,
  monthKey,
  periodLabel,
  sessionLabel,
} from './src/utils/date';

const STORAGE_KEY = '@foco-progressivo/sessions';
const LEGACY_SETTINGS_KEY = '@foco-progressivo/settings';
const SETTINGS_KEY = 'norea.settings';
const TIMER_KEY = 'norea.active_timer';
const DEFAULT_FOCUS_MINUTES = 25;
const MAX_BACKUP_CHARS = 2 * 1024 * 1024;
const MAX_TASK_LENGTH = 120;

let databasePromise;
const getDatabase = () => {
  if (!databasePromise) databasePromise = SQLite.openDatabaseAsync('norea.db');
  return databasePromise;
};
const sanitizeSession = (item) => {
  const duration = Number(item?.duration);
  const completedAt = new Date(item?.completedAt);
  if (
    !item ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 86400 ||
    Number.isNaN(completedAt.getTime())
  )
    return null;
  const task = typeof item.task === 'string' ? item.task.trim().slice(0, MAX_TASK_LENGTH) : '';
  return {
    id:
      typeof item.id === 'string' && item.id.length <= 80
        ? item.id
        : `${completedAt.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    task: task || 'Estudo',
    duration,
    completedAt: completedAt.toISOString(),
  };
};
const sanitizeSessions = (value) =>
  Array.isArray(value)
    ? value
        .map(sanitizeSession)
        .filter(Boolean)
        .filter(
          (item, index, list) => list.findIndex((candidate) => candidate.id === item.id) === index,
        )
    : [];
const isValidBackupSession = (item) =>
  typeof item?.id === 'string' &&
  item.id.length > 0 &&
  item.id.length <= 80 &&
  typeof item.task === 'string' &&
  item.task.length <= MAX_TASK_LENGTH &&
  Number.isInteger(item.duration) &&
  item.duration >= 1 &&
  item.duration <= 86400 &&
  !Number.isNaN(new Date(item.completedAt).getTime());
const sanitizeSettings = (value) => ({
  isDark: Boolean(value?.isDark),
  language: translations[value?.language] ? value.language : 'pt',
  focusMinutes:
    Number.isInteger(value?.focusMinutes) && value.focusMinutes >= 1 && value.focusMinutes <= 180
      ? value.focusMinutes
      : DEFAULT_FOCUS_MINUTES,
  shortBreakMinutes:
    Number.isInteger(value?.shortBreakMinutes) &&
    value.shortBreakMinutes >= 1 &&
    value.shortBreakMinutes <= 180
      ? value.shortBreakMinutes
      : 5,
  longBreakMinutes:
    Number.isInteger(value?.longBreakMinutes) &&
    value.longBreakMinutes >= 1 &&
    value.longBreakMinutes <= 180
      ? value.longBreakMinutes
      : 15,
  userName: typeof value?.userName === 'string' ? value.userName.trim().slice(0, 48) : '',
});
const parseJson = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

function Button({ label, onPress, kind = 'primary', disabled, styles }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[`button_${kind}`],
        pressed && !disabled && styles.pressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text style={[styles.buttonText, styles[`buttonText_${kind}`]]}>{label}</Text>
    </Pressable>
  );
}

const TimerScreen = memo(function TimerScreen({
  colors,
  finish,
  onTaskChange,
  onToggle,
  remaining,
  status,
  styles,
  t,
  task,
}) {
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.homeBrand}>
        norea
      </Text>
      <Text style={styles.title}>{t.studyPrompt}</Text>
      <View style={styles.timerCard}>
        <Text style={[styles.timer, styles.timerWithoutBadge]}>{formatTime(remaining)}</Text>
        <Text style={styles.timerHint}>
          {status === 'running' ? t.running : status === 'paused' ? t.paused : t.ready}
        </Text>
      </View>
      {status === 'idle' && (
        <>
          <Text style={styles.inputLabel}>{t.taskLabel}</Text>
          <TextInput
            value={task}
            onChangeText={onTaskChange}
            maxLength={MAX_TASK_LENGTH}
            placeholder={t.taskPlaceholder}
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            accessibilityLabel={t.taskAccessibility}
          />
        </>
      )}
      <View style={styles.actions}>
        {status === 'running' ? (
          <Button label={t.pause} kind="secondary" onPress={onToggle} styles={styles} />
        ) : (
          <Button
            label={status === 'paused' ? t.continue : t.start}
            onPress={onToggle}
            styles={styles}
          />
        )}
        {status !== 'idle' && (
          <Button label={t.finish} kind="danger" onPress={finish} styles={styles} />
        )}
      </View>
    </View>
  );
});

const SessionRow = memo(function SessionRow({ item, language, onRemove, styles, t }) {
  const displayTask = ['Estudo — ', 'Study — ', 'Estudio — '].some((prefix) =>
    item.task.startsWith(prefix),
  )
    ? t.defaultTask
    : item.task;
  return (
    <View style={[styles.session, styles.sessionSpaced]}>
      <View style={styles.sessionIcon}>
        <Text>✓</Text>
      </View>
      <View style={[styles.sessionCopy, styles.sessionCopySpaced]}>
        <Text numberOfLines={1} style={styles.sessionTask}>
          {displayTask}
        </Text>
        <Text style={styles.sessionDate}>{sessionLabel(new Date(item.completedAt), t.locale)}</Text>
      </View>
      <Text style={[styles.sessionDuration, styles.sessionDurationSpaced]}>
        {formatDuration(item.duration, language)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.delete}
        onPress={() => onRemove(item.id)}
        style={styles.deleteButton}
      >
        <Text style={styles.deleteButtonText}>×</Text>
      </Pressable>
    </View>
  );
});

const ProgressScreen = memo(function ProgressScreen({
  filteredSessions,
  isNextDisabled,
  language,
  onClear,
  onRemove,
  onSetPeriodMode,
  onShiftPeriod,
  periodMode,
  periodSeconds,
  selectedDate,
  styles,
  t,
}) {
  const renderSession = useCallback(
    ({ item }) => (
      <SessionRow item={item} language={language} onRemove={onRemove} styles={styles} t={t} />
    ),
    [language, onRemove, styles, t],
  );
  const emptyComponent = useMemo(
    () => (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>{t.emptyTitle}</Text>
        <Text style={styles.emptyText}>{t.emptyText}</Text>
      </View>
    ),
    [styles, t],
  );
  return (
    <View style={styles.progressScreen}>
      <Text style={styles.eyebrow}>{t.progressEyebrow}</Text>
      <Text style={styles.title}>{t.progress}</Text>
      <Text style={styles.subtitle}>{t.progressSubtitle}</Text>
      <View style={styles.segmented}>
        <Pressable
          onPress={() => onSetPeriodMode('day')}
          style={[styles.segment, periodMode === 'day' && styles.segmentSelected]}
        >
          <Text style={[styles.segmentText, periodMode === 'day' && styles.segmentTextSelected]}>
            {t.day}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onSetPeriodMode('month')}
          style={[styles.segment, periodMode === 'month' && styles.segmentSelected]}
        >
          <Text style={[styles.segmentText, periodMode === 'month' && styles.segmentTextSelected]}>
            {t.month}
          </Text>
        </Pressable>
      </View>
      <View style={styles.periodPicker}>
        <Pressable
          accessibilityLabel={t.previous}
          onPress={() => onShiftPeriod(-1)}
          style={styles.periodArrow}
        >
          <Text style={styles.periodArrowText}>‹</Text>
        </Pressable>
        <Text style={styles.periodLabel}>{periodLabel(selectedDate, periodMode, t.locale)}</Text>
        <Pressable
          accessibilityLabel={t.next}
          accessibilityState={{ disabled: isNextDisabled }}
          disabled={isNextDisabled}
          onPress={() => onShiftPeriod(1)}
          style={[styles.periodArrow, isNextDisabled && styles.periodArrowDisabled]}
        >
          <Text style={[styles.periodArrowText, isNextDisabled && styles.periodArrowTextDisabled]}>
            ›
          </Text>
        </Pressable>
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{formatDuration(periodSeconds, language)}</Text>
          <Text style={styles.statLabel}>{periodMode === 'day' ? t.thisDay : t.thisMonth}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{filteredSessions.length}</Text>
          <Text style={styles.statLabel}>{t.sessions}</Text>
        </View>
      </View>
      <View style={styles.historyHeader}>
        <Text style={styles.sectionTitle}>{t.history}</Text>
        {filteredSessions.length > 0 && (
          <Pressable onPress={onClear}>
            <Text style={styles.clearPeriod}>
              {periodMode === 'day' ? t.clearDay : t.clearMonth}
            </Text>
          </Pressable>
        )}
      </View>
      <FlatList
        data={filteredSessions}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        contentContainerStyle={filteredSessions.length ? styles.list : styles.emptyList}
        ListEmptyComponent={emptyComponent}
        renderItem={renderSession}
      />
    </View>
  );
});

const ProfileScreen = memo(function ProfileScreen({
  backupText,
  clearEverything,
  colors,
  exportBackup,
  focusMinutes,
  importBackup,
  isDark,
  language,
  languageMenuOpen,
  longBreakMinutes,
  onChangeDark,
  onChangeLanguage,
  onOpenPomodoro,
  onToggleLanguageMenu,
  shortBreakMinutes,
  styles,
  t,
  totalSeconds,
  userName,
}) {
  const selectedLanguage = languageOptions.find((option) => option.code === language);
  return (
    <ScrollView contentContainerStyle={styles.profileScreen} showsVerticalScrollIndicator={false}>
      <Text style={styles.eyebrow}>{t.profileEyebrow}</Text>
      <Text style={styles.title}>{t.profile}</Text>
      <Text style={styles.subtitle}>{t.profileSubtitle}</Text>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{userName ? userName[0].toUpperCase() : '◉'}</Text>
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileName}>{userName || t.profileTitle}</Text>
          <Text style={styles.profileEmail}>{t.profileText}</Text>
        </View>
      </View>
      <View style={styles.profileListGroup}>
        <View style={styles.settingRowList}>
          <View>
            <Text style={styles.settingTitle}>{t.darkMode}</Text>
            <Text style={styles.settingDescription}>{t.darkModeText}</Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={onChangeDark}
            trackColor={{ false: colors.disabled, true: colors.primary }}
            thumbColor={colors.surface}
            accessibilityLabel={t.darkModeAccessibility}
          />
        </View>
        <View style={styles.languageRow}>
          <Text style={[styles.settingTitle, styles.languageRowTitle]}>{t.language}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.language}
            onPress={onToggleLanguageMenu}
            style={styles.languageTriggerCompact}
          >
            <Text style={styles.languageFlagCompact}>{selectedLanguage?.flag}</Text>
            <View
              style={[
                styles.languageChevronIcon,
                languageMenuOpen && styles.languageChevronIconOpen,
              ]}
            />
          </Pressable>
          {languageMenuOpen && (
            <View style={[styles.languageMenu, styles.languageMenuCompact]}>
              {languageOptions.map((option) => (
                <Pressable
                  key={option.code}
                  accessibilityRole="menuitem"
                  onPress={() => onChangeLanguage(option.code)}
                  style={[
                    styles.languageMenuItem,
                    language === option.code && styles.languageMenuItemSelected,
                  ]}
                >
                  <Text style={styles.languageFlag}>{option.flag}</Text>
                  <Text
                    style={[
                      styles.languageMenuText,
                      language === option.code && styles.languageMenuTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        <Pressable onPress={onOpenPomodoro} style={styles.compactSettingList}>
          <Text style={styles.settingTitle}>{t.settings}</Text>
          <Text style={styles.compactSettingValueSpaced}>
            {focusMinutes} · {shortBreakMinutes} · {longBreakMinutes}
          </Text>
          <Text style={styles.compactChevron}>›</Text>
        </Pressable>
      </View>
      <View style={[styles.profileListGroup, styles.backupGroup]}>
        <View style={styles.listHeading}>
          <Text style={styles.settingTitle}>{backupText.title}</Text>
        </View>
        <View style={styles.backupActionsEnhanced}>
          <Pressable onPress={exportBackup} style={styles.backupButton}>
            <Text style={styles.backupButtonText}>{backupText.export}</Text>
          </Pressable>
          <Pressable onPress={importBackup} style={styles.backupButton}>
            <Text style={styles.backupButtonText}>{backupText.restore}</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>{t.allFocus}</Text>
        <Text style={styles.totalValue}>{formatDuration(totalSeconds, language)}</Text>
        <Text style={styles.totalDescription}>{t.accumulated}</Text>
      </View>
      <Pressable onPress={clearEverything} style={styles.deleteAllButton}>
        <Text style={styles.deleteAllText}>{t.deleteAll}</Text>
      </Pressable>
    </ScrollView>
  );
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
  const [tab, setTab] = useState('timer');
  const [task, setTask] = useState('');
  const [remaining, setRemaining] = useState(DEFAULT_FOCUS_MINUTES * 60);
  const [status, setStatus] = useState('idle');
  const [sessions, setSessions] = useState([]);
  const [isDark, setIsDark] = useState(false);
  const [language, setLanguage] = useState('pt');
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [pomodoroSettingsOpen, setPomodoroSettingsOpen] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState(DEFAULT_FOCUS_MINUTES);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(5);
  const [longBreakMinutes, setLongBreakMinutes] = useState(15);
  const [userName, setUserName] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [periodMode, setPeriodMode] = useState('day');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [screenOpacity] = useState(() => new Animated.Value(1));
  const [screenOffset] = useState(() => new Animated.Value(0));
  const colors = isDark ? darkColors : lightColors;
  const t = translations[language];
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    screenOpacity.setValue(0);
    screenOffset.setValue(8);
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(screenOffset, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenOffset, screenOpacity, tab]);

  useEffect(() => {
    const load = async () => {
      const [savedSessions, encryptedSettings, legacySettings, savedTimer] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY),
        SecureStore.getItemAsync(SETTINGS_KEY),
        AsyncStorage.getItem(LEGACY_SETTINGS_KEY),
        SecureStore.getItemAsync(TIMER_KEY),
      ]);
      const settings = sanitizeSettings(parseJson(encryptedSettings || legacySettings, {}));
      const database = await getDatabase();
      await database.execAsync(
        'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY NOT NULL, task TEXT NOT NULL, duration INTEGER NOT NULL, completed_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS completed_at_index ON sessions(completed_at);',
      );
      const count = await database.getFirstAsync('SELECT COUNT(*) AS total FROM sessions');
      if (!Number(count?.total) && savedSessions) {
        const legacySessions = sanitizeSessions(parseJson(savedSessions, []));
        await database.withTransactionAsync(async () => {
          for (const item of legacySessions)
            await database.runAsync(
              'INSERT OR REPLACE INTO sessions (id, task, duration, completed_at) VALUES (?, ?, ?, ?)',
              item.id,
              item.task,
              item.duration,
              item.completedAt,
            );
        });
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
      const rows = await database.getAllAsync(
        'SELECT id, task, duration, completed_at AS completedAt FROM sessions ORDER BY completed_at DESC',
      );
      setSessions(sanitizeSessions(rows));
      applySettings(settings);
      if (!encryptedSettings && legacySettings) {
        await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
        await AsyncStorage.removeItem(LEGACY_SETTINGS_KEY);
      }
      const activeTimer = parseJson(savedTimer, null);
      if (
        activeTimer &&
        typeof activeTimer.task === 'string' &&
        Number.isInteger(activeTimer.remaining) &&
        Number.isInteger(activeTimer.focusMinutes)
      ) {
        const elapsed =
          activeTimer.status === 'running'
            ? Math.max(0, Math.floor((Date.now() - activeTimer.savedAt) / 1000))
            : 0;
        const nextRemaining = Math.max(0, activeTimer.remaining - elapsed);
        setTask(activeTimer.task.slice(0, MAX_TASK_LENGTH));
        setFocusMinutes(activeTimer.focusMinutes);
        setRemaining(nextRemaining);
        setStatus(
          nextRemaining === 0 ? 'paused' : activeTimer.status === 'running' ? 'running' : 'paused',
        );
      } else setRemaining(settings.focusMinutes * 60);
    };
    load()
      .catch(() => Alert.alert(translations.pt.loadError))
      .finally(() => setIsReady(true));
  }, []);

  useEffect(() => {
    if (status !== 'running') return undefined;
    const timer = setInterval(
      () =>
        setRemaining((value) => {
          if (value <= 1) {
            clearInterval(timer);
            setStatus('paused');
            return 0;
          }
          return value - 1;
        }),
      1000,
    );
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (!isReady) return undefined;
    if (status === 'idle') {
      SecureStore.deleteItemAsync(TIMER_KEY).catch(() => {});
      return undefined;
    }
    if (status === 'running' && remaining % 15 !== 0) return undefined;
    const snapshot = {
      status,
      remaining,
      task: task.slice(0, MAX_TASK_LENGTH),
      focusMinutes,
      savedAt: Date.now(),
    };
    SecureStore.setItemAsync(TIMER_KEY, JSON.stringify(snapshot)).catch(() => {});
    saveLockScreenTimer(snapshot).catch(() => {});
    return undefined;
  }, [focusMinutes, isReady, remaining, status, task]);

  // The Android chronometer updates natively; re-displaying its notification every second is unnecessary.
  useEffect(() => {
    if (!isReady) return;
    if (status === 'idle') {
      clearLockScreenTimer().catch(() => {});
      return;
    }
    saveLockScreenTimer({ remaining, status, task, focusMinutes }).catch(() => {});
    showLockScreenTimer({ remaining, status, task }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- native chronometer makes per-second notification updates unnecessary.
  }, [focusMinutes, isReady, status, task]);

  const saveSettings = useCallback(
    async (changes = {}) => {
      const next = {
        isDark,
        language,
        focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
        userName,
        ...changes,
      };
      setIsDark(next.isDark);
      setLanguage(next.language);
      setFocusMinutes(next.focusMinutes);
      setShortBreakMinutes(next.shortBreakMinutes);
      setLongBreakMinutes(next.longBreakMinutes);
      setUserName(next.userName);
      await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(sanitizeSettings(next)));
    },
    [focusMinutes, isDark, language, longBreakMinutes, shortBreakMinutes, userName],
  );
  function applySettings(settings) {
    setIsDark(Boolean(settings.isDark));
    setLanguage(translations[settings.language] ? settings.language : 'pt');
    setFocusMinutes(
      Number.isInteger(settings.focusMinutes) ? settings.focusMinutes : DEFAULT_FOCUS_MINUTES,
    );
    setShortBreakMinutes(
      Number.isInteger(settings.shortBreakMinutes) ? settings.shortBreakMinutes : 5,
    );
    setLongBreakMinutes(
      Number.isInteger(settings.longBreakMinutes) ? settings.longBreakMinutes : 15,
    );
    setUserName(typeof settings.userName === 'string' ? settings.userName : '');
  }
  const focusSeconds = focusMinutes * 60;
  const studiedSeconds = Math.max(0, focusSeconds - remaining);
  const totalSeconds = useMemo(
    () => sessions.reduce((sum, item) => sum + item.duration, 0),
    [sessions],
  );
  const { filteredSessions, periodSeconds } = useMemo(
    () =>
      sessions.reduce(
        (summary, item) => {
          const itemDate = new Date(item.completedAt);
          const matches =
            periodMode === 'day'
              ? dayKey(itemDate) === dayKey(selectedDate)
              : monthKey(itemDate) === monthKey(selectedDate);
          if (matches) {
            summary.filteredSessions.push(item);
            summary.periodSeconds += item.duration;
          }
          return summary;
        },
        { filteredSessions: [], periodSeconds: 0 },
      ),
    [sessions, periodMode, selectedDate],
  );
  const isNextDisabled = useMemo(
    () =>
      periodMode === 'day'
        ? dayKey(selectedDate) >= dayKey(new Date())
        : monthKey(selectedDate) >= monthKey(new Date()),
    [periodMode, selectedDate],
  );
  const shiftPeriod = useCallback(
    (direction) =>
      setSelectedDate((current) => {
        const next = new Date(current);
        if (periodMode === 'day') next.setDate(next.getDate() + direction);
        else next.setMonth(next.getMonth() + direction);
        const currentLimit = new Date();
        const exceedsLimit =
          periodMode === 'day'
            ? dayKey(next) > dayKey(currentLimit)
            : monthKey(next) > monthKey(currentLimit);
        return exceedsLimit ? currentLimit : next;
      }),
    [periodMode],
  );
  const toggleTimer = useCallback(
    () => setStatus((current) => (current === 'running' ? 'paused' : 'running')),
    [],
  );
  const finish = useCallback(async () => {
    if (!studiedSeconds) return setRemaining(focusSeconds);
    const completedAt = new Date();
    const entry = {
      id: String(Date.now()),
      task: task.trim() || t.defaultTask,
      duration: studiedSeconds,
      completedAt: completedAt.toISOString(),
    };
    const next = [entry, ...sessions];
    try {
      const database = await getDatabase();
      await database.runAsync(
        'INSERT INTO sessions (id, task, duration, completed_at) VALUES (?, ?, ?, ?)',
        entry.id,
        entry.task,
        entry.duration,
        entry.completedAt,
      );
      setSessions(next);
      setTask('');
      setRemaining(focusSeconds);
      setStatus('idle');
      await SecureStore.deleteItemAsync(TIMER_KEY);
      setTab('progress');
    } catch {
      Alert.alert(t.finishErrorTitle, t.finishErrorText);
    }
  }, [focusSeconds, sessions, studiedSeconds, t, task]);
  const persistSessions = useCallback(async (next) => {
    const safeSessions = sanitizeSessions(next);
    const database = await getDatabase();
    await database.withTransactionAsync(async () => {
      await database.execAsync('DELETE FROM sessions');
      for (const item of safeSessions)
        await database.runAsync(
          'INSERT INTO sessions (id, task, duration, completed_at) VALUES (?, ?, ?, ?)',
          item.id,
          item.task,
          item.duration,
          item.completedAt,
        );
    });
    setSessions(safeSessions);
  }, []);
  const removeSession = useCallback(
    (id) =>
      Alert.alert(t.deleteRecordTitle, t.deleteRecordText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.delete,
          style: 'destructive',
          onPress: async () => {
            const database = await getDatabase();
            await database.runAsync('DELETE FROM sessions WHERE id = ?', id);
            setSessions((current) => current.filter((item) => item.id !== id));
          },
        },
      ]),
    [t],
  );
  const clearPeriod = useCallback(
    () =>
      Alert.alert(t.clearPeriodTitle, t.clearPeriodText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: periodMode === 'day' ? t.clearDay : t.clearMonth,
          style: 'destructive',
          onPress: async () => {
            const ids = filteredSessions.map((item) => item.id);
            const database = await getDatabase();
            await database.withTransactionAsync(async () => {
              for (const id of ids)
                await database.runAsync('DELETE FROM sessions WHERE id = ?', id);
            });
            const idSet = new Set(ids);
            setSessions((current) => current.filter((item) => !idSet.has(item.id)));
          },
        },
      ]),
    [filteredSessions, periodMode, t],
  );
  const clearEverything = useCallback(
    () =>
      Alert.alert(t.deleteAllTitle, t.deleteAllText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.deleteAll,
          style: 'destructive',
          onPress: async () => {
            const database = await getDatabase();
            await database.execAsync('DELETE FROM sessions');
            await Promise.all([
              AsyncStorage.multiRemove([STORAGE_KEY, LEGACY_SETTINGS_KEY]),
              SecureStore.deleteItemAsync(SETTINGS_KEY),
              SecureStore.deleteItemAsync(TIMER_KEY),
            ]);
            setSessions([]);
            setIsDark(false);
            setLanguage('pt');
            setUserName('');
            setFocusMinutes(DEFAULT_FOCUS_MINUTES);
            setShortBreakMinutes(5);
            setLongBreakMinutes(15);
            setRemaining(DEFAULT_FOCUS_MINUTES * 60);
            setTask('');
            setStatus('idle');
          },
        },
      ]),
    [t],
  );
  const setDuration = useCallback(
    (key, value) => {
      const minutes = Number.parseInt(value, 10);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180)
        return Alert.alert(t.settings, t.invalidDuration);
      saveSettings({ [key]: minutes });
      if (key === 'focusMinutes' && status === 'idle') setRemaining(minutes * 60);
    },
    [saveSettings, status, t],
  );
  const toggleLanguageMenu = useCallback(() => setLanguageMenuOpen((open) => !open), []);
  const changeLanguage = useCallback(
    (nextLanguage) => {
      saveSettings({ language: nextLanguage });
      setLanguageMenuOpen(false);
    },
    [saveSettings],
  );
  const changeDarkMode = useCallback((value) => saveSettings({ isDark: value }), [saveSettings]);
  const openPomodoroSettings = useCallback(() => setPomodoroSettingsOpen(true), []);
  const backupText = useMemo(
    () =>
      language === 'en'
        ? {
            title: 'Backup',
            export: 'Export backup',
            restore: 'Restore backup',
            exported: 'Backup ready',
            importTitle: 'Restore this backup?',
            importText: 'Your current records and preferences will be replaced.',
            invalid: 'This file is not a valid backup.',
            error: 'Unable to create the backup.',
          }
        : language === 'es'
          ? {
              title: 'Respaldo',
              export: 'Exportar respaldo',
              restore: 'Restaurar respaldo',
              exported: 'Respaldo listo',
              importTitle: '¿Restaurar este respaldo?',
              importText: 'Tus registros y preferencias actuales serán reemplazados.',
              invalid: 'Este archivo no es un respaldo válido.',
              error: 'No se pudo crear el respaldo.',
            }
          : {
              title: 'Backup',
              export: 'Exportar backup',
              restore: 'Restaurar backup',
              exported: 'Backup pronto',
              importTitle: 'Restaurar este backup?',
              importText: 'Seus registros e preferências atuais serão substituídos.',
              invalid: 'Este arquivo não é um backup válido.',
              error: 'Não foi possível criar o backup.',
            },
    [language],
  );
  const exportBackup = useCallback(async () => {
    try {
      const payload = {
        version: 2,
        exportedAt: new Date().toISOString(),
        sessions: sanitizeSessions(sessions),
        settings: sanitizeSettings({
          isDark,
          language,
          focusMinutes,
          shortBreakMinutes,
          longBreakMinutes,
          userName,
        }),
      };
      const file = new File(Paths.cache, `norea-backup-${dayKey(new Date())}.json`);
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(payload, null, 2));
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: backupText.export,
      });
    } catch {
      Alert.alert(backupText.title, backupText.error);
    }
  }, [
    backupText,
    focusMinutes,
    isDark,
    language,
    longBreakMinutes,
    sessions,
    shortBreakMinutes,
    userName,
  ]);
  const importBackup = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const content = await new File(result.assets[0].uri).text();
      if (content.length > MAX_BACKUP_CHARS) throw new Error('too-large');
      const data = parseJson(content, null);
      const safeSessions = sanitizeSessions(data?.sessions);
      const safeSettings = sanitizeSettings(data?.settings);
      if (
        !data ||
        !Array.isArray(data.sessions) ||
        !data.sessions.every(isValidBackupSession) ||
        !data.settings ||
        typeof data.settings !== 'object' ||
        Array.isArray(data.settings) ||
        safeSessions.length !== data.sessions.length
      )
        throw new Error('invalid');
      Alert.alert(backupText.importTitle, backupText.importText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: backupText.restore,
          onPress: async () => {
            await persistSessions(safeSessions);
            await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(safeSettings));
            await SecureStore.deleteItemAsync(TIMER_KEY);
            applySettings(safeSettings);
            setRemaining(safeSettings.focusMinutes * 60);
            setTask('');
            setStatus('idle');
          },
        },
      ]);
    } catch {
      Alert.alert(backupText.title, backupText.invalid);
    }
  }, [backupText, persistSessions, t]);
  const applyLockScreenCommand = useCallback(async () => {
    const command = await consumeLockScreenCommand();
    if (!command || !Object.values(lockActions).includes(command.type)) return;
    const commandFocusMinutes = Number.isInteger(command.focusMinutes)
      ? command.focusMinutes
      : focusMinutes;
    const commandRemaining = Math.max(
      0,
      Number.isInteger(command.remaining) ? command.remaining : commandFocusMinutes * 60,
    );
    if (command.type === lockActions.pause || command.type === lockActions.play) {
      setFocusMinutes(commandFocusMinutes);
      setRemaining(commandRemaining);
      setTask(typeof command.task === 'string' ? command.task.slice(0, MAX_TASK_LENGTH) : '');
      setStatus(command.type === lockActions.pause ? 'paused' : 'running');
      return;
    }
    const duration = Math.max(0, commandFocusMinutes * 60 - commandRemaining);
    if (duration) {
      const entry = {
        id: String(Date.now()),
        task:
          typeof command.task === 'string' && command.task.trim()
            ? command.task.trim()
            : t.defaultTask,
        duration,
        completedAt: new Date().toISOString(),
      };
      const database = await getDatabase();
      await database.runAsync(
        'INSERT INTO sessions (id, task, duration, completed_at) VALUES (?, ?, ?, ?)',
        entry.id,
        entry.task,
        entry.duration,
        entry.completedAt,
      );
      setSessions((current) => [entry, ...current]);
    }
    setFocusMinutes(commandFocusMinutes);
    setRemaining(commandFocusMinutes * 60);
    setTask('');
    setStatus('idle');
    setTab('progress');
    await SecureStore.deleteItemAsync(TIMER_KEY);
    await clearLockScreenTimer();
  }, [focusMinutes, t.defaultTask]);
  useEffect(() => {
    if (!isReady) return undefined;
    applyLockScreenCommand();
    const unsubscribe = notifee.onForegroundEvent(async ({ type, detail }) => {
      if (
        type === EventType.ACTION_PRESS &&
        Object.values(lockActions).includes(detail.pressAction.id)
      ) {
        await handleLockScreenAction(detail.pressAction.id);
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
      <Animated.View
        style={[
          styles.container,
          { opacity: screenOpacity, transform: [{ translateY: screenOffset }] },
        ]}
      >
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
          />
        )}
        {tab === 'progress' && (
          <ProgressScreen
            filteredSessions={filteredSessions}
            isNextDisabled={isNextDisabled}
            language={language}
            onClear={clearPeriod}
            onRemove={removeSession}
            onSetPeriodMode={setPeriodMode}
            onShiftPeriod={shiftPeriod}
            periodMode={periodMode}
            periodSeconds={periodSeconds}
            selectedDate={selectedDate}
            styles={styles}
            t={t}
          />
        )}
        {tab === 'profile' && (
          <ProfileScreen
            backupText={backupText}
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
            onOpenPomodoro={openPomodoroSettings}
            onToggleLanguageMenu={toggleLanguageMenu}
            shortBreakMinutes={shortBreakMinutes}
            styles={styles}
            t={t}
            totalSeconds={totalSeconds}
            userName={userName}
          />
        )}
      </Animated.View>
      <View style={[styles.tabBar, { bottom: Math.max(spacing.md, insets.bottom + spacing.sm) }]}>
        {[
          ['timer', '◷', t.timer],
          ['progress', '▥', t.progress],
          ['profile', '◉', t.profile],
        ].map(([key, icon, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={[styles.tab, tab === key && styles.tabSelected]}
          >
            <Text style={[styles.tabIcon, tab === key && styles.tabActive]}>{icon}</Text>
          </Pressable>
        ))}
      </View>
      <Modal
        visible={pomodoroSettingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPomodoroSettingsOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.settings}</Text>
            {[
              [t.focusDuration, 'focusMinutes', focusMinutes],
              [t.shortBreak, 'shortBreakMinutes', shortBreakMinutes],
              [t.longBreak, 'longBreakMinutes', longBreakMinutes],
            ].map(([label, key, value]) => (
              <View key={key} style={styles.durationRow}>
                <Text style={styles.durationLabel}>{label}</Text>
                <TextInput
                  defaultValue={String(value)}
                  key={`${key}-${value}`}
                  onEndEditing={(event) => setDuration(key, event.nativeEvent.text)}
                  keyboardType="number-pad"
                  selectTextOnFocus
                  style={styles.durationInput}
                />
                <Text style={styles.durationUnit}>{t.minutes}</Text>
              </View>
            ))}
            <Pressable onPress={() => setPomodoroSettingsOpen(false)} style={styles.modalDone}>
              <Text style={styles.modalDoneText}>{t.done || 'Done'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={!userName} transparent animationType="fade">
        <View style={[styles.modalOverlay, styles.onboardingOverlay]}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {language === 'en' ? 'Welcome' : language === 'es' ? 'Bienvenido' : 'Bem-vindo'}
            </Text>
            <Text style={styles.onboardingText}>
              {language === 'en'
                ? 'What should we call you?'
                : language === 'es'
                  ? '¿Cómo debemos llamarte?'
                  : 'Como devemos te chamar?'}
            </Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              autoFocus
              placeholder={
                language === 'en' ? 'Your name' : language === 'es' ? 'Tu nombre' : 'Seu nome'
              }
              placeholderTextColor={colors.textSecondary}
              style={styles.onboardingInput}
            />
            <Pressable
              disabled={!nameDraft.trim()}
              onPress={() => saveSettings({ userName: nameDraft.trim() })}
              style={[styles.modalDone, !nameDraft.trim() && styles.onboardingDisabled]}
            >
              <Text style={styles.modalDoneText}>
                {language === 'en' ? 'Continue' : language === 'es' ? 'Continuar' : 'Continuar'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    sessionSpaced: { paddingVertical: 15 },
    sessionCopySpaced: { marginRight: spacing.sm },
    sessionDurationSpaced: { flexShrink: 0, marginLeft: 0 },
    timerWithoutBadge: { marginTop: 0 },
    settingDescription: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
      marginTop: 3,
    },
    profileListGroup: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      marginTop: spacing.lg,
      overflow: 'visible',
    },
    settingRowList: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'space-between',
      minHeight: 66,
      paddingHorizontal: spacing.md,
    },
    languageRow: {
      alignItems: 'center',
      borderTopColor: colors.border,
      borderTopWidth: 1,
      flexDirection: 'row',
      padding: spacing.md,
      position: 'relative',
      zIndex: 2,
    },
    languageRowTitle: { flex: 1 },
    languageTriggerCompact: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
      minHeight: 36,
      paddingHorizontal: 0,
      width: 60,
    },
    languageFlagCompact: { fontSize: 18, lineHeight: 20 },
    languageChevronIcon: {
      borderBottomColor: colors.textSecondary,
      borderBottomWidth: 1.5,
      borderRightColor: colors.textSecondary,
      borderRightWidth: 1.5,
      height: 7,
      marginLeft: 11,
      transform: [{ rotate: '45deg' }],
      width: 7,
    },
    languageChevronIconOpen: { transform: [{ rotate: '225deg' }] },
    languageMenuCompact: { position: 'absolute', right: 0, top: 56, width: 190, zIndex: 10 },
    compactChevron: { color: colors.textSecondary, fontSize: 20, marginLeft: 2, width: 18 },
    compactSettingValueSpaced: {
      color: colors.textSecondary,
      flex: 1,
      fontFamily: 'Manrope_500Medium',
      fontSize: 13,
      letterSpacing: 0.7,
      marginRight: spacing.sm,
      textAlign: 'right',
    },
    backupActionsEnhanced: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginHorizontal: spacing.md,
      marginTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    onboardingOverlay: { backgroundColor: 'rgba(0,0,0,0.78)' },
    compactSettingList: {
      alignItems: 'center',
      borderTopColor: colors.border,
      borderTopWidth: 1,
      flexDirection: 'row',
      minHeight: 58,
      paddingHorizontal: spacing.md,
    },
    backupGroup: { paddingBottom: spacing.md },
    listHeading: { minHeight: 54, justifyContent: 'center', paddingHorizontal: spacing.md },
    backupCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      marginTop: spacing.md,
      padding: spacing.md,
    },
    backupActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    backupButton: {
      alignItems: 'center',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
      flex: 1,
      justifyContent: 'center',
      minHeight: 42,
      paddingHorizontal: spacing.sm,
    },
    backupButtonText: {
      color: colors.primary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 12,
      textAlign: 'center',
    },
    onboardingText: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 14,
      marginTop: spacing.sm,
    },
    onboardingInput: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
      color: colors.textPrimary,
      fontFamily: 'Manrope_500Medium',
      fontSize: 16,
      marginTop: spacing.lg,
      minHeight: 50,
      paddingHorizontal: spacing.md,
    },
    onboardingDisabled: { opacity: 0.45 },
    safeArea: { flex: 1, backgroundColor: colors.background },
    container: { flex: 1 },
    screen: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
    progressScreen: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
    profileScreen: { paddingBottom: 120, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
    homeBrand: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 22,
      letterSpacing: -1.8,
      lineHeight: 28,
      marginBottom: spacing.xl,
    },
    eyebrow: {
      color: colors.primary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 11,
      letterSpacing: 1.1,
      marginBottom: spacing.sm,
    },
    title: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 31,
      letterSpacing: -0.8,
    },
    subtitle: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 15,
      marginTop: spacing.xs,
    },
    timerCard: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      marginTop: spacing.xl,
      paddingVertical: spacing.xxl,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 9 },
      shadowOpacity: 0.12,
      shadowRadius: 22,
      elevation: 3,
    },
    modeBadge: {
      alignItems: 'center',
      backgroundColor: colors.focusSoft,
      borderRadius: radius.pill,
      flexDirection: 'row',
      gap: spacing.sm,
      paddingHorizontal: 12,
      paddingVertical: spacing.sm,
    },
    dot: { backgroundColor: colors.focus, borderRadius: 4, height: 8, width: 8 },
    modeText: {
      color: colors.focus,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 10,
      letterSpacing: 0.6,
    },
    timer: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 66,
      fontVariant: ['tabular-nums'],
      letterSpacing: -3,
      marginTop: spacing.lg,
    },
    timerHint: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 14,
      marginTop: spacing.xs,
    },
    inputLabel: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 14,
      marginTop: spacing.xl,
      marginBottom: spacing.sm,
    },
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      color: colors.textPrimary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 16,
      paddingHorizontal: spacing.md,
      paddingVertical: 15,
    },
    inputHelp: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
      marginTop: spacing.sm,
    },
    actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl },
    button: {
      alignItems: 'center',
      borderRadius: radius.md,
      flex: 1,
      justifyContent: 'center',
      minHeight: 52,
      paddingHorizontal: spacing.md,
      marginTop: spacing.xl,
    },
    button_primary: { backgroundColor: colors.primary },
    button_secondary: { backgroundColor: colors.primarySoft },
    button_danger: { backgroundColor: colors.focusSoft },
    buttonText: { fontFamily: 'Manrope_600SemiBold', fontSize: 15 },
    buttonText_primary: { color: colors.surface },
    buttonText_secondary: { color: colors.primary },
    buttonText_danger: { color: colors.danger },
    pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
    buttonDisabled: { backgroundColor: colors.disabled },
    todayHint: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 13,
      textAlign: 'center',
      marginTop: spacing.lg,
    },
    segmented: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.pill,
      flexDirection: 'row',
      marginTop: spacing.lg,
      padding: spacing.xs,
    },
    segment: { alignItems: 'center', borderRadius: radius.pill, flex: 1, paddingVertical: 9 },
    segmentSelected: { backgroundColor: colors.surface },
    segmentText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
    segmentTextSelected: { color: colors.primary },
    periodPicker: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.md,
    },
    periodArrow: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      height: 40,
      justifyContent: 'center',
      width: 40,
    },
    periodArrowDisabled: { backgroundColor: colors.surfaceMuted },
    periodArrowText: { color: colors.primary, fontSize: 30, fontWeight: '300', lineHeight: 34 },
    periodArrowTextDisabled: { color: colors.disabled },
    periodLabel: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },
    statsRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
    statCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      flex: 1,
      padding: spacing.md,
    },
    statValue: { color: colors.primary, fontSize: 20, fontWeight: '800' },
    statLabel: { color: colors.textSecondary, fontSize: 13, marginTop: spacing.xs },
    historyHeader: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.xl,
      marginBottom: spacing.md,
    },
    sectionTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '800' },
    clearPeriod: { color: colors.danger, fontSize: 12, fontWeight: '800' },
    list: { gap: spacing.sm, paddingBottom: 112 },
    emptyList: { paddingBottom: 90, paddingTop: spacing.xs },
    empty: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
    },
    emptyTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '800' },
    emptyText: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      marginTop: spacing.sm,
      textAlign: 'center',
    },
    session: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      flexDirection: 'row',
      padding: spacing.md,
    },
    sessionIcon: {
      alignItems: 'center',
      backgroundColor: colors.successSoft,
      borderRadius: radius.pill,
      height: 32,
      justifyContent: 'center',
      marginRight: 12,
      width: 32,
    },
    sessionCopy: { flex: 1 },
    sessionTask: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },
    sessionDate: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
    sessionDuration: {
      color: colors.success,
      fontSize: 13,
      fontWeight: '800',
      marginLeft: spacing.sm,
    },
    deleteButton: {
      alignItems: 'center',
      backgroundColor: colors.focusSoft,
      borderRadius: radius.pill,
      height: 28,
      justifyContent: 'center',
      marginLeft: spacing.sm,
      width: 28,
    },
    deleteButtonText: { color: colors.danger, fontSize: 22, fontWeight: '500', lineHeight: 24 },
    profileCard: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      flexDirection: 'row',
      marginTop: spacing.xl,
      padding: spacing.lg,
    },
    avatar: {
      alignItems: 'center',
      backgroundColor: colors.primarySoft,
      borderRadius: radius.pill,
      height: 52,
      justifyContent: 'center',
      marginRight: spacing.md,
      width: 52,
    },
    avatarText: { color: colors.primary, fontSize: 21, fontWeight: '800' },
    profileCopy: { flex: 1 },
    profileName: { color: colors.textPrimary, fontSize: 16, fontWeight: '800' },
    profileEmail: { color: colors.textSecondary, fontSize: 13, marginTop: 3 },
    settingRow: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.lg,
      padding: spacing.md,
    },
    settingTitle: { color: colors.textPrimary, fontFamily: 'Manrope_600SemiBold', fontSize: 15 },
    languageCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      marginTop: spacing.md,
      padding: spacing.md,
      zIndex: 2,
    },
    languageTrigger: {
      alignItems: 'center',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
      flexDirection: 'row',
      marginTop: spacing.md,
      minHeight: 44,
      paddingHorizontal: 12,
    },
    languageFlag: { fontSize: 20, marginRight: spacing.sm },
    languageTriggerText: {
      color: colors.textPrimary,
      flex: 1,
      fontFamily: 'Manrope_500Medium',
      fontSize: 14,
    },
    languageChevron: { color: colors.textSecondary, fontSize: 18 },
    languageMenu: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.sm,
      borderWidth: 1,
      marginTop: spacing.xs,
      overflow: 'hidden',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.14,
      shadowRadius: 12,
      elevation: 6,
    },
    languageMenuItem: {
      alignItems: 'center',
      flexDirection: 'row',
      minHeight: 46,
      paddingHorizontal: 12,
    },
    languageMenuItemSelected: { backgroundColor: colors.primarySoft },
    languageMenuText: { color: colors.textPrimary, flex: 1, fontSize: 14, fontWeight: '600' },
    languageMenuTextSelected: { color: colors.primary, fontWeight: '800' },
    languageCheck: { color: colors.primary, fontSize: 16, fontWeight: '800' },
    compactSetting: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      flexDirection: 'row',
      marginTop: spacing.md,
      minHeight: 60,
      paddingHorizontal: spacing.md,
    },
    compactSettingValue: {
      color: colors.textSecondary,
      flex: 1,
      fontFamily: 'Manrope_500Medium',
      fontSize: 13,
      textAlign: 'right',
    },
    durationRow: { alignItems: 'center', flexDirection: 'row', marginTop: spacing.md },
    durationLabel: {
      color: colors.textPrimary,
      flex: 1,
      fontFamily: 'Manrope_500Medium',
      fontSize: 14,
    },
    durationInput: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 15,
      minHeight: 40,
      paddingHorizontal: spacing.sm,
      textAlign: 'center',
      width: 54,
    },
    durationUnit: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
      marginLeft: spacing.sm,
      width: 34,
    },
    modalOverlay: {
      alignItems: 'center',
      backgroundColor: 'rgba(0,0,0,0.48)',
      flex: 1,
      justifyContent: 'center',
      padding: spacing.lg,
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      width: '100%',
    },
    modalTitle: { color: colors.textPrimary, fontFamily: 'Manrope_600SemiBold', fontSize: 18 },
    modalDone: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      justifyContent: 'center',
      marginTop: spacing.xl,
      minHeight: 48,
    },
    modalDoneText: { color: colors.surface, fontFamily: 'Manrope_600SemiBold', fontSize: 14 },
    deleteAllButton: {
      alignItems: 'center',
      borderColor: colors.danger,
      borderRadius: radius.md,
      borderWidth: 1,
      justifyContent: 'center',
      marginTop: spacing.lg,
      minHeight: 48,
    },
    deleteAllText: { color: colors.danger, fontSize: 14, fontWeight: '800' },
    totalCard: {
      alignItems: 'center',
      backgroundColor: colors.primarySoft,
      borderRadius: radius.lg,
      marginTop: spacing.lg,
      padding: spacing.xl,
    },
    totalLabel: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    totalValue: {
      color: colors.textPrimary,
      fontSize: 28,
      fontWeight: '800',
      marginTop: spacing.sm,
    },
    totalDescription: { color: colors.textSecondary, fontSize: 13, marginTop: spacing.xs },
    tabBar: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      bottom: spacing.md,
      flexDirection: 'row',
      left: spacing.lg,
      padding: spacing.xs,
      position: 'absolute',
      right: spacing.lg,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 20,
      elevation: 8,
    },
    tab: {
      alignItems: 'center',
      borderRadius: radius.pill,
      flex: 1,
      minHeight: 48,
      justifyContent: 'center',
    },
    tabSelected: { backgroundColor: colors.primarySoft },
    tabIcon: { color: colors.textSecondary, fontSize: 22 },
    tabActive: { color: colors.primary },
  });
}
