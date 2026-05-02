import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl,
  ActivityIndicator, TouchableOpacity, Modal, TextInput,
  Alert, KeyboardAvoidingView, Platform, DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { walletAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { COLORS, fp } from '../../constants';

const CONCEPTO_CONFIG = {
  venta:            { label: 'Venta',            color: COLORS.success,  signo: '+' },
  delivery:         { label: 'Tarifa envío',      color: COLORS.success,  signo: '+' },
  pago_recibido:    { label: 'Pago recibido',     color: COLORS.success,  signo: '+' },
  efectivo_cobrado: { label: 'Efectivo cobrado',  color: COLORS.error,    signo: '-' },
  comision:         { label: 'Pago distribuido',  color: COLORS.error,    signo: '-' },
  ajuste:           { label: 'Ajuste',            color: COLORS.info,     signo: '±' },
  retiro:           { label: 'Retiro',            color: COLORS.error,    signo: '-' },
  deposito:         { label: 'Depósito',          color: COLORS.success,  signo: '+' },
};

const formatMonto = (tipo, monto) => {
  const n = fp(monto);
  return tipo === 'credito' ? `+$${n}` : `-$${n}`;
};

const formatFecha = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
};

const BilleteraScreen = () => {
  const { user } = useAuth();
  const esDelivery = user?.rol === 'delivery';
  const flatListRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const [saldo, setSaldo]             = useState(null);
  const [movimientos, setMovimientos] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [monto, setMonto]               = useState('');
  const [cargando, setCargando]         = useState(false);

  const [retiroVisible, setRetiroVisible] = useState(false);
  const [montoRetiro, setMontoRetiro]     = useState('');
  const [cargandoRetiro, setCargandoRetiro] = useState(false);

  const fetchData = async () => {
    try {
      const { data } = await walletAPI.miBilletera();
      setSaldo(data.saldo);
      setMovimientos(data.movimientos);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, []);

  const confirmarCarga = async () => {
    const valor = parseFloat(monto);
    if (!valor || valor <= 0) return Alert.alert('Error', 'Ingresá un monto válido mayor a $0');
    setCargando(true);
    try {
      const { data } = await walletAPI.depositar({ monto: valor });
      setSaldo(data.saldoNuevo);
      setModalVisible(false);
      setMonto('');
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo cargar el saldo');
    } finally {
      setCargando(false);
    }
  };

  const confirmarRetiro = async () => {
    const valor = parseFloat(montoRetiro);
    if (!valor || valor <= 0) return Alert.alert('Error', 'Ingresá un monto válido mayor a $0');
    setCargandoRetiro(true);
    try {
      const { data } = await walletAPI.retirar({ monto: valor });
      setSaldo(data.saldoNuevo);
      setRetiroVisible(false);
      setMontoRetiro('');
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo procesar el retiro');
    } finally {
      setCargandoRetiro(false);
    }
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const listHeader = (
    <>
      <View style={styles.saldoCard}>
        <Text style={styles.saldoLabel}>Saldo disponible</Text>
        <Text style={[styles.saldoMonto, saldo < 0 && styles.saldoNegativo]}>
          ${fp(saldo)}
        </Text>
        <Text style={styles.saldoHint}>Se actualiza automáticamente al completar cada entrega</Text>
        <View style={styles.botonesCard}>
          {esDelivery && (
            <TouchableOpacity style={styles.cargarBtn} onPress={() => { setMonto(''); setModalVisible(true); }}>
              <Text style={styles.cargarBtnTxt}>+ Cargar Saldo</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.retirarBtn} onPress={() => { setMontoRetiro(''); setRetiroVisible(true); }}>
            <Text style={styles.retirarBtnTxt}>↓ Retirar</Text>
          </TouchableOpacity>
        </View>
      </View>
      <Text style={styles.histTitle}>Historial de movimientos</Text>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <FlatList
        ref={flatListRef}
        ListHeaderComponent={listHeader}
        data={movimientos}
        keyExtractor={m => m.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        renderItem={({ item }) => {
          const cfg = CONCEPTO_CONFIG[item.concepto] || { label: item.concepto, color: COLORS.gray, signo: '•' };
          const esCredito = item.tipo === 'credito';
          return (
            <View style={styles.row}>
              <View style={[styles.rowDot, { backgroundColor: cfg.color + '20' }]}>
                <Text style={{ fontSize: 16 }}>{esCredito ? '↑' : '↓'}</Text>
              </View>
              <View style={styles.rowInfo}>
                <Text style={styles.rowConcepto}>{cfg.label}</Text>
                <Text style={styles.rowDesc} numberOfLines={1}>{item.descripcion}</Text>
                <Text style={styles.rowFecha}>{formatFecha(item.createdAt)}</Text>
              </View>
              <Text style={[styles.rowMonto, { color: esCredito ? COLORS.success : COLORS.error }]}>
                {formatMonto(item.tipo, item.monto)}
              </Text>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>💳</Text>
            <Text style={styles.emptyText}>Sin movimientos aún</Text>
          </View>
        }
      />

      {/* Modal retirar */}
      <Modal visible={retiroVisible} animationType="slide" transparent onRequestClose={() => setRetiroVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Retirar Fondos</Text>
            <Text style={styles.modalHint}>Ingresá el monto que querés retirar de tu billetera.</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: 10000"
              placeholderTextColor={COLORS.gray}
              value={montoRetiro}
              onChangeText={setMontoRetiro}
              keyboardType="numeric"
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setRetiroVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalConfirmBtn, { backgroundColor: COLORS.error }]} onPress={confirmarRetiro} disabled={cargandoRetiro}>
                {cargandoRetiro
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Confirmar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal cargar saldo */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Cargar Saldo</Text>
            <Text style={styles.modalHint}>Ingresá el monto que querés acreditar a tu billetera.</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: 10000"
              placeholderTextColor={COLORS.gray}
              value={monto}
              onChangeText={setMonto}
              keyboardType="numeric"
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={confirmarCarga} disabled={cargando}>
                {cargando
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Confirmar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  saldoCard:    { margin: 16, backgroundColor: COLORS.primary, borderRadius: 20, padding: 24, alignItems: 'center', elevation: 4 },
  saldoLabel:   { fontSize: 14, fontWeight: '600', color: COLORS.white + 'CC', marginBottom: 4 },
  saldoMonto:   { fontSize: 38, fontWeight: '900', color: COLORS.white, letterSpacing: -1 },
  saldoNegativo:{ color: '#FFCDD2' },
  saldoHint:    { fontSize: 11, color: COLORS.white + '99', marginTop: 8, textAlign: 'center' },
  histTitle:    { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', paddingHorizontal: 16, marginBottom: 8 },
  list:         { paddingHorizontal: 16, paddingBottom: 24 },
  row:          { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 8, elevation: 1, gap: 12 },
  rowDot:       { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  rowInfo:      { flex: 1 },
  rowConcepto:  { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  rowDesc:      { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  rowFecha:     { fontSize: 11, color: COLORS.gray, marginTop: 4 },
  rowMonto:     { fontSize: 15, fontWeight: '800' },
  empty:        { alignItems: 'center', paddingTop: 60 },
  emptyEmoji:   { fontSize: 48 },
  emptyText:    { fontSize: 15, color: COLORS.textSecondary, marginTop: 12 },
  // Botones saldo card
  botonesCard:     { flexDirection: 'row', gap: 10, marginTop: 16 },
  cargarBtn:       { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  cargarBtnTxt:    { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  retirarBtn:      { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)' },
  retirarBtnTxt:   { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  // Modal
  modalOverlay:    { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle:      { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalHint:       { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 },
  modalInput:      { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 22, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16, textAlign: 'center' },
  modalBtns:       { flexDirection: 'row', gap: 12 },
  modalCancelBtn:  { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid },
  modalCancelTxt:  { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, backgroundColor: COLORS.primary },
  modalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
});

export default BilleteraScreen;
