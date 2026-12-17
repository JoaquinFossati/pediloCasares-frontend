import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, TextInput, Modal, ScrollView, DeviceEventEmitter,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { pedidosAPI } from '../../api';
import PedidoDetalleModal from '../../components/pedidos/PedidoDetalleModal';
import { COLORS } from '../../constants';

const FILTROS_FECHA = [
  { key: 'hoy',   label: 'Hoy' },
  { key: 'sem',   label: 'Esta semana' },
  { key: 'mes',   label: 'Este mes' },
  { key: 'todo',  label: 'Todo' },
];

const ESTADOS = [
  { key: '', label: 'Todos' },
  { key: 'entregado', label: 'Entregado' },
  { key: 'cancelado', label: 'Cancelado' },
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

const HistorialScreen = ({ route, navigation }) => {
  const [allPedidos, setAllPedidos]   = useState([]);
  const [totalVentas, setTotalVentas] = useState(0);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [filtroFecha, setFiltroFecha] = useState('todo');
  const [estado, setEstado]           = useState('');
  const [q, setQ]                     = useState('');
  const [buscarEn, setBuscarEn]       = useState({ cliente: false, delivery: false });
  const [pickerEstado, setPickerEstado] = useState(false);
  const [selected, setSelected]       = useState(null);
  const [pedidoPendienteAbrir, setPedidoPendienteAbrir] = useState(route?.params?.pedidoId || null);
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

  const filtrosRef = useRef({ filtroFecha, estado });
  filtrosRef.current = { filtroFecha, estado };

  const fetchHistorial = useCallback(async (opts = {}) => {
    try {
      const fFecha = opts.filtroFecha ?? filtrosRef.current.filtroFecha;
      const fEstado = opts.estado ?? filtrosRef.current.estado;
      const params = { ...getRango(fFecha), limit: 200 };
      if (fEstado) params.estado = fEstado;
      const { data } = await pedidosAPI.historialComercio(params);
      setAllPedidos(data.pedidos || []);
      setTotalVentas(data.totalVentas || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchHistorial(filtrosRef.current); }, [fetchHistorial]));

  // Cambios de fecha/estado recargan sin pantalla completa de loading
  const firstFiltro = useRef(true);
  useEffect(() => {
    if (firstFiltro.current) { firstFiltro.current = false; return; }
    fetchHistorial({ filtroFecha, estado });
  }, [filtroFecha, estado]);

  const onRefresh = useCallback(() => { setRefreshing(true); fetchHistorial({ filtroFecha, estado }); }, [fetchHistorial, filtroFecha, estado]);



  const pedidos = useMemo(() => {
    const term = q.trim().toLowerCase();
    return allPedidos.filter(p => {
      if (term) {
        // Toggles on/off: si hay alguno activo busca solo en esos; si no, en todos.
        const scope = Object.keys(buscarEn).filter(k => buscarEn[k]);
        const tieneScope = scope.length > 0;
        const campos = [p.numeroPedido];
        if (!tieneScope || buscarEn.cliente) campos.push(p.cliente?.nombre);
        if (!tieneScope || buscarEn.delivery) campos.push(p.delivery?.nombre, p.delivery?.id);
        const hay = campos.filter(Boolean).some(v => String(v).toLowerCase().includes(term));
        if (!hay) return false;
      }
      return true;
    });
  }, [allPedidos, q, buscarEn]);

  const totalFiltrado = useMemo(() => pedidos
    .filter(p => p.estado === 'entregado')
    .reduce((sum, p) => sum + parseFloat(p.subtotal || p.total || 0), 0), [pedidos]);

  const toggleScope = (k) => setBuscarEn(prev => ({ ...prev, [k]: !prev[k] }));
  const scopeActivo = buscarEn.cliente || buscarEn.delivery;
  const limpiar = () => { setQ(''); setBuscarEn({ cliente: false, delivery: false }); setEstado(''); setFiltroFecha('todo'); };
  const hayFiltros = !!(q || scopeActivo || estado || filtroFecha !== 'todo');

  const formatFecha = (iso) => {
    const d = new Date(iso);
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Historial</Text>
        {hayFiltros && <TouchableOpacity onPress={limpiar}><Text style={styles.limpiar}>Limpiar</Text></TouchableOpacity>}
      </View>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por nro, cliente o delivery..."
          placeholderTextColor={COLORS.textSecondary}
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
        />
      </View>

      <View style={styles.filtrosRow}>
        {FILTROS_FECHA.map(f => (
          <TouchableOpacity key={f.key} style={[styles.filtroBtn, filtroFecha === f.key && styles.filtroBtnActive]} onPress={() => setFiltroFecha(f.key)}>
            <Text style={[styles.filtroTxt, filtroFecha === f.key && styles.filtroTxtActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersRow}>
        <Text style={styles.scopeLabel}>Buscar en:</Text>
        <TouchableOpacity style={[styles.chip, buscarEn.cliente && styles.chipActive]} onPress={() => toggleScope('cliente')}>
          <Text style={[styles.chipTxt, buscarEn.cliente && styles.chipTxtActive]}>Clientes</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, buscarEn.delivery && styles.chipActive]} onPress={() => toggleScope('delivery')}>
          <Text style={[styles.chipTxt, buscarEn.delivery && styles.chipTxtActive]}>Deliverys</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, estado && styles.chipActive]} onPress={() => setPickerEstado(true)}>
          <Text style={[styles.chipTxt, estado && styles.chipTxtActive]}>{estado ? (ESTADO_CFG[estado]?.label || estado) : 'Estado'}</Text>
        </TouchableOpacity>
      </ScrollView>
      <Text style={styles.scopeHint}>{scopeActivo ? 'Buscando solo en los campos seleccionados' : 'Sin filtro: busca en cliente y delivery'}</Text>

      <View style={styles.resumen}>
        <View style={styles.resumenItem}>
          <Text style={styles.resumenVal}>{pedidos.length}</Text>
          <Text style={styles.resumenLabel}>Pedidos</Text>
        </View>
        <View style={styles.resumenDivider} />
        <View style={styles.resumenItem}>
          <Text style={[styles.resumenVal, { color: COLORS.success }]}>${totalFiltrado.toLocaleString('es-AR', { minimumFractionDigits: 0 })}</Text>
          <Text style={styles.resumenLabel}>Ventas (entregados)</Text>
        </View>
      </View>
    </>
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
          keyExtractor={p => p.id}
          renderItem={({ item }) => {
            const cfg = ESTADO_CFG[item.estado] || ESTADO_CFG.cancelado;
            const cantItems = item.detalles?.reduce((s, d) => s + Number(d.cantidad), 0) || 0;
            return (
              <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => setSelected(item)}>
                <View style={styles.cardTop}>
                  <Text style={styles.numeroPedido}>{item.numeroPedido}</Text>
                  <Text style={[styles.estadoBadge, { color: cfg.color }]}>{cfg.label}</Text>
                </View>
                <Text style={styles.clienteNombre}>{item.cliente?.nombre || '—'}</Text>
                <Text style={styles.metaSmall}>Delivery: {item.delivery?.nombre ? `${item.delivery.nombre} (${String(item.delivery.id).slice(0,8)})` : 'Sin asignar'}</Text>
                <View style={styles.cardBottom}>
                  <Text style={styles.items}>{cantItems} {cantItems === 1 ? 'producto' : 'productos'}</Text>
                  <Text style={styles.fecha}>{formatFecha(item.createdAt)}</Text>
                  <Text style={styles.total}>${parseFloat(item.subtotal || item.total || 0).toLocaleString('es-AR', { minimumFractionDigits: 0 })}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
          ListEmptyComponent={<Text style={styles.empty}>No hay pedidos para los filtros seleccionados</Text>}
        />
      )}

      <PedidoDetalleModal visible={!!selected} pedido={selected} onClose={() => setSelected(null)} />

      <PickerModal visible={pickerEstado} title="Filtrar por estado" options={ESTADOS.filter(e => e.key).map(e => ({ id: e.key, nombre: e.label }))} selectedId={estado || null} onSelect={(v) => { setEstado(v ? v.id : ''); setPickerEstado(false); }} onClose={() => setPickerEstado(false)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: COLORS.background },
  center:          { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  headerTitle:     { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  limpiar:         { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  searchRow:       { paddingHorizontal: 16, marginBottom: 10 },
  searchInput:     { backgroundColor: COLORS.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.grayMid },
  filtrosRow:      { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 10, flexWrap: 'wrap' },
  filtroBtn:       { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid },
  filtroBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filtroTxt:       { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  filtroTxtActive: { color: COLORS.primary },
  filtersRow:      { paddingHorizontal: 16, gap: 8, paddingBottom: 6, alignItems: 'center' },
  scopeLabel:      { fontSize: 12, color: COLORS.textSecondary, fontWeight: '700', marginRight: 4 },
  scopeHint:       { paddingHorizontal: 18, fontSize: 11, color: COLORS.textSecondary, marginBottom: 8 },
  chip:            { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white, maxWidth: 220, marginRight: 8 },
  chipActive:      { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  chipTxt:         { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  chipTxtActive:   { color: COLORS.primary },
  resumen:         { flexDirection: 'row', marginHorizontal: 16, backgroundColor: COLORS.white, borderRadius: 14, padding: 14, elevation: 2, marginBottom: 12 },
  resumenItem:     { flex: 1, alignItems: 'center' },
  resumenVal:      { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  resumenLabel:    { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  resumenDivider:  { width: 1, backgroundColor: COLORS.grayMid, marginVertical: 4 },
  list:            { padding: 16, paddingBottom: 24 },
  card:            { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 10, elevation: 2 },
  cardTop:         { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  numeroPedido:    { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  estadoBadge:     { fontSize: 12, fontWeight: '700' },
  clienteNombre:   { fontSize: 14, color: COLORS.textPrimary, marginBottom: 2 },
  metaSmall:       { fontSize: 12, color: COLORS.textSecondary, marginBottom: 6 },
  cardBottom:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  items:           { fontSize: 12, color: COLORS.textSecondary },
  fecha:           { fontSize: 12, color: COLORS.textSecondary },
  total:           { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  empty:           { textAlign: 'center', color: COLORS.textSecondary, marginTop: 60, fontSize: 15 },
});

const pm = StyleSheet.create({
  overlay:   { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:     { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8 },
  handle:    { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  title:     { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12 },
  option:    { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  optionActive: {},
  optionTxt: { fontSize: 15, color: COLORS.textPrimary },
  optionTxtActive: { color: COLORS.primary, fontWeight: '700' },
  optionSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn:  { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
  closeTxt:  { fontSize: 14, color: COLORS.textSecondary, fontWeight: '600' },
});

export default HistorialScreen;
