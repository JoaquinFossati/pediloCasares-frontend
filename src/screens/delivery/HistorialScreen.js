import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, ActivityIndicator,
  DeviceEventEmitter, TouchableOpacity, TextInput, Modal, ScrollView,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { pedidosAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';
import PedidoDetalleModal from '../../components/pedidos/PedidoDetalleModal';
import { COLORS, fp } from '../../constants';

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
  cancelado: { color: COLORS.error,   label: 'Cancelado' },
};

const pad = (n) => String(n).padStart(2, '0');

function getRango(key) {
  const hoy = new Date();
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (key === 'hoy') return { desde: fmt(hoy), hasta: fmt(hoy) };
  if (key === 'sem') {
    const dow = hoy.getDay();
    const diff = dow === 0 ? 6 : dow - 1;
    const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - diff);
    return { desde: fmt(lunes), hasta: fmt(hoy) };
  }
  if (key === 'mes') {
    const primero = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    return { desde: fmt(primero), hasta: fmt(hoy) };
  }
  return {};
}

const PickerModal = ({ visible, title, options, selectedId, onSelect, onClose }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pm.overlay}>
        <View style={[pm.sheet, { paddingBottom: 16 + bottomInset }]}>
          <View style={pm.handle} />
          <View style={pm.headerRow}>
            <Text style={pm.title}>{title}</Text>
            {selectedId ? <TouchableOpacity onPress={() => onSelect(null)}><Text style={pm.clear}>Limpiar</Text></TouchableOpacity> : null}
          </View>
          <ScrollView>
            {options.map(o => (
              <TouchableOpacity key={o.id || 'all'} style={[pm.option, selectedId === o.id && pm.optionActive]} onPress={() => onSelect(o)}>
                <Text style={[pm.optionTxt, selectedId === o.id && pm.optionTxtActive]}>{o.nombre}</Text>
                {selectedId === o.id && <Text style={pm.check}>✓</Text>}
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity style={pm.closeBtn} onPress={onClose}><Text style={pm.closeTxt}>Cerrar</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const HistorialDeliveryScreen = ({ route, navigation }) => {
  const { user } = useAuth();
  const [pedidos, setPedidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [pedidoPendienteAbrir, setPedidoPendienteAbrir] = useState(route?.params?.pedidoId || null);
  const [q, setQ] = useState('');
  const [filtroFecha, setFiltroFecha] = useState('todo');
  const [estado, setEstado] = useState('');
  const [buscarEn, setBuscarEn] = useState({ cliente: false, comercio: false });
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

  const fetchHistorial = async () => {
    try {
      const { data } = await pedidosAPI.historialDelivery();
      const rows = Array.isArray(data) ? data : (data.rows || data.pedidos || []);
      setPedidos(rows.filter(p => p.estado === 'entregado' || p.estado === 'cancelado'));
    } catch (e) {
      console.log('Error historial delivery:', e?.response?.data || e.message);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { setLoading(true); fetchHistorial(); }, []));

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchHistorial();
    setRefreshing(false);
  };

  const toggleScope = (k) => setBuscarEn(prev => ({ ...prev, [k]: !prev[k] }));
  const scopeActivo = buscarEn.cliente || buscarEn.comercio;
  const limpiar = () => { setQ(''); setBuscarEn({ cliente: false, comercio: false }); setEstado(''); setFiltroFecha('todo'); };
  const hayFiltros = !!(q || scopeActivo || estado || filtroFecha !== 'todo');

  const filtrados = useMemo(() => {
    const term = q.trim().toLowerCase();
    const { desde, hasta } = getRango(filtroFecha);
    return pedidos.filter((p) => {
      if (estado && p.estado !== estado) return false;
      if (desde || hasta) {
        const d = new Date(p.createdAt);
        const ymd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (desde && ymd < desde) return false;
        if (hasta && ymd > hasta) return false;
      }
      if (term) {
        const scope = Object.keys(buscarEn).filter(k => buscarEn[k]);
        const tieneScope = scope.length > 0;
        const campos = [p.numeroPedido];
        if (!tieneScope || buscarEn.cliente) campos.push(p.cliente?.nombre, p.cliente?.id);
        if (!tieneScope || buscarEn.comercio) campos.push(p.comercio?.nombre, p.Comercio?.nombre, p.comercioId);
        const hay = campos.filter(Boolean).some(v => String(v).toLowerCase().includes(term));
        if (!hay) return false;
      }
      return true;
    });
  }, [pedidos, q, filtroFecha, estado, buscarEn]);

  const totalGanado = useMemo(() => (
    filtrados.filter(p => p.estado === 'entregado').reduce((sum, p) => sum + parseFloat(p.costoEnvio || 0), 0)
  ), [filtrados]);

  const formatFecha = (iso) => {
    const d = new Date(iso);
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.title}>Mis entregas</Text>
        {hayFiltros && <TouchableOpacity onPress={limpiar}><Text style={styles.limpiar}>Limpiar</Text></TouchableOpacity>}
      </View>
      <Text style={styles.subtitle}>{user?.nombre || ''}</Text>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por nro, cliente o comercio..."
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
        <TouchableOpacity style={[styles.chip, buscarEn.comercio && styles.chipActive]} onPress={() => toggleScope('comercio')}>
          <Text style={[styles.chipTxt, buscarEn.comercio && styles.chipTxtActive]}>Comercios</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, estado && styles.chipActive]} onPress={() => setPickerEstado(true)}>
          <Text style={[styles.chipTxt, estado && styles.chipTxtActive]}>{estado ? (ESTADO_CFG[estado]?.label || estado) : 'Estado'}</Text>
        </TouchableOpacity>
      </ScrollView>
      <Text style={styles.scopeHint}>{scopeActivo ? 'Buscando solo en los campos seleccionados' : 'Sin filtro: busca en cliente y comercio'}</Text>

      <View style={styles.statsBar}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{filtrados.length}</Text>
          <Text style={styles.statLabel}>Entregas</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: COLORS.success }]}></Text>
          <Text style={styles.statLabel}>Ganado (entregados)</Text>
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
          data={filtrados}
          keyExtractor={p => p.id}
          renderItem={({ item }) => {
            const cfg = ESTADO_CFG[item.estado] || ESTADO_CFG.cancelado;
            return (
              <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => setSelected(item)}>
                <View style={styles.cardLeft}>
                  <Text style={styles.pedido}>{item.numeroPedido}</Text>
                  <Text style={styles.cliente}>{item.cliente?.nombre || item.direccionEntrega || '—'}</Text>
                  <Text style={styles.metaSmall}>Comercio: {item.comercio?.nombre || item.Comercio?.nombre || '-'}</Text>
                  <Text style={styles.fecha}>{formatFecha(item.createdAt)}</Text>
                </View>
                <View style={styles.cardRight}>
                  <Text style={styles.envio}></Text>
                  <Text style={styles.envioLabel}>envío</Text>
                  <Text style={[styles.estadoTxt, { color: cfg.color }]}>{cfg.label}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
          ListEmptyComponent={<Text style={styles.empty}>No hay entregas para los filtros seleccionados</Text>}
        />
      )}

      <PedidoDetalleModal visible={!!selected} pedido={selected} onClose={() => setSelected(null)} />
      <PickerModal visible={pickerEstado} title="Filtrar por estado" options={ESTADOS.filter(e => e.key).map(e => ({ id: e.key, nombre: e.label }))} selectedId={estado || null} onSelect={(v) => { setEstado(v ? v.id : ''); setPickerEstado(false); }} onClose={() => setPickerEstado(false)} />
    </SafeAreaView>
  );
};

