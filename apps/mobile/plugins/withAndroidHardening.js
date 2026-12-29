const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Config plugin de hardening para Android:
 * - Define android:allowBackup="false" e android:fullBackupContent="false" para evitar cópia do SQLite local em backups ADB/nuvem.
 * - Define android:usesCleartextTraffic="false" para bloquear tráfego HTTP sem TLS em produção.
 */
module.exports = function withAndroidHardening(config) {
  return withAndroidManifest(config, (modConfig) => {
    const app = modConfig.modResults.manifest.application?.[0];
    if (app && app.$) {
      app.$['android:allowBackup'] = 'false';
      app.$['android:fullBackupContent'] = 'false';
      app.$['android:usesCleartextTraffic'] = 'false';
    }
    return modConfig;
  });
};
