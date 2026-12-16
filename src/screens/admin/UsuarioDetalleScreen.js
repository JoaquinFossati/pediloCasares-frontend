import React, { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faUser, faShop, faMotorcycle, faKey, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { usuariosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const ROL_LABEL = {
  admin:       'Administrador',
  comerciante: 'Comerciante',
  delivery:    'Delivery',
  cliente:     'Cliente',
};

const ROL_ICON = {
  admin:       faKey,
  comerciante: faShop,
  delivery:    faMotorcycle,
  cliente:     faUser,
};

const formatFecha = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  });
};

const InfoRow = ({ label, value }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={styles.rowValue}>{value || '—'}</Text>
  </View>
);

const AdminUsuarioDetalleScreen = ({ route, navigation }) => {
  const { usuarioId } = route.params;
  const [usuario, setUsuario]   = useState(null);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]       = useState(null);

  const fetchUsuario = async () => {
    try {
      const { data } = await usuariosAPI.obtenerUsuario(usuarioId);
      setUsuario(data);
      setError(null);
    } catch (err) {
      setError('No se pudo cargar el usuario');
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchUsuario(); }, [usuarioId]));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchUsuario();
  }, [usuarioId]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Perfil del usuario</Text>
        <View style={{ width: 30 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : error || !usuario ? (
        <View style={styles.center}>
          <Text style={styles.errorTxt}>{error || 'Usuario no encontrado'}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        >
          <View style={styles.profileHeader}>
            <View style={styles.avatar}>
              <FontAwesomeIcon icon={ROL_ICON[usuario.rol] || faUser} size={38} color={COLORS.primary} />
            </View>
            <Text style={styles.nombre}>{usuario.nombre}</Text>
            <View style={styles.rolBadge}>
              <Text style={styles.rolTxt}>{ROL_LABEL[usuario.rol] || usuario.rol}</Text>
            </View>
            <View style={[styles.estadoBadge, { backgroundColor: usuario.estado ? COLORS.success + '20' : COLORS.error + '20' }]}>
              <Text style={[styles.estadoTxt, { color: usuario.estado ? COLORS.success : COLORS.error }]}>
                {usuario.estado ? '● Activo' : '● Inactivo'}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Datos personales</Text>
            <InfoRow label="Nombre y apellido" value={usuario.nombre} />
            <InfoRow label="Email"             value={usuario.email} />
            <InfoRow label="Contacto personal" value={usuario.telefono} />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Cuenta</Text>
            <InfoRow label="Rol"    value={ROL_LABEL[usuario.rol] || usuario.rol} />
            <InfoRow label="Estado" value={usuario.estado ? 'Activo' : 'Inactivo'} />
            {(usuario.rol === 'delivery' || usuario.rol === 'comerciante') && (
              <InfoRow label="Saldo en billetera" value={`$${fp(usuario.saldo)}`} />
            )}
            {usuario.rating > 0 && (
              <InfoRow
                label="Calificación"
                value={`★ ${Number(usuario.rating).toFixed(1)} (${usuario.numCalificaciones || 0})`}
              />
            )}
            <InfoRow label="Alta en la app" value={formatFecha(usuario.createdAt)} />
            <InfoRow label="Último login"   value={usuario.ultimoLogin ? formatFecha(usuario.ultimoLogin) : 'Nunca'} />
          </View>

          {usuario.direcciones?.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Direcciones</Text>
              {usuario.direcciones.map((d) => (
                <View key={d.id} style={styles.direccionRow}>
                  <Text style={styles.direccionNombre}>
                    {d.nombre}{d.principal ? '  Â·  Principal' : ''}
                  </Text>
                  <Text style={styles.direccionTxt}>{d.direccion}</Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  header:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  backBtn:      { padding: 4, marginRight: 12 },
  backIcon:     { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:  { flex: 1, fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  scroll:       { padding: 16, paddingBottom: 40 },
  profileHeader:{ alignItems: 'center', paddingVertical: 20 },
  avatar:       { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.primary + '15', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  nombre:       { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  rolBadge:     { marginTop: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20, backgroundColor: COLORS.grayLight },
  rolTxt:       { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  estadoBadge:  { marginTop: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  estadoTxt:    { fontSize: 12, fontWeight: '700' },
  card:         { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 14, elevation: 2 },
  cardTitle:    { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 8 },
  row:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 6 },
  rowLabel:     { flex: 1, fontSize: 13, color: COLORS.textSecondary },
  rowValue:     { flex: 1.4, fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, textAlign: 'right' },
  direccionRow: { paddingVertical: 6, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  direccionNombre: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  direccionTxt: { fontSize: 13, color: COLORS.textPrimary, marginTop: 2 },
  errorTxt:     { fontSize: 14, color: COLORS.error, textAlign: 'center' },
});

export default AdminUsuarioDetalleScreen;
