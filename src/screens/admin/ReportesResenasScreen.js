import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { comerciosAPI } from '../../api';
import { COLORS } from '../../constants';

const ESTADO = {
  pendiente:            { label: 'Pendiente',  color: '#D97706', bg: '#FEF3C7' },
  descartado:           { label: 'Descartado', color: '#6B7280', bg: '#F3F4F6' },
  comentario_eliminado: { label: 'Comentario eliminado', color: '#DC2626', bg: '#FEE2E2' },
};

const AdminReportesResenasScreen = () => {
  const [reportes, setReportes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtro, setFiltro] = useState('pendiente'); // pendiente | todos
  const [resolviendo, setResolviendo] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const params = filtro === 'pendiente' ? { estado: 'pendiente' } : {};
      const { data } = await comerciosAPI.listarReportesResenas(params);
      setReportes(Array.isArray(data) ? data : []);
    } catch (e) {
      console.log('Error cargando reportes:', e?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filtro]);

  useFocusEffect(useCallback(() => { setLoading(true); fetchData(); }, [fetchData]));

  const ejecutarResolucion = async (reporte, accion, eliminarCalificacion = false) => {
    setResolviendo(reporte.id);
    try {
      await comerciosAPI.resolverReporteResena(reporte.id, { accion, eliminarCalificacion });
      fetchData();
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.error || 'No se pudo resolver el reporte.');
    } finally {
      setResolviendo(null);
    }
  };

  const resolver = (reporte, accion) => {
    const esEliminar = accion === 'eliminar_comentario';
    if (esEliminar) {
      Alert.alert(
        'Eliminar reseña',
        '¿Qué querés eliminar de esta reseña?',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Solo el comentario', onPress: () => ejecutarResolucion(reporte, accion, false) },
          { text: 'Comentario y calificación', style: 'destructive', onPress: () => ejecutarResolucion(reporte, accion, true) },
        ]
      );
      return;
    }
    Alert.alert(
      'Descartar reporte',
      'El comentario se va a mantener visible. ¿Confirmás que querés descartar este reporte?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar', onPress: () => ejecutarResolucion(reporte, accion, false) },
      ]
    );
  };

  const renderItem = ({ item }) => {
    const cfg = ESTADO[item.estado] || ESTADO.pendiente;
    const pedido = item.pedido || {};
    const cliente = pedido.cliente?.nombre || 'Cliente';
    const comercio = item.comercio?.nombre || 'Comercio';
    const estrellas = '★'.repeat(Math.max(0, Math.min(5, Number(pedido.calificacionComercio) || 0)));
    const ocupado = resolviendo === item.id;
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.comercio}>{comercio}</Text>
          <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.badgeTxt, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
        </View>
        <Text style={styles.meta}>Reportó: {item.reportadoPor?.nombre || '—'} · Pedido {pedido.numeroPedido || '-'}</Text>

        <View style={styles.resenaBox}>
          <Text style={styles.resenaAutor}>{cliente} {estrellas ? <Text style={styles.estrellas}>{estrellas}</Text> : null}</Text>
          {pedido.comentarioCliente ? (
            <Text style={styles.resenaTexto}>{pedido.comentarioCliente}</Text>
          ) : (
            <Text style={styles.resenaVacia}>(sin comentario, solo calificación)</Text>
          )}
        </View>

        <Text style={styles.motivoLabel}>Motivo del reporte</Text>
        <Text style={styles.motivo}>{item.motivo}</Text>

        {item.estado === 'pendiente' ? (
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, styles.btnDescartar]} onPress={() => resolver(item, 'descartar')} disabled={ocupado}>
              <Text style={styles.btnDescartarTxt}>Descartar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnEliminar]} onPress={() => resolver(item, 'eliminar_comentario')} disabled={ocupado}>
              {ocupado ? <ActivityIndicator color={COLORS.white} size="small" /> : <Text style={styles.btnEliminarTxt}>Eliminar...</Text>}
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={styles.resueltoInfo}>
            Resuelto por {item.resueltoPor?.nombre || 'admin'} · {item.resueltoAt ? new Date(item.resueltoAt).toLocaleDateString('es-AR') : ''}
          </Text>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.filters}>
        <TouchableOpacity style={[styles.filterChip, filtro === 'pendiente' && styles.filterChipActive]} onPress={() => setFiltro('pendiente')}>
          <Text style={[styles.filterTxt, filtro === 'pendiente' && styles.filterTxtActive]}>Pendientes</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.filterChip, filtro === 'todos' && styles.filterChipActive]} onPress={() => setFiltro('todos')}>
          <Text style={[styles.filterTxt, filtro === 'todos' && styles.filterTxtActive]}>Todos</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <FlatList
          data={reportes}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} colors={[COLORS.primary]} />}
          ListEmptyComponent={<Text style={styles.empty}>{filtro === 'pendiente' ? 'No hay reportes pendientes.' : 'No hay reportes.'}</Text>}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center' },
  filters:   { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  filterChip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white },
  filterChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filterTxt: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  filterTxtActive: { color: COLORS.primary },
  list:      { padding: 16, paddingBottom: 24 },
  card:      { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 12, elevation: 2 },
  cardTop:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  comercio:  { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, flex: 1, paddingRight: 8 },
  badge:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeTxt:  { fontSize: 11, fontWeight: '700' },
  meta:      { fontSize: 12, color: COLORS.textSecondary, marginBottom: 10 },
  resenaBox: { backgroundColor: '#F7F8FA', borderRadius: 10, padding: 10, marginBottom: 10 },
  resenaAutor:{ fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  estrellas: { color: '#F5A623' },
  resenaTexto:{ fontSize: 13, color: COLORS.textPrimary, lineHeight: 18 },
  resenaVacia:{ fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic' },
  motivoLabel:{ fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  motivo:    { fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },
  actions:   { flexDirection: 'row', gap: 10, marginTop: 14 },
  btn:       { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnDescartar: { backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: COLORS.grayMid },
  btnDescartarTxt: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 13 },
  btnEliminar: { backgroundColor: '#DC2626' },
  btnEliminarTxt: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  resueltoInfo: { marginTop: 12, fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic' },
  empty:     { textAlign: 'center', color: COLORS.textSecondary, marginTop: 60, fontSize: 15 },
});

export default AdminReportesResenasScreen;
