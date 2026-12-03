import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Styles } from '../theme/styles';
import { spacing } from '../theme/tokens';
import type { Tab, Translation } from '../types';

type Props = { tab: Tab; onChange: (tab: Tab) => void; styles: Styles; t: Translation };

const TABS: [Tab, string, keyof Translation][] = [
  ['timer', '◷', 'timer'],
  ['progress', '▥', 'progress'],
  ['profile', '◉', 'profile'],
];

export function TabBar({ tab, onChange, styles, t }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { bottom: Math.max(spacing.md, insets.bottom + spacing.sm) }]}>
      {TABS.map(([key, icon, labelKey]) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityLabel={t[labelKey]}
          accessibilityState={{ selected: tab === key }}
          onPress={() => onChange(key)}
          style={[styles.tab, tab === key && styles.tabSelected]}
        >
          <Text style={[styles.tabIcon, tab === key && styles.tabActive]}>{icon}</Text>
        </Pressable>
      ))}
    </View>
  );
}
