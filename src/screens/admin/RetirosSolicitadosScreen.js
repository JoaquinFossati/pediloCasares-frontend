import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { walletAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const ESTADO_CFG = {
  pendiente: { label: 'Pendiente', color: '#B45309', bg: '#FEF3C7' },
  pagado:    { label: 'Pagado',    color: '#15803D', bg: '#DCFCE7' },
  rechazado: { label: 'Rechazado', color: '#B91C1C', bg: '#FEE2E2' },
};

const ROL_LABEL = {
  comerciante: 'Comerciante',
  delivery: 'Delivery',
  admin: 'Admin',
  cliente: 'Cliente',
};

const formatFecha = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
};

const AdminRetirosSolicitadosScreen = ({ navigation }) => {
  const [retiros, setRetiros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtro, setFiltro] = useState('pendientes'); // pendientes | todas

  const fetchData = useCallback(async () => {
    try {
      const { data } = await walletAPI.retirosAdmin();
      setRetiros(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[retiros] fetch error:', err?.message || err);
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

  const pendientes = retiros.filter((r) => r.estado === 'pendiente');
  const lista = filtro === 'pendientes' ? pendientes : retiros;
  const totalPendiente = pendientes.reduce((s, r) => s + (parseFloat(r.monto) || 0), 0);

  const listHeader = (
    <View>
      <View style={styles.resumen}>
        <View style={styles.resumenIcon}>
          <FontAwesomeIcon icon={faSackDollar} size={22} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.resumenLabel}>Retiros pendientes</Text>
          <Text style={styles.resumenSub}>
            {pendientes.length} solicitud{pendientes.length === 1 ? '' : 'es'} · ${fp(totalPendiente)} a transferir
          </Text>
        </View>
      </View>

      <View style={styles.filters}>
        <TouchableOpacity
          style={[styles.filterChip, filtro === 'pendientes' && styles.filterChipActive]}
          onPress={() => setFiltro('pendientes')}
        >
          <Text style={[styles.filterTxt, filtro === 'pendientes' && styles.filterTxtActive]}>
            Pendientes{pendientes.length > 0 ? ` (${pendientes.length})` : ''}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, filtro === 'todas' && styles.filterChipActive]}
          onPress={() => setFiltro('todas')}
        >
          <Text style={[styles.filterTxt, filtro === 'todas' && styles.filterTxtActive]}>
            Todas
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.ayuda}>
        Los retiros son manuales. Transferí al alias del usuario y marcá el retiro como pagado desde el detalle.
      </Text>
    </View>
  );

  const renderItem = ({ item }) => {
    const cfg = ESTADO_CFG[item.estado] || ESTADO_CFG.pendiente;
    const rolLabel = ROL_LABEL[item.usuario?.rol] || item.usuario?.rol || '';
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('RetiroPago', { retiroId: item.id })}
      >
        <View style={styles.cardTop}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.nombre}>{item.usuario?.nombre || 'Usuario'}</Text>
            <Text style={styles.meta}>
              {rolLabel}{item.usuario?.email ? ` · ${item.usuario.email}` : ''}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.badgeTxt, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
        </View>

        <Text style={styles.alias}>📲 {item.alias}</Text>
        {item.motivoRechazo ? (
          <Text style={styles.motivo}>Motivo: {item.motivoRechazo}</Text>
        ) : null}

        <View style={styles.cardBottom}>
          <View style={{ flex: 1 }}>
            <Text style={styles.monto}>${fp(item.monto)}</Text>
            <Text style={styles.fecha}>{formatFecha(item.createdAt)}</Text>
          </View>
          <View style={styles.verBtn}>
            <Text style={styles.verBtnTxt}>Ver detalle ›</Text>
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
                {filtro === 'pendientes' ? 'No hay retiros pendientes' : 'Todavía no hay retiros solicitados'}
              </Text>
              <Text style={styles.emptySub}>
                Cuando un comerciante o delivery pida retirar saldo de su billetera, aparece acá.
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
  filters: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filterChip: {
    paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20,
    borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white,
  },
  filterChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filterTxt: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  filterTxtActive: { color: COLORS.primary },
  ayuda: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 12 },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 12, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  nombre: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeTxt: { fontSize: 11, fontWeight: '800' },
  alias: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  motivo: { fontSize: 12, color: COLORS.error, marginTop: 4 },
  cardBottom: {
    flexDirection: 'row', alignItems: 'center', marginTop: 10,
    paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.grayLight,
  },
  monto: { fontSize: 20, fontWeight: '900', color: COLORS.primary },
  fecha: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  verBtn: { backgroundColor: COLORS.primary + '15', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 },
  verBtnTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  emptyBox: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  emptySub: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 19 },
});

export default AdminRetirosSolicitadosScreen;
