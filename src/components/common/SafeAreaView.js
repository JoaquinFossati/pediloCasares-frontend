import React from 'react';
import { StyleSheet } from 'react-native';
import {
  SafeAreaView as RNSafeAreaView,
  useSafeAreaInsets,
  useSafeAreaInsets as useLayoutInsets,
} from 'react-native-safe-area-context';

/**
 * SafeAreaView usado por TODAS las pantallas.
 *
 * Regla de layout (orden vertical):
 * 1) STATUS BAR del sistema          -> la reserva el header o el edge top
 * 2) TOP APP BAR / Header de la app   -> LogoHeader (tabs) o header local (detalle)
 * 3) MAIN CONTENT                     -> contenido de la pantalla
 * 4) BOTTOM NAVIGATION BAR de la app  -> tab bar (solo pantallas de tabs)
 * 5) SYSTEM NAVIGATION BAR            -> la reserva el tab bar o el edge bottom
 *
 * - edges={[]}   => pantalla dentro de TAB: el Top App Bar ya reserva top y la
 *                  Bottom Tab Bar ya reserva bottom. NO agregar insets acá
 *                  (evita doble espacio y "contenido chico").
 * - edges undefined => pantalla de detalle/stack SIN tab bar: reservar top y
 *                  bottom para no chocar con barras del sistema.
 * - edges explícitos => se respetan tal cual.
 */
const SafeAreaView = ({ children, style, edges, ...props }) => {
  const resolvedEdges =
    edges === undefined ? ['top', 'bottom'] :
    Array.isArray(edges) && edges.length === 0 ? [] :
    edges;

  return (
    <RNSafeAreaView
      style={[styles.flex, style]}
      edges={resolvedEdges}
      {...props}
    >
      {children}
    </RNSafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

export { useSafeAreaInsets, useLayoutInsets };
export default SafeAreaView;
