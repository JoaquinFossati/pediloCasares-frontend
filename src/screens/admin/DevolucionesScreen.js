import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { devolucionesAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const ESTADO_CFG = {
  pendiente: { label: 'Pendiente', color: '#B45309', bg: '#FEF3C7' },
  aceptada:  { label: 'Aceptada',  color: '#1D4ED8', bg: '#DBEAFE' },
  pagada:    { label: 'Pagada',    color: '#15803D', bg: '#DCFCE7' },
  rechazada: { label: 'Rechazada', color: '#B91C1C', bg: '#FEE2E2' },
  cancelada: { label: 'Cancelada', color: '#4B5563', bg: '#F3F4F6' },
};

const formatFecha = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
};

const AdminDevolucionesScreen = ({ navigation }) => {
  const [devoluciones, setDevoluciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtro, setFiltro] = useState('activas'); // activas | todas

  const fetchData = useCallback(async () => {
    try {
      const { data } = await devolucionesAPI.listarAdmin();
      setDevoluciones(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[devoluciones] fetch error:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchData(); }, [fetchData]));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const activas = devoluciones.filter(d => ['pendiente', 'aceptada'].includes(d.estado));
  const lista = filtro === 'activas' ? activas : devoluciones;
  const totalActivo = activas.reduce((s, d) => s + (parseFloat(d.monto) || 0), 0);

  const listHeader = (
    <View>
      <View style={styles.resumen}>
        <View style={styles.resumenIcon}>
          <FontAwesomeIcon icon={faSackDollar} size={22} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.resumenLabel}>Devoluciones activas</Text>
          <Text style={styles.resumenSub}>
            {activas.length} solicitud{activas.length === 1 ? '' : 'es'} · ${fp(totalActivo)} a devolver
          </Text>
        </View>
      </View>

      <View style={styles.filters}>
        <TouchableOpacity
          style={[styles.filterChip, filtro === 'activas' && styles.filterChipActive]}
          onPress={() => setFiltro('activas')}
        >
          <Text style={[styles.filterTxt, filtro === 'activas' && styles.filterTxtActive]}>
            Activas{activas.length > 0 ? ` (${activas.length})` : ''}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, filtro === 'todas' && styles.filterChipActive]}
          onPress={() => setFiltro('todas')}
        >
          <Text style={[styles.filterTxt, filtro === 'todas' && styles.filterTxtActive]}>Todas</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItem = ({ item }) => {
    const cfg = ESTADO_CFG[item.estado] || ESTADO_CFG.pendiente;
    const comprobantes = item.comprobantes || [];
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('DevolucionPago', { devolucionId: item.id })}
      >
        <View style={styles.cardTop}>
          <Text style={styles.pedido}>Pedido #{item.pedido?.numeroPedido || '-'}</Text>
          <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.badgeTxt, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
        </View>

        <Text style={styles.cliente}>{item.cliente?.nombre || 'Cliente'}</Text>
        {item.cliente?.telefono ? (
          <Text style={styles.meta}>Tel: {item.cliente.telefono}</Text>
        ) : null}
        <Text style={styles.meta} numberOfLines={2}>{item.motivo || 'Devolución al cliente'}</Text>
        <Text style={styles.metaSmall}>
          {item.pedido?.comercio?.nombre ? `${item.pedido.comercio.nombre} · ` : ''}
          {formatFecha(item.createdAt)}
        </Text>

        <View style={styles.cardBottom}>
          <View style={{ flex: 1 }}>
            <Text style={styles.monto}>${fp(item.monto)}</Text>
            <Text style={styles.comprobantesInfo}>
              {comprobantes.length > 0
                ? `${comprobantes.length} comprobante${comprobantes.length === 1 ? '' : 's'} de compra`
                : 'Sin comprobante adjunto'}
            </Text>
          </View>
          <View style={styles.verBtn}>
            <Text style={styles.verBtnTxt}>Ver pago  ›</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={lista}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>
                {filtro === 'activas' ? 'No hay devoluciones pendientes' : 'Todavía no hay devoluciones'}
              </Text>
              <Text style={styles.emptySub}>
                Cuando un cliente tenga dinero a favor por una edición o cancelación de pedido, aparece acá.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, paddingBottom: 28 },
  resumen: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white,
    borderRadius: 14, padding: 14, marginBottom: 12, elevation: 2,
  },
  resumenIcon: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary + '15',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  resumenLabel: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  resumenSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  filterChip: {
    paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20,
    borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white,
  },
  filterChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filterTxt: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  filterTxtActive: { color: COLORS.primary },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 12, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  pedido: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeTxt: { fontSize: 11, fontWeight: '800' },
  cliente: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  meta: { fontSize: 13, color: COLORS.textSecondary, marginTop: 3, lineHeight: 18 },
  metaSmall: { fontSize: 11, color: COLORS.textSecondary, marginTop: 5 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  monto: { fontSize: 20, fontWeight: '900', color: COLORS.primary },
  comprobantesInfo: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  verBtn: { backgroundColor: COLORS.primary + '15', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 },
  verBtnTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  emptyBox: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  emptySub: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 19 },
});

export default AdminDevolucionesScreen;
