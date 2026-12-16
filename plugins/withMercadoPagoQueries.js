const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Declara el paquete de MercadoPago en <queries> para que Android 11+
 * permita abrir la app instalada desde la app (IntentLauncher.openApplication).
 */
module.exports = function withMercadoPagoQueries(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const existing = manifest.queries || [];
    const already = existing.some((q) =>
      (q.package || []).some((p) => p.$ && p.$['android:name'] === 'com.mercadopago.wallet')
    );
    if (!already) {
      manifest.queries = [
        ...existing,
        { package: [{ $: { 'android:name': 'com.mercadopago.wallet' } }] },
      ];
    }
    return config;
  });
};
