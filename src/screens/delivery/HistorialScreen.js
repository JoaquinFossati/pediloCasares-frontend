import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, ActivityIndicator,
  DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { pedidosAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { COLORS, fp } from '../../constants';

const HistorialDeliveryScreen = () => {
  const { user }                = useAuth();
  const [pedidos, setPedidos]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const totalGanado = pedidos.reduce((sum, p) => sum + parseFloat(p.costoEnvio || 0), 0);

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Historial</Text>
      </View>
      {pedidos.length > 0 && (
        <View style={styles.summaryCard}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryVal}>{pedidos.length}</Text>
            <Text style={styles.summaryLabel}>Entregas</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryVal}>${fp(totalGanado)}</Text>
            <Text style={styles.summaryLabel}>Ganado</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryVal}>⭐ {user?.rating?.toFixed(1) || '—'}</Text>
            <Text style={styles.summaryLabel}>Rating</Text>
          </View>
        </View>
      )}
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
          const fecha = new Date(item.createdAt).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: '2-digit' });
          return (
            <View style={styles.card}>
              <View style={styles.cardLeft}>
                <Text style={styles.cardNum}>#{item.numeroPedido}</Text>
                <Text style={styles.cardFecha}>{fecha}</Text>
                <Text style={styles.cardComercio}>{item.comercio?.nombre}</Text>
              </View>
              <View style={styles.cardRight}>
                {item.costoEnvio > 0 && (
                  <Text style={styles.ganancia}>+${fp(item.costoEnvio)}</Text>
                )}
                <View style={styles.entregadoBadge}>
                  <Text style={styles.entregadoText}>Entregado</Text>
                </View>
              </View>
            </View>
          );
        }}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>📋</Text>
            <Text style={styles.emptyTitle}>Sin entregas todavía</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  summaryCard: { flexDirection: 'row', backgroundColor: COLORS.white, marginHorizontal: 16, marginBottom: 16, borderRadius: 16, padding: 16, elevation: 2 },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryVal:  { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  summaryLabel: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  summaryDivider: { width: 1, backgroundColor: COLORS.grayLight, marginHorizontal: 8 },
  list:        { padding: 16, paddingBottom: 24 },
  card:        { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 12, elevation: 2, flexDirection: 'row', alignItems: 'center' },
  cardLeft:    { flex: 1 },
  cardNum:     { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  cardFecha:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cardComercio: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  cardRight:   { alignItems: 'flex-end' },
  ganancia:    { fontSize: 18, fontWeight: '800', color: COLORS.success, marginBottom: 6 },
  entregadoBadge: { backgroundColor: COLORS.success + '20', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  entregadoText: { fontSize: 11, fontWeight: '700', color: COLORS.success },
  empty:       { alignItems: 'center', paddingTop: 80 },
  emptyEmoji:  { fontSize: 52 },
  emptyTitle:  { fontSize: 18, fontWeight: '600', color: COLORS.textSecondary, marginTop: 14 },
});

export default HistorialDeliveryScreen;
