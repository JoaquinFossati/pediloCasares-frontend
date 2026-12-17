import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Alert, ActivityIndicator,
  DeviceEventEmitter, Modal, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faPenToSquare, faBell, faSackDollar, faBox, faStar } from '@fortawesome/free-solid-svg-icons';
import { dashboardAPI, comerciosAPI } from '../../api';
import { useSocket } from '../../hooks/useSocket';
import Card from '../../components/common/Card';
import StatsBar from '../../components/common/StatsBar';
import { COLORS, fp } from '../../constants';

const FILTROS_FECHA = [
  { key: 'todo', label: 'Todo' },
  { key: 'mes',  label: 'Este mes' },
  { key: 'sem',  label: 'Esta semana' },
  { key: 'hoy',  label: 'Hoy' },
];

function getRango(key) {
  const hoy = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  if (key === 'hoy') return { desde: fmt(hoy), hasta: fmt(hoy) };
  if (key === 'sem') { const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7)); return { desde: fmt(lunes), hasta: fmt(hoy) }; }
  if (key === 'mes') { const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1); return { desde: fmt(inicio), hasta: fmt(hoy) }; }
  return {};
}

const KPICard = ({ icon, valor, label }) => (
  <Card style={styles.kpiCard}>
    <FontAwesomeIcon icon={icon} size={24} color={COLORS.primary} />
    <Text style={styles.kpiValor}>{valor}</Text>
    <Text style={styles.kpiLabel}>{label}</Text>
  </Card>
);

