import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, ActivityIndicator, Modal, ScrollView,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMoneyBills, faMobileScreen, faMapLocationDot, faShop, faHouseChimney, faBox, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI, walletAPI } from '../../api';
import useNotificacionTarget from '../../hooks/useNotificacionTarget';
import { COLORS, fp } from '../../constants';

const calcDistanciaKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/* ── Modal con info completa del pedido ─────────────────────────── */
const ModalDetallePedido = ({ pedido, visible, onClose, onTomar, saldoPropio }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  if (!pedido) return null;
  const esEfectivo       = pedido.metodoPago === 'efectivo';
  const totalNum         = parseFloat(pedido.total);
  const envioNum         = parseFloat(pedido.costoEnvio) || 0;
  const saldoRequerido   = totalNum - envioNum;
  const saldoInsuficiente = esEfectivo && saldoPropio !== null && saldoPropio < saldoRequerido;
  const comercio         = pedido.comercio || pedido.Comercio;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={ms.overlay}>
        <View style={[ms.sheet, { paddingBottom: 32 + bottomInset }]}>
          <View style={ms.handle} />
          <Text style={ms.titulo}>#{pedido.numeroPedido}</Text>
          <ScrollView showsVerticalScrollIndicator={false}>

          {/* Método de pago */}
          <View style={ms.row}>
            <Text style={ms.label}>Método de pago</Text>
            <View style={[ms.pagoBadge, esEfectivo && ms.pagoBadgeEfectivo]}>
              <FontAwesomeIcon icon={esEfectivo ? faMoneyBills : faMobileScreen} size={12} color={esEfectivo ? '#65530F' : '#1E40AF'} style={{ marginRight: 4 }} />
              <Text style={[ms.pagoTxt, esEfectivo && ms.pagoTxtEfectivo]}>
                {esEfectivo ? 'Efectivo' : 'Transferencia'}
              </Text>
            </View>
          </View>

          {/* Distancia estimada */}
          {comercio?.latitud && comercio?.longitud && pedido.latitudEntrega && pedido.longitudEntrega && (
            <View style={ms.row}>
              <Text style={ms.label}>Distancia estimada</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <FontAwesomeIcon icon={faMapLocationDot} size={12} color={COLORS.primary} />
                <Text style={ms.value}>{calcDistanciaKm(comercio.latitud, comercio.longitud, pedido.latitudEntrega, pedido.longitudEntrega).toFixed(1)} km</Text>
              </View>
            </View>
          )}

          {/* Dirección comercio */}
          {comercio && (
            <View style={ms.block}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><FontAwesomeIcon icon={faShop} size={12} color={COLORS.textSecondary} /><Text style={ms.label}>Comercio (punto de retiro)</Text></View>
              <Text style={ms.value}>{comercio.nombre}</Text>
              {comercio.direccion ? (
                <Text style={ms.valueSub}>{comercio.direccion}</Text>
              ) : null}
            </View>
          )}

          {/* Dirección destino */}
          <View style={ms.block}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><FontAwesomeIcon icon={faHouseChimney} size={12} color={COLORS.textSecondary} /><Text style={ms.label}>Destino (entrega)</Text></View>
            <Text style={ms.value}>{pedido.direccionEntrega}</Text>
          </View>

          {/* Productos */}
          <View style={ms.block}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><FontAwesomeIcon icon={faBox} size={12} color={COLORS.textSecondary} /><Text style={ms.label}>Productos</Text></View>
            {(pedido.detalles || []).map((d, i) => (
              <Text key={d.id || i} style={ms.detalle}>
                · {d.cantidad}x {d.nombreProducto || d.producto?.nombre}
              </Text>
            ))}
            {(!pedido.detalles || pedido.detalles.length === 0) && (
              <Text style={ms.valueSub}>{pedido.detalles?.length || 0} items</Text>
            )}
          </View>

          {/* Total */}
          <View style={[ms.row, { marginTop: 4 }]}>
            <Text style={ms.label}>Total a cobrar</Text>
            <Text style={ms.total}>${fp(pedido.total)}</Text>
          </View>

          {saldoInsuficiente && (
            <View style={ms.warningBox}>
              <Text style={ms.warningTxt}>
                ⚠️ Saldo insuficiente — necesitás ${fp(saldoRequerido)} en tu billetera para tomar este pedido en efectivo
              </Text>
            </View>
          )}

          </ScrollView>

          {/* Botones */}
          <View style={ms.btns}>
            <TouchableOpacity style={ms.btnCerrar} onPress={onClose}>
              <Text style={ms.btnCerrarTxt}>Volver</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[ms.btnTomar, saldoInsuficiente && ms.btnDisabled]}
              onPress={() => { onClose(); onTomar(pedido.id); }}
              disabled={saldoInsuficiente}
            >
              <Text style={ms.btnTomarTxt}>Tomar entrega →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

