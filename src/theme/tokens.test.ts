import { type ColorTokens, darkColors, lightColors, radius, spacing } from './tokens';

describe('design tokens', () => {
  test('keeps semantic colors available in both themes', () => {
    (
      [
        'background',
        'surface',
        'textPrimary',
        'primary',
        'success',
        'danger',
      ] as (keyof ColorTokens)[]
    ).forEach((key) => {
      expect(lightColors[key]).toMatch(/^#/);
      expect(darkColors[key]).toMatch(/^#/);
    });
  });

  test('uses positive values for spacing and radius', () => {
    expect(Object.values(spacing).every((value) => value > 0)).toBe(true);
    expect(Object.values(radius).every((value) => value > 0)).toBe(true);
  });
});
