import { Dimensions, Platform } from 'react-native';

/**
 * Utilidades de layout responsivo para toda la app.
 * Centraliza el cálculo de insets/alturas para que header y tab bar se
 * comporten igual en celulares chicos, grandes y con notch/gesture bar.
 */

export const getWindowDimensions = () => {
  const { width, height } = Dimensions.get('window');
  return { width, height };
};

/** Escala de fuentes/tamaños: 1 en un celular de 390dp de ancho. */
export const getLayoutScale = () => {
  const { width } = getWindowDimensions();
  const scale = width / 390;
  return Math.min(1.15, Math.max(0.86, scale));
};

/** Escala para fuentes: respeta el factor del sistema y lo limita. */
export const getFontScale = () => {
  const scale = Platform.select({ ios: Dimensions.get('window').fontScale, default: 1 }) || 1;
  return Math.min(1.2, Math.max(0.9, scale));
};

/** Alto del contenido del header (sin contar el safe area top). */
export const getHeaderContentHeight = () => {
  const s = getLayoutScale();
  return Math.round(56 * s);
};

/** Alto total del header incluyendo status bar / notch. */
export const getTotalHeaderHeight = (topInset) => {
  const statusBar = typeof topInset === 'number' ? topInset : Platform.OS === 'android' ? 24 : 0;
  return Math.round(statusBar + getHeaderContentHeight());
};

/** Parte fija de la tab bar (sin contar el inset inferior). */
export const getTabBarContentHeight = () => {
  const s = getLayoutScale();
  return Math.round(48 * s);
};

/** Alto total de la tab bar incluyendo la barra de gestos. */
export const getTabBarHeight = (bottomInset = 0) => {
  const b = typeof bottomInset === 'number' ? bottomInset : 0;
  return Math.round(getTabBarContentHeight() + Math.max(6, b));
};

/** Padding inferior para el contenido que no tiene tab bar. */
export const getBottomContentPadding = (bottomInset = 0) => {
  return Math.round(16 + (bottomInset || 0));
};
