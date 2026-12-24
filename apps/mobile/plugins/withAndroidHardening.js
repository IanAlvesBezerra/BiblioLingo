const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Config plugin de hardening para Android:
 * - Define android:allowBackup="false" para evitar cópia do SQLite local em backups ADB/nuvem.
 */
module.exports = function withAndroidHardening(config) {
  return withAndroidManifest(config, (modConfig) => {
    const app = modConfig.modResults.manifest.application?.[0];
    if (app && app.$) {
      app.$['android:allowBackup'] = 'false';
    }
    return modConfig;
  });
};
