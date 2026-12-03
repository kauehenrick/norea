import { memo } from 'react';
import { Text, View } from 'react-native';
import type { Styles } from '../theme/styles';
import type { Translation } from '../types';

type Props = { duration: string; period: string; styles: Styles; t: Translation; userName: string };

export const SummaryShareCard = memo(function SummaryShareCard({
  duration,
  period,
  styles,
  t,
  userName,
}: Props) {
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
