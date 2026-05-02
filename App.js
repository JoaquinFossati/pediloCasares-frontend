import React from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { AuthProvider } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';
import { NotificacionesProvider } from './src/context/NotificacionesContext';
import RootNavigator from './src/navigation';

export default function App() {
  return (
    <SafeAreaProvider>
      {/*
        KeyboardAvoidingView global: cubre todas las pantallas, modales y secciones
        de todos los roles sin necesidad de aplicarlo individualmente en cada vista.
        · iOS   → behavior="padding": empuja el contenido hacia arriba con un padding.
        · Android → behavior={undefined}: el SO ya maneja el desplazamiento con
                    softwareKeyboardLayoutMode "pan" configurado en app.json.
      */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AuthProvider>
          <NotificacionesProvider>
            <CartProvider>
              <StatusBar style="auto" />
              <RootNavigator />
            </CartProvider>
          </NotificacionesProvider>
        </AuthProvider>
      </KeyboardAvoidingView>
      <Toast />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
