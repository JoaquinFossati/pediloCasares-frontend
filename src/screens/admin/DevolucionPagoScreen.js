import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, Linking, Platform, Image, RefreshControl,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faArrowLeft, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import * as Clipboard from 'expo-clipboard';
import * as IntentLauncher from 'expo-intent-launcher';
import { devolucionesAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const ESTADO_CFG = {
  pendiente: { label: 'Pendiente', color: '#B45309', bg: '#FEF3C7' },
  aceptada:  { label: 'Aceptada',  color: '#1D4ED8', bg: '#DBEAFE' },
  pagada:    { label: 'Pagada',    color: '#15803D', bg: '#DCFCE7' },
  rechazada: { label: 'Rechazada', color: '#B91C1C', bg: '#FEE2E2' },
  cancelada: { label: 'Cancelada', color: '#4B5563', bg: '#F3F4F6' },
};

const formatFecha = (iso) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
};

const DataRow = ({ label, value }) => (
  <View style={styles.dataRow}>
    <Text style={styles.dataLabel}>{label}</Text>
    <Text style={styles.dataValue}>{value || '-'}</Text>
  </View>
);

const AdminDevolucionPagoScreen = ({ route, navigation }) => {
  const { devolucionId } = route.params || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [procesando, setProcesando] = useState('');
  const [aliasInput, setAliasInput] = useState('');
  const [guardandoAlias, setGuardandoAlias] = useState(false);
  const [copiado, setCopiado] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const { data: res } = await devolucionesAPI.obtenerAdmin(devolucionId);
      setData(res);
      setAliasInput(res?.aliasCliente || '');
    } catch (err) {
      console.error('[devolucion pago] fetch error:', err?.message || err);
      if (!data) {
        Alert.alert('Error', err?.response?.data?.error || 'No se pudo cargar la devolución.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [devolucionId]);

  useFocusEffect(useCallback(() => { fetchData(); }, [fetchData]));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const copiar = async (texto, etiqueta) => {
    if (!texto) return;
    await Clipboard.setStringAsync(String(texto));
    setCopiado(`${etiqueta} copiado`);
    setTimeout(() => setCopiado(''), 2500);
  };

  const abrirMercadoPago = async () => {
    const alias = aliasInput.trim() || data?.aliasCliente;
    if (alias) await copiar(alias, 'Alias');
    if (Platform.OS === 'android') {
      try {
        await IntentLauncher.openApplication('com.mercadopago.wallet');
        return;
      } catch {}
    }
    try {
      const canOpen = await Linking.canOpenURL('mercadopago://');
      if (canOpen) {
        await Linking.openURL('mercadopago://');
        return;
      }
    } catch {}
    try {
      await Linking.openURL('https://www.mercadopago.com.ar/');
    } catch {
      Alert.alert('No se pudo abrir MercadoPago', 'Abrí la app y transferí al alias copiado.');
    }
  };

  const guardarAlias = async () => {
    if (!data) return;
    const alias = aliasInput.trim();
    if (!alias) return Alert.alert('Error', 'Ingresá un alias o CBU válido');
    setGuardandoAlias(true);
    try {
      const { data: res } = await devolucionesAPI.actualizarAlias(data.id, alias);
      setData(res);
      setAliasInput(res?.aliasCliente || alias);
      Alert.alert('Alias guardado', 'Se guardó el alias/CBU para transferir la devolución.');
    } catch (err) {
      Alert.alert('Error', err?.response?.data?.error || 'No se pudo guardar el alias');
    } finally {
      setGuardandoAlias(false);
    }
  };

  const ejecutarAceptar = () => {
    if (!data || procesando) return;
    Alert.alert(
      'Aceptar devolución',
      `¿Aceptar la devolución de $${fp(data.monto)} y avisar al cliente que fue aceptada?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Aceptar y avisar',
          onPress: async () => {
            setProcesando('aceptar');
            try {
              const { data: res } = await devolucionesAPI.aceptar(data.id);
              setData(res);
              setAliasInput(res?.aliasCliente || '');
              Alert.alert(
                'Cliente notificado',
                res?.yaAceptada
                  ? 'La devolución ya estaba aceptada y el cliente ya había sido avisado.'
                  : 'Se avisó al cliente que la devolución fue aceptada.'
              );
            } catch (err) {
              Alert.alert('Error', err?.response?.data?.error || 'No se pudo aceptar la devolución');
            } finally {
              setProcesando('');
            }
          },
        },
      ]
    );
  };

  const ejecutarPagar = () => {
    if (!data || procesando) return;
    const alias = aliasInput.trim() || data.aliasCliente || '';
    const destino = alias ? ` a ${alias}` : '';
    Alert.alert(
      'Confirmar devolución pagada',
      `¿Ya transferiste $${fp(data.monto)}${destino} al cliente? Se marcará la devolución como pagada y se avisará al cliente.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, ya transferí',
          onPress: async () => {
            setProcesando('pagar');
            try {
              const { data: res } = await devolucionesAPI.pagar(data.id);
              setData(res);
              setAliasInput(res?.aliasCliente || '');
              Alert.alert('Devolución pagada', 'Se marcó la devolución como pagada y se notificó al cliente.');
            } catch (err) {
              Alert.alert('Error', err?.response?.data?.error || 'No se pudo marcar como pagada');
            } finally {
              setProcesando('');
            }
          },
        },
      ]
    );
  };

  const ejecutarRechazar = () => {
    if (!data || procesando) return;
    Alert.alert(
      'Rechazar devolución',
      `¿Rechazar la devolución de $${fp(data.monto)}? Se avisará al cliente.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Rechazar',
          style: 'destructive',
          onPress: async () => {
            setProcesando('rechazar');
            try {
              const { data: res } = await devolucionesAPI.rechazar(data.id, '');
              setData(res);
              Alert.alert('Devolución rechazada', 'Se notificó al cliente que la devolución fue rechazada.');
            } catch (err) {
              Alert.alert('Error', err?.response?.data?.error || 'No se pudo rechazar la devolución');
            } finally {
              setProcesando('');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Devolución</Text>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.center}>
          <Text style={styles.errorTxt}>No se encontró la devolución.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const cfg = ESTADO_CFG[data.estado] || ESTADO_CFG.pendiente;
  const activo = ['pendiente', 'aceptada'].includes(data.estado);
  const comprobantes = data.comprobantes || [];
  const aliasGuardado = data.aliasCliente || '';
  const aliasCambiado = aliasInput.trim() !== aliasGuardado;
  const montoNum = parseFloat(data.monto) || 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Devolución</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
      >
        <View style={styles.topCard}>
          <View style={styles.topIcon}>
            <FontAwesomeIcon icon={faSackDollar} size={28} color={COLORS.primary} />
          </View>
          <Text style={styles.pedidoTxt}>Pedido #{data.pedido?.numeroPedido || '-'}</Text>
          <Text style={styles.monto}>${fp(montoNum)}</Text>
          <Text style={styles.motivo}>{data.motivo || 'Devolución al cliente'}</Text>
          <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.estadoTxt, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cliente</Text>
          <DataRow label="Nombre" value={data.cliente?.nombre} />
          <DataRow label="Teléfono" value={data.cliente?.telefono} />
          <DataRow label="Email" value={data.cliente?.email} />
          <DataRow label="Comercio" value={data.pedido?.comercio?.nombre} />
          <DataRow label="Solicitud" value={formatFecha(data.createdAt)} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Datos para transferir la devolución</Text>
          <Text style={styles.cardHint}>
            Transferí el monto al alias/CBU del cliente. Podés corregir el alias si te lo pasó por chat.
          </Text>

          <Text style={styles.fieldLabel}>Alias / CBU destino</Text>
          <TextInput
            style={styles.input}
            value={aliasInput}
            onChangeText={setAliasInput}
            placeholder="alias o CBU del cliente"
            placeholderTextColor={COLORS.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!guardandoAlias}
          />

          <View style={styles.aliasBtns}>
            <TouchableOpacity
              style={[styles.copyBtn, !aliasInput.trim() && { opacity: 0.5 }]}
              onPress={() => copiar(aliasInput.trim(), 'Alias')}
              disabled={!aliasInput.trim()}
            >
              <Text style={styles.copyBtnTxt}>Copiar alias</Text>
            </TouchableOpacity>
            {aliasCambiado && (
              <TouchableOpacity
                style={[styles.saveAliasBtn, guardandoAlias && { opacity: 0.6 }]}
                onPress={guardarAlias}
                disabled={guardandoAlias}
              >
                {guardandoAlias
                  ? <ActivityIndicator color={COLORS.white} size="small" />
                  : <Text style={styles.saveAliasBtnTxt}>Guardar alias</Text>
                }
              </TouchableOpacity>
            )}
          </View>

          {aliasGuardado ? (
            <Text style={styles.aliasGuardado}>Alias guardado: {aliasGuardado}</Text>
          ) : (
            <Text style={styles.aliasFalta}>
              Todavía no hay alias del cliente. Cargalo arriba o pedíselo por chat.
            </Text>
          )}

          {copiado ? <Text style={styles.copiado}>✓ {copiado}</Text> : null}

          <View style={styles.montoRow}>
            <Text style={styles.montoLabel}>Monto a devolver</Text>
            <Text style={styles.montoVal}>${fp(montoNum)}</Text>
          </View>

          <View style={styles.transferBtns}>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => copiar(montoNum % 1 === 0 ? String(montoNum) : montoNum.toFixed(2), 'Monto')}
            >
              <Text style={styles.secondaryBtnTxt}>Copiar monto</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.mpBtn} onPress={abrirMercadoPago}>
              <Text style={styles.mpBtnTxt}>Abrir MercadoPago</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Comprobantes de la compra</Text>
          {comprobantes.length === 0 ? (
            <Text style={styles.noComp}>El pedido no tiene comprobantes adjuntos.</Text>
          ) : (
            comprobantes.map((url, idx) => (
              <View key={`${url}-${idx}`} style={styles.comprobanteItem}>
                <Image source={{ uri: url }} style={styles.comprobanteImg} resizeMode="contain" />
                <TouchableOpacity
                  style={styles.verCompBtn}
                  onPress={() => Linking.openURL(url).catch(() => {})}
                >
                  <Text style={styles.verCompTxt}>
                    Ver comprobante {comprobantes.length > 1 ? idx + 1 : ''}
                  </Text>
                </TouchableOpacity>
              </View>
            ))
          )}
          <Text style={styles.compMeta}>
            {data.pedido?.metodoPago === 'transferencia' ? 'Pago por transferencia' : 'Pago en efectivo'}
            {parseFloat(data.pedido?.comprobanteMonto) > 0
              ? ` · Monto comprobante $${fp(data.pedido.comprobanteMonto)}`
              : ''}
          </Text>
          <Text style={styles.compTotal}>Total del pedido: ${fp(data.pedido?.total)}</Text>
        </View>

        <View style={styles.actionsCard}>
          {activo ? (
            <>
              {data.estado === 'pendiente' ? (
                <TouchableOpacity
                  style={[styles.alertBtn, !!procesando && { opacity: 0.6 }]}
                  onPress={ejecutarAceptar}
                  disabled={!!procesando}
                >
                  {procesando === 'aceptar' ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Text style={styles.alertBtnTxt}>
                        Avisar al cliente que la devolución fue aceptada
                      </Text>
                      <Text style={styles.alertBtnSub}>
                        El cliente recibe una notificación push y en la app
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : (
                <View style={styles.aceptadaBox}>
                  <Text style={styles.aceptadaTxt}>
                    ✅ El cliente ya fue avisado de que la devolución fue aceptada.
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={[styles.pagarBtn, !!procesando && { opacity: 0.6 }]}
                onPress={ejecutarPagar}
                disabled={!!procesando}
              >
                {procesando === 'pagar' ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.pagarBtnTxt}>Ya transferí la devolución</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.rechazarBtn}
                onPress={ejecutarRechazar}
                disabled={!!procesando}
              >
                <Text style={styles.rechazarBtnTxt}>Rechazar devolución</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.finalBox}>
              <Text style={styles.finalTxt}>
                {data.estado === 'pagada'
                  ? `✅ Devolución pagada${data.pagadaEn ? ` el ${formatFecha(data.pagadaEn)}` : ''}. El cliente fue notificado.`
                  : data.estado === 'rechazada'
                    ? `❌ Devolución rechazada.${data.motivoRechazo ? ` Motivo: ${data.motivoRechazo}` : ''}`
                    : 'La solicitud fue cancelada.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: COLORS.white, elevation: 2, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight,
  },
  backBtn: { padding: 4, marginRight: 12 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  errorTxt: { fontSize: 15, color: COLORS.textSecondary },
  content: { padding: 16, paddingBottom: 36 },
  topCard: {
    backgroundColor: COLORS.white, borderRadius: 18, padding: 20, alignItems: 'center',
    marginBottom: 14, elevation: 3,
  },
  topIcon: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary + '15',
    justifyContent: 'center', alignItems: 'center', marginBottom: 8,
  },
  pedidoTxt: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  monto: { fontSize: 34, fontWeight: '900', color: COLORS.primary, marginTop: 2 },
  motivo: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  estadoBadge: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  estadoTxt: { fontSize: 12, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 14, elevation: 2,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  cardHint: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 12 },
  dataRow: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7,
    borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, gap: 10,
  },
  dataLabel: { fontSize: 13, color: COLORS.textSecondary },
  dataValue: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, flex: 1, textAlign: 'right' },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.grayMid,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, color: COLORS.textPrimary,
  },
  aliasBtns: { flexDirection: 'row', gap: 8, marginTop: 10 },
  copyBtn: {
    flex: 1, backgroundColor: COLORS.primary + '15', borderRadius: 12,
    paddingVertical: 11, alignItems: 'center',
  },
  copyBtnTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  saveAliasBtn: {
    flex: 1, backgroundColor: COLORS.primary, borderRadius: 12,
    paddingVertical: 11, alignItems: 'center',
  },
  saveAliasBtnTxt: { fontSize: 13, fontWeight: '800', color: COLORS.white },
  aliasGuardado: { fontSize: 12, color: COLORS.success, fontWeight: '700', marginTop: 10 },
  aliasFalta: { fontSize: 12, color: '#B45309', fontWeight: '600', marginTop: 10, lineHeight: 17 },
  copiado: { fontSize: 12, fontWeight: '700', color: COLORS.success, marginTop: 8 },
  montoRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.grayLight,
  },
  montoLabel: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  montoVal: { fontSize: 20, fontWeight: '900', color: COLORS.primary },
  transferBtns: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secondaryBtn: {
    flex: 1, borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 12,
    paddingVertical: 11, alignItems: 'center',
  },
  secondaryBtnTxt: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  mpBtn: {
    flex: 1, backgroundColor: '#009EE3', borderRadius: 12,
    paddingVertical: 11, alignItems: 'center',
  },
  mpBtnTxt: { fontSize: 13, fontWeight: '800', color: COLORS.white },
  comprobanteItem: { marginBottom: 12 },
  comprobanteImg: {
    width: '100%', height: 170, borderRadius: 12, backgroundColor: COLORS.background, marginBottom: 8,
  },
  verCompBtn: {
    backgroundColor: COLORS.primary + '15', borderRadius: 10,
    paddingVertical: 10, alignItems: 'center',
  },
  verCompTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  noComp: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 8 },
  compMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  compTotal: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginTop: 4 },
  actionsCard: { gap: 10 },
  alertBtn: {
    backgroundColor: COLORS.warning, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16,
    alignItems: 'center',
  },
  alertBtnTxt: { color: COLORS.white, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  alertBtnSub: { color: COLORS.white, fontSize: 11, opacity: 0.9, marginTop: 3, textAlign: 'center' },
  aceptadaBox: {
    backgroundColor: '#DBEAFE', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#93C5FD',
  },
  aceptadaTxt: { fontSize: 13, fontWeight: '700', color: '#1D4ED8', textAlign: 'center', lineHeight: 18 },
  pagarBtn: {
    backgroundColor: COLORS.success, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
  },
  pagarBtnTxt: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  rechazarBtn: { paddingVertical: 10, alignItems: 'center' },
  rechazarBtnTxt: { fontSize: 13, fontWeight: '700', color: COLORS.error },
  finalBox: {
    backgroundColor: COLORS.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.grayLight,
  },
  finalTxt: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, textAlign: 'center', lineHeight: 19 },
});

export default AdminDevolucionPagoScreen;
