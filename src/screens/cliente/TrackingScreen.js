import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator,
  Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker } from 'react-native-maps';
import { io } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';
import { pedidosAPI } from '../../api';
import { COLORS, WS_URL } from '../../constants';

const PASOS = ['pendiente', 'preparando', 'listo', 'en_entrega', 'entregado'];
const PASO_LABEL = {
  pendiente:  'Pedido recibido',
  preparando: 'Preparando',
  listo:      'Listo para retirar',
  en_entrega: 'En camino',
  entregado:  'Entregado',
};
const PASO_EMOJI = {
  pendiente:  '📋',
  preparando: '👨‍🍳',
  listo:      '✅',
  en_entrega: '🛵',
  entregado:  '🎉',
};

const fp = (n) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: 0 });

const StarRating = ({ value, onChange, disabled }) => (
  <View style={styles.stars}>
    {[1, 2, 3, 4, 5].map(n => (
      <TouchableOpacity key={n} onPress={() => !disabled && onChange(n)} style={styles.starBtn}>
        <Text style={[styles.starIcon, n <= value && styles.starActive]}>★</Text>
      </TouchableOpacity>
    ))}
  </View>
);

const TrackingScreen = ({ route, navigation }) => {
  const { pedidoId } = route.params;
  const [pedido, setPedido]               = useState(null);
  const [loading, setLoading]             = useState(true);
  const [cancelando, setCancelando]       = useState(false);
  const [modalVisible, setModalVisible]   = useState(false);
  const [starDelivery, setStarDelivery]   = useState(0);
  const [starComercio, setStarComercio]   = useState(0);
  const [comentario, setComentario]       = useState('');
  const [enviando, setEnviando]           = useState(false);
  const [deliveryPos, setDeliveryPos]     = useState(null); // { lat, lng }
  const modalShown = useRef(false);
  const socketRef  = useRef(null);
  const mapRef     = useRef(null);

  const checkMostrarModal = useCallback((p) => {
    if (p?.estado === 'entregado' && !p.calificacionComercio && !modalShown.current) {
      modalShown.current = true;
      setModalVisible(true);
    }
  }, []);

  const fetchPedido = useCallback(async () => {
    try {
      const { data } = await pedidosAPI.detalle(pedidoId);
      setPedido(data);
      checkMostrarModal(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [pedidoId, checkMostrarModal]);

  // Socket: tracking del delivery en tiempo real
  useEffect(() => {
    if (!pedidoId) return;
    let socket;

    const setup = async () => {
      const token = await SecureStore.getItemAsync('accessToken');
      if (!token) return;

      socket = io(WS_URL, { auth: { token }, transports: ['websocket'] });
      socketRef.current = socket;

      socket.on('connect', () => {
        socket.emit('pedido:seguir', { pedidoId });
      });

      socket.on('pedido:estado-actualizado', ({ estado }) => {
        setPedido(prev => {
          if (!prev) return prev;
          const updated = { ...prev, estado };
          checkMostrarModal(updated);
          return updated;
        });
      });

      socket.on('ubicacion:actualizada', ({ lat, lng }) => {
        setDeliveryPos({ lat, lng });
        // Animar el mapa al pin del delivery
        mapRef.current?.animateToRegion({
          latitude: lat, longitude: lng,
          latitudeDelta: 0.01, longitudeDelta: 0.01,
        }, 500);
      });
    };

    setup();

    return () => {
      socket?.emit('pedido:dejar', { pedidoId });
      socket?.disconnect();
    };
  }, [pedidoId, checkMostrarModal]);

  useEffect(() => {
    fetchPedido();
    const interval = setInterval(fetchPedido, 15000);
    return () => clearInterval(interval);
  }, [fetchPedido]);

  const cancelarPedido = () => {
    Alert.alert('Cancelar pedido', '¿Seguro que querés cancelar este pedido?', [
      { text: 'No, volver', style: 'cancel' },
      {
        text: 'Sí, cancelar', style: 'destructive',
        onPress: async () => {
          setCancelando(true);
          try {
            await pedidosAPI.cambiarEstado(pedidoId, 'cancelado');
            fetchPedido();
          } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'No se pudo cancelar el pedido');
          } finally {
            setCancelando(false);
          }
        },
      },
    ]);
  };

  const enviarCalificacion = async () => {
    if (starDelivery === 0 && starComercio === 0) {
      Alert.alert('Calificá al menos uno', 'Tocá las estrellas del delivery o del comercio.');
      return;
    }
    setEnviando(true);
    try {
      await pedidosAPI.calificar(pedidoId, {
        calificacionDelivery: starDelivery || undefined,
        calificacionComercio: starComercio || undefined,
        comentario: comentario.trim() || undefined,
      });
      setModalVisible(false);
    } catch {
      Alert.alert('Error', 'No se pudo guardar la calificación. Intentá de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  if (loading) return (
    <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
  );
  if (!pedido) return null;

  const esRetiro    = pedido.tipoEntrega === 'retiro';
  const PASOS_ACTIVOS = esRetiro ? ['pendiente', 'preparando', 'listo', 'entregado'] : PASOS;
  const pasoActual  = PASOS_ACTIVOS.indexOf(pedido.estado);
  const entregado   = pedido.estado === 'entregado';
  const cancelado   = pedido.estado === 'cancelado';
  const enCamino    = pedido.estado === 'en_entrega';

  const tiempoMax = (() => {
    if (!pedido.detalles?.length) return null;
    const max = Math.max(...pedido.detalles.map(d => d.tiempoPreparacion || 0));
    return max > 0 ? max : null;
  })();

  // Calcular región del mapa
  const comercio = pedido.comercio || pedido.Comercio;
  const tieneDest  = pedido.latitudEntrega && pedido.longitudEntrega;
  const tieneComer = comercio?.latitud && comercio?.longitud;
  const mostrarMapa = !esRetiro && !cancelado && (deliveryPos || tieneDest || tieneComer);

  const calcRegion = () => {
    const puntos = [];
    if (deliveryPos) puntos.push({ lat: deliveryPos.lat, lng: deliveryPos.lng });
    else if (tieneComer) puntos.push({ lat: comercio.latitud, lng: comercio.longitud });
    if (tieneDest) puntos.push({ lat: pedido.latitudEntrega, lng: pedido.longitudEntrega });
    if (!puntos.length) return null;
    const centerLat = puntos.reduce((s, p) => s + p.lat, 0) / puntos.length;
    const centerLng = puntos.reduce((s, p) => s + p.lng, 0) / puntos.length;
    const latDelta = puntos.length > 1 ? Math.abs(puntos[0].lat - puntos[1].lat) * 2.5 + 0.01 : 0.015;
    const lngDelta = puntos.length > 1 ? Math.abs(puntos[0].lng - puntos[1].lng) * 2.5 + 0.01 : 0.015;
    return { latitude: centerLat, longitude: centerLng, latitudeDelta: latDelta, longitudeDelta: lngDelta };
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Seguimiento</Text>
        {pedido && (
          <View style={styles.headerBtns}>
            <TouchableOpacity
              onPress={() => navigation.navigate('Chat', { pedidoId, numeroPedido: pedido.numeroPedido, canal: 'cliente_comercio', titulo: '🏪 Comercio' })}
              style={styles.chatBtn}
            >
              <Text style={styles.chatIcon}>🏪</Text>
            </TouchableOpacity>
            {pedido.deliveryId && (
              <TouchableOpacity
                onPress={() => navigation.navigate('Chat', { pedidoId, numeroPedido: pedido.numeroPedido, canal: 'delivery_cliente', titulo: '🛵 Delivery' })}
                style={styles.chatBtn}
              >
                <Text style={styles.chatIcon}>🛵</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>

        {!esRetiro && pedido.codigoEntrega && !entregado && !cancelado && (
          <View style={styles.codigoEntregaCard}>
            <Text style={styles.codigoEntregaLabel}>Tu código de entrega</Text>
            <Text style={styles.codigoEntregaNum}>{pedido.codigoEntrega}</Text>
            <Text style={styles.codigoEntregaHint}>Dáselo al repartidor cuando llegue a tu puerta</Text>
          </View>
        )}

        <View style={styles.pedidoCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={styles.pedidoNum}>#{pedido.numeroPedido}</Text>
            {esRetiro && (
              <View style={styles.retiroBadge}>
                <Text style={styles.retiroBadgeTxt}>🚶 Retiro en local</Text>
              </View>
            )}
          </View>
          <Text style={styles.comercioNom}>{pedido.Comercio?.nombre}</Text>
          {pedido.programadoPara && (
            <View style={styles.programadoBox}>
              <Text style={styles.programadoTxt}>
                🗓️ Programado para el{' '}
                {new Date(pedido.programadoPara).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          )}
          {tiempoMax !== null && pedido.estado === 'preparando' && (
            <Text style={styles.tiempoTxt}>⏱ Tiempo estimado: ~{tiempoMax} min</Text>
          )}
          {esRetiro && pedido.estado === 'listo' && (
            <View style={styles.listoRetiroBox}>
              <Text style={styles.listoRetiroTxt}>¡Tu pedido está listo! Mostrá este código en el local:</Text>
              <Text style={styles.listoRetiroCodigo}>{pedido.codigoEntrega}</Text>
            </View>
          )}
        </View>

        {cancelado ? (
          <View style={styles.canceladoCard}>
            <Text style={styles.canceladoEmoji}>❌</Text>
            <Text style={styles.canceladoTitle}>Pedido cancelado</Text>
            {pedido.motivoCancelacion && (
              <TouchableOpacity style={styles.motivoBtn} onPress={() => Alert.alert('Motivo de cancelación', pedido.motivoCancelacion)}>
                <Text style={styles.motivoBtnTxt}>Ver motivo</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.stepsCard}>
            {PASOS_ACTIVOS.map((paso, idx) => {
              const done   = idx < pasoActual;
              const active = idx === pasoActual;
              const future = idx > pasoActual;
              return (
                <View key={paso} style={styles.stepRow}>
                  <View style={styles.stepLeft}>
                    <View style={[styles.stepCircle, done && styles.stepCircleDone, active && styles.stepCircleActive, future && styles.stepCircleFuture]}>
                      <Text style={styles.stepEmoji}>{PASO_EMOJI[paso]}</Text>
                    </View>
                    {idx < PASOS_ACTIVOS.length - 1 && (
                      <View style={[styles.stepLine, done && styles.stepLineDone]} />
                    )}
                  </View>
                  <View style={styles.stepInfo}>
                    <Text style={[styles.stepLabel, active && styles.stepLabelActive, future && styles.stepLabelFuture]}>
                      {PASO_LABEL[paso]}
                    </Text>
                    {active && !entregado && <Text style={styles.stepSub}>En progreso...</Text>}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {['pendiente', 'preparando'].includes(pedido.estado) && (
          <TouchableOpacity style={styles.cancelarPedidoBtn} onPress={cancelarPedido} disabled={cancelando}>
            <Text style={styles.cancelarPedidoBtnTxt}>{cancelando ? 'Cancelando...' : '✕ Cancelar pedido'}</Text>
          </TouchableOpacity>
        )}

        {/* Mapa con pin del delivery */}
        {mostrarMapa && (() => {
          const region = calcRegion();
          if (!region) return null;
          return (
            <View style={styles.mapCard}>
              <Text style={styles.mapTitle}>
                {enCamino && deliveryPos ? '🛵 Tu delivery está en camino' : '🗺️ Mapa del pedido'}
              </Text>
              {enCamino && deliveryPos && (
                <View style={styles.deliveryVivo}>
                  <View style={styles.deliveryVivoDot} />
                  <Text style={styles.deliveryVivoTxt}>Posición en tiempo real</Text>
                </View>
              )}
              <MapView
                ref={mapRef}
                style={styles.map}
                initialRegion={region}
                scrollEnabled={false}
                zoomEnabled={false}
              >
                {/* Pin del delivery (tiempo real) */}
                {deliveryPos && (
                  <Marker
                    coordinate={{ latitude: deliveryPos.lat, longitude: deliveryPos.lng }}
                    title="🛵 Delivery"
                    description="Posición actual del repartidor"
                  >
                    <View style={styles.deliveryPin}>
                      <Text style={styles.deliveryPinEmoji}>🛵</Text>
                    </View>
                  </Marker>
                )}
                {/* Pin del comercio */}
                {tieneComer && (
                  <Marker
                    coordinate={{ latitude: comercio.latitud, longitude: comercio.longitud }}
                    title={comercio.nombre}
                    description="Comercio"
                    pinColor={COLORS.primary}
                  />
                )}
                {/* Pin de destino */}
                {tieneDest && (
                  <Marker
                    coordinate={{ latitude: pedido.latitudEntrega, longitude: pedido.longitudEntrega }}
                    title="Tu dirección"
                    description={pedido.direccionEntrega}
                    pinColor={COLORS.success}
                  />
                )}
              </MapView>
              <View style={styles.mapLegend}>
                {deliveryPos && <View style={styles.legendItem}><Text style={styles.legendEmoji}>🛵</Text><Text style={styles.legendTxt}>Delivery</Text></View>}
                {tieneComer  && <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} /><Text style={styles.legendTxt}>Comercio</Text></View>}
                {tieneDest   && <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: COLORS.success }]} /><Text style={styles.legendTxt}>Tu dirección</Text></View>}
              </View>
            </View>
          );
        })()}

        {/* Dirección si no hay mapa */}
        {!mostrarMapa && !esRetiro && !cancelado && pedido.direccionEntrega && (
          <View style={styles.direccionCard}>
            <Text style={styles.direccionTitle}>📍 Dirección de entrega</Text>
            <Text style={styles.direccionTxt}>{pedido.direccionEntrega}</Text>
          </View>
        )}

        {pedido.delivery && (
          <View style={styles.deliveryCard}>
            <Text style={styles.deliveryTitle}>🛵 Tu delivery</Text>
            <Text style={styles.deliveryNombre}>{pedido.delivery.nombre}</Text>
            {pedido.delivery.rating != null && (
              <Text style={styles.deliveryRating}>⭐ {pedido.delivery.rating.toFixed(1)}</Text>
            )}
          </View>
        )}
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>¡Pedido entregado!</Text>
            <Text style={styles.modalSub}>¿Cómo estuvo tu experiencia?</Text>
            {pedido?.deliveryId && (
              <View style={styles.ratingBlock}>
                <Text style={styles.ratingLabel}>🛵 Repartidor</Text>
                <StarRating value={starDelivery} onChange={setStarDelivery} />
              </View>
            )}
            <View style={styles.ratingBlock}>
              <Text style={styles.ratingLabel}>🏪 {pedido?.Comercio?.nombre || 'Comercio'}</Text>
              <StarRating value={starComercio} onChange={setStarComercio} />
            </View>
            <TextInput
              style={styles.comentarioInput}
              placeholder="Comentario opcional..."
              placeholderTextColor={COLORS.textSecondary}
              value={comentario}
              onChangeText={setComentario}
              multiline
              maxLength={200}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.btnOmitir} onPress={() => setModalVisible(false)} disabled={enviando}>
                <Text style={styles.btnOmitirTxt}>Omitir</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnEnviar, enviando && styles.btnDisabled]} onPress={enviarCalificacion} disabled={enviando}>
                <Text style={styles.btnEnviarTxt}>{enviando ? 'Enviando...' : 'Enviar'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2, gap: 8 },
  headerBtns:  { marginLeft: 'auto', flexDirection: 'row', gap: 4 },
  chatBtn:     { padding: 6 },
  chatIcon:    { fontSize: 22 },
  backBtn:     { padding: 4, marginRight: 12 },
  backIcon:    { fontSize: 22, color: COLORS.textPrimary },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  scroll:      { padding: 16 },
  pedidoCard:  { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2 },
  pedidoNum:   { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  comercioNom: { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  retiroBadge:    { backgroundColor: '#E8F5E9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 },
  retiroBadgeTxt: { fontSize: 12, fontWeight: '700', color: '#388E3C' },
  tiempoTxt:      { fontSize: 13, color: '#F59E0B', fontWeight: '700', marginTop: 8 },
  programadoBox:  { marginTop: 10, backgroundColor: '#EEF2FF', borderRadius: 10, padding: 10, borderLeftWidth: 3, borderLeftColor: '#6366F1' },
  programadoTxt:  { fontSize: 13, color: '#4338CA', fontWeight: '700' },
  listoRetiroBox:    { marginTop: 10, backgroundColor: '#E8F5E9', borderRadius: 12, padding: 14, alignItems: 'center' },
  listoRetiroTxt:    { fontSize: 13, color: '#2E7D32', fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  listoRetiroCodigo: { fontSize: 48, fontWeight: '900', color: '#1B5E20', letterSpacing: 12 },
  stepsCard:   { backgroundColor: COLORS.white, borderRadius: 16, padding: 20, elevation: 2, marginBottom: 16 },
  stepRow:     { flexDirection: 'row', alignItems: 'flex-start' },
  stepLeft:    { alignItems: 'center', width: 44 },
  stepCircle:  { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.grayLight },
  stepCircleDone:   { backgroundColor: COLORS.success + '30' },
  stepCircleActive: { backgroundColor: COLORS.primary + '20', borderWidth: 2, borderColor: COLORS.primary },
  stepCircleFuture: { opacity: 0.4 },
  stepEmoji:   { fontSize: 20 },
  stepLine:    { width: 2, height: 30, backgroundColor: COLORS.grayLight, marginVertical: 2 },
  stepLineDone: { backgroundColor: COLORS.success },
  stepInfo:    { flex: 1, paddingTop: 8, paddingLeft: 12, paddingBottom: 20 },
  stepLabel:   { fontSize: 15, fontWeight: '600', color: COLORS.textPrimary },
  stepLabelActive: { color: COLORS.primary, fontWeight: '800' },
  stepLabelFuture: { color: COLORS.textSecondary },
  stepSub:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cancelarPedidoBtn:    { borderWidth: 1.5, borderColor: COLORS.error, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 16 },
  cancelarPedidoBtnTxt: { color: COLORS.error, fontWeight: '700', fontSize: 15 },
  canceladoCard:  { backgroundColor: COLORS.white, borderRadius: 16, padding: 32, alignItems: 'center', elevation: 2 },
  canceladoEmoji: { fontSize: 52 },
  canceladoTitle: { fontSize: 18, fontWeight: '700', color: COLORS.error, marginTop: 12 },
  motivoBtn:      { marginTop: 16, paddingVertical: 10, paddingHorizontal: 24, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.error },
  motivoBtnTxt:   { fontSize: 14, fontWeight: '700', color: COLORS.error },
  // Mapa
  mapCard:      { backgroundColor: COLORS.white, borderRadius: 16, overflow: 'hidden', elevation: 2, marginBottom: 16 },
  mapTitle:     { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, padding: 14, paddingBottom: 6 },
  deliveryVivo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingBottom: 10 },
  deliveryVivoDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  deliveryVivoTxt: { fontSize: 12, color: '#16A34A', fontWeight: '600' },
  map:          { height: 220, width: '100%' },
  mapLegend:    { flexDirection: 'row', gap: 16, padding: 12 },
  legendItem:   { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot:    { width: 10, height: 10, borderRadius: 5 },
  legendEmoji:  { fontSize: 14 },
  legendTxt:    { fontSize: 12, color: COLORS.textSecondary },
  deliveryPin:  { backgroundColor: COLORS.white, borderRadius: 20, padding: 4, elevation: 4 },
  deliveryPinEmoji: { fontSize: 24 },
  // Dirección fallback
  direccionCard:  { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2, marginBottom: 16 },
  direccionTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 6 },
  direccionTxt:   { fontSize: 15, color: COLORS.textPrimary, fontWeight: '500' },
  // Código entrega
  codigoEntregaCard:  { backgroundColor: '#EFF6FF', borderRadius: 16, padding: 20, elevation: 2, marginBottom: 16, alignItems: 'center', borderWidth: 2, borderColor: '#BFDBFE' },
  codigoEntregaLabel: { fontSize: 12, fontWeight: '700', color: '#1E40AF', textTransform: 'uppercase', marginBottom: 8 },
  codigoEntregaNum:   { fontSize: 48, fontWeight: '900', color: '#1D4ED8', letterSpacing: 12 },
  codigoEntregaHint:  { fontSize: 12, color: '#3B82F6', marginTop: 8, textAlign: 'center' },
  // Delivery card
  deliveryCard:   { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2 },
  deliveryTitle:  { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 8, textTransform: 'uppercase' },
  deliveryNombre: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  deliveryRating: { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  // Modal calificación
  modalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard:      { backgroundColor: COLORS.white, borderRadius: 20, padding: 24, width: '100%' },
  modalTitle:     { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  modalSub:       { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: 4, marginBottom: 20 },
  ratingBlock:    { marginBottom: 16 },
  ratingLabel:    { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 8 },
  stars:          { flexDirection: 'row', gap: 8 },
  starBtn:        { padding: 4 },
  starIcon:       { fontSize: 36, color: COLORS.grayLight },
  starActive:     { color: '#F59E0B' },
  comentarioInput:{ borderWidth: 1, borderColor: COLORS.grayLight, borderRadius: 10, padding: 12, minHeight: 70, textAlignVertical: 'top', color: COLORS.textPrimary, marginBottom: 20, marginTop: 4 },
  modalBtns:      { flexDirection: 'row', gap: 12 },
  btnOmitir:      { flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayLight, alignItems: 'center' },
  btnOmitirTxt:   { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  btnEnviar:      { flex: 2, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center' },
  btnEnviarTxt:   { fontSize: 15, fontWeight: '700', color: COLORS.white },
  btnDisabled:    { opacity: 0.6 },
});

export default TrackingScreen;
