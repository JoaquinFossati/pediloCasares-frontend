import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Switch, Modal,
  RefreshControl, ScrollView, Alert, DeviceEventEmitter, ActivityIndicator,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useAuth } from '../../context/AuthContext';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faSackDollar, faBox, faTrophy, faStar, faMotorcycle, faMoneyBills, faMobileScreen, faMapLocationDot, faShop, faHouseChimney, faMagnifyingGlass, faClipboardList } from '@fortawesome/free-solid-svg-icons';
import { dashboardAPI, usuariosAPI, pedidosAPI, walletAPI } from '../../api';
import { useSocket } from '../../hooks/useSocket';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import StatsBar from '../../components/common/StatsBar';
import { COLORS, fp } from '../../constants';

const KPICard = ({ icon, valor, label }) => (
  <Card style={styles.kpiCard}>
    <FontAwesomeIcon icon={icon} size={24} color={COLORS.primary} />
    <Text style={styles.kpiValor}>{valor}</Text>
    <Text style={styles.kpiLabel}>{label}</Text>
  </Card>
);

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
  const esEfectivo        = pedido.metodoPago === 'efectivo';
  const totalNum          = parseFloat(pedido.total);
  const envioNum          = parseFloat(pedido.costoEnvio) || 0;
  const saldoRequerido    = totalNum - envioNum;
  const saldoInsuficiente = esEfectivo && saldoPropio !== null && saldoPropio < saldoRequerido;
  const comercio          = pedido.comercio || pedido.Comercio;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={ms.overlay}>
        <View style={[ms.sheet, { paddingBottom: 32 + bottomInset }]}>
          <View style={ms.handle} />
          <Text style={ms.titulo}>#{pedido.numeroPedido}</Text>
          <ScrollView showsVerticalScrollIndicator={false}>

            <View style={ms.row}>
              <Text style={ms.label}>Método de pago</Text>
              <View style={[ms.pagoBadge, esEfectivo && ms.pagoBadgeEfectivo]}>
                <FontAwesomeIcon icon={esEfectivo ? faMoneyBills : faMobileScreen} size={12} color={esEfectivo ? '#65530F' : '#1E40AF'} style={{ marginRight: 4 }} />
                <Text style={[ms.pagoTxt, esEfectivo && ms.pagoTxtEfectivo]}>
                  {esEfectivo ? 'Efectivo' : 'Transferencia'}
                </Text>
              </View>
            </View>

            {comercio?.latitud && comercio?.longitud && pedido.latitudEntrega && pedido.longitudEntrega && (
              <View style={ms.row}>
                <Text style={ms.label}>Distancia estimada</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <FontAwesomeIcon icon={faMapLocationDot} size={12} color={COLORS.primary} />
                  <Text style={ms.value}>{calcDistanciaKm(comercio.latitud, comercio.longitud, pedido.latitudEntrega, pedido.longitudEntrega).toFixed(1)} km</Text>
                </View>
              </View>
            )}

            {comercio && (
              <View style={ms.block}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><FontAwesomeIcon icon={faShop} size={12} color={COLORS.textSecondary} /><Text style={ms.label}>Comercio (punto de retiro)</Text></View>
                <Text style={ms.value}>{comercio.nombre}</Text>
                {comercio.direccion ? <Text style={ms.valueSub}>{comercio.direccion}</Text> : null}
              </View>
            )}

            <View style={ms.block}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><FontAwesomeIcon icon={faHouseChimney} size={12} color={COLORS.textSecondary} /><Text style={ms.label}>Destino (entrega)</Text></View>
              <Text style={ms.value}>{pedido.direccionEntrega}</Text>
            </View>

            <View style={ms.block}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><FontAwesomeIcon icon={faBox} size={12} color={COLORS.textSecondary} /><Text style={ms.label}>Productos</Text></View>
              {(pedido.detalles || []).map((d, i) => (
                <Text key={d.id || i} style={ms.detalle}>
                  · {d.cantidad}x {d.nombreProducto || d.producto?.nombre}
                </Text>
              ))}
            </View>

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

          <View style={ms.btns}>
            <TouchableOpacity style={ms.btnCerrar} onPress={onClose}>
              <Text style={ms.btnCerrarTxt}>Volver</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[ms.btnTomar, saldoInsuficiente && ms.btnDisabled]}
              onPress={() => { onClose(); onTomar(pedido); }}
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

