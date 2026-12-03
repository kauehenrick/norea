import { Modal, Pressable, Text, View } from 'react-native';
import type { Styles } from '../theme/styles';
import type { Session, Translation } from '../types';
import { formatDuration, sessionLabel } from '../utils/date';

type Props = {
  longBreakMinutes: number;
  onClose: () => void;
  session: Session | null;
  shortBreakMinutes: number;
  styles: Styles;
  t: Translation;
};

export function SessionDetailModal({
  longBreakMinutes,
  onClose,
  session,
  shortBreakMinutes,
  styles,
  t,
}: Props) {
  const metrics: [string, string][] = session
    ? [
        [t.sessionDuration, formatDuration(session.duration)],
        ...(session.shortBreaks
          ? [[t.shortBreak, `${shortBreakMinutes} ${t.minutes}`] as [string, string]]
          : []),
        ...(session.longBreaks
          ? [[t.longBreak, `${longBreakMinutes} ${t.minutes}`] as [string, string]]
          : []),
      ]
    : [];
  return (
    <Modal visible={Boolean(session)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={styles.modalOverlay}>
        {session && (
          <Pressable onPress={() => {}} style={styles.sessionDetailCard}>
            <View style={styles.sessionDetailStatus}>
              <View style={styles.sessionDetailStatusIcon}>
                <Text style={styles.sessionDetailStatusIconText}>✓</Text>
              </View>
              <Text style={styles.sessionDetailStatusText}>{t.completed}</Text>
            </View>
            <Text numberOfLines={2} style={styles.sessionDetailTitle}>
              {session.task}
            </Text>
            <Text style={styles.sessionDetailDate}>
              {sessionLabel(new Date(session.completedAt), t.locale)}
            </Text>
            <View style={styles.sessionDetailMetrics}>
              {metrics.map(([label, value]) => (
                <View key={label} style={styles.sessionDetailMetric}>
                  <Text style={styles.sessionDetailMetricValue}>{value}</Text>
                  <Text style={styles.sessionDetailMetricLabel}>{label}</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={onClose} style={styles.modalDone}>
              <Text style={styles.modalDoneText}>{t.close}</Text>
            </Pressable>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}