/* ── Card del pedido disponible ─────────────────────────────────── */
const PedidoDisponibleCard = ({ pedido, onVerDetalle, saldoPropio }) => {
  const esEfectivo       = pedido.metodoPago === 'efectivo';
  const totalNum         = parseFloat(pedido.total);
  const envioNum         = parseFloat(pedido.costoEnvio) || 0;
  const saldoRequerido   = totalNum - envioNum;
  const saldoInsuficiente = esEfectivo && saldoPropio !== null && saldoPropio < saldoRequerido;

  return (
    <TouchableOpacity
      style={[styles.card, saldoInsuficiente && styles.cardWarning]}
      onPress={() => onVerDetalle(pedido)}
      activeOpacity={0.85}
    >
      <View style={styles.cardTop}>
        <Text style={styles.cardNum}>#{pedido.numeroPedido}</Text>
        <Text style={styles.cardTotal}>${fp(pedido.total)}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <FontAwesomeIcon icon={faShop} size={13} color={COLORS.textPrimary} />
        <Text style={styles.comercio}>{pedido.comercio?.nombre || pedido.Comercio?.nombre}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <FontAwesomeIcon icon={faMapLocationDot} size={13} color={COLORS.textSecondary} />
        <Text style={styles.direccion}>{pedido.direccionEntrega}</Text>
      </View>
      <View style={styles.metaRow}>
        <Text style={styles.items}>{pedido.detalles?.length || 0} items</Text>
        <View style={[styles.pagoBadge, esEfectivo && styles.pagoBadgeEfectivo]}>
          <FontAwesomeIcon icon={esEfectivo ? faMoneyBills : faMobileScreen} size={12} color={esEfectivo ? '#65530F' : '#1E40AF'} style={{ marginRight: 4 }} />
          <Text style={[styles.pagoTxt, esEfectivo && styles.pagoTxtEfectivo]}>
            {esEfectivo ? 'Efectivo' : 'Transferencia'}
          </Text>
        </View>
      </View>
      {saldoInsuficiente && (
        <View style={styles.warningBox}>
          <Text style={styles.warningTxt}>⚠️ Saldo insuficiente para tomar este pedido en efectivo</Text>
        </View>
      )}
      <View style={styles.verDetalleBtnRow}>
        <Text style={styles.verDetalleTxt}>Ver detalle y tomar →</Text>
      </View>
    </TouchableOpacity>
  );
};

/* ── Pantalla principal ─────────────────────────────────────────── */
const DisponiblesScreen = ({ navigation }) => {
  const [pedidos, setPedidos]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [saldoPropio, setSaldoPropio] = useState(null);
  const [modalPedido, setModalPedido] = useState(null);

  const fetchDisponibles = async () => {
    try {
      const [{ data }, walletRes] = await Promise.all([
        pedidosAPI.disponibles(),
        walletAPI.miBilletera().catch(() => ({ data: { saldo: null } })),
      ]);
      setPedidos(data);
      setSaldoPropio(walletRes.data.saldo !== null ? parseFloat(walletRes.data.saldo) : null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => {
    fetchDisponibles();
    const interval = setInterval(fetchDisponibles, 10000);
    return () => clearInterval(interval);
  }, []));

  const abrirDisponibleDesdeNotificacion = useCallback(async ({ pedidoId }) => {
    if (!pedidoId) return;
    try {
      const { data } = await pedidosAPI.disponibles();
      const lista = data || [];
      setPedidos(lista);
      const encontrado = lista.find(p => p.id === pedidoId);
      if (encontrado) setModalPedido(encontrado);
    } catch (err) {
      console.warn('[notif] No se pudo abrir el pedido disponible:', err?.message || err);
    }
  }, []);

  useNotificacionTarget('deliveryPedidoDisponible', abrirDisponibleDesdeNotificacion);

  const onTomar = async (pedidoId) => {
    try {
      await pedidosAPI.tomarEntrega(pedidoId);
      navigation.navigate('EntregaActiva', { pedidoId });
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'No se pudo tomar el pedido');
    }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); fetchDisponibles(); }, []);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pedidos disponibles</Text>
      </View>

      <FlatList
        data={pedidos}
        keyExtractor={p => p.id}
        renderItem={({ item }) => (
          <PedidoDisponibleCard
            pedido={item}
            onVerDetalle={setModalPedido}
            saldoPropio={saldoPropio}
          />
        )}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>🔍</Text>
            <Text style={styles.emptyTitle}>Sin pedidos disponibles</Text>
            <Text style={styles.emptySubtitle}>Se actualizan cada 10 segundos</Text>
          </View>
        }
      />

      <ModalDetallePedido
        pedido={modalPedido}
        visible={!!modalPedido}
        onClose={() => setModalPedido(null)}
        onTomar={onTomar}
        saldoPropio={saldoPropio}
      />
    </SafeAreaView>
  );
};

