const fs = require('fs');
const path = require('path');

/**
 * Configuração dinâmica do Expo que estende `app.json`.
 *
 * Em builds no EAS, o `google-services.json` é injetado via variável de ambiente
 * do tipo File (`GOOGLE_SERVICES_JSON`), sem precisar versionar o arquivo no Git.
 * Localmente, caso `apps/mobile/google-services.json` exista no disco, ele é usado
 * automaticamente como fallback.
 */
module.exports = ({ config }) => {
  const localGoogleServicesPath = path.resolve(__dirname, 'google-services.json');
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ||
    (fs.existsSync(localGoogleServicesPath) ? './google-services.json' : undefined);

  return {
    ...config,
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
