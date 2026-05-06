import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Alert, ActivityIndicator,
  DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faPenToSquare, faBell, faSackDollar, faBox, faStar } from '@fortawesome/free-solid-svg-icons';
import { dashboardAPI, comerciosAPI } from '../../api';
import { useSocket } from '../../hooks/useSocket';
import Card from '../../components/common/Card';
import StatsBar from '../../components/common/StatsBar';
import { COLORS, fp } from '../../constants';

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
  const scrollRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const fetchData = async () => {
    try {
      const { data } = await dashboardAPI.comercio();
      setDashboard(data);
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
      `¿${accion.charAt(0).toUpperCase() + accion.slice(1)} el comercio?`,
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

  const onRefresh = useCallback(() => { setRefreshing(true); setStatsKey(k => k + 1); fetchData(); }, []);

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView ref={scrollRef} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}>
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
          </>
        )}
      </ScrollView>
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
});

export default DashboardComercioScreen;