const pm = StyleSheet.create({
  overlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '75%' },
  handle:       { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.grayMid, alignSelf: 'center', marginBottom: 16 },
  headerRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title:        { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  clear:        { fontSize: 13, color: COLORS.primary, fontWeight: '700' },
  option:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  optionActive: {},
  optionTxt:    { flex: 1, fontSize: 15, color: COLORS.textPrimary },
  optionTxtActive: { color: COLORS.primary, fontWeight: '700' },
  check:        { fontSize: 16, color: COLORS.primary, fontWeight: '700' },
  closeBtn:     { marginTop: 14, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: COLORS.grayLight },
  closeTxt:     { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
});

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: COLORS.background },
  center:        { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 2 },
  title:         { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  limpiar:       { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  subtitle:      { fontSize: 14, color: COLORS.textSecondary, paddingHorizontal: 20, marginBottom: 12 },
  searchRow:     { paddingHorizontal: 16, marginBottom: 10 },
  searchInput:   { backgroundColor: COLORS.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.grayMid },
  filtrosRow:    { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 10 },
  filtroBtn:     { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid },
  filtroBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filtroTxt:     { fontSize: 12, color: COLORS.textSecondary, fontWeight: '500' },
  filtroTxtActive: { color: '#fff', fontWeight: '700' },
  filtersRow:    { paddingHorizontal: 16, gap: 8, alignItems: 'center', marginBottom: 6 },
  scopeLabel:    { fontSize: 12, color: COLORS.textSecondary, fontWeight: '700', marginRight: 2 },
  scopeHint:     { fontSize: 11, color: COLORS.textSecondary, paddingHorizontal: 20, marginBottom: 12 },
  chip:          { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid },
  chipActive:    { backgroundColor: COLORS.primary + '18', borderColor: COLORS.primary },
  chipTxt:       { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  chipTxtActive: { color: COLORS.primary, fontWeight: '700' },
  statsBar:      { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: 14, marginHorizontal: 16, marginBottom: 12, padding: 16, elevation: 1 },
  statBox:       { flex: 1, alignItems: 'center' },
  statNum:       { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  statLabel:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, textAlign: 'center' },
  statDivider:   { width: 1, backgroundColor: COLORS.grayLight, marginHorizontal: 16 },
  list:          { paddingHorizontal: 16, paddingBottom: 20 },
  card:          { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 8, flexDirection: 'row', alignItems: 'center', elevation: 1 },
  cardLeft:      { flex: 1 },
  pedido:        { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  cliente:       { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  metaSmall:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  fecha:         { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cardRight:     { alignItems: 'flex-end' },
  envio:         { fontSize: 18, fontWeight: '800', color: COLORS.success },
  envioLabel:    { fontSize: 11, color: COLORS.textSecondary, marginBottom: 6 },
  estadoTxt:     { fontSize: 12, fontWeight: '700' },
  empty:         { textAlign: 'center', color: COLORS.textSecondary, marginTop: 60, fontSize: 15 },
});

export default HistorialDeliveryScreen;