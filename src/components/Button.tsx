import { Pressable, Text } from 'react-native';
import type { Styles } from '../theme/styles';

type Props = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  styles: Styles;
};

export function Button({ label, onPress, kind = 'primary', disabled, styles }: Props) {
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
