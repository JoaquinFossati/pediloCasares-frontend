import React from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { ShareIntentProvider } from 'expo-share-intent';
import { AuthProvider } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';
import { NotificacionesProvider } from './src/context/NotificacionesContext';
import ShareIntentHandler from './src/components/ShareIntentHandler';
import NotificacionNavigationHandler from './src/components/NotificacionNavigationHandler';
import RootNavigator from './src/navigation';

export default function App() {
  return (
    <ShareIntentProvider>
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {/*
        Layout global (orden vertical):
        1) STATUS BAR del sistema (hora/wifi/batería/señal)
        2) TOP APP BAR / Header de Pintó
        3) MAIN CONTENT
        4) BOTTOM NAVIGATION BAR de Pintó
        5) SYSTEM NAVIGATION BAR (botones/gestos del celular)

        initialMetrics evita que en el primer render los insets vengan en 0
        (que causaba que el header se superponga con la status bar).
      */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AuthProvider>
          <NotificacionesProvider>
            <CartProvider>
              {/* Translucent + edge-to-edge: la app dibuja bajo las barras del sistema
                  y nosotros reservamos el espacio con safe-area insets. */}
              <StatusBar style="dark" translucent backgroundColor="transparent" />
              <RootNavigator />
              <ShareIntentHandler />
              <NotificacionNavigationHandler />
            </CartProvider>
          </NotificacionesProvider>
        </AuthProvider>
      </KeyboardAvoidingView>
      <Toast />
    </SafeAreaProvider>
    </ShareIntentProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
