import type { Language } from '../i18n/translations';

const supportedLanguages: readonly Language[] = ['pt', 'en', 'es'];

const isLanguage = (value: string): value is Language =>
  (supportedLanguages as readonly string[]).includes(value);

export const languageFromLocale = (locale: unknown): Language => {
  const language =
    String(locale ?? '')
      .trim()
      .toLowerCase()
      .split(/[-_]/)[0] ?? '';
  return isLanguage(language) ? language : 'pt';
};

export const getDeviceLanguage = (
  resolveLocale: () => string = () => Intl.DateTimeFormat().resolvedOptions().locale,
): Language => {
  try {
    return languageFromLocale(resolveLocale());
  } catch {
    return 'pt';
  }
};