/* ── Card del pedido (abre modal) ───────────────────────────────── */
const PedidoDisponibleCard = ({ pedido, onVerDetalle }) => (
  <TouchableOpacity style={styles.disponibleCard} onPress={() => onVerDetalle(pedido)} activeOpacity={0.85}>
    <View style={styles.disponibleTop}>
      <Text style={styles.disponibleNum}>#{pedido.numeroPedido}</Text>
      <Text style={styles.disponibleComercio}>{pedido.comercio?.nombre || pedido.Comercio?.nombre}</Text>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
      <FontAwesomeIcon icon={faMapLocationDot} size={12} color={COLORS.textSecondary} />
      <Text style={styles.disponibleDir}>{pedido.direccionEntrega}</Text>
    </View>
    {pedido.detalles?.length > 0 && (
      <Text style={styles.disponibleItems} numberOfLines={2}>
        {pedido.detalles.map(d => `${d.cantidad}x ${d.nombreProducto}`).join(', ')}
      </Text>
    )}
    <View style={styles.disponibleFooter}>
      <Text style={styles.disponibleTotal}>${fp(pedido.total)}</Text>
      <Text style={styles.verDetalleTxt}>Ver detalle y tomar →</Text>
    </View>
  </TouchableOpacity>
);

const DashboardDeliveryScreen = ({ navigation }) => {
  const { user, updateUser } = useAuth();
  const [dashboard, setDashboard]           = useState(null);
  const [disponibles, setDisponibles]       = useState([]);
  const [loading, setLoading]               = useState(true);
  const [refreshing, setRefreshing]         = useState(false);
  const [toggling, setToggling]             = useState(false);
  const [tomandoId, setTomandoId]           = useState(null);
  const [statsKey, setStatsKey]             = useState(0);
  const [modalPedido, setModalPedido]       = useState(null);
  const [saldoPropio, setSaldoPropio]       = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchData = async () => {
    try {
      const [dashRes, dispRes, walletRes] = await Promise.all([
        dashboardAPI.delivery(),
        pedidosAPI.disponibles(),
        walletAPI.miBilletera().catch(() => ({ data: { saldo: null } })),
      ]);
      setDashboard(dashRes.data);
      setDisponibles(dispRes.data || []);
      setSaldoPropio(walletRes.data.saldo !== null ? parseFloat(walletRes.data.saldo) : null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const { connect, disconnect } = useSocket();

  useEffect(() => {
    fetchData();
    const setupSocket = async () => {
      const socket = await connect();
      if (!socket) return;
      socket.on('pedido:nuevo-disponible', () => fetchData());
    };
    setupSocket();
    return () => disconnect();
  }, []);

  const toggleEnLinea = async (value) => {
    setToggling(true);
    try {
      await usuariosAPI.toggleEnLinea({ enLinea: value });
      updateUser({ enLinea: value });
      fetchData();
    } catch {
      Alert.alert('Error', 'No se pudo cambiar el estado');
    } finally {
      setToggling(false);
    }
  };

  const tomarEntrega = async (pedido) => {
    setTomandoId(pedido.id);
    try {
      await pedidosAPI.tomarEntrega(pedido.id);
      navigation.navigate('EntregaActiva', { pedidoId: pedido.id });
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo tomar el pedido');
    } finally {
      setTomandoId(null);
    }
  };

  const handleVerDetalle = (pedido) => setModalPedido(pedido);

  const onRefresh = useCallback(() => { setRefreshing(true); setStatsKey(k => k + 1); fetchData(); }, []);

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView
        ref={scrollRef}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <FontAwesomeIcon icon={faMotorcycle} size={20} color={COLORS.primary} />
              <Text style={styles.greeting}>Hola, {user?.nombre?.split(' ')[0]}</Text>
            </View>
            <View style={styles.ratingRow}>
              <FontAwesomeIcon icon={faStar} size={13} color="#F59E0B" style={{ marginRight: 4 }} />
              <Text style={styles.rating}>{user?.rating?.toFixed(1) || '—'}</Text>
            </View>
          </View>
          <View style={styles.onlineContainer}>
            <Text style={[styles.onlineLabel, { color: user?.enLinea ? COLORS.success : COLORS.gray }]}>
              {user?.enLinea ? 'EN LÍNEA' : 'DESCONECTADO'}
            </Text>
            <Switch
              value={user?.enLinea || false}
              onValueChange={toggleEnLinea}
              disabled={toggling}
              trackColor={{ false: COLORS.grayMid, true: COLORS.success + '80' }}
              thumbColor={user?.enLinea ? COLORS.success : COLORS.gray}
            />
          </View>
        </View>

        {/* Stats generales */}
        <StatsBar style={styles.statsBar} refreshKey={statsKey} />

        {/* KPIs */}
        {dashboard && (
          <View style={styles.kpisRow}>
            <KPICard icon={faSackDollar} valor={`$${fp(dashboard.gananciasHoy)}`} label="Hoy" />
            <KPICard icon={faBox}        valor={dashboard.entregasHoy}             label="Entregas hoy" />
            <KPICard icon={faTrophy}     valor={dashboard.entregasTotal}           label="Total" />
          </View>
        )}

        {/* Entrega activa */}
        {dashboard?.entregaActiva ? (
          <Card style={styles.entregaCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <FontAwesomeIcon icon={faMapLocationDot} size={15} color={COLORS.primary} />
              <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Entrega en curso</Text>
            </View>
            <Text style={styles.pedidoNum}>#{dashboard.entregaActiva.numeroPedido}</Text>
            <Text style={styles.pedidoInfo}>Cliente: {dashboard.entregaActiva.cliente?.nombre}</Text>
            <Text style={styles.pedidoInfo}>Dirección: {dashboard.entregaActiva.direccionEntrega}</Text>
            <Button
              title="VER ENTREGA"
              onPress={() => navigation.navigate('EntregaActiva', { pedidoId: dashboard.entregaActiva.id })}
              style={styles.btnEntrega}
            />
          </Card>
        ) : (
          <>
            {/* Estado en línea / desconectado */}
            {!user?.enLinea && (
              <Card style={styles.offlineCard}>
                <Text style={styles.emptyEmoji}>😴</Text>
                <Text style={styles.emptyTitle}>Estás desconectado</Text>
                <Text style={styles.emptySubtitle}>Activá "EN LÍNEA" para recibir pedidos</Text>
              </Card>
            )}

            {/* Pedidos disponibles */}
            {user?.enLinea && (
              <View style={{ marginHorizontal: 20 }}>
                <View style={styles.disponibleHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <FontAwesomeIcon icon={disponibles.length > 0 ? faClipboardList : faMagnifyingGlass} size={15} color={COLORS.textPrimary} />
                    <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                      {disponibles.length > 0 ? `Pedidos disponibles (${disponibles.length})` : 'Buscando pedidos...'}
                    </Text>
                  </View>
                </View>

                {disponibles.length === 0 ? (
                  <Card style={styles.buscandoCard}>
                    <FontAwesomeIcon icon={faMagnifyingGlass} size={40} color={COLORS.grayMid} />
                    <Text style={styles.emptySubtitle}>Te notificaremos cuando haya uno disponible</Text>
                  </Card>
                ) : (
                  disponibles.map(p => (
                    <PedidoDisponibleCard
                      key={p.id}
                      pedido={p}
                      onVerDetalle={handleVerDetalle}
                    />
                  ))
                )}
              </View>
            )}
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <ModalDetallePedido
        pedido={modalPedido}
        visible={!!modalPedido}
        onClose={() => setModalPedido(null)}
        onTomar={(p) => { setModalPedido(null); tomarEntrega(p); }}
        saldoPropio={saldoPropio}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: COLORS.background },
  header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingBottom: 8 },
  greeting:      { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  ratingRow:     { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  rating:        { fontSize: 14, color: COLORS.textSecondary },
  onlineContainer: { alignItems: 'center' },
  onlineLabel:   { fontSize: 11, fontWeight: '800', marginBottom: 4 },
  statsBar:      { marginHorizontal: 20, marginBottom: 4 },
  kpisRow:       { flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginVertical: 16 },
  kpiCard:       { flex: 1, alignItems: 'center', padding: 12 },
  kpiValor:      { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  kpiLabel:      { fontSize: 11, color: COLORS.textSecondary, marginTop: 2, textAlign: 'center' },
  entregaCard:   { marginHorizontal: 20 },
  sectionTitle:  { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 12 },
  pedidoNum:     { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  pedidoInfo:    { fontSize: 14, color: COLORS.textSecondary, marginTop: 6 },
  btnEntrega:    { marginTop: 16 },
  offlineCard:   { marginHorizontal: 20, alignItems: 'center', padding: 32 },
  emptyEmoji:    { fontSize: 52 },
  emptyTitle:    { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginTop: 12 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, marginTop: 6, textAlign: 'center' },
  disponibleHeader: { marginBottom: 8 },
  buscandoCard:  { alignItems: 'center', padding: 24 },
  buscandoEmoji: { fontSize: 40, marginBottom: 8 },
  // Pedido disponible card
  disponibleCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 12, elevation: 2 },
  disponibleTop:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  disponibleNum:  { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  disponibleComercio: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary, flex: 1 },
  disponibleDir:  { fontSize: 13, color: COLORS.textSecondary, flex: 1 },
  disponibleItems:{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 10, fontStyle: 'italic' },
  disponibleFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  disponibleTotal:{ fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  verDetalleTxt:  { fontSize: 13, fontWeight: '700', color: COLORS.primary },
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
  btnCerrarTxt: { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  btnTomar:   { flex: 2, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center' },
  btnTomarTxt:{ fontSize: 15, fontWeight: '800', color: COLORS.white },
  btnDisabled:{ backgroundColor: COLORS.grayMid },
});

export default DashboardDeliveryScreen;
