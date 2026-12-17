import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView,
  ActivityIndicator, TextInput, KeyboardAvoidingView, Platform, Linking,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import * as Location from 'expo-location';
import { io } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faShop, faUser, faMapLocationDot, faHouseChimney, faMap, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI } from '../../api';
import { COLORS, fp, labelPago, WS_URL } from '../../constants';

const abrirNavegacion = (lat, lng, label = '') => {
  const gmUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  const wazeUrl = `waze://?ll=${lat},${lng}&navigate=yes`;
  Alert.alert('Abrir con...', '', [
    { text: 'Google Maps', onPress: () => Linking.openURL(gmUrl) },
    { text: 'Waze', onPress: () => Linking.openURL(wazeUrl) },
    { text: 'Cancelar', style: 'cancel' },
  ]);
};

const EntregaActivaScreen = ({ route, navigation }) => {
  const { pedidoId } = route.params;
  const [pedido, setPedido]               = useState(null);
  const [loading, setLoading]             = useState(true);
  const [codigo, setCodigo]               = useState('');
  const [confirmando, setConfirmando]     = useState(false);
  const [error, setError]                 = useState('');
  const [liberando, setLiberando]         = useState(false);
  const [alertando, setAlertando]         = useState(false);
  const [alertaEnviada, setAlertaEnviada] = useState(false);
  const socketRef  = useRef(null);
  const locationSub = useRef(null);

  useEffect(() => {
    const fetchPedido = async () => {
      try {
        const { data } = await pedidosAPI.detalle(pedidoId);
        setPedido(data);
      } catch {
        Alert.alert('Error', 'No se pudo cargar el pedido');
      } finally {
        setLoading(false);
      }
    };
    fetchPedido();
  }, [pedidoId]);

  // Conectar socket y empezar a emitir ubicación
  useEffect(() => {
    let active = true;

    const iniciarTracking = async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;

      const token = await SecureStore.getItemAsync('accessToken');
      if (!token || !active) return;

      const socket = io(WS_URL, { auth: { token }, transports: ['websocket'] });
      socketRef.current = socket;

      // Emitir ubicación cada 5 segundos
      locationSub.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
        ({ coords }) => {
          if (socket.connected) {
            socket.emit('ubicacion:actualizar', { pedidoId, lat: coords.latitude, lng: coords.longitude });
          }
        }
      );
    };

    iniciarTracking();

    return () => {
      active = false;
      locationSub.current?.remove();
      socketRef.current?.disconnect();
    };
  }, [pedidoId]);

  const handleLiberar = () => {
    Alert.alert('No puedo ir', 'Vas a liberar este pedido y volverá a estar disponible para otros repartidores.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Liberar pedido', style: 'destructive',
        onPress: async () => {
          setLiberando(true);
          try {
            await pedidosAPI.liberarEntrega(pedidoId);
            navigation.goBack();
          } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'No se pudo liberar el pedido');
          } finally {
            setLiberando(false);
          }
        },
      },
    ]);
  };

  const handleConfirmarRetiro = async () => {
    if (codigo.length !== 4) { setError('El código tiene 4 dígitos'); return; }
    setConfirmando(true); setError('');
    try {
      await pedidosAPI.confirmarRetiro(pedidoId, codigo);
      setCodigo('');
      setPedido(prev => ({ ...prev, estado: 'en_entrega' }));
    } catch (err) {
      setError(err.response?.data?.error || 'Código incorrecto');
    } finally {
      setConfirmando(false);
    }
  };

  const handleAlertarLlegada = async () => {
    setAlertando(true);
    try {
      await pedidosAPI.alertarLlegada(pedidoId);
      setAlertaEnviada(true);
      Alert.alert('Alerta enviada', 'El cliente fue notificado de que llegaste a su puerta.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo enviar la alerta');
    } finally {
      setAlertando(false);
    }
  };

  const handleConfirmarEntrega = async () => {
    if (codigo.length !== 4) { setError('El código tiene 4 dígitos'); return; }
    setConfirmando(true); setError('');
    try {
      await pedidosAPI.confirmarEntrega(pedidoId, codigo);

      // Detener GPS y socket — la entrega terminó
      locationSub.current?.remove();
      locationSub.current = null;
      socketRef.current?.disconnect();
      socketRef.current = null;

      Alert.alert(
        '🎉 ¡Entrega completada!',
        `El pedido #${pedido?.numeroPedido} fue entregado exitosamente.\n\nTu ganancia ya fue acreditada en tu billetera.`,
        [{
          text: 'Ver mi billetera',
          onPress: () => navigation.navigate('Tabs', { screen: 'Billetera' }),
        }, {
          text: 'Seguir repartiendo',
          onPress: () => navigation.navigate('Tabs', { screen: 'Inicio' }),
        }],
        { cancelable: false }
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Código incorrecto');
    } finally {
      setConfirmando(false);
    }
  };

  if (loading) return (
    <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
  );
  if (!pedido) return null;

  const comercio    = pedido.comercio || pedido.Comercio;
  const cliente     = pedido.cliente  || pedido.Cliente;
  const esRetiro    = pedido.estado === 'listo';
  const esEntrega   = pedido.estado === 'en_entrega';
  const tieneCoordsComer = comercio?.latitud && comercio?.longitud;
  const tieneCoordsDest  = pedido.latitudEntrega && pedido.longitudEntrega;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Entrega en curso</Text>
        <View style={styles.headerBtns}>
          <Text style={styles.chatLabel}>Chats</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Chat', { pedidoId, numeroPedido: pedido?.numeroPedido, canal: 'comercio_delivery', titulo: 'Comercio' })} style={styles.chatBtn}>
            <FontAwesomeIcon icon={faShop} size={20} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('Chat', { pedidoId, numeroPedido: pedido?.numeroPedido, canal: 'delivery_cliente', titulo: 'Cliente' })} style={styles.chatBtn}>
            <FontAwesomeIcon icon={faUser} size={20} color={COLORS.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Pedido</Text>
            <Text style={styles.pedidoNum}>#{pedido.numeroPedido}</Text>
          </View>

          {/* Comercio + botón de ruta */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Comercio</Text>
            <Text style={styles.value}>{comercio?.nombre}</Text>
            {comercio?.direccion && <Text style={styles.valueSub}>{comercio.direccion}</Text>}
            {tieneCoordsComer && (
              <TouchableOpacity
                style={[styles.rutaBtn, styles.rutaBtnComercio]}
                onPress={() => abrirNavegacion(comercio.latitud, comercio.longitud, comercio.nombre)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <FontAwesomeIcon icon={faMap} size={14} color="#6366F1" />
                  <Text style={styles.rutaBtnTxt}>Navegar al comercio</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* Dirección de entrega + botón de ruta */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Dirección de entrega</Text>
            <Text style={styles.value}>{pedido.direccionEntrega}</Text>
            {tieneCoordsDest && (
              <TouchableOpacity
                style={[styles.rutaBtn, styles.rutaBtnEntrega]}
                onPress={() => abrirNavegacion(pedido.latitudEntrega, pedido.longitudEntrega, 'Cliente')}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <FontAwesomeIcon icon={faMap} size={14} color={COLORS.success} />
                  <Text style={styles.rutaBtnTxt}>Navegar al cliente</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Cliente</Text>
            <Text style={styles.value}>{cliente?.nombre}</Text>
            {cliente?.telefono && <Text style={styles.valueSub}>{cliente.telefono}</Text>}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Productos</Text>
            {pedido.detalles?.map(d => (
              <Text key={d.id} style={styles.detalle}>• {d.cantidad}x {d.nombreProducto}</Text>
            ))}
          </View>

          <View style={styles.section}>
            <View style={styles.totalRow}>
              <Text style={styles.sectionLabel}>Total a cobrar</Text>
              <Text style={styles.totalVal}>${fp(pedido.total)}</Text>
            </View>
            <Text style={styles.metodoPago}>Método: {labelPago(pedido.metodoPago)}</Text>
          </View>

          {esRetiro && (
            <TouchableOpacity style={styles.liberarBtn} onPress={handleLiberar} disabled={liberando}>
              <Text style={styles.liberarBtnTxt}>{liberando ? 'Liberando...' : '✕ No puedo ir — liberar pedido'}</Text>
            </TouchableOpacity>
          )}

          {esRetiro && (
            <View style={styles.codigoCard}>
              <FontAwesomeIcon icon={faShop} size={40} color="#F59E0B" style={{ marginBottom: 8 }} />
              <Text style={styles.codigoCardTitle}>Confirmá el retiro</Text>
              <Text style={styles.codigoCardSub}>Pedile el código al comerciante para confirmar que retiraste el pedido.</Text>
              <TextInput
                style={[styles.codigoInput, error && styles.codigoInputError]}
                value={codigo}
                onChangeText={v => { setCodigo(v.replace(/\D/g, '').slice(0, 4)); setError(''); }}
                placeholder="0000"
                placeholderTextColor={COLORS.gray}
                keyboardType="number-pad"
                maxLength={4}
                textAlign="center"
              />
              {error ? <Text style={styles.errorTxt}>{error}</Text> : null}
              <TouchableOpacity
                style={[styles.confirmarBtn, (confirmando || codigo.length !== 4) && styles.btnDisabled]}
                onPress={handleConfirmarRetiro}
                disabled={confirmando || codigo.length !== 4}
              >
                {confirmando
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.confirmarBtnTxt}>Confirmar retiro →</Text>
                }
              </TouchableOpacity>
            </View>
          )}

          {esEntrega && (
            <TouchableOpacity
              style={[styles.alertaBtn, alertaEnviada && styles.alertaBtnEnviada]}
              onPress={handleAlertarLlegada}
              disabled={alertando || alertaEnviada}
            >
              {alertando
                ? <ActivityIndicator color={COLORS.white} />
                : <Text style={styles.alertaBtnTxt}>{alertaEnviada ? 'Cliente notificado' : 'Avisar que llegué al destino'}</Text>
              }
            </TouchableOpacity>
          )}

          {esEntrega && (
            <View style={[styles.codigoCard, styles.codigoCardEntrega]}>
              <FontAwesomeIcon icon={faHouseChimney} size={40} color={COLORS.success} style={{ marginBottom: 8 }} />
              <Text style={styles.codigoCardTitle}>Confirmá la entrega</Text>
              <Text style={styles.codigoCardSub}>Pedile el código al cliente para confirmar que entregaste el pedido.</Text>
              <TextInput
                style={[styles.codigoInput, error && styles.codigoInputError]}
                value={codigo}
                onChangeText={v => { setCodigo(v.replace(/\D/g, '').slice(0, 4)); setError(''); }}
                placeholder="0000"
                placeholderTextColor={COLORS.gray}
                keyboardType="number-pad"
                maxLength={4}
                textAlign="center"
              />
              {error ? <Text style={styles.errorTxt}>{error}</Text> : null}
              <TouchableOpacity
                style={[styles.confirmarBtn, styles.confirmarBtnEntrega, (confirmando || codigo.length !== 4) && styles.btnDisabled]}
                onPress={handleConfirmarEntrega}
                disabled={confirmando || codigo.length !== 4}
              >
                {confirmando
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.confirmarBtnTxt}>Confirmar entrega</Text>
                }
              </TouchableOpacity>
            </View>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  headerBtns:   { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatLabel:    { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chatBtn:      { padding: 6, backgroundColor: COLORS.primary + '15', borderRadius: 8 },
  backBtn:      { padding: 4, marginRight: 12 },
  backIcon:     { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:  { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  scroll:       { padding: 16, paddingBottom: 40 },
  section:      { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 12, elevation: 2 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 6 },
  pedidoNum:    { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  value:        { fontSize: 16, fontWeight: '600', color: COLORS.textPrimary },
  valueSub:     { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  detalle:      { fontSize: 14, color: COLORS.textPrimary, marginBottom: 4 },
  totalRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalVal:     { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  metodoPago:   { fontSize: 13, color: COLORS.textSecondary, marginTop: 6 },
  rutaBtn:        { marginTop: 12, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  rutaBtnComercio:{ backgroundColor: '#EEF2FF', borderWidth: 1.5, borderColor: '#6366F1' },
  rutaBtnEntrega: { backgroundColor: '#F0FDF4', borderWidth: 1.5, borderColor: COLORS.success },
  rutaBtnTxt:     { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  liberarBtn:       { borderWidth: 1.5, borderColor: COLORS.error, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 12 },
  liberarBtnTxt:    { color: COLORS.error, fontWeight: '700', fontSize: 14 },
  alertaBtn:        { backgroundColor: '#6366F1', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginBottom: 12 },
  alertaBtnEnviada: { backgroundColor: COLORS.success },
  alertaBtnTxt:     { color: COLORS.white, fontWeight: '800', fontSize: 15 },
  codigoCard:        { backgroundColor: '#FFF8E1', borderRadius: 16, padding: 20, marginBottom: 12, alignItems: 'center', borderWidth: 2, borderColor: '#FDE68A' },
  codigoCardEntrega: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  codigoCardTitle:   { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  codigoCardSub:     { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 20, lineHeight: 18 },
  codigoInput:       { width: 160, borderWidth: 2, borderColor: '#F59E0B', borderRadius: 14, paddingVertical: 14, fontSize: 36, fontWeight: '800', color: COLORS.textPrimary, backgroundColor: COLORS.white, letterSpacing: 10 },
  codigoInputError:  { borderColor: COLORS.error },
  errorTxt:          { color: COLORS.error, fontSize: 13, fontWeight: '600', marginTop: 8 },
  confirmarBtn:      { backgroundColor: '#F59E0B', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 32, marginTop: 16, minWidth: 200, alignItems: 'center' },
  confirmarBtnEntrega: { backgroundColor: COLORS.success },
  confirmarBtnTxt:   { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  btnDisabled:       { opacity: 0.5 },
});

export default EntregaActivaScreen;
