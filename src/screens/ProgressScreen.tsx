import { memo, useCallback, useMemo } from 'react';
import { FlatList, type ListRenderItem, Pressable, Text, View } from 'react-native';
import { SessionRow } from '../components/SessionRow';
import type { Styles } from '../theme/styles';
import type { PeriodMode, Session, Translation } from '../types';
import { formatDuration, periodLabel } from '../utils/date';

type Props = {
  sessions: Session[];
  isNextDisabled: boolean;
  hasMoreSessions: boolean;
  onClear: () => void;
  onLoadMore: () => void;
  onOpenSession: (session: Session) => void;
  onRemove: (id: string) => void;
  onSetPeriodMode: (mode: PeriodMode) => void;
  onShareSummary: () => void;
  onShiftPeriod: (direction: number) => void;
  periodMode: PeriodMode;
  periodSessionCount: number;
  periodSeconds: number;
  selectedDate: Date;
  streak: number;
  styles: Styles;
  t: Translation;
};

export const ProgressScreen = memo(function ProgressScreen({
  sessions,
  isNextDisabled,
  hasMoreSessions,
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
}: Props) {
  const renderSession = useCallback<ListRenderItem<Session>>(
    ({ item }) => (
      <SessionRow item={item} onOpen={onOpenSession} onRemove={onRemove} styles={styles} t={t} />
    ),
    [onOpenSession, onRemove, styles, t],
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
          <Text style={styles.statValue}>{formatDuration(periodSeconds)}</Text>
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
          <Text style={styles.shareSummaryIcon}>↗</Text>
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
        data={sessions}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        onEndReached={hasMoreSessions ? onLoadMore : undefined}
        onEndReachedThreshold={0.5}
        contentContainerStyle={sessions.length ? styles.list : styles.emptyList}
        ListEmptyComponent={emptyComponent}
        renderItem={renderSession}
      />
    </View>
  );
});
