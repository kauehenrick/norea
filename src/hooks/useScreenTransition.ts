import { useCallback, useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';

const animate = (
  value: Animated.Value,
  toValue: number,
  easing: (t: number) => number,
  duration: number,
) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });

/** Fades the active screen in whenever `key` changes; `fadeOut` plays the exit before a switch. */
export function useScreenTransition(key: string) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [offset] = useState(() => new Animated.Value(0));
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    opacity.setValue(0);
    offset.setValue(8);
    setIsAnimating(true);
    Animated.parallel([
      animate(opacity, 1, Easing.out(Easing.cubic), 180),
      animate(offset, 0, Easing.out(Easing.cubic), 180),
    ]).start(() => setIsAnimating(false));
  }, [key, offset, opacity]);

  const fadeOut = useCallback(
    () =>
      new Promise<void>((resolve) => {
        setIsAnimating(true);
        Animated.parallel([
          animate(opacity, 0, Easing.in(Easing.cubic), 140),
          animate(offset, -8, Easing.in(Easing.cubic), 140),
        ]).start(() => resolve());
      }),
    [offset, opacity],
  );

  return {
    // Android fades each child separately unless the screen is composited as one layer, so
    // overlapping views (like a Switch thumb over its track) blend into a different color mid-fade.
    // Only during the animation: a permanent offscreen layer would cost on every timer tick.
    layerProps: {
      needsOffscreenAlphaCompositing: isAnimating,
      renderToHardwareTextureAndroid: isAnimating,
    },
    style: { opacity, transform: [{ translateY: offset }] },
    fadeOut,
  };
}
