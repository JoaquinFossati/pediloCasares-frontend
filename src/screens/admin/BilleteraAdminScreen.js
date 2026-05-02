import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity,
  ActivityIndicator, Modal, TextInput, Alert, ScrollView, KeyboardAvoidingView, Platform,
  DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { walletAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const formatMonto = (tipo, monto) => {
  const n = fp(monto);
  return tipo === 'credito' ? `+$${n}` : `-$${n}`;
};

const formatFecha = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
};

const SaldoRow = ({ nombre, saldo, rol, onAjuste }) => (
  <TouchableOpacity style={styles.saldoRow} onPress={onAjuste} activeOpacity={0.75}>
    <View>
      <Text style={styles.saldoNombre}>{nombre}</Text>
      <Text style={styles.saldoRol}>{rol}</Text>
    </View>
    <View style={styles.saldoRight}>
      <Text style={[styles.saldoVal, saldo < 0 && { color: COLORS.error }]}>
        ${fp(saldo)}
      </Text>
      <Text style={styles.saldoAjusteHint}>Tocar para ajustar</Text>
    </View>
  </TouchableOpacity>
);

const BilleteraAdminScreen = () => {
  const [data, setData]               = useState(null);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [filtroMov, setFiltroMov]     = useState('todos');
  const scrollRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  // Modal ajuste
  const [modalVisible, setModalVisible] = useState(false);
  const [ajusteUsuario, setAjusteUsuario] = useState(null);
  const [ajusteMonto, setAjusteMonto]     = useState('');
  const [ajusteDesc, setAjusteDesc]       = useState('');
  const [guardando, setGuardando]         = useState(false);

  // Modal retiro admin
  const [retiroVisible, setRetiroVisible]   = useState(false);
  const [montoRetiro, setMontoRetiro]       = useState('');
  const [cargandoRetiro, setCargandoRetiro] = useState(false);

  const fetchData = async () => {
    try {
      const { data: res } = await walletAPI.resumenAdmin();
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, []);

  const abrirAjuste = (usuario) => {
    setAjusteUsuario(usuario);
    setAjusteMonto('');
    setAjusteDesc('');
    setModalVisible(true);
  };

  const confirmarRetiro = async () => {
    const valor = parseFloat(montoRetiro);
    if (!valor || valor <= 0) return Alert.alert('Error', 'Ingresá un monto válido mayor a $0');
    setCargandoRetiro(true);
    try {
      const { data: res } = await walletAPI.retirar({ monto: valor });
      setData(prev => prev ? { ...prev, saldoAdmin: res.saldoNuevo } : prev);
      setRetiroVisible(false);
      setMontoRetiro('');
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo procesar el retiro');
    } finally {
      setCargandoRetiro(false);
    }
  };

  const confirmarAjuste = async () => {
    const monto = parseFloat(ajusteMonto);
    if (isNaN(monto) || monto === 0) return Alert.alert('Error', 'Ingresá un monto válido');
    if (!ajusteDesc.trim()) return Alert.alert('Error', 'Ingresá una descripción');
    setGuardando(true);
    try {
      await walletAPI.ajuste({ usuarioId: ajusteUsuario.id, monto, descripcion: ajusteDesc.trim() });
      setModalVisible(false);
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo aplicar el ajuste');
    } finally {
      setGuardando(false);
    }
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        ref={scrollRef}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        contentContainerStyle={styles.scroll}
      >
        {/* Mi billetera (Admin) */}
        <View style={styles.adminCard}>
          <Text style={styles.adminCardLabel}>Mi billetera (Admin)</Text>
          <Text style={styles.adminCardMonto}>
            ${fp(data?.saldoAdmin ?? 0)}
          </Text>
          <TouchableOpacity style={styles.retirarBtn} onPress={() => { setMontoRetiro(''); setRetiroVisible(true); }}>
            <Text style={styles.retirarBtnTxt}>↓ Retirar</Text>
          </TouchableOpacity>
        </View>

        {/* Comerciantes */}
        <Text style={styles.seccion}>Comerciantes</Text>
        {(data?.comerciantes || []).map(c => (
          <SaldoRow key={c.id} nombre={c.nombre} saldo={c.saldo} rol="Comerciante" onAjuste={() => abrirAjuste(c)} />
        ))}

        {/* Deliverys */}
        <Text style={styles.seccion}>Deliverys</Text>
        {(data?.deliverys || []).map(d => (
          <SaldoRow key={d.id} nombre={d.nombre} saldo={d.saldo} rol="Delivery" onAjuste={() => abrirAjuste(d)} />
        ))}

        {/* Últimos movimientos del admin con filtros */}
        <Text style={styles.seccion}>Mis movimientos</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtrosScroll}>
          {[
            { key: 'todos',     label: 'Todos' },
            { key: 'cobro',     label: '💰 Cobro Recibido' },
            { key: 'comercio',  label: '🏪 Pago a Comercio' },
            { key: 'delivery',  label: '🛵 Pago a Delivery' },
            { key: 'comision',  label: '📊 Comisión' },
          ].map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filtroChip, filtroMov === f.key && styles.filtroChipActive]}
              onPress={() => setFiltroMov(f.key)}
            >
              <Text style={[styles.filtroTxt, filtroMov === f.key && styles.filtroTxtActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {(() => {
          const movs = (data?.movimientos || []).filter(m => {
            if (filtroMov === 'todos')    return true;
            if (filtroMov === 'cobro')    return m.concepto === 'pago_recibido';
            if (filtroMov === 'comercio') return m.concepto === 'comision' && m.tipo === 'debito' && m.descripcion?.toLowerCase().includes('comercio');
            if (filtroMov === 'delivery') return m.concepto === 'comision' && m.tipo === 'debito' && m.descripcion?.toLowerCase().includes('delivery');
            if (filtroMov === 'comision') return m.concepto === 'comision';
            return true;
          });
          if (!movs.length) return <Text style={styles.sinMovs}>Sin movimientos en esta categoría</Text>;
          return movs.slice(0, 30).map(m => (
            <View key={m.id} style={styles.movRow}>
              <View style={styles.movInfo}>
                <Text style={styles.movDesc} numberOfLines={1}>{m.descripcion}</Text>
                <Text style={styles.movFecha}>{formatFecha(m.createdAt)}</Text>
              </View>
              <Text style={[styles.movMonto, { color: m.tipo === 'credito' ? COLORS.success : COLORS.error }]}>
                {formatMonto(m.tipo, m.monto)}
              </Text>
            </View>
          ));
        })()}
      </ScrollView>

      {/* Modal retiro admin */}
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

      {/* Modal ajuste */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Ajuste — {ajusteUsuario?.nombre}</Text>
            <Text style={styles.modalHint}>Usá negativo para debitar, positivo para acreditar.</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Monto (ej: 5000 o -5000)"
              placeholderTextColor={COLORS.gray}
              value={ajusteMonto}
              onChangeText={setAjusteMonto}
              keyboardType="numeric"
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Descripción del ajuste"
              placeholderTextColor={COLORS.gray}
              value={ajusteDesc}
              onChangeText={setAjusteDesc}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={confirmarAjuste} disabled={guardando}>
                {guardando
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Aplicar</Text>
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
  scroll:       { padding: 16, paddingBottom: 32 },
  adminCard:    { backgroundColor: COLORS.primary, borderRadius: 20, padding: 24, alignItems: 'center', marginBottom: 20, elevation: 4 },
  adminCardLabel: { fontSize: 14, fontWeight: '600', color: COLORS.white + 'CC' },
  adminCardMonto: { fontSize: 38, fontWeight: '900', color: COLORS.white, letterSpacing: -1, marginTop: 4 },
  retirarBtn:     { marginTop: 16, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 24, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)' },
  retirarBtnTxt:  { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  seccion:      { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginTop: 12, marginBottom: 8 },
  saldoRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 8, elevation: 1 },
  saldoNombre:  { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  saldoRol:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  saldoRight:   { alignItems: 'flex-end' },
  saldoVal:     { fontSize: 16, fontWeight: '800', color: COLORS.success },
  saldoAjusteHint: { fontSize: 10, color: COLORS.gray, marginTop: 2 },
  filtrosScroll:    { paddingBottom: 10, gap: 8, marginBottom: 4 },
  filtroChip:       { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white },
  filtroChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filtroTxt:        { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  filtroTxtActive:  { color: COLORS.primary },
  sinMovs:          { textAlign: 'center', color: COLORS.textSecondary, marginTop: 16, fontSize: 13 },
  movRow:       { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 10, padding: 12, marginBottom: 6, elevation: 1 },
  movInfo:      { flex: 1 },
  movDesc:      { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  movFecha:     { fontSize: 11, color: COLORS.gray, marginTop: 2 },
  movMonto:     { fontSize: 14, fontWeight: '800' },
  // Modal
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox:     { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle:   { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalHint:    { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 },
  modalInput:   { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary, marginBottom: 12 },
  modalBtns:    { flexDirection: 'row', gap: 12, marginTop: 4 },
  modalCancelBtn:  { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid },
  modalCancelTxt:  { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, backgroundColor: COLORS.primary },
  modalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
});

export default BilleteraAdminScreen;
