import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';
import { WS_URL } from '../constants';

export const useSocket = () => {
  const socketRef = useRef(null);

  const connect = useCallback(async () => {
    if (socketRef.current?.connected) return socketRef.current;

    const token = await SecureStore.getItemAsync('accessToken');
    if (!token) return null;

    socketRef.current = io(WS_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnectionAttempts: 5,
    });

    return socketRef.current;
  }, []);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  useEffect(() => {
    return () => { socketRef.current?.disconnect(); };
  }, []);

  return { connect, disconnect, socketRef };
};

export const usePedidoSocket = (pedidoId, onEstadoCambiado) => {
  const { connect, disconnect } = useSocket();

  useEffect(() => {
    if (!pedidoId) return;

    let socket;
    const setup = async () => {
      socket = await connect();
      if (!socket) return;

      socket.emit('chat:unirse', { pedidoId });

      socket.on('pedido:estado-actualizado', (data) => {
        if (data.pedidoId === pedidoId) {
          onEstadoCambiado?.(data);
        }
      });
    };

    setup();

    return () => {
      socket?.off('pedido:estado-actualizado');
      disconnect();
    };
  }, [pedidoId]);
};
