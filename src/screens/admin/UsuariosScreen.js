import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, DeviceEventEmitter, TextInput,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { usuariosAPI } from '../../api';
import { COLORS } from '../../constants';

const ROL_COLOR = {
  admin:       '#9C27B0',
  comerciante: '#FF9800',
  delivery:    '#2196F3',
  cliente:     '#4CAF50',
};

const TABS = [
  { key: 'todos',      label: 'Todos' },
  { key: 'pendientes', label: 'Pendientes' },
];

const AdminUsuariosScreen = () => {
  const navigation = useNavigation();
  const [usuarios, setUsuarios]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab]               = useState('todos');
  const [busqueda, setBusqueda]     = useState('');
  const flatListRef = useRef(null);

  // Búsqueda actual en un ref para poder refrescar sin re-suscribir el foco.
  const busquedaRef = useRef(busqueda);
  busquedaRef.current = busqueda;

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchUsuarios = useCallback(async (q = '') => {
    try {
      const term = q.trim();
      const { data } = await usuariosAPI.listarUsuarios({
        limit: 100,
        ...(term ? { search: term } : {}),
      });
      setUsuarios(data.rows || data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Refresca al volver a la pantalla (con la búsqueda vigente).
  useFocusEffect(useCallback(() => {
    fetchUsuarios(busquedaRef.current);
  }, [fetchUsuarios]));

  // Busca con un pequeño debounce mientras se escribe.
  const primeraBusqueda = useRef(true);
  useEffect(() => {
    if (primeraBusqueda.current) { primeraBusqueda.current = false; return; }
    const t = setTimeout(() => { fetchUsuarios(busqueda); }, 350);
    return () => clearTimeout(t);
  }, [busqueda, fetchUsuarios]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchUsuarios(busquedaRef.current);
  }, [fetchUsuarios]);

  const pendientes = usuarios.filter(u => u.rol === 'comerciante' && !u.estado);
  const lista = tab === 'pendientes' ? pendientes : usuarios;

  const abrirDetalle = (usuario) => {
    navigation.navigate('UsuarioDetalle', { usuarioId: usuario.id });
  };

  const aprobar = (usuario) => {
    Alert.alert('Aprobar comerciante', `¿Activar la cuenta de ${usuario.nombre}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Aprobar',
        onPress: async () => {
          try {
            await usuariosAPI.toggleEstado(usuario.id);
            setUsuarios(prev => prev.map(u => u.id === usuario.id ? { ...u, estado: true } : u));
          } catch {
            Alert.alert('Error', 'No se pudo aprobar la cuenta');
          }
        },
      },
    ]);
  };

  const toggleEstado = (usuario) => {
    const accion = usuario.estado ? 'suspender' : 'activar';
    Alert.alert(`¿${accion.charAt(0).toUpperCase() + accion.slice(1)} usuario?`, usuario.nombre, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: accion.charAt(0).toUpperCase() + accion.slice(1),
        style: usuario.estado ? 'destructive' : 'default',
        onPress: async () => {
          try {
            await usuariosAPI.toggleEstado(usuario.id);
            setUsuarios(prev => prev.map(u => u.id === usuario.id ? { ...u, estado: !u.estado } : u));
          } catch {
            Alert.alert('Error', 'No se pudo cambiar el estado');
          }
        },
      },
    ]);
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Usuarios</Text>
        <Text style={styles.count}>{usuarios.length} total</Text>
      </View>

      <View style={styles.searchWrapper}>
        <TextInput
          style={styles.searchInput}
          value={busqueda}
          onChangeText={setBusqueda}
          placeholder="Buscar por nombre o email"
          placeholderTextColor={COLORS.gray}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      <View style={styles.tabs}>
        {TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key)}
          >
            <Text style={[styles.tabTxt, tab === t.key && styles.tabTxtActive]}>
              {t.label}
              {t.key === 'pendientes' && pendientes.length > 0 && (
                <Text style={styles.badge}> {pendientes.length}</Text>
              )}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <FlatList keyboardShouldPersistTaps="handled"
        ref={flatListRef}
        ListHeaderComponent={listHeader}
        data={lista}
        keyExtractor={u => u.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => abrirDetalle(item)}
            onLongPress={() => toggleEstado(item)}
            activeOpacity={0.85}
          >
            <View style={styles.cardLeft}>
              <Text style={styles.nombre}>{item.nombre}</Text>
              <Text style={styles.email}>{item.email}</Text>
              {!item.estado && item.rol === 'comerciante' && (
                <Text style={styles.pendienteTxt}>⏳ Esperando aprobación</Text>
              )}
              <Text style={styles.detalleHint}>Tocar para ver detalle</Text>
            </View>
            <View style={styles.cardRight}>
              <View style={[styles.rolBadge, { backgroundColor: ROL_COLOR[item.rol] + '20' }]}>
                <Text style={[styles.rolText, { color: ROL_COLOR[item.rol] }]}>{item.rol}</Text>
              </View>
              {!item.estado && item.rol === 'comerciante' ? (
                <TouchableOpacity style={styles.aprobarBtn} onPress={() => aprobar(item)}>
                  <Text style={styles.aprobarTxt}>Aprobar</Text>
                </TouchableOpacity>
              ) : (
                <Text style={[styles.estadoText, { color: item.estado ? COLORS.success : COLORS.error }]}>
                  {item.estado ? '● Activo' : '● Inactivo'}
                </Text>
              )}
            </View>
          </TouchableOpacity>
        )}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {tab === 'pendientes'
              ? 'No hay solicitudes pendientes'
              : busqueda.trim()
                ? 'No se encontraron usuarios'
                : 'No hay usuarios'}
          </Text>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  headerTitle:  { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  count:        { fontSize: 14, color: COLORS.textSecondary },
  searchWrapper:{ paddingHorizontal: 16, paddingBottom: 8 },
  searchInput:  { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary },
  tabs:         { flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, backgroundColor: COLORS.grayLight, borderRadius: 12, padding: 4 },
  tab:          { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
  tabActive:    { backgroundColor: COLORS.white, elevation: 2 },
  tabTxt:       { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  tabTxtActive: { color: COLORS.textPrimary },
  badge:        { color: COLORS.error, fontWeight: '800' },
  list:         { padding: 16, paddingBottom: 24 },
  card:         { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 10, flexDirection: 'row', elevation: 2 },
  cardLeft:     { flex: 1 },
  nombre:       { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  email:        { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  pendienteTxt: { fontSize: 12, color: '#D97706', marginTop: 4, fontWeight: '600' },
  detalleHint:  { fontSize: 10, color: COLORS.textSecondary, marginTop: 4 },
  cardRight:    { alignItems: 'flex-end', justifyContent: 'space-between' },
  rolBadge:     { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, marginBottom: 6 },
  rolText:      { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  estadoText:   { fontSize: 11, fontWeight: '600' },
  aprobarBtn:   { backgroundColor: COLORS.success, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 },
  aprobarTxt:   { fontSize: 12, fontWeight: '700', color: COLORS.white },
  empty:        { textAlign: 'center', color: COLORS.textSecondary, marginTop: 60, fontSize: 15 },
});

export default AdminUsuariosScreen;
