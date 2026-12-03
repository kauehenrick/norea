import { memo } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { languageOptions } from '../i18n/translations';
import type { Styles } from '../theme/styles';
import type { ColorTokens } from '../theme/tokens';
import type { Language, Translation } from '../types';
import { formatDuration } from '../utils/date';

type Props = {
  clearEverything: () => void;
  colors: ColorTokens;
  exportBackup: () => void;
  focusMinutes: number;
  importBackup: () => void;
  isDark: boolean;
  language: Language;
  languageMenuOpen: boolean;
  longBreakMinutes: number;
  onChangeDark: (value: boolean) => void;
  onChangeLanguage: (language: Language) => void;
  onChangeVibrate: (value: boolean) => void;
  onOpenNameEditor: () => void;
  onOpenPomodoro: () => void;
  onToggleLanguageMenu: () => void;
  shortBreakMinutes: number;
  styles: Styles;
  t: Translation;
  totalSeconds: number;
  userName: string;
  vibrateOnFinish: boolean;
};

export const ProfileScreen = memo(function ProfileScreen({
  clearEverything,
  colors,
  exportBackup,
  focusMinutes,
  importBackup,
  isDark,
  language,
  languageMenuOpen,
  longBreakMinutes,
  onChangeDark,
  onChangeLanguage,
  onChangeVibrate,
  onOpenNameEditor,
  onOpenPomodoro,
  onToggleLanguageMenu,
  shortBreakMinutes,
  styles,
  t,
  totalSeconds,
  userName,
  vibrateOnFinish,
}: Props) {
  const selectedLanguage = languageOptions.find((option) => option.code === language);
  return (
    <ScrollView contentContainerStyle={styles.profileScreen} showsVerticalScrollIndicator={false}>
      <Text style={styles.eyebrow}>{t.profileEyebrow}</Text>
      <Text style={styles.title}>{t.profile}</Text>
      <Text style={styles.subtitle}>{t.profileSubtitle}</Text>
      <Pressable
        accessibilityLabel={t.editName}
        accessibilityRole="button"
        onPress={onOpenNameEditor}
        style={styles.profileCard}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{userName ? userName.charAt(0).toUpperCase() : '◉'}</Text>
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileName}>{userName || t.profileTitle}</Text>
          <Text style={styles.profileEmail}>{t.profileText}</Text>
        </View>
      </Pressable>
      <View style={styles.profileListGroup}>
        <View style={styles.settingRowList}>
          <View>
            <Text style={styles.settingTitle}>{t.darkMode}</Text>
            <Text style={styles.settingDescription}>{t.darkModeText}</Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={onChangeDark}
            trackColor={{ false: colors.disabled, true: colors.primary }}
            thumbColor={colors.surface}
            accessibilityLabel={t.darkModeAccessibility}
          />
        </View>
        <View style={styles.settingRowList}>
          <Text style={styles.settingTitle}>{t.vibration}</Text>
          <Switch
            value={vibrateOnFinish}
            onValueChange={onChangeVibrate}
            trackColor={{ false: colors.disabled, true: colors.primary }}
            thumbColor={colors.surface}
          />
        </View>
        <View style={styles.languageRow}>
          <Text style={[styles.settingTitle, styles.languageRowTitle]}>{t.language}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.language}
            onPress={onToggleLanguageMenu}
            style={styles.languageTriggerCompact}
          >
            <Text style={styles.languageFlagCompact}>{selectedLanguage?.flag}</Text>
            <View
              style={[
                styles.languageChevronIcon,
                languageMenuOpen && styles.languageChevronIconOpen,
              ]}
            />
          </Pressable>
          {languageMenuOpen && (
            <View style={[styles.languageMenu, styles.languageMenuCompact]}>
              {languageOptions.map((option) => (
                <Pressable
                  key={option.code}
                  accessibilityRole="menuitem"
                  onPress={() => onChangeLanguage(option.code)}
                  style={[
                    styles.languageMenuItem,
                    language === option.code && styles.languageMenuItemSelected,
                  ]}
                >
                  <Text style={styles.languageFlag}>{option.flag}</Text>
                  <Text
                    style={[
                      styles.languageMenuText,
                      language === option.code && styles.languageMenuTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        <Pressable onPress={onOpenPomodoro} style={styles.compactSettingList}>
          <Text style={styles.settingTitle}>{t.settings}</Text>
          <Text style={styles.compactSettingValueSpaced}>
            {focusMinutes} · {shortBreakMinutes} · {longBreakMinutes}
          </Text>
          <Text style={styles.compactChevron}>›</Text>
        </Pressable>
      </View>
      <View style={[styles.profileListGroup, styles.backupGroup]}>
        <View style={styles.listHeading}>
          <Text style={styles.settingTitle}>{t.backupTitle}</Text>
        </View>
        <View style={styles.backupActionsEnhanced}>
          <Pressable onPress={exportBackup} style={styles.backupButton}>
            <Text style={styles.backupButtonText}>{t.backupExport}</Text>
          </Pressable>
          <Pressable onPress={importBackup} style={styles.backupButton}>
            <Text style={styles.backupButtonText}>{t.backupRestore}</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>{t.allFocus}</Text>
        <Text style={styles.totalValue}>{formatDuration(totalSeconds)}</Text>
        <Text style={styles.totalDescription}>{t.accumulated}</Text>
      </View>
      <Pressable onPress={clearEverything} style={styles.deleteAllButton}>
        <Text style={styles.deleteAllText}>{t.deleteAll}</Text>
      </Pressable>
    </ScrollView>
  );
});
