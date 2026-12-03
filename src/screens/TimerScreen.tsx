import { memo, useEffect, useState } from 'react';
import { Animated, Text, TextInput, View } from 'react-native';
import { Button } from '../components/Button';
import { MAX_TASK_LENGTH } from '../constants';
import type { Styles } from '../theme/styles';
import type { ColorTokens } from '../theme/tokens';
import type { TimerMode, TimerStatus, Translation } from '../types';
import { formatTime } from '../utils/date';
import { TIMER_MODES } from '../utils/pomodoro';

type Props = {
  colors: ColorTokens;
  finish: () => void;
  onTaskChange: (task: string) => void;
  onToggle: () => void;
  remaining: number;
  status: TimerStatus;
  styles: Styles;
  t: Translation;
  task: string;
  timerMode: TimerMode;
};

export const TimerScreen = memo(function TimerScreen({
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
}: Props) {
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
