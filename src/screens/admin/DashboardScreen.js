import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator,
  DeviceEventEmitter, TouchableOpacity,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faBox, faSackDollar, faUsers, faStar } from '@fortawesome/free-solid-svg-icons';
import { dashboardAPI, devolucionesAPI } from '../../api';
import Card from '../../components/common/Card';
import { COLORS, fp } from '../../constants';

const KPICard = ({ icon, valor, label, color }) => (
  <Card style={styles.kpiCard}>
    <FontAwesomeIcon icon={icon} size={28} color={color || COLORS.primary} />
    <Text style={[styles.kpiValor, color && { color }]}>{valor}</Text>
    <Text style={styles.kpiLabel}>{label}</Text>
  </Card>
);

const AdminDashboardScreen = ({ navigation }) => {
  const [kpis, setKpis]         = useState(null);
  const [devolucionesActivas, setDevolucionesActivas] = useState(0);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchData = async () => {
    try {
      const [{ data }, devRes] = await Promise.all([
        dashboardAPI.adminKpis(),
        devolucionesAPI.listarAdmin().catch(() => ({ data: [] })),
      ]);
      setKpis(data);
      const listaDev = Array.isArray(devRes?.data) ? devRes.data : [];
      setDevolucionesActivas(listaDev.filter(d => ['pendiente', 'aceptada'].includes(d.estado)).length);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, []);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView ref={scrollRef} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}>
        <View style={styles.header}>
          <Text style={styles.title}>Admin Dashboard</Text>
          <Text style={styles.subtitle}>Panel de control</Text>
        </View>

        {kpis && (
          <>
            <View style={styles.kpisRow}>
              <KPICard icon={faBox}        valor={kpis.pedidosCompletadosHoy} label="Pedidos hoy" />
              <KPICard icon={faSackDollar} valor={`$${fp(kpis.ingresosHoy)}`} label="Ingresos hoy" color={COLORS.success} />
            </View>
            <View style={styles.kpisRow}>
              <KPICard icon={faUsers} valor={kpis.usuariosActivos} label="Usuarios activos" />
              <KPICard icon={faStar}  valor={kpis.ratingPromedio}  label="Rating promedio" />
            </View>
          </>
        )}

        <Card style={styles.infoCard}>
          <Text style={styles.infoTitle}>Sistema activo</Text>
          <Text style={styles.infoText}>Todos los servicios están funcionando correctamente.</Text>
        </Card>

        <TouchableOpacity style={styles.reportesBtn} onPress={() => navigation.navigate('ReportesResenas')}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reportesBtnTitle}>Reportes de reseñas</Text>
            <Text style={styles.reportesBtnSub}>Revisá comentarios reportados por comercios</Text>
          </View>
          <Text style={styles.reportesBtnArrow}>→</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.devolucionesBtn} onPress={() => navigation.navigate('Devoluciones')}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reportesBtnTitle}>Devoluciones</Text>
            <Text style={styles.reportesBtnSub}>Pedidos con dinero a devolver a clientes</Text>
          </View>
          {devolucionesActivas > 0 && (
            <View style={styles.devolucionesBadge}>
              <Text style={styles.devolucionesBadgeTxt}>{devolucionesActivas}</Text>
            </View>
          )}
          <Text style={styles.reportesBtnArrow}>›</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:    { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  title:     { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  subtitle:  { fontSize: 14, color: COLORS.textSecondary, marginTop: 2 },
  kpisRow:   { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 12 },
  kpiCard:   { flex: 1, alignItems: 'center', padding: 16 },
  kpiValor:  { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary, marginTop: 6 },
  kpiLabel:  { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, textAlign: 'center' },
  infoCard:  { marginHorizontal: 20, marginTop: 4 },
  infoTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 8 },
  infoText:  { fontSize: 13, color: COLORS.textSecondary },
  reportesBtn: { marginHorizontal: 20, marginTop: 16, backgroundColor: COLORS.white, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', elevation: 2 },
  reportesBtnTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  reportesBtnSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  reportesBtnArrow: { fontSize: 20, color: COLORS.primary, fontWeight: '700', marginLeft: 12 },
  devolucionesBtn: { marginHorizontal: 20, marginTop: 12, backgroundColor: COLORS.white, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', elevation: 2 },
  devolucionesBadge: { minWidth: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.warning, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6, marginLeft: 8 },
  devolucionesBadgeTxt: { fontSize: 12, fontWeight: '800', color: COLORS.white },
});

export default AdminDashboardScreen;