/* ── Estilos ────────────────────────────────────────────────────── */
const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:      { padding: 4, marginRight: 12 },
  backIcon:     { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:  { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  list:         { padding: 16, paddingBottom: 24 },
  card:         { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 14, elevation: 2 },
  cardWarning:  { borderWidth: 1.5, borderColor: '#F59E0B' },
  cardTop:      { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  cardNum:      { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  cardTotal:    { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  comercio:     { fontSize: 14, color: COLORS.textPrimary },
  direccion:    { fontSize: 13, color: COLORS.textSecondary },
  metaRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  items:        { fontSize: 13, color: COLORS.textSecondary },
  pagoBadge:         { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, backgroundColor: COLORS.grayLight, flexDirection: 'row', alignItems: 'center' },
  pagoBadgeEfectivo: { backgroundColor: '#FFF8E1' },
  pagoTxt:           { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  pagoTxtEfectivo:   { color: '#B45309' },
  warningBox:   { backgroundColor: '#FFF8E1', borderRadius: 10, padding: 10, marginBottom: 10, borderLeftWidth: 3, borderLeftColor: '#F59E0B' },
  warningTxt:   { fontSize: 12, color: '#92400E', fontWeight: '600' },
  verDetalleBtnRow: { alignItems: 'center', paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  verDetalleTxt:    { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  empty:        { alignItems: 'center', paddingTop: 80 },
  emptyEmoji:   { fontSize: 52 },
  emptyTitle:   { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginTop: 14 },
  emptySubtitle:{ fontSize: 13, color: COLORS.textSecondary, marginTop: 6 },
});

const ms = StyleSheet.create({
  overlay:  { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:    { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 32, maxHeight: '85%' },
  handle:   { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginTop: 10, marginBottom: 16 },
  titulo:   { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, paddingHorizontal: 20, marginBottom: 16 },
  row:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  block:    { paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  label:    { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 4 },
  value:    { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  valueSub: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  detalle:  { fontSize: 14, color: COLORS.textPrimary, marginTop: 2 },
  total:    { fontSize: 20, fontWeight: '900', color: COLORS.primary },
  pagoBadge:         { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, backgroundColor: COLORS.grayLight, flexDirection: 'row', alignItems: 'center' },
  pagoBadgeEfectivo: { backgroundColor: '#FFF8E1' },
  pagoTxt:           { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  pagoTxtEfectivo:   { color: '#B45309' },
  warningBox: { marginHorizontal: 20, marginTop: 12, backgroundColor: '#FFF8E1', borderRadius: 10, padding: 12, borderLeftWidth: 3, borderLeftColor: '#F59E0B' },
  warningTxt: { fontSize: 13, color: '#92400E', fontWeight: '600', lineHeight: 18 },
  btns:       { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 16 },
  btnCerrar:  { flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.grayMid, alignItems: 'center' },
  btnCerrarTxt:{ fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  btnTomar:   { flex: 2, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center' },
  btnTomarTxt:{ fontSize: 15, fontWeight: '800', color: COLORS.white },
  btnDisabled:{ backgroundColor: COLORS.grayMid },
});

export default DisponiblesScreen;
