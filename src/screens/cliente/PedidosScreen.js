import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, DeviceEventEmitter, Modal, TextInput,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faBox, faStar } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI, comerciosAPI, devolucionesAPI } from '../../api';
import MotivoDevolucionModal from '../../components/pedidos/MotivoDevolucionModal';
import { useCart } from '../../context/CartContext';
import { COLORS, fp } from '../../constants';
import PedidoDetalleModal from '../../components/pedidos/PedidoDetalleModal';

const STORAGE_KEY = 'pedidos_ocultos';

const ESTADO_CONFIG = {
  programado:  { label: 'Programado',  color: '#7C3AED', bg: '#EDE9FE' },
  pendiente:   { label: 'Pendiente',   color: '#FF9800', bg: '#FFF3E0' },
  preparando:  { label: 'Preparando',  color: '#2196F3', bg: '#E3F2FD' },
  listo:       { label: 'Listo',       color: '#9C27B0', bg: '#F3E5F5' },
  en_entrega:  { label: 'En camino',   color: '#00BCD4', bg: '#E0F7FA' },
  entregado:   { label: 'Entregado',   color: '#4CAF50', bg: '#E8F5E9' },
  cancelado:   { label: 'Cancelado',   color: '#9E9E9E', bg: '#F5F5F5' },
};

const ESTADOS_ACTIVOS = ['programado', 'pendiente', 'preparando', 'listo', 'en_entrega'];


