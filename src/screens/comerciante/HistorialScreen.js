import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Platform, DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { pedidosAPI } from '../../api';
import { COLORS } from '../../constants';

const FILTROS = [
  { key: 'hoy',   label: 'Hoy' },
  { key: 'sem',   label: 'Esta semana' },
  { key: 'mes',   label: 'Este mes' },
  { key: 'todo',  label: 'Todo' },
];

const ESTADO_CFG = {
  entregado: { color: COLORS.success, label: 'Entregado' },
  cancelado:  { color: COLORS.error,  label: 'Cancelado'  },
};

function getRango(key) {
  const hoy = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  if (key === 'hoy') return { desde: fmt(hoy), hasta: fmt(hoy) };

  if (key === 'sem') {
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
    return { desde: fmt(lunes), hasta: fmt(hoy) };
  }

  if (key === 'mes') {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    return { desde: fmt(inicio), hasta: fmt(hoy) };
  }

  return {};
}

const HistorialScreen = () => {
  const [pedidos, setPedidos]         = useState([]);
  const [totalVentas, setTotalVentas] = useState(0);
  const [count, setCount]             = useState(0);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [filtro, setFiltro]           = useState('hoy');
  const flatListRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchHistorial = useCallback(async (f = filtro) => {
    try {
      const params = getRango(f);
      const { data } = await pedidosAPI.historialComercio(params);
      setPedidos(data.pedidos || []);
      setTotalVentas(data.totalVentas || 0);
      setCount(data.count || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filtro]);

  useFocusEffect(useCallback(() => { setLoading(true); fetchHistorial(filtro); }, [filtro]));

  const onRefresh = useCallback(() => { setRefreshing(true); fetchHistorial(filtro); }, [filtro]);

  const cambiarFiltro = (f) => {
    if (f === filtro) return;
    setFiltro(f);
    setLoading(true);
  };

  const formatFecha = (iso) => {
    const d = new Date(iso);
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Historial</Text>
      </View>

      {/* Filtros */}
      <View style={styles.filtrosRow}>
        {FILTROS.map(f => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filtroBtn, filtro === f.key && styles.filtroBtnActive]}
            onPress={() => cambiarFiltro(f.key)}
          >
            <Text style={[styles.filtroTxt, filtro === f.key && styles.filtroTxtActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Resumen */}
      <View style={styles.resumen}>
        <View style={styles.resumenItem}>
          <Text style={styles.resumenVal}>{count}</Text>
          <Text style={styles.resumenLabel}>Pedidos</Text>
        </View>
        <View style={styles.resumenDivider} />
        <View style={styles.resumenItem}>
          <Text style={[styles.resumenVal, { color: COLORS.success }]}>
            ${totalVentas.toLocaleString('es-AR', { minimumFractionDigits: 0 })}
          </Text>
          <Text style={styles.resumenLabel}>Ventas (entregados)</Text>
        </View>
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <FlatList
        ref={flatListRef}
        ListHeaderComponent={listHeader}
        data={pedidos}
        keyExtractor={p => p.id}
        renderItem={({ item }) => {
          const cfg = ESTADO_CFG[item.estado] || ESTADO_CFG.cancelado;
          const cantItems = item.detalles?.reduce((s, d) => s + d.cantidad, 0) || 0;
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.numeroPedido}>{item.numeroPedido}</Text>
                <Text style={[styles.estadoBadge, { color: cfg.color }]}>{cfg.label}</Text>
              </View>
              <Text style={styles.clienteNombre}>{item.cliente?.nombre || '—'}</Text>
              <View style={styles.cardBottom}>
                <Text style={styles.items}>{cantItems} {cantItems === 1 ? 'producto' : 'productos'}</Text>
                <Text style={styles.fecha}>{formatFecha(item.createdAt)}</Text>
                <Text style={styles.total}>${parseFloat(item.subtotal || item.total || 0).toLocaleString('es-AR', { minimumFractionDigits: 0 })}</Text>
              </View>
            </View>
          );
        }}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <Text style={styles.empty}>No hay pedidos en este período</Text>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: COLORS.background },
  center:          { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:          { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  headerTitle:     { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  filtrosRow:      { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  filtroBtn:       { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid },
  filtroBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filtroTxt:       { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  filtroTxtActive: { color: COLORS.primary },
  resumen:         { flexDirection: 'row', marginHorizontal: 16, backgroundColor: COLORS.white, borderRadius: 14, padding: 16, elevation: 2, marginBottom: 12 },
  resumenItem:     { flex: 1, alignItems: 'center' },
  resumenVal:      { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  resumenLabel:    { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  resumenDivider:  { width: 1, backgroundColor: COLORS.grayMid, marginVertical: 4 },
  list:            { padding: 16, paddingBottom: 24 },
  card:            { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 10, elevation: 2 },
  cardTop:         { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  numeroPedido:    { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  estadoBadge:     { fontSize: 12, fontWeight: '700' },
  clienteNombre:   { fontSize: 14, color: COLORS.textPrimary, marginBottom: 8 },
  cardBottom:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  items:           { fontSize: 12, color: COLORS.textSecondary },
  fecha:           { fontSize: 12, color: COLORS.textSecondary },
  total:           { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  empty:           { textAlign: 'center', color: COLORS.textSecondary, marginTop: 60, fontSize: 15 },
});

export default HistorialScreen;
