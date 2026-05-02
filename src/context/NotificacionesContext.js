import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { notificacionesAPI } from '../api';
import { useSocket } from '../hooks/useSocket';
import { useAuth } from './AuthContext';

const NotificacionesContext = createContext({ noLeidas: 0, fetchCount: () => {}, resetCount: () => {} });

export const NotificacionesProvider = ({ children }) => {
  const [noLeidas, setNoLeidas] = useState(0);
  const { user } = useAuth();
  const { connect, disconnect } = useSocket();
  const socketRef = useRef(null);

  const fetchCount = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await notificacionesAPI.contarNoLeidas();
      setNoLeidas(data.count ?? 0);
    } catch {}
  }, [user]);

  const resetCount = useCallback(() => setNoLeidas(0), []);

  // Fetch inicial + socket listener cuando el usuario cambia
  useEffect(() => {
    if (!user) {
      setNoLeidas(0);
      return;
    }

    fetchCount();

    const setupSocket = async () => {
      const socket = await connect();
      if (!socket) return;
      socketRef.current = socket;
      socket.on('notificacion:nueva', () => {
        setNoLeidas(prev => prev + 1);
      });
    };

    setupSocket();

    return () => {
      if (socketRef.current) {
        socketRef.current.off('notificacion:nueva');
        socketRef.current = null;
      }
    };
  }, [user?.id]);

  return (
    <NotificacionesContext.Provider value={{ noLeidas, fetchCount, resetCount }}>
      {children}
    </NotificacionesContext.Provider>
  );
};

export const useNotificaciones = () => useContext(NotificacionesContext);
