import { Dimensions, Platform, StatusBar } from 'react-native';

/**
 * Utilidades de layout responsivo para toda la app.
 *
 * Orden visual esperado (de arriba a abajo):
 * 1) Status bar del sistema (hora, wifi, batería)  -> espacio reservado por topInset
 * 2) Top App Bar / Header de la app                 -> contenido del header
 * 3) Main content                                   -> flex: 1
 * 4) Bottom Navigation Bar de la app                -> tab bar
 * 5) System Navigation Bar / gesture bar            -> espacio reservado por bottomInset
 */
export const getWindowDimensions = () => {
  const { width, height } = Dimensions.get('window');
  return { width, height };
};

/** Escala de tamaños: 1 en un celular de 390dp de ancho. */
export const getLayoutScale = () => {
  const { width } = getWindowDimensions();
  const scale = width / 390;
  return Math.min(1.15, Math.max(0.86, scale));
};

/** Escala para fuentes: limita variaciones extremas. */
export const getFontScale = () => {
  const scale = Dimensions.get('window').fontScale || 1;
  return Math.min(1.15, Math.max(0.9, scale));
};

/**
 * Inset superior real.
 * En Android edge-to-edge `insets.top` debería venir bien, pero en algunos
 * dispositivos/renders iniciales puede venir 0: usamos StatusBar.currentHeight
 * como piso para NUNCA superponer la status bar del sistema.
 */
export const getTopInset = (insetsTop = 0) => {
  const androidStatusBar = Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0;
  return Math.max(0, insetsTop || 0, androidStatusBar);
};

/**
 * Inset inferior real (gesture bar / botones del sistema).
 * No forzamos un mínimo artificial: si es 0 (botones físicos) no sumamos espacio.
 */
export const getBottomInset = (insetsBottom = 0) => Math.max(0, insetsBottom || 0);

/** Alto del contenido del header (sin contar el safe area top). */
export const getHeaderContentHeight = () => {
  const s = getLayoutScale();
  return Math.round(58 * s);
};

/** Alto total del header incluyendo status bar / notch. */
export const getTotalHeaderHeight = (topInset = 0) => {
  return Math.round(getTopInset(topInset) + getHeaderContentHeight());
};

/** Parte fija de la tab bar (sin contar el inset inferior). */
export const getTabBarContentHeight = () => {
  const s = getLayoutScale();
  return Math.round(56 * s);
};

/**
 * Alto total de la tab bar incluyendo la barra de gestos.
 * La tab bar queda ARRIBA de la system navigation bar.
 */
export const getTabBarHeight = (bottomInset = 0) => {
  return Math.round(getTabBarContentHeight() + getBottomInset(bottomInset));
};

/** Padding inferior para contenido cuando NO hay tab bar visible. */
export const getBottomContentPadding = (bottomInset = 0, extra = 16) => {
  return Math.round(extra + getBottomInset(bottomInset));
};

/**
 * Estilo de la tab bar inferior.
 * React Navigation reserva el inset inferior, pero en algunos celulares la
 * system navigation bar quedaba superpuesta 1px. Sumamos un pequeño "lift"
 * (3px) al alto y padding inferior para que iconos/labels queden siempre por
 * encima de la barra del sistema.
 */
export const TAB_BAR_LIFT = 3;
export const getTabBarStyle = (bottomInset = 0) => {
  const bottom = Math.max(0, bottomInset || 0);
  return {
    paddingTop: 4,
    paddingBottom: bottom + TAB_BAR_LIFT,
    height: 49 + bottom + TAB_BAR_LIFT,
  };
};
