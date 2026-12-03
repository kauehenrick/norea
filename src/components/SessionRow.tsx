import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Styles } from '../theme/styles';
import type { Session, Translation } from '../types';
import { formatDuration, sessionLabel } from '../utils/date';

type Props = {
  item: Session;
  onOpen: (item: Session) => void;
  onRemove: (id: string) => void;
  styles: Styles;
  t: Translation;
};

export const SessionRow = memo(function SessionRow({ item, onOpen, onRemove, styles, t }: Props) {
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
        {formatDuration(item.duration)}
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
