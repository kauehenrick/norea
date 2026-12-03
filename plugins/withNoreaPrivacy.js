const {
  withAndroidManifest,
  withDangerousMod,
  withGradleProperties,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PROGUARD_MARKER = '# norea: keep rules';
// O WorkManager/Room embutidos no Notifee instanciam `*_Impl` por nome em runtime; sem estas
// regras o R8 os remove e o app fecha ao iniciar.
const PROGUARD_RULES = `
${PROGUARD_MARKER}
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.** { *; }
-keep class app.notifee.core.** { *; }
`;

function setGradleProperty(properties, key, value) {
  const property = properties.find((item) => item.key === key);
  if (property) {
    property.value = value;
    return;
  }

  properties.push({ type: 'property', key, value });
}

module.exports = function withNoreaPrivacy(config) {
  config = withAndroidManifest(config, (nextConfig) => {
    const application = nextConfig.modResults.manifest.application?.[0];
    if (application?.$) {
      application.$['android:allowBackup'] = 'false';
      application.$['android:pageSizeCompat'] = 'enabled';
      application['meta-data'] = [
        ...(application['meta-data'] || []).filter(
          (item) => item.$['android:name'] !== 'android.app.shortcuts',
        ),
        {
          $: {
            'android:name': 'android.app.shortcuts',
            'android:resource': '@xml/norea_shortcuts',
          },
        },
      ];
    }
    return nextConfig;
  });
  config = withGradleProperties(config, (nextConfig) => {
    // R8 + remoção de recursos reduzem o APK; as regras em PROGUARD_RULES mantêm o que o Notifee
    // carrega por reflexão.
    setGradleProperty(nextConfig.modResults, 'android.enableMinifyInReleaseBuilds', 'true');
    setGradleProperty(
      nextConfig.modResults,
      'android.enableShrinkResourcesInReleaseBuilds',
      'true',
    );
    // O app só usa PNG; dispensa os decodificadores nativos de GIF e WebP do Fresco.
    setGradleProperty(nextConfig.modResults, 'expo.gif.enabled', 'false');
    setGradleProperty(nextConfig.modResults, 'expo.webp.enabled', 'false');

    // Mantém a instalação compatível com aparelhos Android de página de 16 KB.
    setGradleProperty(nextConfig.modResults, 'expo.useLegacyPackaging', 'true');
    return nextConfig;
  });
  return withDangerousMod(config, [
    'android',
    async (nextConfig) => {
      const proguardFile = path.join(
        nextConfig.modRequest.platformProjectRoot,
        'app/proguard-rules.pro',
      );
      const proguard = fs.existsSync(proguardFile) ? fs.readFileSync(proguardFile, 'utf8') : '';
      if (!proguard.includes(PROGUARD_MARKER)) fs.appendFileSync(proguardFile, PROGUARD_RULES);

      const resourcesDirectory = path.join(
        nextConfig.modRequest.platformProjectRoot,
        'app/src/main/res',
      );
      const xmlDirectory = path.join(resourcesDirectory, 'xml');
      const valuesDirectory = path.join(resourcesDirectory, 'values');
      fs.mkdirSync(xmlDirectory, { recursive: true });
      fs.mkdirSync(valuesDirectory, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDirectory, 'norea_shortcuts.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android"><shortcut android:shortcutId="start_focus" android:enabled="true" android:icon="@mipmap/ic_launcher" android:shortcutShortLabel="@string/norea_shortcut_start_focus"><intent android:action="android.intent.action.VIEW" android:data="norea://focus"/></shortcut></shortcuts>`,
      );
      fs.writeFileSync(
        path.join(valuesDirectory, 'norea_shortcuts.xml'),
        `<?xml version="1.0" encoding="utf-8"?><resources><string name="norea_shortcut_start_focus">Iniciar foco</string></resources>`,
      );
      return nextConfig;
    },
  ]);
};
