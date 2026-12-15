import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, ActivityIndicator,
  DeviceEventEmitter, TouchableOpacity,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { pedidosAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';
import PedidoDetalleModal from '../../components/pedidos/PedidoDetalleModal';
import { COLORS, fp } from '../../constants';

const HistorialDeliveryScreen = () => {
  const { user }                = useAuth();
  const [pedidos, setPedidos]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const flatListRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchHistorial = async () => {
    try {
      const { data } = await pedidosAPI.historialDelivery();
      const rows = Array.isArray(data) ? data : (data?.rows ?? []);
      setPedidos(rows.filter(p => ['entregado', 'cancelado'].includes(p.estado)));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchHistorial(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchHistorial(); }, []);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>;

  const entregados = pedidos.filter(p => p.estado === 'entregado');
  const totalEnvios = entregados.reduce((s, p) => s + parseFloat(p.costoEnvio || 0), 0);

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Historial</Text>
      </View>

      <View style={styles.stats}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{entregados.length}</Text>
          <Text style={styles.statLabel}>Entregas</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: COLORS.success }]}>${fp(totalEnvios)}</Text>
          <Text style={styles.statLabel}>Ganado (envíos)</Text>
        </View>
      </View>

      <FlatList
        ref={flatListRef}
        data={pedidos}
        keyExtractor={p => p.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        renderItem={({ item }) => {
          const fecha = new Date(item.createdAt).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
          const entregado = item.estado === 'entregado';
          return (
            <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => setSelected(item)}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.num}>#{item.numeroPedido}</Text>
                  <Text style={styles.fecha}>{fecha}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: entregado ? '#E8F5E9' : '#FFEBEE' }]}>
                  <Text style={[styles.badgeTxt, { color: entregado ? COLORS.success : COLORS.error }]}>
                    {entregado ? 'Entregado' : 'Cancelado'}
                  </Text>
                </View>
              </View>
              <Text style={styles.comercio}>{item.comercio?.nombre}</Text>
              <View style={styles.cardFooter}>
                <Text style={styles.direccion} numberOfLines={1}>{item.direccionEntrega}</Text>
                <Text style={styles.envio}>${fp(parseFloat(item.costoEnvio || 0))} envío</Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTxt}>No tenés entregas completadas todavía</Text>
          </View>
        }
      />
      <PedidoDetalleModal visible={!!selected} pedido={selected} onClose={() => setSelected(null)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: COLORS.background },
  center:     { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:     { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  headerTitle:{ fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  stats:      { flexDirection: 'row', paddingHorizontal: 16, gap: 12, marginBottom: 4 },
  statBox:    { flex: 1, backgroundColor: COLORS.white, borderRadius: 14, padding: 14, alignItems: 'center', elevation: 2 },
  statNum:    { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  statLabel:  { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  card:       { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
  cardTop:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  num:        { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  fecha:      { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  badge:      { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeTxt:   { fontSize: 12, fontWeight: '700' },
  comercio:   { fontSize: 14, color: COLORS.textSecondary, marginTop: 8 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  direccion:  { fontSize: 12, color: COLORS.textSecondary, flex: 1, marginRight: 8 },
  envio:      { fontSize: 13, fontWeight: '700', color: COLORS.success },
  empty:      { alignItems: 'center', paddingTop: 60 },
  emptyTxt:   { fontSize: 15, color: COLORS.textSecondary },
});

export default HistorialDeliveryScreen;
