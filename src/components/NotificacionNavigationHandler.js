import { useEffect, useRef, useState, useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { navigationRef } from '../navigation/navigationRef';
import { navegarNotificacion } from '../utils/notificacionNavigation';

const STORAGE_KEY = 'notif_response_handled';

/**
 * Escucha cuando el usuario toca una notificación push (app abierta, en
 * segundo plano o cerrada) y navega a la pantalla correspondiente según el
 * rol y el `data` que manda el backend.
 */
const NotificacionNavigationHandler = () => {
  const { user, isLoading, isAuthenticated } = useAuth();
  const [pendingNotif, setPendingNotif] = useState(null);
  const handledRef = useRef(new Set());

  const processResponse = useCallback(async (response) => {
    if (!response) return;
    const id = response?.notification?.request?.identifier;
    if (id) {
      if (handledRef.current.has(id)) return;
      handledRef.current.add(id);
      try {
        const lastHandled = await AsyncStorage.getItem(STORAGE_KEY);
        if (lastHandled === id) return;
        await AsyncStorage.setItem(STORAGE_KEY, id);
      } catch {}
    }
    const content = response?.notification?.request?.content || {};
    const data = content?.data || {};
    setPendingNotif({ data, titulo: content?.title || '' });
  }, []);

  useEffect(() => {
    let sub;
    try {
      sub = Notifications.addNotificationResponseReceivedListener(processResponse);
    } catch (err) {
      console.warn('[notificacion] listener error:', err?.message || err);
    }

    (async () => {
      try {
        const response = await Notifications.getLastNotificationResponseAsync?.();
        if (!response) return;
        const id = response?.notification?.request?.identifier;
        if (id) {
          const lastHandled = await AsyncStorage.getItem(STORAGE_KEY);
          if (lastHandled === id) return;
        }
        processResponse(response);
      } catch {}
    })();

    return () => {
      try { sub?.remove?.(); } catch {}
    };
  }, [processResponse]);

  useEffect(() => {
    if (!pendingNotif) return;
    if (isLoading) return;
    if (!isAuthenticated || !user?.rol) {
      setPendingNotif(null);
      return;
    }

    let cancelled = false;
    let tries = 0;
    const go = () => {
      if (cancelled) return;
      if (!navigationRef.isReady()) {
        if (tries++ < 40) {
          setTimeout(go, 200);
        } else {
          setPendingNotif(null);
        }
        return;
      }
      const notif = pendingNotif;
      setPendingNotif(null);
      navegarNotificacion(navigationRef, notif, user.rol);
    };
    go();

    return () => { cancelled = true; };
  }, [pendingNotif, isLoading, isAuthenticated, user]);

  return null;
};

export default NotificacionNavigationHandler;
