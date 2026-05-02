import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Toast from 'react-native-toast-message';
import { DeviceEventEmitter } from 'react-native';
import { API_URL } from '../constants';

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// Adjunta el token en cada request
api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Manejo de 401: intenta renovar token
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refreshToken = await SecureStore.getItemAsync('refreshToken');
        if (!refreshToken) throw new Error('No refresh token');

        const { data } = await axios.post(`${API_URL}/auth/refresh-token`, { refreshToken });
        await SecureStore.setItemAsync('accessToken', data.accessToken);
        await SecureStore.setItemAsync('refreshToken', data.refreshToken);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch {
        await SecureStore.deleteItemAsync('accessToken');
        await SecureStore.deleteItemAsync('refreshToken');
        DeviceEventEmitter.emit('auth:sessionExpired');
      }
    }
    // Error de red o timeout — sin respuesta del servidor
    if (!error.response) {
      Toast.show({
        type: 'error',
        text1: 'Sin conexión',
        text2: 'Verificá tu red o que el servidor esté activo.',
        visibilityTime: 4000,
      });
      return Promise.reject(error);
    }

    // Error interno del servidor (5xx)
    if (error.response.status >= 500) {
      Toast.show({
        type: 'error',
        text1: 'Error del servidor',
        text2: 'Algo falló. Intentá de nuevo en unos segundos.',
        visibilityTime: 4000,
      });
    }

    return Promise.reject(error);
  }
);

export default api;
