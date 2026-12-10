// Configuración dinámica de Expo.
//
// Lee los valores estáticos de app.json y agrega la API key de Google Maps
// para los builds nativos de Android.
//
// Orden de búsqueda:
//   1. GOOGLE_MAPS_API_KEY (variable de entorno / EAS) — recomendado.
//   2. Fallback: la API key de Firebase en google-services.json, útil para
//      pruebas. Requiere que "Maps SDK for Android" esté habilitado en el
//      proyecto de Google Cloud asociado a Firebase.
//
// En Expo Go el mapa funciona con la key incluida en Expo Go. Para un APK/AAB
// propio conviene definir GOOGLE_MAPS_API_KEY antes de `eas build`.

const { expo } = require('./app.json');

function apiKeyFirebase() {
  try {
    const gs = require('./google-services.json');
    return gs?.client?.[0]?.api_key?.[0]?.current_key;
  } catch {
    return undefined;
  }
}

module.exports = () => {
  const config = JSON.parse(JSON.stringify(expo));
  const apiKey = process.env.GOOGLE_MAPS_API_KEY || apiKeyFirebase();

  if (apiKey) {
    config.android = config.android || {};
    config.android.config = {
      ...(config.android.config || {}),
      googleMaps: {
        ...((config.android.config && config.android.config.googleMaps) || {}),
        apiKey,
      },
    };
  }

  return config;
};
