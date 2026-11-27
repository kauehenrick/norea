const isProductionVariant = process.env.NOREA_APP_VARIANT === 'production';

module.exports = ({ config }) => ({
  ...config,
  name: isProductionVariant ? config.name : `${config.name} Dev`,
  scheme: isProductionVariant ? config.scheme : `${config.scheme}-dev`,
  android: {
    ...config.android,
    // Builds locais usam outro applicationId para nunca bloquear a instalação do APK assinado.
    package: isProductionVariant ? config.android.package : `${config.android.package}.dev`,
  },
});