/* ─── Modal de calificación ─── */
const Estrellas = ({ value, onChange }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 16 }}>
    {[1, 2, 3, 4, 5].map(n => (
      <TouchableOpacity key={n} onPress={() => onChange(n)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={{ fontSize: 34, color: n <= value ? '★' : '☆' }}>{n <= value ? '★' : '☆'}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

const CalificarModal = ({ visible, pedido, onClose, onConfirm }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  const [estrellasComer,    setEstrellasComer]    = useState(5);
  const [estrellasDelivery, setEstrellasDelivery] = useState(5);
  const [comentario,        setComentario]        = useState('');
  const [enviando,          setEnviando]          = useState(false);
  const tieneDelivery = !!pedido?.deliveryId;
  const comercioNombre = pedido?.Comercio?.nombre || pedido?.comercio?.nombre || 'este comercio';

  const handleConfirm = async () => {
    setEnviando(true);
    try {
      await pedidosAPI.calificar(pedido.id, {
        calificacionComercio:  estrellasComer,
        calificacionDelivery:  tieneDelivery ? estrellasDelivery : undefined,
        comentario:            comentario.trim() || undefined,
      });
      setComentario('');
      onConfirm();
    } catch {
      Alert.alert('Error', 'No se pudo enviar la calificación. Intentá de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  if (!pedido) return null;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={qs.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[qs.sheet, { paddingBottom: 18 + bottomInset }]}>
          <View style={qs.handle} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={qs.titulo}>¿Cómo estuvo tu pedido?</Text>
          <Text style={qs.subtitulo}>{comercioNombre}</Text>

          <Text style={qs.label}>Comercio</Text>
          <Estrellas value={estrellasComer} onChange={setEstrellasComer} />

          {tieneDelivery && (
            <>
              <Text style={qs.label}>Delivery</Text>
              <Estrellas value={estrellasDelivery} onChange={setEstrellasDelivery} />
            </>
          )}

          <Text style={qs.label}>Comentario (opcional)</Text>
          <TextInput
            style={qs.input}
            placeholder="Contanos cómo estuvo tu pedido..."
            placeholderTextColor={COLORS.textSecondary}
            value={comentario}
            onChangeText={setComentario}
            multiline
            maxLength={500}
          />

          <TouchableOpacity style={qs.confirmBtn} onPress={handleConfirm} disabled={enviando}>
            {enviando
              ? <ActivityIndicator color={COLORS.white} />
              : <Text style={qs.confirmBtnTxt}>Enviar calificación</Text>
            }
          </TouchableOpacity>
          <TouchableOpacity style={qs.cancelBtn} onPress={() => { setComentario(''); onClose(); }}>
            <Text style={qs.cancelBtnTxt}>Ahora no</Text>
          </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const formatFecha = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const PedidoCard = ({ pedido, onPress, onRepetir, onCalificar, onSolicitarDevolucion }) => {
  const cfg = ESTADO_CONFIG[pedido.estado] || ESTADO_CONFIG.pendiente;
  const fecha = formatFecha(pedido.createdAt);
  const fechaProgramada = pedido.programadoPara ? formatFecha(pedido.programadoPara) : null;
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.cardComercioMain} numberOfLines={1}>{pedido.comercio?.nombre || pedido.Comercio?.nombre || 'Comercio'}</Text>
          <Text style={styles.cardFecha}>#{pedido.numeroPedido} · {fecha}</Text>
        </View>
        <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
          <Text style={[styles.estadoText, { color: cfg.color }]}>{cfg.label}</Text>
        </View>
      </View>
      {fechaProgramada && (
        <Text style={styles.cardProgramado}>Para el {fechaProgramada}</Text>
      )}
      <View style={styles.cardFooter}>
        <Text style={styles.cardItems}>{pedido.detalles?.length || 0} items</Text>
        <Text style={styles.cardTotal}>${fp(pedido.total)}</Text>
      </View>
      {pedido.estado === 'entregado' && (
        <View style={styles.cardActions}>
          {!pedido.calificacionComercio && (
            <TouchableOpacity style={styles.actionBtnSecondary} onPress={() => onCalificar?.(pedido)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                <FontAwesomeIcon icon={faStar} size={13} color={COLORS.primary} />
                <Text style={styles.actionBtnSecondaryTxt}>Calificar</Text>
              </View>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.actionBtn} onPress={() => onRepetir?.(pedido)}>
            <Text style={styles.actionBtnTxt}>Repetir pedido</Text>
          </TouchableOpacity>
        </View>
      )}
      {pedido.estado === 'entregado' && pedido.metodoPago === 'transferencia' && pedido.pagoEstado === 'pagado' &&
        !['pendiente', 'aceptada', 'pagada'].includes(pedido.devolucion?.estado) && (
        <TouchableOpacity style={styles.actionBtnRefund} onPress={() => onSolicitarDevolucion?.(pedido)}>
          <Text style={styles.actionBtnRefundTxt}>Solicitar devolución</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
};

const PedidosScreen = ({ navigation }) => {
  const [pedidos, setPedidos]       = useState([]);
  const [ocultos, setOcultos]       = useState(new Set());
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [calModal, setCalModal]     = useState({ visible: false, pedido: null });
  const [detalleModal, setDetalleModal] = useState({ visible: false, pedido: null });
  const [devModal, setDevModal] = useState({ visible: false, pedido: null });
  const [enviandoDev, setEnviandoDev] = useState(false);
  const { addItem, clearCart }      = useCart();
  const flatListRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const cargarOcultos = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  };

  const fetchPedidos = async () => {
    try {
      const [{ data }, ocultosSet] = await Promise.all([
        pedidosAPI.misPedidos(),
        cargarOcultos(),
      ]);
      setPedidos(data.rows || data);
      setOcultos(ocultosSet);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchPedidos(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchPedidos(); }, []);

  const enviarSolicitudDevolucion = async (motivo) => {
    if (!devModal.pedido) return;
    setEnviandoDev(true);
    try {
      await devolucionesAPI.solicitar({ pedidoId: devModal.pedido.id, motivo });
      const numero = devModal.pedido.numeroPedido;
      setDevModal({ visible: false, pedido: null });
      await fetchPedidos();
      Alert.alert('Solicitud enviada', `Recibimos tu solicitud de devolución del pedido #${numero}. El administrador la va a revisar.`);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo enviar la solicitud de devolución');
    } finally {
      setEnviandoDev(false);
    }
  };

  const handleRepetir = (pedido) => {
    Alert.alert(
      'Repetir pedido',
      `¿Agregar los mismos items de ${pedido.comercio?.nombre || pedido.Comercio?.nombre || 'este comercio'} al carrito?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Repetir',
          onPress: async () => {
            // Usar envío y comisión vigentes del comercio (pudieron cambiar
            // desde que se hizo el pedido original).
            let costoEnvioActual = parseFloat(pedido.costoEnvio) || 0;
            let comisionActual = parseFloat(
              pedido.comercio?.comisionPorcentajeEfectivo ?? pedido.comercio?.comisionPorcentaje
              ?? pedido.Comercio?.comisionPorcentajeEfectivo ?? pedido.Comercio?.comisionPorcentaje ?? 2
            );
            try {
              const { data } = await comerciosAPI.obtener(pedido.comercioId);
              const envioVigente = parseFloat(data.costoEnvioEfectivo ?? data.costoEnvio);
              if (Number.isFinite(envioVigente)) costoEnvioActual = envioVigente;
              const comisionVigente = parseFloat(data.comisionPorcentajeEfectivo ?? data.comisionPorcentaje);
              if (Number.isFinite(comisionVigente)) comisionActual = comisionVigente;
            } catch {
              // Si no se puede consultar, se usan los valores del pedido original.
            }

            clearCart();
            (pedido.detalles || []).forEach(d => {
              addItem(
                {
                  id: d.productoId,
                  nombre: d.nombreProducto,
                  precio: parseFloat(d.precioUnitario),
                },
                pedido.comercioId,
                pedido.Comercio?.nombre || pedido.comercio?.nombre || '',
                costoEnvioActual,
                parseFloat(d.cantidad),
                d.variantes || null,
                comisionActual,
              );
            });
            navigation.navigate('Carrito');
          },
        },
      ]
    );
  };

  const limpiarHistorial = () => {
    // Solo oculta pedidos finalizados (entregado/cancelado), no los activos
    const finalizados = pedidos
      .filter(p => ['entregado', 'cancelado'].includes(p.estado))
      .map(p => p.id);

    if (!finalizados.length) {
      Alert.alert('Sin historial', 'No hay pedidos finalizados para limpiar.');
      return;
    }

    Alert.alert(
      'Limpiar historial',
      `Se ocultarán ${finalizados.length} pedido${finalizados.length > 1 ? 's' : ''} finalizado${finalizados.length > 1 ? 's' : ''}. Los pedidos activos no se tocan.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpiar',
          style: 'destructive',
          onPress: async () => {
            const nuevos = new Set([...ocultos, ...finalizados]);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...nuevos]));
            setOcultos(nuevos);
          },
        },
      ]
    );
  };

  const pedidosVisibles = pedidos.filter(p => !ocultos.has(p.id));
  const hayFinalizados  = pedidosVisibles.some(p => ['entregado', 'cancelado'].includes(p.estado));

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const listHeader = (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>Mis pedidos</Text>
      {hayFinalizados && (
        <TouchableOpacity onPress={limpiarHistorial}>
          <Text style={styles.limpiarBtn}>Limpiar historial</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <FlatList keyboardShouldPersistTaps="handled"
        ref={flatListRef}
        ListHeaderComponent={listHeader}
        data={pedidosVisibles}
        keyExtractor={p => p.id}
        renderItem={({ item }) => (
          <PedidoCard
            pedido={item}
            onPress={() => setDetalleModal({ visible: true, pedido: item })}
            onRepetir={handleRepetir}
            onCalificar={(p) => setCalModal({ visible: true, pedido: p })}
            onSolicitarDevolucion={(p) => setDevModal({ visible: true, pedido: p })}
          />
        )}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <FontAwesomeIcon icon={faBox} size={52} color={COLORS.grayMid} style={{ marginBottom: 14 }} />
            <Text style={styles.emptyTitle}>Todavía no hiciste pedidos</Text>
          </View>
        }
      />
      <PedidoDetalleModal
        visible={detalleModal.visible}
        pedido={detalleModal.pedido}
        onClose={() => setDetalleModal({ visible: false, pedido: null })}
        actionLabel={detalleModal.pedido && ESTADOS_ACTIVOS.includes(detalleModal.pedido.estado) ? 'Ver seguimiento' : null}
        onAction={(p) => {
          setDetalleModal({ visible: false, pedido: null });
          navigation.navigate('Tracking', { pedidoId: p.id });
        }}
      />
      <CalificarModal
        visible={calModal.visible}
        pedido={calModal.pedido}
        onClose={() => setCalModal({ visible: false, pedido: null })}
        onConfirm={() => {
          setCalModal({ visible: false, pedido: null });
          fetchPedidos();
        }}
      />
      <MotivoDevolucionModal
        visible={devModal.visible}
        title="Solicitar devolución"
        subtitle={devModal.pedido
          ? `Contanos el motivo de la devolución del pedido #${devModal.pedido.numeroPedido}. Es obligatorio.`
          : 'Contanos brevemente el motivo de la devolución.'}
        placeholder="Ej: el pedido llegó incompleto..."
        buttonLabel="Enviar solicitud"
        enviando={enviandoDev}
        onClose={() => { if (!enviandoDev) setDevModal({ visible: false, pedido: null }); }}
        onSubmit={enviarSolicitudDevolucion}
      />
    </SafeAreaView>
  );
};

const qs = StyleSheet.create({
  overlay:      { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 8, maxHeight: '92%' },
  handle:       { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  titulo:       { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  subtitulo:    { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: 4, marginBottom: 20 },
  label:        { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, textAlign: 'center', marginBottom: 6 },
  confirmBtn:   { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  confirmBtnTxt:{ color: COLORS.white, fontSize: 15, fontWeight: '700' },
  cancelBtn:    { alignItems: 'center', paddingVertical: 14 },
  cancelBtnTxt: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  input:        { backgroundColor: '#F7F8FA', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.grayMid, minHeight: 72, textAlignVertical: 'top', marginBottom: 8 },
});

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  limpiarBtn:  { fontSize: 13, fontWeight: '600', color: COLORS.error },
  list:        { padding: 16, paddingBottom: 24 },
  card:        { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 14, elevation: 2 },
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardNum:     { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  cardComercioMain: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  cardFecha:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  estadoBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  estadoText:  { fontSize: 12, fontWeight: '700' },
  cardComercio:   { fontSize: 14, color: COLORS.textSecondary, marginTop: 10 },
  cardProgramado: { fontSize: 12, color: '#6366F1', fontWeight: '700', marginTop: 4 },
  cardFooter:  { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  cardItems:   { fontSize: 13, color: COLORS.textSecondary },
  cardTotal:   { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  empty:       { alignItems: 'center', paddingTop: 80 },
  emptyTitle:  { fontSize: 18, fontWeight: '600', color: COLORS.textSecondary, marginTop: 14 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  actionBtn:            { flex: 1, backgroundColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  actionBtnTxt:         { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  actionBtnSecondary:   { flex: 1, borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  actionBtnSecondaryTxt:{ color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  actionBtnRefund:      { marginTop: 8, borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  actionBtnRefundTxt:   { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
});


export default PedidosScreen;

