import { useEffect, useRef, useCallback } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { consumePendingNotifTarget } from '../utils/notificacionNavigation';

/**
 * Hook para pantallas destino de notificaciones dentro de tabs/stacks.
 * Escucha un target pendiente (pedidoId, etc.) y lo consume una sola vez,
 * tanto si la pantalla ya estaba montada como si se monta al navegar.
 */
const useNotificacionTarget = (tipo, handler) => {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('notif:target', (target) => {
      if (!target || target.tipo !== tipo) return;
      const pending = consumePendingNotifTarget(tipo);
      if (pending) handlerRef.current?.(pending);
    });
    return () => sub.remove();
  }, [tipo]);

  useFocusEffect(useCallback(() => {
    const pending = consumePendingNotifTarget(tipo);
    if (pending) handlerRef.current?.(pending);
  }, [tipo]));
};

export default useNotificacionTarget;
