import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useAuth } from '../../context/AuthContext';
import { chatAPI } from '../../api';
import { useSocket } from '../../hooks/useSocket';
import { COLORS } from '../../constants';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';

const ChatScreen = ({ route, navigation }) => {
  const { pedidoId, numeroPedido, canal = 'cliente_comercio', titulo } = route.params;
  const { user } = useAuth();
  const { connect, disconnect } = useSocket();

  const [mensajes, setMensajes]     = useState([]);
  const [texto, setTexto]           = useState('');
  const [loading, setLoading]       = useState(true);
  const [escribiendo, setEscribiendo] = useState(null);
  const socketRef                   = useRef(null);
  const listRef                     = useRef(null);
  const typingTimer                 = useRef(null);

  const fetchHistorial = async () => {
    try {
      const { data } = await chatAPI.historial(pedidoId, { canal });
      setMensajes(data.rows || data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistorial();

    const setup = async () => {
      const socket = await connect();
      if (!socket) return;
      socketRef.current = socket;

      socket.emit('chat:unirse', { pedidoId, canal });

      socket.on('chat:nuevo-mensaje', (msg) => {
        setMensajes(prev => [...prev, msg]);
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
      });

      socket.on('chat:escribiendo', ({ nombre }) => {
        setEscribiendo(nombre);
      });

      socket.on('chat:dejo-escribir', () => {
        setEscribiendo(null);
      });
    };

    setup();

    return () => {
      socketRef.current?.emit('chat:salir', { pedidoId, canal });
      socketRef.current?.off('chat:nuevo-mensaje');
      socketRef.current?.off('chat:escribiendo');
      socketRef.current?.off('chat:dejo-escribir');
      disconnect();
    };
  }, [pedidoId]);

  const handleSend = () => {
    if (!texto.trim() || !socketRef.current) return;
    socketRef.current.emit('chat:mensaje', { pedidoId, canal, mensaje: texto.trim() });
    setTexto('');
    socketRef.current.emit('chat:dejo-escribir', { pedidoId });
  };

  const handleTyping = (val) => {
    setTexto(val);
    if (!socketRef.current) return;

    socketRef.current.emit('chat:escribiendo', { pedidoId, canal });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socketRef.current?.emit('chat:dejo-escribir', { pedidoId, canal });
    }, 2000);
  };

  const renderMensaje = ({ item }) => {
    const esMio = item.remitenteId === user?.id;
    const hora  = new Date(item.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    return (
      <View style={[styles.burbuja, esMio ? styles.burbujaPropia : styles.burbujaAjena]}>
        {!esMio && (
          <Text style={styles.remitente}>{item.remitente?.nombre}</Text>
        )}
        <Text style={[styles.mensajeTexto, esMio && styles.mensajeTextoPropio]}>{item.mensaje}</Text>
        <Text style={[styles.hora, esMio && styles.horaPropia]}>{hora}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>{titulo || 'Chat del pedido'}</Text>
          {user?.rol !== 'cliente' && numeroPedido ? (
            <Text style={styles.headerSub}>#{numeroPedido}</Text>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <FlatList keyboardShouldPersistTaps="handled"
          ref={listRef}
          data={mensajes}
          keyExtractor={m => m.id}
          renderItem={renderMensaje}
          contentContainerStyle={styles.lista}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Text style={styles.emptyChatText}>No hay mensajes aún. ¡Empezá la conversación!</Text>
            </View>
          }
        />
      )}

      {escribiendo && (
        <Text style={styles.escribiendo}>{escribiendo} está escribiendo...</Text>
      )}

      <KeyboardAvoidingView behavior="padding">
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={texto}
            onChangeText={handleTyping}
            placeholder="Escribir mensaje..."
            placeholderTextColor={COLORS.gray}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendBtn, !texto.trim() && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!texto.trim()}
          >
            <Text style={styles.sendIcon}>➤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:     { padding: 4, marginRight: 12 },
  backIcon:    { fontSize: 22, color: COLORS.textPrimary },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  headerSub:   { fontSize: 12, color: COLORS.textSecondary },
  lista:       { padding: 16, paddingBottom: 8 },
  burbuja:     { maxWidth: '80%', borderRadius: 16, padding: 12, marginBottom: 8 },
  burbujaPropia: { backgroundColor: COLORS.primary, alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  burbujaAjena:  { backgroundColor: COLORS.white, alignSelf: 'flex-start', borderBottomLeftRadius: 4, elevation: 1 },
  remitente:   { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 4 },
  mensajeTexto: { fontSize: 15, color: COLORS.textPrimary, lineHeight: 20 },
  mensajeTextoPropio: { color: COLORS.white },
  hora:        { fontSize: 10, color: COLORS.textSecondary, marginTop: 4, alignSelf: 'flex-end' },
  horaPropia:  { color: 'rgba(255,255,255,0.7)' },
  escribiendo: { fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic', paddingHorizontal: 16, paddingBottom: 4 },
  inputRow:    { flexDirection: 'row', alignItems: 'flex-end', padding: 12, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.grayLight, gap: 8 },
  input:       { flex: 1, backgroundColor: COLORS.grayLight, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: COLORS.textPrimary, maxHeight: 100 },
  sendBtn:     { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  sendBtnDisabled: { backgroundColor: COLORS.grayMid },
  sendIcon:    { color: COLORS.white, fontSize: 18 },
  emptyChat:   { alignItems: 'center', paddingTop: 40 },
  emptyChatText: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center' },
});

export default ChatScreen;
