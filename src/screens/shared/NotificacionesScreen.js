import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl,
  ActivityIndicator, TouchableOpacity,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faBell, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { notificacionesAPI } from '../../api';
import { useNotificaciones } from '../../context/NotificacionesContext';
import { COLORS } from '../../constants';

/* â”€â”€â”€ Tiempo relativo â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const tiempoRelativo = (iso) => {
  const diff  = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60000);
  const horas = Math.floor(diff / 3600000);
  const dias  = Math.floor(diff / 86400000);
  if (mins < 1)   return 'Ahora';
  if (mins < 60)  return `Hace ${mins} min`;
  if (horas < 24) return `Hace ${horas} h`;
  if (dias === 1) return 'Ayer';
  if (dias < 7)   return `Hace ${dias} días`;
  return new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
};

/* â”€â”€â”€ Tarjeta â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const NotifCard = ({ notif, onPress }) => (
  <TouchableOpacity
    style={[styles.card, !notif.leido && styles.cardNoLeida]}
    onPress={() => onPress(notif)}
    activeOpacity={0.75}
  >
    <View style={styles.emojiBox}>
      <Text style={styles.emoji}>{notif.emoji}</Text>
      {!notif.leido && <View style={styles.dot} />}
    </View>
    <View style={styles.info}>
      <Text style={[styles.titulo, !notif.leido && styles.tituloNoLeido]}>{notif.titulo}</Text>
      <Text style={styles.mensaje} numberOfLines={2}>{notif.mensaje}</Text>
      <Text style={styles.fecha}>{tiempoRelativo(notif.createdAt)}</Text>
    </View>
  </TouchableOpacity>
);

/* â”€â”€â”€ Pantalla â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const NotificacionesScreen = ({ navigation }) => {
  const [notifs, setNotifs]         = useState([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { fetchCount, resetCount }  = useNotificaciones();

  const fetchData = async () => {
    try {
      const { data } = await notificacionesAPI.listar();
      setNotifs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, []);

  /* Marcar una notificaciÃ³n como leída (optimista) */
  const handlePress = (notif) => {
    if (!notif.leido) {
      setNotifs(prev => prev.map(n => n.id === notif.id ? { ...n, leido: true } : n));
      fetchCount(); // re-fetch real count from server
      notificacionesAPI.marcarLeida(notif.id).catch(console.error);
    }
  };

  /* Marcar todas como leídas */
  const marcarTodo = () => {
    setNotifs(prev => prev.map(n => ({ ...n, leido: true })));
    resetCount();
    notificacionesAPI.marcarTodasLeidas().catch(console.error);
  };

  const hayNoLeidas = notifs.some(n => !n.leido);

  if (loading) return (
    <SafeAreaView style={styles.container}>
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notificaciones</Text>
        {hayNoLeidas ? (
          <TouchableOpacity onPress={marcarTodo} style={styles.marcarBtn}>
            <Text style={styles.marcarBtnTxt}>Todo leído</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      <FlatList
        data={notifs}
        keyExtractor={n => n.id}
        renderItem={({ item }) => <NotifCard notif={item} onPress={handlePress} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        contentContainerStyle={notifs.length === 0 ? styles.listEmpty : styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <FontAwesomeIcon icon={faBell} size={56} color={COLORS.grayMid} style={{ marginBottom: 16 }} />
            <Text style={styles.emptyTitle}>Sin notificaciones</Text>
            <Text style={styles.emptySubtitle}>Acá aparecerán las novedades de tus pedidos</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  // Header
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  backBtn:        { padding: 4, marginRight: 12 },
  backIcon:       { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:    { flex: 1, fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  marcarBtn:      { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: COLORS.primary + '15' },
  marcarBtnTxt:   { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  // Lista
  list:           { paddingVertical: 8, paddingBottom: 32 },
  listEmpty:      { flex: 1 },
  separator:      { height: 1, backgroundColor: COLORS.grayLight, marginLeft: 74 },
  // Tarjeta
  card:           { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  cardNoLeida:    { backgroundColor: COLORS.primary + '08' },
  emojiBox:       { position: 'relative', width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.grayLight, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  emoji:          { fontSize: 22 },
  dot:            { position: 'absolute', top: 0, right: 0, width: 11, height: 11, borderRadius: 6, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.white },
  info:           { flex: 1 },
  titulo:         { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  tituloNoLeido:  { fontWeight: '800' },
  mensaje:        { fontSize: 13, color: COLORS.textSecondary, marginTop: 3, lineHeight: 18 },
  fecha:          { fontSize: 11, color: COLORS.grayMid, marginTop: 6 },
  // Empty
  empty:          { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
  emptyTitle:     { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 8 },
  emptySubtitle:  { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
});

export default NotificacionesScreen;
