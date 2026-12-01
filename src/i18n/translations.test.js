import { languageOptions, translations } from './translations';

describe('translations', () => {
  test('offers the supported languages with their required metadata', () => {
    expect(languageOptions.map(({ code }) => code)).toEqual(['pt', 'en', 'es']);
    languageOptions.forEach((option) => {
      expect(option.label).toBeTruthy();
      expect(option.flag).toBeTruthy();
    });
  });

  test('provides the core labels for every supported language', () => {
    Object.values(translations).forEach((copy) => {
      expect(copy.locale).toBeTruthy();
      expect(copy.start).toBeTruthy();
      expect(copy.pause).toBeTruthy();
      expect(copy.continue).toBeTruthy();
      expect(copy.finish).toBeTruthy();
      expect(copy.defaultTask).toBeTruthy();
      expect(copy.editName).toBeTruthy();
      expect(copy.editNamePrompt).toBeTruthy();
      expect(copy.save).toBeTruthy();
      expect(copy.backupExportPrompt).toBeTruthy();
      expect(copy.backupSaveLocal).toBeTruthy();
      expect(copy.backupShare).toBeTruthy();
      expect(copy.backupSaved).toBeTruthy();
    });
  });
});
