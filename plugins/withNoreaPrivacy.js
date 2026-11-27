const {
  withAndroidManifest,
  withDangerousMod,
  withGradleProperties,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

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
    // O WorkManager interno do Notifee instancia seu banco por nome em runtime.
    // O R8 remove essa implementação no APK release e impede o app de iniciar.
    setGradleProperty(nextConfig.modResults, 'android.enableMinifyInReleaseBuilds', 'false');
    setGradleProperty(
      nextConfig.modResults,
      'android.enableShrinkResourcesInReleaseBuilds',
      'false',
    );

    // Mantém a instalação compatível com aparelhos Android de página de 16 KB.
    setGradleProperty(nextConfig.modResults, 'expo.useLegacyPackaging', 'true');
    return nextConfig;
  });
  return withDangerousMod(config, [
    'android',
    async (nextConfig) => {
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
