import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, TextInput, Modal, ScrollView, DeviceEventEmitter,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { pedidosAPI } from '../../api';
import PedidoDetalleModal from '../../components/pedidos/PedidoDetalleModal';
import { COLORS, fp } from '../../constants';

const ESTADOS = [
  { key: '', label: 'Todos' },
  { key: 'entregado', label: 'Entregado' },
  { key: 'cancelado', label: 'Cancelado' },
  { key: 'pendiente', label: 'Pendiente' },
  { key: 'preparando', label: 'Preparando' },
  { key: 'listo', label: 'Listo' },
  { key: 'en_entrega', label: 'En camino' },
  { key: 'programado', label: 'Programado' },
];

const ESTADO_CFG = {
  programado:  { label: 'Programado',  color: '#7C3AED' },
  pendiente:   { label: 'Pendiente',   color: '#FF9800' },
  preparando:  { label: 'Preparando',  color: '#2196F3' },
  listo:       { label: 'Listo',       color: '#9C27B0' },
  en_entrega:  { label: 'En camino',   color: '#00BCD4' },
  entregado:   { label: 'Entregado',   color: COLORS.success },
  cancelado:   { label: 'Cancelado',   color: COLORS.error },
};

const PickerModal = ({ visible, title, options, selectedId, onSelect, onClose }) => {
  const { bottom } = useLayoutInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pm.overlay}>
        <View style={[pm.sheet, { paddingBottom: 16 + bottom }]}>
          <View style={pm.handle} />
          <Text style={pm.title}>{title}</Text>
          <ScrollView style={{ maxHeight: 420 }}>
            <TouchableOpacity style={[pm.option, !selectedId && pm.optionActive]} onPress={() => onSelect(null)}>
              <Text style={[pm.optionTxt, !selectedId && pm.optionTxtActive]}>Todos</Text>
            </TouchableOpacity>
            {options.map((o) => (
              <TouchableOpacity key={o.id} style={[pm.option, selectedId === o.id && pm.optionActive]} onPress={() => onSelect(o)}>
                <Text style={[pm.optionTxt, selectedId === o.id && pm.optionTxtActive]}>{o.nombre}</Text>
                {o.sub ? <Text style={pm.optionSub}>{o.sub}</Text> : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity style={pm.closeBtn} onPress={onClose}><Text style={pm.closeTxt}>Cerrar</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const AdminHistorialPedidosScreen = ({ route, navigation }) => {
  const [pedidos, setPedidos] = useState([]);
  const [count, setCount] = useState(0);
  const [totalVentas, setTotalVentas] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const primeraCarga = useRef(true);
  const [selected, setSelected] = useState(null);
  const [pedidoPendienteAbrir, setPedidoPendienteAbrir] = useState(route?.params?.pedidoId || null);

  const [q, setQ] = useState('');
  const qRef = useRef('');
  qRef.current = q;
  const [estado, setEstado] = useState('');
  const [buscarEn, setBuscarEn] = useState({ cliente: false, comercio: false, delivery: false });
  const [pickerEstado, setPickerEstado] = useState(false);

  const flatListRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const pid = route?.params?.pedidoId;
    if (pid) setPedidoPendienteAbrir(pid);
  }, [route?.params?.pedidoId]);

  useEffect(() => {
    if (!pedidoPendienteAbrir) return;
    let cancelado = false;
    (async () => {
      try {
        const { data } = await pedidosAPI.detalle(pedidoPendienteAbrir);
        if (!cancelado) setSelected(data);
      } catch {}
      if (!cancelado) {
        setPedidoPendienteAbrir(null);
        try { navigation.setParams?.({ pedidoId: undefined }); } catch {}
      }
    })();
    return () => { cancelado = true; };
  }, [pedidoPendienteAbrir]);

  const filtrosRef = useRef({ estado, buscarEn });
  filtrosRef.current = { estado, buscarEn };

  const fetchHistorial = useCallback(async (qVal) => {
    try {
      const params = { limit: 100 };
      const term = String(qVal ?? qRef.current ?? '').trim();
      const f = filtrosRef.current;
      if (term) params.q = term;
      if (f.estado) params.estado = f.estado;
      const scope = Object.keys(f.buscarEn || {}).filter(k => f.buscarEn[k]);
      if (scope.length > 0) params.buscarEn = scope.join(',');
      const { data } = await pedidosAPI.historialAdmin(params);
      setPedidos(data.pedidos || []);
      setCount(data.count || 0);
      setTotalVentas(data.totalVentas || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchHistorial(qRef.current); }, [fetchHistorial]));

  // Busqueda dinamica con debounce, sin pantalla de carga (como Usuarios)
  const primeraBusqueda = useRef(true);
  useEffect(() => {
    if (primeraBusqueda.current) { primeraBusqueda.current = false; return; }
    const t = setTimeout(() => { fetchHistorial(q); }, 350);
    return () => clearTimeout(t);
  }, [q, fetchHistorial]);

  // Filtros cambian => refrescar (sin loading completo)
  const primeraFiltro = useRef(true);
  useEffect(() => {
    if (primeraFiltro.current) { primeraFiltro.current = false; return; }
    fetchHistorial(qRef.current);
  }, [estado, buscarEn, fetchHistorial]);

  const onRefresh = useCallback(() => { setRefreshing(true); fetchHistorial(qRef.current); }, [fetchHistorial]);

  const resolverReembolso = (pedido) => {
    Alert.alert(
      'Devolución resuelta',
      `¿Confirmás que ya devolviste $${fp(pedido.reembolsoPendiente)} al cliente del pedido #${pedido.numeroPedido}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, resuelta',
          onPress: async () => {
            try {
              await pedidosAPI.marcarReembolsoResuelto(pedido.id);
              setSelected(null);
              fetchHistorial(qRef.current);
              Alert.alert('Devolución marcada como resuelta', 'El pedido ya no figura con devolución pendiente.');
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudo marcar la devolución');
            }
          },
        },
      ]
    );
  };

  const toggleScope = (k) => setBuscarEn(prev => ({ ...prev, [k]: !prev[k] }));
  const scopeActivo = buscarEn.cliente || buscarEn.comercio || buscarEn.delivery;
  const limpiar = () => {
    setQ(''); setEstado(''); setBuscarEn({ cliente: false, comercio: false, delivery: false });
  };

  const hayFiltros = !!(q || estado || scopeActivo);

  const formatFecha = (iso) => {
    const d = new Date(iso);
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  const listHeader = (
    <View>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Historial de pedidos</Text>
        {hayFiltros && (
          <TouchableOpacity onPress={limpiar}><Text style={styles.limpiar}>Limpiar</Text></TouchableOpacity>
        )}
      </View>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por nro, cliente, comercio o delivery..."
          placeholderTextColor={COLORS.textSecondary}
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersRow}>
        <Text style={styles.scopeLabel}>Buscar en:</Text>
        <TouchableOpacity style={[styles.chip, buscarEn.cliente && styles.chipActive]} onPress={() => toggleScope('cliente')}>
          <Text style={[styles.chipTxt, buscarEn.cliente && styles.chipTxtActive]}>Clientes</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, buscarEn.comercio && styles.chipActive]} onPress={() => toggleScope('comercio')}>
          <Text style={[styles.chipTxt, buscarEn.comercio && styles.chipTxtActive]}>Comercios</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, buscarEn.delivery && styles.chipActive]} onPress={() => toggleScope('delivery')}>
          <Text style={[styles.chipTxt, buscarEn.delivery && styles.chipTxtActive]}>Deliverys</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, estado && styles.chipActive]} onPress={() => setPickerEstado(true)}>
          <Text style={[styles.chipTxt, estado && styles.chipTxtActive]}>
            {estado ? `Estado: ${(ESTADO_CFG[estado] || {}).label || estado}` : 'Estado'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
      <Text style={styles.scopeHint}>{scopeActivo ? 'Buscando solo en los campos seleccionados' : 'Sin filtro: busca en cliente, comercio y delivery'}</Text>

      <View style={styles.resumen}>
        <View style={styles.resumenItem}>
          <Text style={styles.resumenVal}>{count}</Text>
          <Text style={styles.resumenLabel}>Pedidos</Text>
        </View>
        <View style={styles.resumenDivider} />
        <View style={styles.resumenItem}>
          <Text style={[styles.resumenVal, { color: COLORS.success }]}>${fp(totalVentas)}</Text>
          <Text style={styles.resumenLabel}>Total (entregados)</Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <FlatList
          ref={flatListRef}
          ListHeaderComponent={listHeader}
          data={pedidos}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
          renderItem={({ item }) => {
            const cfg = ESTADO_CFG[item.estado] || { label: item.estado, color: COLORS.gray };
            const cantItems = item.detalles?.reduce((s, d) => s + Number(d.cantidad || 0), 0) || 0;
            return (
              <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => setSelected(item)}>
                <View style={styles.cardTop}>
                  <Text style={styles.numeroPedido}>#{item.numeroPedido}</Text>
                  <Text style={[styles.estadoBadge, { color: cfg.color }]}>{cfg.label}</Text>
                </View>
                <Text style={styles.comercioNombre}>{item.comercio?.nombre || '—'}</Text>
                <Text style={styles.meta}>Cliente: {item.cliente?.nombre || '—'}</Text>
                <Text style={styles.meta}>Delivery: {item.delivery?.nombre || 'Sin asignar'}</Text>
                <View style={styles.cardBottom}>
                  <Text style={styles.metaSmall}>{cantItems} items · {formatFecha(item.createdAt)}</Text>
                  <Text style={styles.total}>${fp(item.total)}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<Text style={styles.empty}>No hay pedidos para los filtros seleccionados</Text>}
        />
      )}

      <PedidoDetalleModal
        visible={!!selected}
        pedido={selected}
        onClose={() => setSelected(null)}
        actionLabel={selected && parseFloat(selected.reembolsoPendiente) > 0 ? 'Marcar devolución como resuelta' : undefined}
        onAction={resolverReembolso}
      />

      <PickerModal
        visible={pickerEstado}
        title="Filtrar por estado"
        options={ESTADOS.filter(e => e.key).map(e => ({ id: e.key, nombre: e.label }))}
        selectedId={estado || null}
        onSelect={(v) => { setEstado(v ? v.id : ''); setPickerEstado(false); }}
        onClose={() => setPickerEstado(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: COLORS.background },
  center:        { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  headerTitle:   { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  limpiar:       { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  searchRow:     { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 10 },
  searchInput:   { flex: 1, backgroundColor: COLORS.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.grayMid },
  searchBtn:     { backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  searchBtnTxt:  { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  filtersRow:    { paddingHorizontal: 16, gap: 8, paddingBottom: 6, alignItems: 'center' },
  scopeLabel:    { fontSize: 12, color: COLORS.textSecondary, fontWeight: '700', marginRight: 4 },
  scopeHint:     { paddingHorizontal: 18, fontSize: 11, color: COLORS.textSecondary, marginBottom: 8 },
  chip:          { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white, maxWidth: 220 },
  chipActive:    { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  chipTxt:       { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  chipTxtActive: { color: COLORS.primary },
  resumen:       { flexDirection: 'row', marginHorizontal: 16, backgroundColor: COLORS.white, borderRadius: 14, padding: 14, elevation: 2, marginBottom: 12 },
  resumenItem:   { flex: 1, alignItems: 'center' },
  resumenVal:    { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  resumenLabel:  { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  resumenDivider:{ width: 1, backgroundColor: COLORS.grayMid, marginVertical: 4 },
  list:          { paddingHorizontal: 16, paddingBottom: 24 },
  card:          { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 10, elevation: 2 },
  cardTop:       { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  numeroPedido:  { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  estadoBadge:   { fontSize: 12, fontWeight: '700' },
  comercioNombre:{ fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  meta:          { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cardBottom:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  metaSmall:     { fontSize: 12, color: COLORS.textSecondary, flex: 1, marginRight: 8 },
  total:         { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  empty:         { textAlign: 'center', color: COLORS.textSecondary, marginTop: 60, fontSize: 15 },
});

const pm = StyleSheet.create({
  overlay:   { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:     { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8 },
  handle:    { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  title:     { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12 },
  option:    { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  optionActive: { },
  optionTxt: { fontSize: 15, color: COLORS.textPrimary },
  optionTxtActive: { color: COLORS.primary, fontWeight: '700' },
  optionSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn:  { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
  closeTxt:  { fontSize: 14, color: COLORS.textSecondary, fontWeight: '600' },
});

export default AdminHistorialPedidosScreen;