const DashboardComercioScreen = ({ navigation }) => {
  const [dashboard, setDashboard] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toggling, setToggling]     = useState(false);
  const [statsKey, setStatsKey]     = useState(0);
  const [resenas, setResenas]       = useState([]);
  const [resenasTotal, setResenasTotal] = useState(0);
  const [loadingResenas, setLoadingResenas] = useState(false);
  const [filtroResenas, setFiltroResenas] = useState('todo');
  const [reporteModal, setReporteModal] = useState({ visible: false, resena: null, motivo: '', enviando: false });
  const scrollRef = useRef(null);
  const { bottom } = useLayoutInsets();

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchResenas = async (comercioId, filtro = filtroResenas) => {
    if (!comercioId) return;
    setLoadingResenas(true);
    try {
      const { data } = await comerciosAPI.calificaciones(comercioId, { limit: 50, ...getRango(filtro) });
      setResenas(data.resenas || []);
      setResenasTotal(data.total || 0);
    } catch (e) {
      console.log('Error cargando reseñas:', e?.message);
    } finally {
      setLoadingResenas(false);
    }
  };

  const fetchData = async () => {
    try {
      const { data } = await dashboardAPI.comercio();
      setDashboard(data);
      if (data?.comercio?.id) fetchResenas(data.comercio.id, filtroResenas);
    } catch (err) {
      console.error(err);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleEstado = async () => {
    if (!dashboard?.comercio) return;
    const nuevoEstado = dashboard.comercio.estado === 'abierto' ? 'cerrado' : 'abierto';
    const accion = nuevoEstado === 'abierto' ? 'abrir' : 'cerrar';
    Alert.alert(
      (accion.charAt(0).toUpperCase() + accion.slice(1)) + ' el comercio?',
      nuevoEstado === 'cerrado' ? 'Los clientes no podrán hacer pedidos mientras esté cerrado.' : 'Los clientes podrán ver tu comercio y hacer pedidos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: accion.charAt(0).toUpperCase() + accion.slice(1),
          onPress: async () => {
            setToggling(true);
            try {
              await comerciosAPI.cambiarEstado(dashboard.comercio.id, { estado: nuevoEstado });
              setDashboard(prev => ({ ...prev, comercio: { ...prev.comercio, estado: nuevoEstado } }));
            } catch {
              Alert.alert('Error', 'No se pudo cambiar el estado');
            } finally {
              setToggling(false);
            }
          },
        },
      ]
    );
  };

  const { connect, disconnect } = useSocket();

  useFocusEffect(useCallback(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    let socket;
    const setupSocket = async () => {
      socket = await connect();
      if (!socket) return;
      socket.on('pedido:nuevo', () => fetchData());
    };
    setupSocket();
    return () => {
      clearInterval(interval);
      socket?.off('pedido:nuevo');
      disconnect();
    };
  }, []));

  const onRefresh = useCallback(() => { setRefreshing(true); setStatsKey(k => k + 1); fetchData(); }, [filtroResenas]);

  useEffect(() => {
    if (dashboard?.comercio?.id) fetchResenas(dashboard.comercio.id, filtroResenas);
  }, [filtroResenas]);

  const abrirReporte = (resena) => setReporteModal({ visible: true, resena, motivo: '', enviando: false });
  const cerrarReporte = () => setReporteModal({ visible: false, resena: null, motivo: '', enviando: false });

  const enviarReporte = async () => {
    const motivo = reporteModal.motivo.trim();
    if (!motivo) { Alert.alert('Falta el motivo', 'Contanos por qué querés reportar este comentario.'); return; }
    setReporteModal(prev => ({ ...prev, enviando: true }));
    try {
      await comerciosAPI.reportarResena(reporteModal.resena.id, { motivo });
      Alert.alert('Reporte enviado', 'El administrador va a revisar el comentario.');
      cerrarReporte();
    } catch (e) {
      const msg = e?.response?.data?.error || 'No se pudo enviar el reporte.';
      Alert.alert('No se pudo reportar', msg);
      setReporteModal(prev => ({ ...prev, enviando: false }));
    }
  };

  const renderEstrellas = (n) => {
    const v = Math.max(0, Math.min(5, Number(n) || 0));
    return '★'.repeat(v) + '☆'.repeat(5 - v);
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView keyboardShouldPersistTaps="handled" ref={scrollRef} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}>
        <View style={styles.header}>
          <Text style={styles.title}>Dashboard</Text>
          {dashboard?.comercio && (
            <>
              <TouchableOpacity style={styles.editComercioBtn} onPress={() => navigation.navigate('MiComercio')}>
                <FontAwesomeIcon icon={faPenToSquare} size={14} color={COLORS.textSecondary} />
                <Text style={[styles.editComercioBtnTxt, { marginLeft: 4 }]}>Editar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.estadoBadge, { backgroundColor: dashboard.comercio.estado === 'abierto' ? COLORS.success + '20' : '#F5F5F5' }]}
                onPress={toggleEstado}
                disabled={toggling}
              >
                {toggling
                  ? <ActivityIndicator size="small" color={COLORS.gray} />
                  : <Text style={[styles.estadoText, { color: dashboard.comercio.estado === 'abierto' ? COLORS.success : COLORS.gray }]}>
                      {dashboard.comercio.estado === 'abierto' ? '● Abierto' : '● Cerrado'}
                    </Text>
                }
              </TouchableOpacity>
            </>
          )}
        </View>

        <StatsBar style={styles.statsBar} refreshKey={statsKey} />

        {dashboard && (
          <>
            <View style={styles.kpisRow}>
              <KPICard icon={faSackDollar} valor={`$${fp(dashboard.ventasHoy || 0)}`} label="Ventas hoy" />
              <KPICard icon={faBox}        valor={dashboard.pedidosHoy || 0}          label="Pedidos hoy" />
              <KPICard icon={faStar}       valor={dashboard.comercio?.rating?.toFixed(1) || '—'} label="Rating" />
            </View>

            {dashboard.pedidosPendientes > 0 && (
              <TouchableOpacity
                style={styles.alertBanner}
                onPress={() => navigation.navigate('Pedidos')}
              >
                <FontAwesomeIcon icon={faBell} size={16} color={COLORS.white} style={{ marginRight: 8 }} />
                <Text style={styles.alertText}>
                  Tenés {dashboard.pedidosPendientes} pedido{dashboard.pedidosPendientes > 1 ? 's' : ''} nuevo{dashboard.pedidosPendientes > 1 ? 's' : ''}
                </Text>
                <Text style={styles.alertArrow}>→</Text>
              </TouchableOpacity>
            )}

            <Card style={styles.statsCard}>
              <Text style={styles.statsTitle}>Esta semana</Text>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statVal}>{dashboard.pedidosSemana || 0}</Text>
                  <Text style={styles.statLabel}>Pedidos</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statVal}>${fp(dashboard.ventasSemana || 0)}</Text>
                  <Text style={styles.statLabel}>Ventas</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statVal}>{dashboard.canceladosSemana || 0}</Text>
                  <Text style={styles.statLabel}>Cancelados</Text>
                </View>
              </View>
            </Card>

            <Card style={styles.resenasCard}>
              <View style={styles.resenasHeader}>
                <Text style={styles.statsTitle}>Calificaciones y comentarios</Text>
                <Text style={styles.resenasCount}>{resenasTotal} en total</Text>
              </View>
              <Text style={styles.resenasHint}>Si un comentario es inapropiado, podés reportarlo para que lo revise el administrador.</Text>
              <View style={styles.filtrosRow}>
                {FILTROS_FECHA.map(f => (
                  <TouchableOpacity key={f.key} style={[styles.filtroBtn, filtroResenas === f.key && styles.filtroBtnActive]} onPress={() => setFiltroResenas(f.key)}>
                    <Text style={[styles.filtroTxt, filtroResenas === f.key && styles.filtroTxtActive]}>{f.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {loadingResenas ? (
                <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
              ) : resenas.length === 0 ? (
                <Text style={styles.emptyResenas}>Todavía no tenés calificaciones.</Text>
              ) : (
                resenas.map((r) => (
                  <View key={r.id} style={styles.resenaItem}>
                    <View style={styles.resenaTop}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.resenaCliente} numberOfLines={1}>{r.cliente}</Text>
                        <Text style={styles.resenaFecha}>{new Date(r.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
                      </View>
                      <Text style={styles.resenaEstrellas}>{renderEstrellas(r.calificacion)}</Text>
                    </View>
                    {r.comentario ? (
                      <Text style={styles.resenaComentario}>{r.comentario}</Text>
                    ) : (
                      <Text style={styles.resenaSinComentario}>Sin comentario (solo calificación)</Text>
                    )}
                    <TouchableOpacity style={styles.reportBtn} onPress={() => abrirReporte(r)}>
                      <Text style={styles.reportBtnTxt}>Reportar comentario</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </Card>
          </>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>

      <Modal visible={reporteModal.visible} transparent animationType="slide" onRequestClose={cerrarReporte}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { paddingBottom: 24 + bottom }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Reportar comentario</Text>
            <Text style={styles.modalSub}>Contale al administrador por qué este comentario no debería estar visible.</Text>
            {reporteModal.resena ? (
              <View style={styles.modalPreview}>
                <Text style={styles.modalPreviewAuthor}>{reporteModal.resena.cliente} · {renderEstrellas(reporteModal.resena.calificacion)}</Text>
                <Text style={styles.modalPreviewText} numberOfLines={3}>{reporteModal.resena.comentario || 'Sin comentario'}</Text>
              </View>
            ) : null}
            <TextInput
              style={styles.modalInput}
              placeholder="Motivo del reporte..."
              placeholderTextColor={COLORS.textSecondary}
              value={reporteModal.motivo}
              onChangeText={(t) => setReporteModal(prev => ({ ...prev, motivo: t }))}
              multiline
              maxLength={500}
            />
            <TouchableOpacity style={[styles.modalSendBtn, reporteModal.enviando && { opacity: 0.7 }]} onPress={enviarReporte} disabled={reporteModal.enviando}>
              {reporteModal.enviando ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.modalSendTxt}>Enviar reporte</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalCancelBtn} onPress={cerrarReporte} disabled={reporteModal.enviando}>
              <Text style={styles.modalCancelTxt}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  title:       { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  editComercioBtn:    { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: COLORS.grayMid, marginRight: 8, flexDirection: 'row', alignItems: 'center' },
  editComercioBtnTxt: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  estadoBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  estadoText:  { fontSize: 13, fontWeight: '700' },
  statsBar:    { marginHorizontal: 20, marginBottom: 16 },
  kpisRow:     { flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginVertical: 16 },
  kpiCard:     { flex: 1, alignItems: 'center', padding: 12 },
  kpiValor:    { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  kpiLabel:    { fontSize: 11, color: COLORS.textSecondary, marginTop: 2, textAlign: 'center' },
  alertBanner: { marginHorizontal: 20, marginBottom: 16, backgroundColor: COLORS.primary, borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  alertText:   { flex: 1, color: COLORS.white, fontSize: 15, fontWeight: '700' },
  alertArrow:  { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  statsCard:   { marginHorizontal: 20 },
  statsTitle:  { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16 },
  statsRow:    { flexDirection: 'row', alignItems: 'center' },
  statItem:    { flex: 1, alignItems: 'center' },
  statVal:     { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  statLabel:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  statDivider: { width: 1, height: 40, backgroundColor: COLORS.grayLight },

  resenasCard:   { marginHorizontal: 20, marginTop: 16 },
  resenasHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resenasCount:  { fontSize: 12, color: COLORS.textSecondary, marginBottom: 16 },
  resenasHint:   { fontSize: 12, color: COLORS.textSecondary, marginTop: -8, marginBottom: 12, lineHeight: 17 },
  filtrosRow:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  filtroBtn:     { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid },
  filtroBtnActive:{ borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filtroTxt:     { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  filtroTxtActive:{ color: COLORS.primary },
  emptyResenas:  { fontSize: 13, color: COLORS.textSecondary, paddingVertical: 8 },
  resenaItem:    { borderTopWidth: 1, borderTopColor: COLORS.grayLight, paddingVertical: 12 },
  resenaTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  resenaCliente: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  resenaFecha:   { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  resenaEstrellas:{ fontSize: 14, color: '#F5A623' },
  resenaComentario: { fontSize: 13, color: COLORS.textPrimary, marginTop: 6, lineHeight: 18 },
  resenaSinComentario: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6, fontStyle: 'italic' },
  reportBtn:     { alignSelf: 'flex-start', marginTop: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
  reportBtnTxt:  { fontSize: 12, color: '#DC2626', fontWeight: '600' },

  modalOverlay:  { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  modalSheet:    { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8 },
  modalHandle:   { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalTitle:    { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  modalSub:      { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  modalPreview:  { backgroundColor: '#F7F8FA', borderRadius: 10, padding: 10, marginBottom: 12 },
  modalPreviewAuthor: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  modalPreviewText: { fontSize: 12, color: COLORS.textSecondary },
  modalInput:    { backgroundColor: '#F7F8FA', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.grayMid, minHeight: 90, textAlignVertical: 'top', marginBottom: 10 },
  modalSendBtn:  { backgroundColor: '#DC2626', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  modalSendTxt:  { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  modalCancelBtn:{ alignItems: 'center', paddingVertical: 14 },
  modalCancelTxt:{ color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
});

export default DashboardComercioScreen;
