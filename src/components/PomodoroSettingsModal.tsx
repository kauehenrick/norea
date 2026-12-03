import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { DEFAULT_LONG_BREAK_INTERVAL } from '../constants';
import type { Styles } from '../theme/styles';
import type { Settings, Translation } from '../types';

export const POMODORO_DURATION_KEYS = [
  'focusMinutes',
  'shortBreakMinutes',
  'longBreakMinutes',
  'longBreakInterval',
] as const satisfies readonly (keyof Settings)[];

export type PomodoroDraft = Record<(typeof POMODORO_DURATION_KEYS)[number], string>;

type Props = {
  draft: PomodoroDraft;
  onChange: (key: keyof PomodoroDraft, value: string) => void;
  onClose: () => void;
  onSave: () => void;
  styles: Styles;
  t: Translation;
  visible: boolean;
};

export function PomodoroSettingsModal({
  draft,
  onChange,
  onClose,
  onSave,
  styles,
  t,
  visible,
}: Props) {
  const rows: [string, keyof PomodoroDraft][] = [
    [t.focusDuration, 'focusMinutes'],
    [t.shortBreak, 'shortBreakMinutes'],
    [t.longBreak, 'longBreakMinutes'],
    [t.longBreakInterval, 'longBreakInterval'],
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{t.settings}</Text>
          {rows.map(([label, key]) => (
            <View key={key} style={styles.durationRow}>
              <Text style={styles.durationLabel}>{label}</Text>
              <TextInput
                value={draft[key]}
                onChangeText={(text) => onChange(key, text)}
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
              draft.longBreakInterval || String(DEFAULT_LONG_BREAK_INTERVAL),
            )}
          </Text>
          <Pressable onPress={onSave} style={styles.modalDone}>
            <Text style={styles.modalDoneText}>{t.done}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
