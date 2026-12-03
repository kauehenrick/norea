import { Modal, Pressable, Text, TextInput } from 'react-native';
import { MAX_NAME_LENGTH } from '../constants';
import type { Styles } from '../theme/styles';
import type { ColorTokens } from '../theme/tokens';

type Props = {
  colors: ColorTokens;
  confirmLabel: string;
  onChange: (value: string) => void;
  /** Omit to make the modal mandatory (onboarding). */
  onClose?: () => void;
  onSave: () => void;
  placeholder: string;
  prompt: string;
  styles: Styles;
  title: string;
  value: string;
  visible: boolean;
};

export function NameModal({
  colors,
  confirmLabel,
  onChange,
  onClose,
  onSave,
  placeholder,
  prompt,
  styles,
  title,
  value,
  visible,
}: Props) {
  const isEmpty = !value.trim();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        disabled={!onClose}
        onPress={onClose}
        style={[styles.modalOverlay, !onClose && styles.onboardingOverlay]}
      >
        <Pressable onPress={() => {}} style={styles.modalCard}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.onboardingText}>{prompt}</Text>
          <TextInput
            autoFocus
            maxLength={MAX_NAME_LENGTH}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={colors.textSecondary}
            style={styles.onboardingInput}
            value={value}
          />
          <Pressable
            disabled={isEmpty}
            onPress={onSave}
            style={[styles.modalDone, isEmpty && styles.onboardingDisabled]}
          >
            <Text style={styles.modalDoneText}>{confirmLabel}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
