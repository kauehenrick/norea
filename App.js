import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as SQLite from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import notifee, { EventType } from '@notifee/react-native';
import ViewShot, { captureRef } from 'react-native-view-shot';
import {
  Alert,
  Animated,
  AppState,
  Easing,
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  Vibration,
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
import { parsePomodoroMinutes } from './src/utils/duration';
import { getDeviceLanguage } from './src/utils/language';
import { getPeriodBounds, toSafeSeconds } from './src/utils/period';
import { isTimerMode, nextBreakMode, TIMER_MODES } from './src/utils/pomodoro';
import { getStudyStreakFromDays } from './src/utils/streak';

const STORAGE_KEY = '@foco-progressivo/sessions';
const LEGACY_SETTINGS_KEY = '@foco-progressivo/settings';
const SETTINGS_KEY = 'norea.settings';
const TIMER_KEY = 'norea.active_timer';
const DEFAULT_FOCUS_MINUTES = 25;
const DEFAULT_LONG_BREAK_INTERVAL = 4;
const MAX_BACKUP_CHARS = 8 * 1024 * 1024;
const MAX_BACKUP_SESSIONS = 50000;
const BACKUP_VERSION = 2;
const MAX_TASK_LENGTH = 48;
const MAX_BREAKS_PER_SESSION = 1000;
const HISTORY_PAGE_SIZE = 100;
const POMODORO_DURATION_KEYS = [
  'focusMinutes',
  'shortBreakMinutes',
  'longBreakMinutes',
  'longBreakInterval',
];
const SESSION_SELECT =
  'SELECT id, task, duration, completed_at AS completedAt, short_breaks AS shortBreaks, long_breaks AS longBreaks FROM sessions';

let databasePromise;
const getDatabase = () => {
  if (!databasePromise) databasePromise = SQLite.openDatabaseAsync('norea.db');
  return databasePromise;
};
const sanitizeBreakCount = (value) =>
  Number.isInteger(value) && value > 0 && value <= MAX_BREAKS_PER_SESSION ? value : 0;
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
    shortBreaks: sanitizeBreakCount(item.shortBreaks),
    longBreaks: sanitizeBreakCount(item.longBreaks),
  };
};
const sanitizeSessions = (value) => {
  if (!Array.isArray(value)) return [];

  const ids = new Set();
  const sessions = [];
  for (const valueItem of value) {
    const item = sanitizeSession(valueItem);
    if (item && !ids.has(item.id)) {
      ids.add(item.id);
      sessions.push(item);
    }
  }
  return sessions;
};
const isValidBackupSession = (item) =>
  typeof item?.id === 'string' &&
  item.id.length > 0 &&
  item.id.length <= 80 &&
  typeof item.task === 'string' &&
  item.task.length <= MAX_TASK_LENGTH &&
  Number.isInteger(item.duration) &&
  item.duration >= 1 &&
  item.duration <= 86400 &&
  (item.shortBreaks === undefined ||
    (Number.isInteger(item.shortBreaks) &&
      item.shortBreaks >= 0 &&
      item.shortBreaks <= MAX_BREAKS_PER_SESSION)) &&
  (item.longBreaks === undefined ||
    (Number.isInteger(item.longBreaks) &&
      item.longBreaks >= 0 &&
      item.longBreaks <= MAX_BREAKS_PER_SESSION)) &&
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
  longBreakInterval:
    Number.isInteger(value?.longBreakInterval) &&
    value.longBreakInterval >= 1 &&
    value.longBreakInterval <= 12
      ? value.longBreakInterval
      : DEFAULT_LONG_BREAK_INTERVAL,
  userName: typeof value?.userName === 'string' ? value.userName.trim().slice(0, 48) : '',
  vibrateOnFinish: value?.vibrateOnFinish !== false,
});
const parseJson = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};
const sanitizeDatabaseRows = (rows) => rows.map(sanitizeSession).filter(Boolean);
const createSessionId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const studyDayFor = (completedAt) => {
  const date = new Date(completedAt);
  return Number.isNaN(date.getTime()) ? '1970-01-01' : dayKey(date);
};

