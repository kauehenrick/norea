const supportedLanguages = new Set(['pt', 'en', 'es']);

export const languageFromLocale = (locale) => {
  const language = String(locale ?? '')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];

  return supportedLanguages.has(language) ? language : 'pt';
};

export const getDeviceLanguage = (
  resolveLocale = () => Intl.DateTimeFormat().resolvedOptions().locale,
) => {
  try {
    return languageFromLocale(resolveLocale());
  } catch {
    return 'pt';
  }
};
