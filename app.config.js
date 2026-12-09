// Configuración dinámica de Expo.
//
// Lee los valores estáticos de app.json y agrega la API key de Google Maps
// para los builds nativos de Android. La key NUNCA se hardcodea acá:
// se toma de la variable de entorno GOOGLE_MAPS_API_KEY (.env o EAS).
//
// En Expo Go el mapa funciona con la key incluida en Expo Go. Para un APK/AAB
// propio hay que definir GOOGLE_MAPS_API_KEY antes de `eas build`.

const { expo } = require('./app.json');

module.exports = () => {
  const config = JSON.parse(JSON.stringify(expo));
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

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
