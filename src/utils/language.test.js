import { getDeviceLanguage, languageFromLocale } from './language';

describe('language utilities', () => {
  test('maps supported device locales to app languages', () => {
    expect(languageFromLocale('pt-BR')).toBe('pt');
    expect(languageFromLocale('en_US')).toBe('en');
    expect(languageFromLocale('es-MX')).toBe('es');
  });

  test('uses Portuguese for unsupported or malformed locales', () => {
    expect(languageFromLocale('fr-FR')).toBe('pt');
    expect(languageFromLocale('')).toBe('pt');
    expect(languageFromLocale(null)).toBe('pt');
  });

  test('reads the device locale and safely falls back to Portuguese', () => {
    expect(getDeviceLanguage()).toBe(
      languageFromLocale(Intl.DateTimeFormat().resolvedOptions().locale),
    );
    expect(getDeviceLanguage(() => 'es-AR')).toBe('es');
    expect(
      getDeviceLanguage(() => {
        throw new Error('Locale unavailable');
      }),
    ).toBe('pt');
  });
});
