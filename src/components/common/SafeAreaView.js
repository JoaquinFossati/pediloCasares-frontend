import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  SafeAreaView as RNSafeAreaView,
  useSafeAreaInsets,
  useSafeAreaInsets as useLayoutInsets,
} from 'react-native-safe-area-context';

/**
 * SafeAreaView usado por TODAS las pantallas.
 *
 * El header de las tabs ya incluye `insets.top` y la bottom tab bar ya
 * incluye `insets.bottom`, por lo que esos edges se aplican acá solo cuando
 * la pantalla no los está usando. Esto evita el típico "quedó muy arriba" o
 * "quedó muy abajo" al cambiar de teléfono.
 */
const SafeAreaView = ({ children, style, edges, ...props }) => {
  const insets = useSafeAreaInsets();
  let resolvedEdges = edges;

  if (resolvedEdges === undefined) {
    resolvedEdges = Platform.OS === 'android' && insets.top === 0
      ? ['bottom']
      : ['top', 'bottom'];
  }

  // edges={[]} se usa en pantallas con header global: solo aseguramos el
  // bottom para que el contenido no se superponga con la barra de gestos.
  const effectiveEdges = Array.isArray(resolvedEdges) && resolvedEdges.length === 0
    ? ['bottom']
    : resolvedEdges;

  return (
    <RNSafeAreaView
      style={[styles.flex, { flexDirection: 'column' }, style]}
      edges={effectiveEdges}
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
