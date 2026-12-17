import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl,
  ActivityIndicator, TouchableOpacity, Modal, TextInput,
  Alert, KeyboardAvoidingView, Platform, DeviceEventEmitter,
  Linking, AppState,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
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
  const puedeCargar = user?.rol === 'delivery' || user?.rol === 'comerciante';
  const flatListRef = useRef(null);
  const { bottom: bottomInset } = useLayoutInsets();

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  const [saldo, setSaldo]               = useState(null);
  const [aliasRetiro, setAliasRetiro]   = useState(null);
  const [movimientos, setMovimientos]   = useState([]);
  const [retiros, setRetiros]           = useState([]);
  const [loading, setLoading]           = useState(true);
  const [refreshing, setRefreshing]     = useState(false);

  // Modal retiro
  const [retiroVisible, setRetiroVisible]     = useState(false);
  const [montoRetiro, setMontoRetiro]         = useState('');
  const [cargandoRetiro, setCargandoRetiro]   = useState(false);

  // Modal carga de saldo (MercadoPago)
  const [cargaVisible, setCargaVisible]       = useState(false);
  const [montoCarga, setMontoCarga]           = useState('');
  const [creandoRecarga, setCreandoRecarga]   = useState(false);
  const [verificando, setVerificando]         = useState(false);
  const [recargaPendiente, setRecargaPendiente] = useState(null);

  // Modal alias
  const [aliasVisible, setAliasVisible]   = useState(false);
  const [aliasInput, setAliasInput]       = useState('');
  const [guardandoAlias, setGuardandoAlias] = useState(false);

  const fetchData = async () => {
    try {
      const { data } = await walletAPI.miBilletera();
      setSaldo(data.saldo);
      setAliasRetiro(data.aliasRetiro);
      setMovimientos(data.movimientos);
      setRetiros(data.retiros || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, []);

  const abrirModalAlias = () => {
    setAliasInput(aliasRetiro || '');
    setAliasVisible(true);
  };

  const confirmarAlias = async () => {
    if (!aliasInput.trim()) return Alert.alert('Error', 'Ingresá un alias válido');
    setGuardandoAlias(true);
    try {
      const { data } = await walletAPI.configurarAlias(aliasInput.trim());
      setAliasRetiro(data.aliasRetiro);
      setAliasVisible(false);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el alias');
    } finally {
      setGuardandoAlias(false);
    }
  };

  const abrirRetiro = () => {
    if (!aliasRetiro) {
      Alert.alert(
        'Sin alias configurado',
        'Antes de retirar fondos, configurá tu alias de retiro para que podamos saber a dónde enviarte el dinero.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Configurar alias', onPress: abrirModalAlias },
        ]
      );
      return;
    }
    setMontoRetiro('');
    setRetiroVisible(true);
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
      Alert.alert(
        'Solicitud de retiro enviada',
        'El retiro no es automático: el admin va a transferir el dinero manualmente a tu alias. Puede demorar hasta 48 h hábiles.'
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo procesar el retiro');
    } finally {
      setCargandoRetiro(false);
    }
  };

  const abrirCarga = () => {
    setMontoCarga('');
    setCargaVisible(true);
  };

  const iniciarCarga = async () => {
    const valor = parseFloat(montoCarga);
    if (!valor || valor < 100) return Alert.alert('Error', 'Ingresá un monto de al menos $100');
    setCreandoRecarga(true);
    try {
      const { data } = await walletAPI.crearRecarga({ monto: valor });
      setRecargaPendiente({ id: data.recargaId, monto: data.monto });
      const url = data.initPoint || data.sandboxInitPoint;
      if (!url) throw new Error('MercadoPago no devolvió un link de pago');
      await Linking.openURL(url);
    } catch (err) {
      setRecargaPendiente(null);
      Alert.alert('Error', err.response?.data?.error || err.message || 'No se pudo iniciar el pago');
    } finally {
      setCreandoRecarga(false);
    }
  };

  const verificarRecarga = async (id, { silencioso = false } = {}) => {
    try {
      setVerificando(true);
      const { data } = await walletAPI.estadoRecarga(id);
      if (data.estado === 'aprobada') {
        setSaldo(data.saldo);
        setRecargaPendiente(null);
        setCargaVisible(false);
        setMontoCarga('');
        fetchData();
        Alert.alert('Saldo acreditado', `Se acreditaron $${fp(data.monto)} a tu billetera.`);
      } else if (!silencioso) {
        Alert.alert(
          'Pago pendiente',
          'MercadoPago todavía no confirmó el pago. Si ya pagaste, esperá unos segundos y volvé a intentar.'
        );
      }
    } catch (err) {
      if (!silencioso) {
        Alert.alert('Error', err.response?.data?.error || 'No se pudo verificar el pago');
      }
    } finally {
      setVerificando(false);
    }
  };

  // Al volver del checkout de MercadoPago, verificamos el pago solo.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && recargaPendiente?.id) {
        verificarRecarga(recargaPendiente.id, { silencioso: true });
      }
    });
    return () => sub.remove();
  }, [recargaPendiente]);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const listHeader = (
    <>
      {/* Saldo card */}
      <View style={styles.saldoCard}>
        <Text style={styles.saldoLabel}>Saldo disponible</Text>
        <Text style={[styles.saldoMonto, saldo < 0 && styles.saldoNegativo]}>
          ${fp(saldo)}
        </Text>
        <Text style={styles.saldoHint}>Se actualiza automáticamente al completar cada entrega</Text>

        {/* Alias row */}
        <TouchableOpacity style={styles.aliasRow} onPress={abrirModalAlias} activeOpacity={0.75}>
          <Text style={styles.aliasLabel}>
            {aliasRetiro ? `📲 ${aliasRetiro}` : '⚠️ Sin alias de retiro'}
          </Text>
          <Text style={styles.aliasEdit}>Editar</Text>
        </TouchableOpacity>

        <View style={styles.botonesCard}>
          {puedeCargar && (
            <TouchableOpacity style={styles.cargarBtn} onPress={abrirCarga}>
              <Text style={styles.cargarBtnTxt}>+ Cargar saldo</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.retirarBtn} onPress={abrirRetiro}>
            <Text style={styles.retirarBtnTxt}>↓ Retirar</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.avisoRetiro}>
          <Text style={styles.avisoRetiroTxt}>
            ℹ️ El retiro no es automático: enviamos tu solicitud al admin, que hace la transferencia manualmente. Puede demorar hasta 48 h hábiles.
          </Text>
        </View>
        {puedeCargar && (
          <Text style={styles.depositoHint}>
            ¿Cobraste efectivo? Cargá el saldo con MercadoPago y se acredita automáticamente.
          </Text>
        )}
      </View>

      {retiros.length > 0 && (
        <>
          <Text style={styles.histTitle}>Solicitudes de retiro</Text>
          {retiros.map(r => {
            const cfg = r.estado === 'pagado'
              ? { label: 'Pagado', color: COLORS.success }
              : r.estado === 'rechazado'
                ? { label: 'Rechazado', color: COLORS.error }
                : { label: 'Pendiente', color: COLORS.warning };
            return (
              <View key={r.id} style={styles.retiroRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.retiroMonto}>${fp(r.monto)}</Text>
                  <Text style={styles.retiroAlias} numberOfLines={1}>→ {r.alias}</Text>
                  <Text style={styles.retiroFecha}>{formatFecha(r.createdAt)}</Text>
                  {r.estado === 'rechazado' && r.motivoRechazo ? (
                    <Text style={styles.retiroMotivo}>Motivo: {r.motivoRechazo}</Text>
                  ) : null}
                </View>
                <View style={[styles.retiroBadge, { backgroundColor: cfg.color + '20' }]}>
                  <Text style={[styles.retiroBadgeTxt, { color: cfg.color }]}>{cfg.label}</Text>
                </View>
              </View>
            );
          })}
        </>
      )}

      <Text style={styles.histTitle}>Historial de movimientos</Text>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <FlatList keyboardShouldPersistTaps="handled"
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

      {/* Modal alias */}
      <Modal visible={aliasVisible} animationType="slide" transparent onRequestClose={() => setAliasVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Alias de retiro</Text>
            <Text style={styles.modalHint}>
              Ingresá tu alias de MercadoPago, CVU, CBU o alias bancario. Ahí te enviaremos los fondos cuando hagas un retiro.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: juan.perez.mp"
              placeholderTextColor={COLORS.gray}
              value={aliasInput}
              onChangeText={setAliasInput}
              autoCapitalize="none"
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setAliasVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={confirmarAlias} disabled={guardandoAlias}>
                {guardandoAlias
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Guardar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal retirar */}
      <Modal visible={retiroVisible} animationType="slide" transparent onRequestClose={() => setRetiroVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Retirar Fondos</Text>
            {aliasRetiro && (
              <View style={styles.destinoRow}>
                <Text style={styles.destinoLabel}>Se enviará a:</Text>
                <Text style={styles.destinoAlias}>{aliasRetiro}</Text>
              </View>
            )}
            <Text style={styles.modalHint}>
              Saldo disponible: <Text style={{ fontWeight: '800', color: COLORS.textPrimary }}>${fp(saldo)}</Text>
            </Text>
            <View style={styles.avisoRetiroModal}>
              <Text style={styles.avisoRetiroModalTxt}>
                ⚠️ El retiro NO es automático. Al confirmar se descuenta el saldo y el admin hace la transferencia manual a tu alias. Puede demorar hasta 48 h hábiles.
              </Text>
            </View>
            <TextInput
              style={styles.modalInputBig}
              placeholder="Monto a retirar"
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

      {/* Modal cargar saldo (MercadoPago) */}
      <Modal visible={cargaVisible} animationType="slide" transparent onRequestClose={() => setCargaVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Cargar saldo</Text>
            <Text style={styles.modalHint}>
              Elegí el monto y pagá con MercadoPago. El saldo se acredita automáticamente cuando el pago se confirma.
            </Text>
            <TextInput
              style={styles.modalInputBig}
              placeholder="Monto a cargar"
              placeholderTextColor={COLORS.gray}
              value={montoCarga}
              onChangeText={setMontoCarga}
              keyboardType="numeric"
              editable={!creandoRecarga && !recargaPendiente}
              autoFocus
            />

            {recargaPendiente && (
              <View style={styles.pendienteBox}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.pendienteTxt}>
                  Esperando confirmación de MercadoPago por ${fp(recargaPendiente.monto)}…
                </Text>
              </View>
            )}

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setCargaVisible(false)}
                disabled={creandoRecarga}
              >
                <Text style={styles.modalCancelTxt}>Cerrar</Text>
              </TouchableOpacity>
              {recargaPendiente ? (
                <TouchableOpacity
                  style={styles.modalConfirmBtn}
                  onPress={() => verificarRecarga(recargaPendiente.id)}
                  disabled={verificando}
                >
                  {verificando
                    ? <ActivityIndicator color={COLORS.white} />
                    : <Text style={styles.modalConfirmTxt}>Ya pagué</Text>
                  }
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.modalConfirmBtn}
                  onPress={iniciarCarga}
                  disabled={creandoRecarga}
                >
                  {creandoRecarga
                    ? <ActivityIndicator color={COLORS.white} />
                    : <Text style={styles.modalConfirmTxt}>Pagar con MP</Text>
                  }
                </TouchableOpacity>
              )}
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
  // Alias
  aliasRow:     { flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 14, gap: 8 },
  aliasLabel:   { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.white },
  aliasEdit:    { fontSize: 12, fontWeight: '700', color: COLORS.white + 'CC', textDecorationLine: 'underline' },
  // Botones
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
  botonesCard:     { flexDirection: 'row', gap: 10, marginTop: 16, justifyContent: 'center' },
  cargarBtn:       { backgroundColor: COLORS.white, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 20 },
  cargarBtnTxt:    { color: COLORS.primary, fontSize: 15, fontWeight: '800' },
  retirarBtn:      { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)' },
  retirarBtnTxt:   { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  depositoHint:    { fontSize: 11, color: COLORS.white + 'AA', marginTop: 12, textAlign: 'center', lineHeight: 16 },
  avisoRetiro:     { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 10, padding: 10, marginTop: 12 },
  avisoRetiroModal:{ backgroundColor: COLORS.warning + '15', borderRadius: 10, padding: 10, marginBottom: 12 },
  avisoRetiroTxt:  { fontSize: 11, color: COLORS.white + 'DD', lineHeight: 16, textAlign: 'center' },
  avisoRetiroModalTxt: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
  retiroRow:       { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 8, gap: 10 },
  retiroMonto:     { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  retiroAlias:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  retiroFecha:     { fontSize: 11, color: COLORS.gray, marginTop: 4 },
  retiroMotivo:    { fontSize: 11, color: COLORS.error, marginTop: 3 },
  retiroBadge:     { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  retiroBadgeTxt:  { fontSize: 11, fontWeight: '800' },
  pendienteBox:    { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.primary + '12', borderRadius: 12, padding: 12, marginBottom: 16 },
  pendienteTxt:    { flex: 1, fontSize: 13, color: COLORS.textSecondary },
  // Modal
  modalOverlay:    { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle:      { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalHint:       { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 },
  modalInput:      { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: COLORS.textPrimary, marginBottom: 16 },
  modalInputBig:   { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 22, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16, textAlign: 'center' },
  modalBtns:       { flexDirection: 'row', gap: 12 },
  modalCancelBtn:  { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid },
  modalCancelTxt:  { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, backgroundColor: COLORS.primary },
  modalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
  destinoRow:      { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.success + '15', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 12, gap: 8 },
  destinoLabel:    { fontSize: 13, color: COLORS.textSecondary },
  destinoAlias:    { fontSize: 14, fontWeight: '800', color: COLORS.success },
});

export default BilleteraScreen;
