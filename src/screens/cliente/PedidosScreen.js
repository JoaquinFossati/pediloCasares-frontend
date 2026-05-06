import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faBox } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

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

const PedidoCard = ({ pedido, onPress }) => {
  const cfg = ESTADO_CONFIG[pedido.estado] || ESTADO_CONFIG.pendiente;
  const fecha = new Date(pedido.createdAt).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fechaProgramada = pedido.programadoPara
    ? new Date(pedido.programadoPara).toLocaleDateString('es-AR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null;
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.cardTop}>
        <View>
          <Text style={styles.cardNum}>#{pedido.numeroPedido}</Text>
          <Text style={styles.cardFecha}>{fecha}</Text>
        </View>
        <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
          <Text style={[styles.estadoText, { color: cfg.color }]}>{cfg.label}</Text>
        </View>
      </View>
      <Text style={styles.cardComercio}>{pedido.Comercio?.nombre}</Text>
      {fechaProgramada && (
        <Text style={styles.cardProgramado}>Para el {fechaProgramada}</Text>
      )}
      <View style={styles.cardFooter}>
        <Text style={styles.cardItems}>{pedido.detalles?.length || 0} items</Text>
        <Text style={styles.cardTotal}>${fp(pedido.total)}</Text>
      </View>
    </TouchableOpacity>
  );
};

const PedidosScreen = ({ navigation }) => {
  const [pedidos, setPedidos]       = useState([]);
  const [ocultos, setOcultos]       = useState(new Set());
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
      <FlatList
        ref={flatListRef}
        ListHeaderComponent={listHeader}
        data={pedidosVisibles}
        keyExtractor={p => p.id}
        renderItem={({ item }) => (
          <PedidoCard
            pedido={item}
            onPress={() => {
              if (ESTADOS_ACTIVOS.includes(item.estado)) {
                navigation.navigate('Tracking', { pedidoId: item.id });
              }
            }}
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
    </SafeAreaView>
  );
};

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
});

export default PedidosScreen;