const backfillStudyDays = async (database) => {
  while (true) {
    const rows = await database.getAllAsync(
      'SELECT id, completed_at AS completedAt FROM sessions WHERE study_day IS NULL OR study_day = ? LIMIT 500',
      '',
    );
    if (!rows.length) return;

    await database.withTransactionAsync(async () => {
      for (const row of rows)
        await database.runAsync(
          'UPDATE sessions SET study_day = ? WHERE id = ?',
          studyDayFor(row.completedAt),
          row.id,
        );
    });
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
  timerMode,
}) {
  const isBreak = timerMode !== TIMER_MODES.focus;
  const [transition] = useState(() => new Animated.Value(1));
  useEffect(() => {
    transition.setValue(0.96);
    Animated.spring(transition, {
      damping: 16,
      stiffness: 190,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [timerMode, transition]);
  const modeLabel =
    timerMode === TIMER_MODES.shortBreak
      ? t.shortBreak
      : timerMode === TIMER_MODES.longBreak
        ? t.longBreak
        : t.focusDuration;
  const timerHint = isBreak
    ? status === 'running'
      ? t.breakRunning
      : status === 'paused'
        ? t.breakPaused
        : t.breakReady
    : status === 'running'
      ? t.running
      : status === 'paused'
        ? t.paused
        : t.ready;
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.homeBrand}>
        norea
      </Text>
      <Text style={styles.title}>{t.studyPrompt}</Text>
      <Animated.View
        style={[styles.timerCard, { opacity: transition, transform: [{ scale: transition }] }]}
      >
        <Text style={styles.timerMode}>{modeLabel}</Text>
        <Text style={[styles.timer, styles.timerWithoutBadge]}>{formatTime(remaining)}</Text>
        <Text style={styles.timerHint}>{timerHint}</Text>
      </Animated.View>
      {status === 'idle' && !isBreak && (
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

const SessionRow = memo(function SessionRow({ item, language, onOpen, onRemove, styles, t }) {
  const displayTask = ['Estudo — ', 'Study — ', 'Estudio — '].some((prefix) =>
    item.task.startsWith(prefix),
  )
    ? t.defaultTask
    : item.task;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={displayTask}
      onPress={() => onOpen(item)}
      style={[styles.session, styles.sessionSpaced]}
    >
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
        onPress={(event) => {
          event.stopPropagation?.();
          onRemove(item.id);
        }}
        style={styles.deleteButton}
      >
        <Text style={styles.deleteButtonText}>×</Text>
      </Pressable>
    </Pressable>
  );
});

const ProgressScreen = memo(function ProgressScreen({
  colors,
  filteredSessions,
  isNextDisabled,
  hasMoreSessions,
  language,
  onClear,
  onLoadMore,
  onOpenSession,
  onRemove,
  onSetPeriodMode,
  onShareSummary,
  onShiftPeriod,
  periodMode,
  periodSessionCount,
  periodSeconds,
  selectedDate,
  streak,
  styles,
  t,
}) {
  const renderSession = useCallback(
    ({ item }) => (
      <SessionRow
        item={item}
        language={language}
        onOpen={onOpenSession}
        onRemove={onRemove}
        styles={styles}
        t={t}
      />
    ),
    [language, onOpenSession, onRemove, styles, t],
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
          <Text style={styles.statValue}>{periodSessionCount}</Text>
          <Text style={styles.statLabel}>{t.sessions}</Text>
        </View>
      </View>
      <View style={styles.streakRow}>
        <View style={styles.streakCard}>
          <Text style={styles.streakValue}>{streak}</Text>
          <Text style={styles.streakText}>{streak === 1 ? t.streakSingle : t.streak}</Text>
        </View>
        <Pressable onPress={onShareSummary} style={styles.shareSummaryCard}>
          <Ionicons color={colors.primary} name="share-outline" size={18} />
          <Text style={styles.shareSummary}>{t.shareSummary}</Text>
        </Pressable>
      </View>
      <View style={styles.historyHeader}>
        <Text style={styles.sectionTitle}>{t.history}</Text>
        {periodSessionCount > 0 && (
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
        onEndReached={hasMoreSessions ? onLoadMore : undefined}
        onEndReachedThreshold={0.5}
        contentContainerStyle={filteredSessions.length ? styles.list : styles.emptyList}
        ListEmptyComponent={emptyComponent}
        renderItem={renderSession}
      />
    </View>
  );
});

const SummaryShareCard = memo(function SummaryShareCard({ duration, period, styles, t, userName }) {
  return (
    <View style={styles.summaryImageCard}>
      <Text style={styles.summaryImageBrand}>norea</Text>
      <View>
        <Text style={styles.summaryImageEyebrow}>{t.summary}</Text>
        <Text style={styles.summaryImageDuration}>{duration}</Text>
        <Text style={styles.summaryImagePeriod}>{period}</Text>
      </View>
      <Text style={styles.summaryImageFooter}>{userName || 'norea'}</Text>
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
  onChangeVibrate,
  onOpenNameEditor,
  onOpenPomodoro,
  onToggleLanguageMenu,
  shortBreakMinutes,
  styles,
  t,
  totalSeconds,
  userName,
  vibrateOnFinish,
}) {
  const selectedLanguage = languageOptions.find((option) => option.code === language);
  return (
    <ScrollView contentContainerStyle={styles.profileScreen} showsVerticalScrollIndicator={false}>
      <Text style={styles.eyebrow}>{t.profileEyebrow}</Text>
      <Text style={styles.title}>{t.profile}</Text>
      <Text style={styles.subtitle}>{t.profileSubtitle}</Text>
      <Pressable
        accessibilityLabel={t.editName}
        accessibilityRole="button"
        onPress={onOpenNameEditor}
        style={styles.profileCard}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{userName ? userName[0].toUpperCase() : '◉'}</Text>
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileName}>{userName || t.profileTitle}</Text>
          <Text style={styles.profileEmail}>{t.profileText}</Text>
        </View>
      </Pressable>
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
        <View style={styles.settingRowList}>
          <Text style={styles.settingTitle}>{t.vibration}</Text>
          <Switch
            value={vibrateOnFinish}
            onValueChange={onChangeVibrate}
            trackColor={{ false: colors.disabled, true: colors.primary }}
            thumbColor={colors.surface}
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
  const [timerMode, setTimerMode] = useState(TIMER_MODES.focus);
  const [completedFocusCount, setCompletedFocusCount] = useState(0);
  const [sessions, setSessions] = useState([]);
  const [hasMoreSessions, setHasMoreSessions] = useState(false);
  const [periodSeconds, setPeriodSeconds] = useState(0);
  const [periodSessionCount, setPeriodSessionCount] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [streak, setStreak] = useState(0);
  const [isDark, setIsDark] = useState(false);
  const [language, setLanguage] = useState('pt');
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [pomodoroSettingsOpen, setPomodoroSettingsOpen] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState(DEFAULT_FOCUS_MINUTES);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(5);
  const [longBreakMinutes, setLongBreakMinutes] = useState(15);
  const [longBreakInterval, setLongBreakInterval] = useState(DEFAULT_LONG_BREAK_INTERVAL);
  const [pomodoroDraft, setPomodoroDraft] = useState({
    focusMinutes: String(DEFAULT_FOCUS_MINUTES),
    shortBreakMinutes: '5',
    longBreakMinutes: '15',
    longBreakInterval: String(DEFAULT_LONG_BREAK_INTERVAL),
  });
  const [userName, setUserName] = useState('');
  const [vibrateOnFinish, setVibrateOnFinish] = useState(true);
  const [nameDraft, setNameDraft] = useState('');
  const [isNameEditorOpen, setIsNameEditorOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [periodMode, setPeriodMode] = useState('day');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedSession, setSelectedSession] = useState(null);
  const [screenOpacity] = useState(() => new Animated.Value(1));
  const [screenOffset] = useState(() => new Animated.Value(0));
  const isTransitioningTimer = useRef(false);
  const remainingRef = useRef(remaining);
  const progressRequestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const summaryCardRef = useRef(null);
  const colors = isDark ? darkColors : lightColors;
  const t = translations[language];
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const summaryDuration = useMemo(
    () => formatDuration(periodSeconds, language),
    [language, periodSeconds],
  );
  const summaryPeriod = useMemo(
    () => periodLabel(selectedDate, periodMode, t.locale),
    [periodMode, selectedDate, t.locale],
  );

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
    const startFromShortcut = ({ url }) => {
      if (url === 'norea://focus') {
        setTab('timer');
        setStatus((current) => (current === 'idle' ? 'running' : current));
      }
    };
    Linking.getInitialURL().then((url) => url && startFromShortcut({ url }));
    const subscription = Linking.addEventListener('url', startFromShortcut);
    return () => subscription.remove();
  }, []);

  const reloadProgress = useCallback(async () => {
    const request = progressRequestRef.current + 1;
    progressRequestRef.current = request;
    const { start, end } = getPeriodBounds(selectedDate, periodMode);
    const database = await getDatabase();
    const [rows, periodSummary, totalSummary, studyDays] = await Promise.all([
      database.getAllAsync(
        `${SESSION_SELECT} WHERE completed_at >= ? AND completed_at < ? ORDER BY completed_at DESC LIMIT ?`,
        start,
        end,
        HISTORY_PAGE_SIZE,
      ),
      database.getFirstAsync(
        'SELECT COALESCE(SUM(duration), 0) AS totalSeconds, COUNT(*) AS totalSessions FROM sessions WHERE completed_at >= ? AND completed_at < ?',
        start,
        end,
      ),
      database.getFirstAsync('SELECT COALESCE(SUM(duration), 0) AS totalSeconds FROM sessions'),
      database.getAllAsync(
        'SELECT DISTINCT study_day AS day FROM sessions WHERE study_day <= ?',
        dayKey(new Date()),
      ),
    ]);
    if (request !== progressRequestRef.current) return;

    const page = sanitizeDatabaseRows(rows);
    const totalSessions = toSafeSeconds(periodSummary?.totalSessions);
    setSessions(page);
    setHasMoreSessions(page.length < totalSessions);
    setPeriodSeconds(toSafeSeconds(periodSummary?.totalSeconds));
    setPeriodSessionCount(totalSessions);
    setTotalSeconds(toSafeSeconds(totalSummary?.totalSeconds));
    setStreak(getStudyStreakFromDays(studyDays.map((item) => item.day)));
  }, [periodMode, selectedDate]);

  const loadMoreSessions = useCallback(async () => {
    if (!hasMoreSessions || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    try {
      const request = progressRequestRef.current;
      const { start, end } = getPeriodBounds(selectedDate, periodMode);
      const database = await getDatabase();
      const rows = await database.getAllAsync(
        `${SESSION_SELECT} WHERE completed_at >= ? AND completed_at < ? ORDER BY completed_at DESC LIMIT ? OFFSET ?`,
        start,
        end,
        HISTORY_PAGE_SIZE,
        sessions.length,
      );
      if (request !== progressRequestRef.current) return;
      const page = sanitizeDatabaseRows(rows);
      setSessions((current) => {
        const knownIds = new Set(current.map((item) => item.id));
        return [...current, ...page.filter((item) => !knownIds.has(item.id))];
      });
      setHasMoreSessions(sessions.length + page.length < periodSessionCount);
    } finally {
      loadingMoreRef.current = false;
    }
  }, [hasMoreSessions, periodMode, periodSessionCount, selectedDate, sessions.length]);

  useEffect(() => {
    if (!isReady) return undefined;
    reloadProgress().catch(() => Alert.alert(translations.pt.loadError));
    return undefined;
  }, [isReady, reloadProgress]);

  useEffect(() => {
    const load = async () => {
      const [savedSessions, encryptedSettings, legacySettings, savedTimer] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY),
        SecureStore.getItemAsync(SETTINGS_KEY),
        AsyncStorage.getItem(LEGACY_SETTINGS_KEY),
        SecureStore.getItemAsync(TIMER_KEY),
      ]);
      const hasStoredSettings = Boolean(encryptedSettings || legacySettings);
      const settings = sanitizeSettings(parseJson(encryptedSettings || legacySettings, {}));
      if (!hasStoredSettings) settings.language = getDeviceLanguage();
      const database = await getDatabase();
      await database.execAsync(
        'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY NOT NULL, task TEXT NOT NULL, duration INTEGER NOT NULL, completed_at TEXT NOT NULL, study_day TEXT NOT NULL, short_breaks INTEGER NOT NULL DEFAULT 0, long_breaks INTEGER NOT NULL DEFAULT 0); CREATE INDEX IF NOT EXISTS completed_at_index ON sessions(completed_at); CREATE INDEX IF NOT EXISTS study_day_index ON sessions(study_day);',
      );
      await database
        .execAsync('ALTER TABLE sessions ADD COLUMN short_breaks INTEGER NOT NULL DEFAULT 0')
        .catch(() => {});
      await database
        .execAsync('ALTER TABLE sessions ADD COLUMN long_breaks INTEGER NOT NULL DEFAULT 0')
        .catch(() => {});
      await database.execAsync('ALTER TABLE sessions ADD COLUMN study_day TEXT').catch(() => {});
      const count = await database.getFirstAsync('SELECT COUNT(*) AS total FROM sessions');
      if (!Number(count?.total) && savedSessions) {
        const legacySessions = sanitizeSessions(parseJson(savedSessions, []));
        await database.withTransactionAsync(async () => {
          for (const item of legacySessions)
            await database.runAsync(
              'INSERT OR REPLACE INTO sessions (id, task, duration, completed_at, study_day, short_breaks, long_breaks) VALUES (?, ?, ?, ?, ?, ?, ?)',
              item.id,
              item.task,
              item.duration,
              item.completedAt,
              studyDayFor(item.completedAt),
              item.shortBreaks,
              item.longBreaks,
            );
        });
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
      await backfillStudyDays(database);
      await database.execAsync(
        'CREATE INDEX IF NOT EXISTS study_day_index ON sessions(study_day);',
      );
      applySettings(settings);
      if (!encryptedSettings && legacySettings) {
        await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
        await AsyncStorage.removeItem(LEGACY_SETTINGS_KEY);
      }
      if (!hasStoredSettings)
        await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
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
        setTimerMode(
          isTimerMode(activeTimer.timerMode) ? activeTimer.timerMode : TIMER_MODES.focus,
        );
        setCompletedFocusCount(
          Number.isInteger(activeTimer.completedFocusCount) && activeTimer.completedFocusCount >= 0
            ? activeTimer.completedFocusCount
            : 0,
        );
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
    remainingRef.current = remaining;
  }, [remaining]);

  useEffect(() => {
    if (!isReady) return undefined;
    if (status === 'idle') {
      SecureStore.deleteItemAsync(TIMER_KEY).catch(() => {});
      return undefined;
    }
    const snapshot = {
      status,
      remaining: remainingRef.current,
      task: task.slice(0, MAX_TASK_LENGTH),
      focusMinutes,
      timerMode,
      completedFocusCount,
      savedAt: Date.now(),
    };
    SecureStore.setItemAsync(TIMER_KEY, JSON.stringify(snapshot)).catch(() => {});
    saveLockScreenTimer(snapshot).catch(() => {});
    return undefined;
  }, [completedFocusCount, focusMinutes, isReady, status, task, timerMode]);

  // The Android chronometer updates natively; re-displaying its notification every second is unnecessary.
  useEffect(() => {
    if (!isReady) return;
    if (status === 'idle') {
      clearLockScreenTimer().catch(() => {});
      return;
    }
    saveLockScreenTimer({
      remaining,
      status,
      task,
      focusMinutes,
      timerMode,
      completedFocusCount,
    }).catch(() => {});
    showLockScreenTimer({ remaining, status, task, timerMode }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- native chronometer makes per-second notification updates unnecessary.
  }, [completedFocusCount, focusMinutes, isReady, status, task, timerMode]);

  const saveSettings = useCallback(
    async (changes = {}) => {
      const next = {
        isDark,
        language,
        focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
        longBreakInterval,
        userName,
        vibrateOnFinish,
        ...changes,
      };
      setIsDark(next.isDark);
      setLanguage(next.language);
      setFocusMinutes(next.focusMinutes);
      setShortBreakMinutes(next.shortBreakMinutes);
      setLongBreakMinutes(next.longBreakMinutes);
      setLongBreakInterval(next.longBreakInterval);
      setUserName(next.userName);
      setVibrateOnFinish(next.vibrateOnFinish);
      await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(sanitizeSettings(next)));
    },
    [
      focusMinutes,
      isDark,
      language,
      longBreakInterval,
      longBreakMinutes,
      shortBreakMinutes,
      userName,
      vibrateOnFinish,
    ],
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
    setLongBreakInterval(
      Number.isInteger(settings.longBreakInterval)
        ? settings.longBreakInterval
        : DEFAULT_LONG_BREAK_INTERVAL,
    );
    setUserName(typeof settings.userName === 'string' ? settings.userName : '');
    setVibrateOnFinish(settings.vibrateOnFinish !== false);
  }
  const focusSeconds = focusMinutes * 60;
  const studiedSeconds =
    timerMode === TIMER_MODES.focus ? Math.max(0, focusSeconds - remaining) : 0;
  useEffect(() => {
    if (!isReady || status !== 'paused' || remaining !== 0 || isTransitioningTimer.current)
      return undefined;

    isTransitioningTimer.current = true;
    const advanceCycle = async () => {
      if (timerMode !== TIMER_MODES.focus) {
        setTimerMode(TIMER_MODES.focus);
        setRemaining(focusSeconds);
        setTask('');
        setStatus('idle');
        isTransitioningTimer.current = false;
        return;
      }

      const nextCount = completedFocusCount + 1;
      const breakMode = nextBreakMode(nextCount, longBreakInterval);
      const entry = {
        id: createSessionId(),
        task: task.trim() || t.defaultTask,
        duration: focusSeconds,
        completedAt: new Date().toISOString(),
        shortBreaks: breakMode === TIMER_MODES.shortBreak ? 1 : 0,
        longBreaks: breakMode === TIMER_MODES.longBreak ? 1 : 0,
      };
      try {
        const database = await getDatabase();
        await database.runAsync(
          'INSERT INTO sessions (id, task, duration, completed_at, study_day, short_breaks, long_breaks) VALUES (?, ?, ?, ?, ?, ?, ?)',
          entry.id,
          entry.task,
          entry.duration,
          entry.completedAt,
          studyDayFor(entry.completedAt),
          entry.shortBreaks,
          entry.longBreaks,
        );
        await reloadProgress();
        if (vibrateOnFinish) Vibration.vibrate(180);
        setCompletedFocusCount(nextCount);
        setTimerMode(breakMode);
        setRemaining(
          (breakMode === TIMER_MODES.longBreak ? longBreakMinutes : shortBreakMinutes) * 60,
        );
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
    return undefined;
  }, [
    completedFocusCount,
    focusSeconds,
    isReady,
    longBreakMinutes,
    longBreakInterval,
    remaining,
    shortBreakMinutes,
    status,
    t,
    task,
    timerMode,
    reloadProgress,
    vibrateOnFinish,
  ]);
  const filteredSessions = sessions;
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
  const transitionToProgress = useCallback(
    () =>
      new Promise((resolve) => {
        if (tab === 'progress') {
          resolve();
          return;
        }

        Animated.parallel([
          Animated.timing(screenOpacity, {
            toValue: 0,
            duration: 140,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(screenOffset, {
            toValue: -8,
            duration: 140,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => {
          setTab('progress');
          resolve();
        });
      }),
    [screenOffset, screenOpacity, tab],
  );
  const toggleTimer = useCallback(
    () => setStatus((current) => (current === 'running' ? 'paused' : 'running')),
    [],
  );
  const finish = useCallback(async () => {
    if (isTransitioningTimer.current) return;
    isTransitioningTimer.current = true;
    try {
      if (timerMode !== TIMER_MODES.focus) {
        setTimerMode(TIMER_MODES.focus);
        setRemaining(focusSeconds);
        setTask('');
        setStatus('idle');
        await SecureStore.deleteItemAsync(TIMER_KEY);
        await clearLockScreenTimer();
        return;
      }
      if (!studiedSeconds) {
        setRemaining(focusSeconds);
        setStatus('idle');
        return;
      }
      const completedAt = new Date();
      const entry = {
        id: createSessionId(),
        task: task.trim() || t.defaultTask,
        duration: studiedSeconds,
        completedAt: completedAt.toISOString(),
      };
      setStatus('paused');
      const database = await getDatabase();
      await database.runAsync(
        'INSERT INTO sessions (id, task, duration, completed_at, study_day, short_breaks, long_breaks) VALUES (?, ?, ?, ?, ?, ?, ?)',
        entry.id,
        entry.task,
        entry.duration,
        entry.completedAt,
        studyDayFor(entry.completedAt),
        0,
        0,
      );
      await reloadProgress();
      await SecureStore.deleteItemAsync(TIMER_KEY);
      await transitionToProgress();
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
    remaining,
    reloadProgress,
    status,
    studiedSeconds,
    t,
    task,
    timerMode,
    transitionToProgress,
  ]);
  const persistSessions = useCallback(
    async (next) => {
      const safeSessions = sanitizeSessions(next);
      const database = await getDatabase();
      await database.withTransactionAsync(async () => {
        await database.execAsync('DELETE FROM sessions');
        for (const item of safeSessions)
          await database.runAsync(
            'INSERT INTO sessions (id, task, duration, completed_at, study_day, short_breaks, long_breaks) VALUES (?, ?, ?, ?, ?, ?, ?)',
            item.id,
            item.task,
            item.duration,
            item.completedAt,
            studyDayFor(item.completedAt),
            item.shortBreaks,
            item.longBreaks,
          );
      });
      await reloadProgress();
    },
    [reloadProgress],
  );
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
            setSelectedSession(null);
            await reloadProgress();
          },
        },
      ]),
    [reloadProgress, t],
  );
  const clearPeriod = useCallback(
    () =>
      Alert.alert(t.clearPeriodTitle, t.clearPeriodText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: periodMode === 'day' ? t.clearDay : t.clearMonth,
          style: 'destructive',
          onPress: async () => {
            const { start, end } = getPeriodBounds(selectedDate, periodMode);
            const database = await getDatabase();
            await database.runAsync(
              'DELETE FROM sessions WHERE completed_at >= ? AND completed_at < ?',
              start,
              end,
            );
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
            const database = await getDatabase();
            await database.execAsync('DELETE FROM sessions');
            await Promise.all([
              AsyncStorage.multiRemove([STORAGE_KEY, LEGACY_SETTINGS_KEY]),
              SecureStore.deleteItemAsync(SETTINGS_KEY),
              SecureStore.deleteItemAsync(TIMER_KEY),
              clearLockScreenTimer(),
            ]);
            setSessions([]);
            setHasMoreSessions(false);
            setPeriodSeconds(0);
            setPeriodSessionCount(0);
            setTotalSeconds(0);
            setStreak(0);
            setSelectedSession(null);
            setIsDark(false);
            setLanguage(getDeviceLanguage());
            setLanguageMenuOpen(false);
            setUserName('');
            setNameDraft('');
            setIsNameEditorOpen(false);
            setFocusMinutes(DEFAULT_FOCUS_MINUTES);
            setShortBreakMinutes(5);
            setLongBreakMinutes(15);
            setLongBreakInterval(DEFAULT_LONG_BREAK_INTERVAL);
            setPomodoroSettingsOpen(false);
            setVibrateOnFinish(true);
            setTimerMode(TIMER_MODES.focus);
            setCompletedFocusCount(0);
            setRemaining(DEFAULT_FOCUS_MINUTES * 60);
            setTask('');
            setStatus('idle');
          },
        },
      ]),
    [t],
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
  const changeVibrate = useCallback(
    (value) => saveSettings({ vibrateOnFinish: value }),
    [saveSettings],
  );
  const openNameEditor = useCallback(() => {
    setNameDraft(userName);
    setIsNameEditorOpen(true);
  }, [userName]);
  const saveName = useCallback(async () => {
    const nextName = nameDraft.trim().slice(0, 48);
    if (!nextName) return;

    await saveSettings({ userName: nextName });
    setIsNameEditorOpen(false);
  }, [nameDraft, saveSettings]);
  const openPomodoroSettings = useCallback(() => {
    setPomodoroDraft({
      focusMinutes: String(focusMinutes),
      shortBreakMinutes: String(shortBreakMinutes),
      longBreakMinutes: String(longBreakMinutes),
      longBreakInterval: String(longBreakInterval),
    });
    setPomodoroSettingsOpen(true);
  }, [focusMinutes, longBreakInterval, longBreakMinutes, shortBreakMinutes]);
  const updatePomodoroDraft = useCallback((key, value) => {
    const numericValue = value.replace(/\D/g, '');
    setPomodoroDraft((draft) => ({ ...draft, [key]: numericValue }));
  }, []);
  const savePomodoroSettings = useCallback(async () => {
    const next = Object.fromEntries(
      POMODORO_DURATION_KEYS.map((key) => [key, parsePomodoroMinutes(pomodoroDraft[key])]),
    );
    if (POMODORO_DURATION_KEYS.some((key) => next[key] === null) || next.longBreakInterval > 12) {
      Alert.alert(t.settings, t.invalidDuration);
      return;
    }

    await saveSettings(next);
    if (status === 'idle') setRemaining(next.focusMinutes * 60);
    setPomodoroSettingsOpen(false);
  }, [pomodoroDraft, saveSettings, status, t]);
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
            tooLarge: t.backupTooLarge,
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
              tooLarge: t.backupTooLarge,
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
              tooLarge: t.backupTooLarge,
              error: 'Não foi possível criar o backup.',
            },
    [language, t.backupTooLarge],
  );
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
  const createBackup = useCallback(async () => {
    const database = await getDatabase();
    const rows = await database.getAllAsync(`${SESSION_SELECT} ORDER BY completed_at DESC`);
    const payload = {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      sessions: sanitizeDatabaseRows(rows),
      settings: sanitizeSettings({
        isDark,
        language,
        focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
        longBreakInterval,
        userName,
        vibrateOnFinish,
      }),
    };
    const content = JSON.stringify(payload, null, 2);
    if (content.length > MAX_BACKUP_CHARS) throw new Error('too-large');
    return { content, fileName: `norea-backup-${dayKey(new Date())}.json` };
  }, [
    focusMinutes,
    isDark,
    language,
    longBreakInterval,
    longBreakMinutes,
    shortBreakMinutes,
    userName,
    vibrateOnFinish,
  ]);
  const showBackupError = useCallback(
    (error) =>
      Alert.alert(
        backupText.title,
        error?.message === 'too-large' ? backupText.tooLarge : backupText.error,
      ),
    [backupText],
  );
  const shareBackup = useCallback(async () => {
    try {
      const { content, fileName } = await createBackup();
      const file = new File(Paths.cache, fileName);
      if (file.exists) file.delete();
      file.create();
      await file.write(content);
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: backupText.export,
      });
    } catch (error) {
      showBackupError(error);
    }
  }, [backupText.export, createBackup, showBackupError]);
  const saveBackupLocally = useCallback(async () => {
    if (Platform.OS !== 'android') {
      await shareBackup();
      return;
    }

    try {
      const directory = await StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!directory.granted) return;
      const { content, fileName } = await createBackup();
      const fileUri = await StorageAccessFramework.createFileAsync(
        directory.directoryUri,
        fileName,
        'application/json',
      );
      await StorageAccessFramework.writeAsStringAsync(fileUri, content);
      Alert.alert(backupText.title, t.backupSaved);
    } catch (error) {
      showBackupError(error);
    }
  }, [backupText.title, createBackup, shareBackup, showBackupError, t.backupSaved]);
  const exportBackup = useCallback(
    () =>
      Alert.alert(backupText.title, t.backupExportPrompt, [
        { text: t.cancel, style: 'cancel' },
        ...(Platform.OS === 'android'
          ? [{ text: t.backupSaveLocal, onPress: saveBackupLocally }]
          : []),
        { text: t.backupShare, onPress: shareBackup },
      ]),
    [backupText.title, saveBackupLocally, shareBackup, t],
  );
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
      if (
        !data ||
        data.version !== BACKUP_VERSION ||
        !Array.isArray(data.sessions) ||
        data.sessions.length > MAX_BACKUP_SESSIONS ||
        !data.sessions.every(isValidBackupSession) ||
        !data.settings ||
        typeof data.settings !== 'object' ||
        Array.isArray(data.settings)
      )
        throw new Error('invalid');
      const safeSessions = sanitizeSessions(data.sessions);
      const safeSettings = sanitizeSettings(data.settings);
      if (safeSessions.length !== data.sessions.length) throw new Error('invalid');
      Alert.alert(backupText.importTitle, backupText.importText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: backupText.restore,
          onPress: async () => {
            await persistSessions(safeSessions);
            await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(safeSettings));
            await SecureStore.deleteItemAsync(TIMER_KEY);
            applySettings(safeSettings);
            setTimerMode(TIMER_MODES.focus);
            setCompletedFocusCount(0);
            setRemaining(safeSettings.focusMinutes * 60);
            setTask('');
            setStatus('idle');
          },
        },
      ]);
    } catch (error) {
      Alert.alert(
        backupText.title,
        error?.message === 'too-large' ? backupText.tooLarge : backupText.invalid,
      );
    }
  }, [backupText, persistSessions, t]);
  const applyLockScreenCommand = useCallback(async () => {
    const command = await consumeLockScreenCommand();
    if (!command || !Object.values(lockActions).includes(command.type)) return;
    const commandFocusMinutes = Number.isInteger(command.focusMinutes)
      ? command.focusMinutes
      : focusMinutes;
    const commandTimerMode = isTimerMode(command.timerMode) ? command.timerMode : TIMER_MODES.focus;
    const commandCompletedFocusCount =
      Number.isInteger(command.completedFocusCount) && command.completedFocusCount >= 0
        ? command.completedFocusCount
        : 0;
    const commandRemaining = Math.max(
      0,
      Number.isInteger(command.remaining) ? command.remaining : commandFocusMinutes * 60,
    );
    if (command.type === lockActions.pause || command.type === lockActions.play) {
      setFocusMinutes(commandFocusMinutes);
      setTimerMode(commandTimerMode);
      setCompletedFocusCount(commandCompletedFocusCount);
      setRemaining(commandRemaining);
      setTask(typeof command.task === 'string' ? command.task.slice(0, MAX_TASK_LENGTH) : '');
      setStatus(command.type === lockActions.pause ? 'paused' : 'running');
      return;
    }
    const duration =
      commandTimerMode === TIMER_MODES.focus
        ? Math.max(0, commandFocusMinutes * 60 - commandRemaining)
        : 0;
    if (duration) {
      const entry = {
        id: createSessionId(),
        task:
          typeof command.task === 'string' && command.task.trim()
            ? command.task.trim()
            : t.defaultTask,
        duration,
        completedAt: new Date().toISOString(),
      };
      const database = await getDatabase();
      await database.runAsync(
        'INSERT INTO sessions (id, task, duration, completed_at, study_day, short_breaks, long_breaks) VALUES (?, ?, ?, ?, ?, ?, ?)',
        entry.id,
        entry.task,
        entry.duration,
        entry.completedAt,
        studyDayFor(entry.completedAt),
        0,
        0,
      );
      await reloadProgress();
    }
    setFocusMinutes(commandFocusMinutes);
    setTimerMode(TIMER_MODES.focus);
    setCompletedFocusCount(commandCompletedFocusCount);
    setRemaining(commandFocusMinutes * 60);
    setTask('');
    setStatus('idle');
    setTab('progress');
    await SecureStore.deleteItemAsync(TIMER_KEY);
    await clearLockScreenTimer();
  }, [focusMinutes, reloadProgress, t.defaultTask]);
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
            timerMode={timerMode}
          />
        )}
        {tab === 'progress' && (
          <ProgressScreen
            colors={colors}
            filteredSessions={filteredSessions}
            hasMoreSessions={hasMoreSessions}
            isNextDisabled={isNextDisabled}
            language={language}
            onClear={clearPeriod}
            onLoadMore={loadMoreSessions}
            onOpenSession={setSelectedSession}
            onRemove={removeSession}
            onSetPeriodMode={setPeriodMode}
            onShareSummary={shareSummary}
            onShiftPeriod={shiftPeriod}
            periodMode={periodMode}
            periodSessionCount={periodSessionCount}
            periodSeconds={periodSeconds}
            selectedDate={selectedDate}
            streak={streak}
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
            onChangeVibrate={changeVibrate}
            onOpenNameEditor={openNameEditor}
            onOpenPomodoro={openPomodoroSettings}
            onToggleLanguageMenu={toggleLanguageMenu}
            shortBreakMinutes={shortBreakMinutes}
            styles={styles}
            t={t}
            totalSeconds={totalSeconds}
            userName={userName}
            vibrateOnFinish={vibrateOnFinish}
          />
        )}
      </Animated.View>
      <ViewShot
        ref={summaryCardRef}
        collapsable={false}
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
              [t.focusDuration, 'focusMinutes'],
              [t.shortBreak, 'shortBreakMinutes'],
              [t.longBreak, 'longBreakMinutes'],
              [t.longBreakInterval, 'longBreakInterval'],
            ].map(([label, key]) => (
              <View key={key} style={styles.durationRow}>
                <Text style={styles.durationLabel}>{label}</Text>
                <TextInput
                  value={pomodoroDraft[key]}
                  onChangeText={(text) => updatePomodoroDraft(key, text)}
                  keyboardType="number-pad"
                  selectTextOnFocus
                  style={styles.durationInput}
                />
                <Text numberOfLines={1} style={styles.durationUnit}>
                  {key === 'longBreakInterval' ? t.focuses : t.minutes}
                </Text>
              </View>
            ))}
            <Text style={styles.durationHintDynamic}>
              {t.longBreakHint.replace(
                '{count}',
                pomodoroDraft.longBreakInterval || String(DEFAULT_LONG_BREAK_INTERVAL),
              )}
            </Text>
            <Pressable onPress={savePomodoroSettings} style={styles.modalDone}>
              <Text style={styles.modalDoneText}>{t.done || 'Done'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        visible={Boolean(selectedSession)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSession(null)}
      >
        <Pressable onPress={() => setSelectedSession(null)} style={styles.modalOverlay}>
          {selectedSession && (
            <Pressable onPress={() => {}} style={styles.sessionDetailCard}>
              <View style={styles.sessionDetailStatus}>
                <Ionicons color={colors.success} name="checkmark-circle" size={20} />
                <Text style={styles.sessionDetailStatusText}>{t.completed}</Text>
              </View>
              <Text numberOfLines={2} style={styles.sessionDetailTitle}>
                {selectedSession.task}
              </Text>
              <Text style={styles.sessionDetailDate}>
                {sessionLabel(new Date(selectedSession.completedAt), t.locale)}
              </Text>
              <View style={styles.sessionDetailMetrics}>
                {[
                  [t.sessionDuration, formatDuration(selectedSession.duration, language)],
                  ...(selectedSession.shortBreaks
                    ? [[t.shortBreak, `${shortBreakMinutes} ${t.minutes}`]]
                    : []),
                  ...(selectedSession.longBreaks
                    ? [[t.longBreak, `${longBreakMinutes} ${t.minutes}`]]
                    : []),
                ].map(([label, value]) => (
                  <View key={label} style={styles.sessionDetailMetric}>
                    <Text style={styles.sessionDetailMetricValue}>{value}</Text>
                    <Text style={styles.sessionDetailMetricLabel}>{label}</Text>
                  </View>
                ))}
              </View>
              <Pressable onPress={() => setSelectedSession(null)} style={styles.modalDone}>
                <Text style={styles.modalDoneText}>{t.close}</Text>
              </Pressable>
            </Pressable>
          )}
        </Pressable>
      </Modal>
      <Modal
        visible={isNameEditorOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsNameEditorOpen(false)}
      >
        <Pressable onPress={() => setIsNameEditorOpen(false)} style={styles.modalOverlay}>
          <Pressable onPress={() => {}} style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.editName}</Text>
            <Text style={styles.onboardingText}>{t.editNamePrompt}</Text>
            <TextInput
              autoFocus
              maxLength={48}
              onChangeText={setNameDraft}
              placeholder={t.editName}
              placeholderTextColor={colors.textSecondary}
              style={styles.onboardingInput}
              value={nameDraft}
            />
            <Pressable
              disabled={!nameDraft.trim()}
              onPress={saveName}
              style={[styles.modalDone, !nameDraft.trim() && styles.onboardingDisabled]}
            >
              <Text style={styles.modalDoneText}>{t.save}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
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
    timerMode: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 11,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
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
    streakRow: {
      alignItems: 'stretch',
      flexDirection: 'row',
      gap: spacing.md,
      marginTop: spacing.md,
    },
    streakCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      flex: 1,
      padding: spacing.md,
    },
    streakValue: { color: colors.primary, fontFamily: 'Manrope_600SemiBold', fontSize: 20 },
    streakText: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
      marginTop: spacing.xs,
    },
    shareSummaryCard: {
      alignItems: 'flex-start',
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      flex: 1,
      flexDirection: 'column',
      gap: spacing.xs,
      justifyContent: 'center',
      padding: spacing.md,
    },
    shareSummary: {
      color: colors.primary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 12,
      textAlign: 'left',
    },
    summaryCapture: {
      height: 360,
      left: -400,
      position: 'absolute',
      top: 0,
      width: 360,
    },
    summaryImageCard: {
      backgroundColor: colors.background,
      borderRadius: radius.lg,
      height: 360,
      justifyContent: 'space-between',
      padding: spacing.xl,
      width: 360,
    },
    summaryImageBrand: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 22,
      letterSpacing: -1.5,
    },
    summaryImageEyebrow: {
      color: colors.primary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 11,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    summaryImageDuration: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 42,
      letterSpacing: -2,
      marginTop: spacing.sm,
    },
    summaryImagePeriod: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_500Medium',
      fontSize: 14,
      marginTop: spacing.xs,
    },
    summaryImageFooter: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
    },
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
      flexShrink: 0,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
      marginLeft: spacing.sm,
      width: 54,
    },
    durationHintDynamic: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 12,
      lineHeight: 18,
      marginTop: spacing.lg,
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
    sessionDetailCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      width: '100%',
    },
    sessionDetailStatus: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
    sessionDetailStatusText: {
      color: colors.success,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 13,
    },
    sessionDetailTitle: {
      color: colors.textPrimary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 20,
      marginTop: spacing.lg,
    },
    sessionDetailDate: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 13,
      marginTop: spacing.xs,
    },
    sessionDetailMetrics: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl },
    sessionDetailMetric: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
      flex: 1,
      padding: spacing.sm,
    },
    sessionDetailMetricValue: {
      color: colors.primary,
      fontFamily: 'Manrope_600SemiBold',
      fontSize: 13,
    },
    sessionDetailMetricLabel: {
      color: colors.textSecondary,
      fontFamily: 'Manrope_400Regular',
      fontSize: 10,
      marginTop: spacing.xs,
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
