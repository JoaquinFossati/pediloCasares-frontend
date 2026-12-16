import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { Platform, DeviceEventEmitter } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { authAPI, usuariosAPI } from '../api';

// Configura cómo se muestran las notificaciones cuando la app está en primer plano
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge:  true,
  }),
});

export async function registrarPushToken() {
  try {
    // En Expo Go con SDK 53, Android Push fue removido. Solo funciona en dev builds.
    const isExpoGo = Constants.appOwnership === 'expo';
    if (isExpoGo && Platform.OS === 'android') return;

    // Android requiere el canal ANTES de pedir permisos / obtener el token
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Pintó',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2D6CDF',
        sound: 'default',
      });
    }

    // Solo funciona en dispositivos físicos (no en simuladores)
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;

    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') return; // Usuario denegó los permisos

    // Obtener el token Expo Push
    const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (token) {
      await usuariosAPI.guardarFcmToken({ fcmToken: token });
    }
  } catch (err) {
    // No rompemos la app si falla el registro de push
    console.warn('[push] No se pudo registrar el token:', err?.message || err);
  }
}

const AuthContext = createContext(null);

const initialState = {
  user: null,
  isLoading: true,
  isAuthenticated: false,
};

const reducer = (state, action) => {
  switch (action.type) {
    case 'SET_USER':
      return { ...state, user: action.payload, isAuthenticated: true, isLoading: false };
    case 'CLEAR_USER':
      return { ...state, user: null, isAuthenticated: false, isLoading: false };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    default:
      return state;
  }
};

export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, initialState);

  // Cierre de sesión forzado cuando el refresh token vence
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('auth:sessionExpired', () => {
      dispatch({ type: 'CLEAR_USER' });
    });
    return () => sub.remove();
  }, []);

  // Restaurar sesión al iniciar
  useEffect(() => {
    const restore = async () => {
      try {
        const token = await SecureStore.getItemAsync('accessToken');
        if (token) {
          const { data } = await usuariosAPI.perfil();
          dispatch({ type: 'SET_USER', payload: data });
          registrarPushToken();
        } else {
          dispatch({ type: 'CLEAR_USER' });
        }
      } catch {
        await SecureStore.deleteItemAsync('accessToken');
        await SecureStore.deleteItemAsync('refreshToken');
        dispatch({ type: 'CLEAR_USER' });
      }
    };
    restore();
  }, []);

  const login = async (email, password) => {
    const { data } = await authAPI.login({ email, password });
    await SecureStore.setItemAsync('accessToken', data.accessToken);
    await SecureStore.setItemAsync('refreshToken', data.refreshToken);
    dispatch({ type: 'SET_USER', payload: data.user });
    registrarPushToken();
    return data.user;
  };

  const register = async (userData) => {
    const { data } = await authAPI.register(userData);
    if (data.pending) return { pending: true };
    await SecureStore.setItemAsync('accessToken', data.accessToken);
    await SecureStore.setItemAsync('refreshToken', data.refreshToken);
    dispatch({ type: 'SET_USER', payload: data.user });
    registrarPushToken();
    return { user: data.user };
  };

  const logout = async () => {
    try { await authAPI.logout(); } catch {}
    await SecureStore.deleteItemAsync('accessToken');
    await SecureStore.deleteItemAsync('refreshToken');
    dispatch({ type: 'CLEAR_USER' });
  };

  const updateUser = (updates) => {
    dispatch({ type: 'SET_USER', payload: { ...state.user, ...updates } });
  };

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
};
