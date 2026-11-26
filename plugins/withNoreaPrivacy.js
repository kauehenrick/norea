const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withNoreaPrivacy(config) {
  return withAndroidManifest(config, (nextConfig) => {
    const application = nextConfig.modResults.manifest.application?.[0];
    if (application?.$) application.$['android:allowBackup'] = 'false';
    return nextConfig;
  });
};
