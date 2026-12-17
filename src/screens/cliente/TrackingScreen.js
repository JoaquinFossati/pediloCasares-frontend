import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator,
  Modal, TextInput, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { io } from 'socket.io-client';
import { useFocusEffect } from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';
import MapView, { Marker } from 'react-native-maps';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faShop, faMotorcycle, faPersonWalking, faCalendarDays, faMapLocationDot, faPenToSquare, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI, devolucionesAPI } from '../../api';
import MotivoDevolucionModal from '../../components/pedidos/MotivoDevolucionModal';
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
  pendiente:  '📦',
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
  const [devolucionModalVisible, setDevolucionModalVisible] = useState(false);
  const [enviandoDevolucion, setEnviandoDevolucion] = useState(false);
  const [cancelMotivoVisible, setCancelMotivoVisible] = useState(false);
  const modalShown = useRef(false);
  const socketRef  = useRef(null);
  const mapRef     = useRef(null);

  // La cámara sigue al delivery a medida que llegan nuevas posiciones.
  useEffect(() => {
    if (!deliveryPos || !mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude: deliveryPos.lat,
        longitude: deliveryPos.lng,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      },
      800
    );
  }, [deliveryPos]);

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
  }, [pedidoId, checkMostrarModal, fetchPedido]);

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
      });

      socket.on('pago:confirmado', () => fetchPedido());
      socket.on('pago:informado', () => fetchPedido());
      socket.on('pago:alerta', () => fetchPedido());
      socket.on('pedido:editado', () => fetchPedido());
      socket.on('pedido:actualizado', () => fetchPedido());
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

  useFocusEffect(useCallback(() => {
    fetchPedido();
  }, [fetchPedido]));

  const cancelarPedido = () => {
    const generaDevolucion = pedido?.metodoPago === 'transferencia' && ['pagado', 'informado'].includes(pedido?.pagoEstado);
    if (generaDevolucion) {
      setCancelMotivoVisible(true);
      return;
    }
    Alert.alert('Cancelar pedido', '¿Seguro que querés cancelar este pedido?', [
      { text: 'No, volver', style: 'cancel' },
      { text: 'Sí, cancelar', style: 'destructive', onPress: () => doCancelarPedido('') },
    ]);
  };

  const doCancelarPedido = async (motivo) => {
    setCancelando(true);
    try {
      await pedidosAPI.cambiarEstado(pedidoId, 'cancelado', motivo || undefined);
      setCancelMotivoVisible(false);
      fetchPedido();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo cancelar el pedido');
    } finally {
      setCancelando(false);
    }
  };

  const enviarSolicitudDevolucion = async (motivo) => {
    setEnviandoDevolucion(true);
    try {
      await devolucionesAPI.solicitar({ pedidoId, motivo });
      setDevolucionModalVisible(false);
      await fetchPedido();
      Alert.alert('Solicitud enviada', 'Recibimos tu solicitud de devolución. El administrador la va a revisar.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo enviar la solicitud de devolución');
    } finally {
      setEnviandoDevolucion(false);
    }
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
  const pagoConfirmado = pedido.metodoPago !== 'transferencia' || pedido.pagoEstado === 'pagado';
  const pagoInformado = pedido.metodoPago === 'transferencia' && pedido.pagoEstado === 'informado';
  const totalPedido = parseFloat(pedido.total) || 0;
  const reconocidoPago = Math.max(parseFloat(pedido.montoPagado) || 0, parseFloat(pedido.montoInformado) || 0);
  const montoAPagar = Math.max(0, Math.round((totalPedido - reconocidoPago) * 100) / 100);
  const yaPagoParcial = reconocidoPago > 0;
  const reembolsoPendiente = parseFloat(pedido.reembolsoPendiente) || 0;
  const puedeSolicitarDevolucion = pedido.estado === 'entregado' &&
    pedido.metodoPago === 'transferencia' &&
    pedido.pagoEstado === 'pagado' &&
    !['pendiente', 'aceptada', 'pagada'].includes(pedido.devolucion?.estado);

  const tiempoMax = (() => {
    if (!pedido.detalles?.length) return null;
    const max = Math.max(...pedido.detalles.map(d => d.tiempoPreparacion || 0));
    return max > 0 ? max : null;
  })();

  const comercio = pedido.comercio || pedido.Comercio;
  const destino = pedido.latitudEntrega && pedido.longitudEntrega
    ? { latitude: Number(pedido.latitudEntrega), longitude: Number(pedido.longitudEntrega) }
    : null;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Seguimiento</Text>
        {pedido && (
          <View style={styles.headerBtns}>
            <Text style={styles.chatLabel}>Chats</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Chat', { pedidoId, numeroPedido: pedido.numeroPedido, canal: 'cliente_comercio', titulo: 'Comercio' })}
              style={styles.chatBtn}
            >
              <FontAwesomeIcon icon={faShop} size={18} color={COLORS.primary} />
            </TouchableOpacity>
            {pedido.deliveryId && (
              <TouchableOpacity
                onPress={() => navigation.navigate('Chat', { pedidoId, numeroPedido: pedido.numeroPedido, canal: 'delivery_cliente', titulo: 'Delivery' })}
                style={styles.chatBtn}
              >
                <FontAwesomeIcon icon={faMotorcycle} size={18} color={COLORS.primary} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>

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
                <FontAwesomeIcon icon={faPersonWalking} size={12} color="#388E3C" style={{ marginRight: 4 }} />
                <Text style={styles.retiroBadgeTxt}>Retiro en local</Text>
              </View>
            )}
          </View>
          <Text style={styles.comercioNom}>{(pedido.comercio || pedido.Comercio)?.nombre}</Text>
          {pedido.programadoPara && (
            <View style={styles.programadoBox}>
              <Text style={styles.programadoTxt}>
                Programado para el{' '}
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

        {/* Estado del pago (transferencia) */}
        {pedido.metodoPago === 'transferencia' && !cancelado && (
          pagoConfirmado ? (
            <View style={styles.pagoOkCard}>
              <Text style={styles.pagoOkTxt}>✅ Pago confirmado</Text>
            </View>
          ) : (
            <View style={styles.pagoPendienteCard}>
              <Text style={styles.pagoPendienteTitle}>
                {pagoInformado ? '📩 Transferencia informada' : '💳 Pago pendiente'}
              </Text>
              <Text style={styles.pagoPendienteTxt}>
                {pagoInformado
                  ? 'Estamos esperando que el comercio verifique el pago.'
                  : (montoAPagar > 0
                      ? (yaPagoParcial
                          ? `Falta transferir $${fp(montoAPagar)} del cambio de tu pedido.`
                          : `Falta transferir $${fp(montoAPagar)}.`)
                      : 'El pago todavía no está confirmado.')}
              </Text>
              {pedido.alertaPagoEn && (
                <Text style={styles.pagoAlertaTxt}>
                  ⚠️ El comerciante avisó que el pago no fue confirmado. El pedido no se podrá entregar al delivery hasta acreditar el pago.
                </Text>
              )}
              {pedido.estado !== 'entregado' && (
                <TouchableOpacity
                  style={styles.irPagarBtn}
                  onPress={() => navigation.navigate('PedidoConfirmado', {
                    pedidoId: pedido.id,
                    numeroPedido: pedido.numeroPedido,
                    metodoPago: pedido.metodoPago,
                    billetera: pedido.billetera,
                    pagoEstado: pedido.pagoEstado,
                    total: pedido.total,
                    montoPagado: pedido.montoPagado,
                    montoInformado: pedido.montoInformado,
                    comprobanteUrl: pedido.comprobanteUrl,
                  })}
                >
                  <Text style={styles.irPagarBtnTxt}>
                    {pagoInformado ? 'Ver datos de pago / comprobante' : 'Ir a pagar / compartir comprobante'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )
        )}

        {reembolsoPendiente > 0 && (
          <View style={styles.reembolsoCard}>
            <Text style={styles.reembolsoTxt}>
              {pedido.devolucion?.estado === 'aceptada'
                ? `✅ Devolución aceptada: te vamos a transferir $${fp(reembolsoPendiente)}.`
                : pedido.devolucion?.estado === 'pendiente'
                  ? `💸 Tu solicitud de devolución por $${fp(reembolsoPendiente)} está pendiente de revisión por el admin.`
                  : `💸 Te corresponde una devolución de $${fp(reembolsoPendiente)}. Ya avisamos al comercio y al admin.`}
            </Text>
            {pedido.devolucion?.motivo ? (
              <Text style={styles.reembolsoMotivo}>Motivo: {pedido.devolucion.motivo}</Text>
            ) : null}
          </View>
        )}

        {pedido.devolucion?.estado === 'pagada' && reembolsoPendiente <= 0 && (
          <View style={styles.reembolsoCard}>
            <Text style={styles.reembolsoTxt}>
              ✅ Devolución realizada: transferimos ${fp(pedido.devolucion.monto)} por tu pedido.
            </Text>
          </View>
        )}

        {puedeSolicitarDevolucion && (
          <TouchableOpacity
            style={styles.solicitarDevolucionBtn}
            onPress={() => setDevolucionModalVisible(true)}
          >
            <Text style={styles.solicitarDevolucionBtnTxt}>Solicitar devolución</Text>
          </TouchableOpacity>
        )}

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
          <TouchableOpacity
            style={styles.editarPedidoBtn}
            onPress={() => navigation.navigate('EditarPedido', { pedidoId })}
          >
            <FontAwesomeIcon icon={faPenToSquare} size={15} color={COLORS.primary} style={{ marginRight: 8 }} />
            <Text style={styles.editarPedidoBtnTxt}>Editar pedido</Text>
          </TouchableOpacity>
        )}

        {['pendiente', 'preparando'].includes(pedido.estado) && (
          <TouchableOpacity style={styles.cancelarPedidoBtn} onPress={cancelarPedido} disabled={cancelando}>
            <Text style={styles.cancelarPedidoBtnTxt}>{cancelando ? 'Cancelando...' : '✕ Cancelar pedido'}</Text>
          </TouchableOpacity>
        )}

        {/* Seguimiento del delivery */}
        {enCamino && !cancelado && (
          <View style={styles.trackingCard}>
            <View style={styles.trackingHeader}>
              <View style={styles.trackingDot} />
              <Text style={styles.trackingTitle}>Tu delivery está en camino</Text>
            </View>
            {deliveryPos ? (
              <View style={styles.mapWrap}>
                <MapView
                  ref={mapRef}
                  style={styles.map}
                  initialRegion={{
                    latitude: deliveryPos.lat,
                    longitude: deliveryPos.lng,
                    latitudeDelta: 0.015,
                    longitudeDelta: 0.015,
                  }}
                  showsUserLocation={false}
                  toolbarEnabled={false}
                >
                  <Marker
                    coordinate={{ latitude: deliveryPos.lat, longitude: deliveryPos.lng }}
                    title="Tu delivery"
                    description="Posición en tiempo real"
                    pinColor={COLORS.primary}
                  />
                  {destino && (
                    <Marker
                      coordinate={destino}
                      title="Punto de entrega"
                      pinColor="#16A34A"
                    />
                  )}
                </MapView>
                <View style={styles.mapHintRow}>
                  <FontAwesomeIcon icon={faMotorcycle} size={14} color={COLORS.primary} />
                  <Text style={styles.mapHintTxt}>El repartidor está en movimiento</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.trackingEspera}>Esperando posición del repartidor...</Text>
            )}
            {pedido.direccionEntrega && (
              <View style={styles.trackingDireccion}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <FontAwesomeIcon icon={faMapLocationDot} size={12} color={COLORS.primary} />
                  <Text style={styles.trackingDireccionLabel}>Entregando en</Text>
                </View>
                <Text style={styles.trackingDireccionTxt}>{pedido.direccionEntrega}</Text>
              </View>
            )}
          </View>
        )}

        {/* Dirección de entrega (cuando no está en camino) */}
        {!enCamino && !esRetiro && !cancelado && pedido.direccionEntrega && (
          <View style={styles.direccionCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <FontAwesomeIcon icon={faMapLocationDot} size={14} color={COLORS.primary} />
              <Text style={[styles.direccionTitle, { marginBottom: 0 }]}>Dirección de entrega</Text>
            </View>
            <Text style={styles.direccionTxt}>{pedido.direccionEntrega}</Text>
          </View>
        )}

        {pedido.delivery && (
          <View style={styles.deliveryCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <FontAwesomeIcon icon={faMotorcycle} size={14} color={COLORS.primary} />
              <Text style={[styles.deliveryTitle, { marginBottom: 0 }]}>Tu delivery</Text>
            </View>
            <Text style={styles.deliveryNombre}>{pedido.delivery.nombre}</Text>
            {pedido.delivery.rating != null && (
              <Text style={styles.deliveryRating}>⭐ {pedido.delivery.rating.toFixed(1)}</Text>
            )}
          </View>
        )}
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="fade">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={{ flex: 1, width: '100%' }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', width: '100%' }} showsVerticalScrollIndicator={false}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>¡Pedido entregado!</Text>
            <Text style={styles.modalSub}>¿Cómo estuvo tu experiencia?</Text>
            {pedido?.deliveryId && (
              <View style={styles.ratingBlock}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <FontAwesomeIcon icon={faMotorcycle} size={12} color={COLORS.textSecondary} />
                  <Text style={styles.ratingLabel}>Repartidor</Text>
                </View>
                <StarRating value={starDelivery} onChange={setStarDelivery} />
              </View>
            )}
            <View style={styles.ratingBlock}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <FontAwesomeIcon icon={faShop} size={12} color={COLORS.textSecondary} />
                <Text style={styles.ratingLabel}>{(pedido?.comercio || pedido?.Comercio)?.nombre || 'Comercio'}</Text>
              </View>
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
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <MotivoDevolucionModal
        visible={devolucionModalVisible}
        title="Solicitar devolución"
        subtitle={`Contanos el motivo de la devolución del pedido #${pedido.numeroPedido}. Es obligatorio.`}
        placeholder="Ej: el pedido llegó en mal estado..."
        buttonLabel="Enviar solicitud"
        enviando={enviandoDevolucion}
        onClose={() => { if (!enviandoDevolucion) setDevolucionModalVisible(false); }}
        onSubmit={enviarSolicitudDevolucion}
      />

      <MotivoDevolucionModal
        visible={cancelMotivoVisible}
        title="Cancelar pedido"
        subtitle="Como el pedido ya tiene pago, se va a generar una devolución. Contanos el motivo."
        placeholder="Ej: ya no lo necesito..."
        buttonLabel="Cancelar y pedir devolución"
        enviando={cancelando}
        onClose={() => { if (!cancelando) setCancelMotivoVisible(false); }}
        onSubmit={doCancelarPedido}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2, gap: 8 },
  headerBtns:  { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatLabel:   { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chatBtn:     { padding: 6, backgroundColor: COLORS.primary + '15', borderRadius: 8 },
  backBtn:     { padding: 4, marginRight: 12 },
  backIcon:    { fontSize: 22, color: COLORS.textPrimary },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  scroll:      { padding: 16 },
  pedidoCard:  { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2 },
  pagoOkCard:      { backgroundColor: COLORS.success + '15', borderRadius: 12, padding: 12, marginBottom: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.success + '44' },
  pagoOkTxt:       { fontSize: 14, fontWeight: '800', color: COLORS.success },
  pagoPendienteCard: { backgroundColor: '#FFF7E6', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1.5, borderColor: '#FBBF24' },
  pagoPendienteTitle: { fontSize: 15, fontWeight: '800', color: '#92400E', marginBottom: 4 },
  pagoPendienteTxt: { fontSize: 13, color: '#78350F', lineHeight: 19 },
  pagoAlertaTxt:   { fontSize: 12, color: COLORS.error, lineHeight: 18, marginTop: 8, fontWeight: '600' },
  irPagarBtn:      { marginTop: 12, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  irPagarBtnTxt:   { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  reembolsoCard:   { backgroundColor: '#EFF6FF', borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#BFDBFE' },
  reembolsoTxt:    { fontSize: 13, color: '#1E40AF', lineHeight: 19, fontWeight: '600' },
  reembolsoMotivo: { fontSize: 12, color: '#1E40AF', marginTop: 6, fontStyle: 'italic' },
  solicitarDevolucionBtn: { borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 14 },
  solicitarDevolucionBtnTxt: { color: COLORS.primary, fontWeight: '800', fontSize: 15 },
  pedidoNum:   { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  comercioNom: { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  retiroBadge:    { backgroundColor: '#E8F5E9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, flexDirection: 'row', alignItems: 'center' },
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
  editarPedidoBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, marginBottom: 10 },
  editarPedidoBtnTxt:   { color: COLORS.primary, fontWeight: '700', fontSize: 15 },
  cancelarPedidoBtn:    { borderWidth: 1.5, borderColor: COLORS.error, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 16 },
  cancelarPedidoBtnTxt: { color: COLORS.error, fontWeight: '700', fontSize: 15 },
  canceladoCard:  { backgroundColor: COLORS.white, borderRadius: 16, padding: 32, alignItems: 'center', elevation: 2 },
  canceladoEmoji: { fontSize: 52 },
  canceladoTitle: { fontSize: 18, fontWeight: '700', color: COLORS.error, marginTop: 12 },
  motivoBtn:      { marginTop: 16, paddingVertical: 10, paddingHorizontal: 24, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.error },
  motivoBtnTxt:   { fontSize: 14, fontWeight: '700', color: COLORS.error },
  // Tracking card
  trackingCard:          { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2, marginBottom: 16 },
  trackingHeader:        { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  trackingDot:           { width: 10, height: 10, borderRadius: 5, backgroundColor: '#22C55E' },
  trackingTitle:         { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  trackingVivo:          { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#F0FDF4', borderRadius: 12, padding: 14, marginBottom: 14 },
  trackingVivoTxt:       { fontSize: 14, fontWeight: '700', color: '#15803D' },
  trackingVivoSub:       { fontSize: 12, color: '#16A34A', marginTop: 2 },
  trackingEspera:        { fontSize: 13, color: COLORS.textSecondary, marginBottom: 14 },
  mapWrap:               { borderRadius: 14, overflow: 'hidden', marginBottom: 14, borderWidth: 1, borderColor: COLORS.grayLight },
  map:                   { width: '100%', height: 220 },
  mapHintRow:            { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F0FDF4', paddingHorizontal: 12, paddingVertical: 10 },
  mapHintTxt:            { fontSize: 13, fontWeight: '700', color: '#15803D' },
  trackingDireccion:     { borderTopWidth: 1, borderTopColor: COLORS.grayLight, paddingTop: 12 },
  trackingDireccionLabel:{ fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 4 },
  trackingDireccionTxt:  { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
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
  modalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', padding: 16 },
  modalCardWrap:  { paddingVertical: 16 },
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
