import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, Share, Linking, Platform, Image,
  AppState, DeviceEventEmitter,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as IntentLauncher from 'expo-intent-launcher';
import * as ImagePicker from 'expo-image-picker';
import SafeAreaView from '../../components/common/SafeAreaView';
import { pedidosAPI, pagosAPI } from '../../api';
import { COLORS, fp, BILLETERAS } from '../../constants';

const PedidoConfirmadoScreen = ({ route, navigation }) => {
  const params = route.params || {};
  const { pedidoId } = params;

  const [pedido, setPedido]                 = useState(null);
  const [cuenta, setCuenta]                 = useState(null);
  const [cuentaError, setCuentaError]       = useState(false);
  const [copiado, setCopiado]               = useState('');
  const [informando, setInformando]         = useState(false);
  const [subiendoComprobante, setSubiendoComprobante] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (pedidoId) {
      pedidosAPI.detalle(pedidoId)
        .then(({ data }) => { if (mounted) setPedido(data); })
        .catch(() => {});
    }
    pagosAPI.infoCuenta()
      .then(({ data }) => { if (mounted) setCuenta(data); })
      .catch(() => { if (mounted) setCuentaError(true); });
    return () => { mounted = false; };
  }, [pedidoId]);

  const refrescarPedido = useCallback(async () => {
    if (!pedidoId) return;
    try {
      const { data } = await pedidosAPI.detalle(pedidoId);
      setPedido(data);
    } catch {}
  }, [pedidoId]);

  useFocusEffect(useCallback(() => {
    refrescarPedido();
  }, [refrescarPedido]));

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refrescarPedido();
    });
    return () => sub.remove();
  }, [refrescarPedido]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('comprobante:subido', (payload) => {
      if (!payload || payload.pedidoId !== pedidoId) return;
      setPedido(prev => prev ? {
        ...prev,
        comprobanteUrl: payload.comprobanteUrl || prev.comprobanteUrl,
        comprobanteMonto: payload.comprobanteMonto ?? prev.comprobanteMonto,
        pagoEstado: payload.pagoEstado || prev.pagoEstado,
      } : prev);
      refrescarPedido();
    });
    return () => sub.remove();
  }, [pedidoId, refrescarPedido]);

  const metodoPago    = pedido?.metodoPago ?? params.metodoPago;
  const billetera     = pedido?.billetera ?? params.billetera;
  const numeroPedido  = pedido?.numeroPedido ?? params.numeroPedido;
  const pagoEstado    = pedido?.pagoEstado ?? params.pagoEstado ?? 'pendiente';
  const comprobanteUrl = pedido?.comprobanteUrl ?? params.comprobanteUrl ?? null;

  const total          = parseFloat(pedido?.total ?? params.total ?? 0) || 0;
  const montoPagado    = parseFloat(pedido?.montoPagado) || 0;
  const montoInformado = parseFloat(pedido?.montoInformado) || 0;
  const reconocido     = Math.max(montoPagado, montoInformado);
  const reembolso      = parseFloat(pedido?.reembolsoPendiente) || 0;

  const pagoConfirmado = pagoEstado === 'pagado';
  const pagoInformado  = pagoEstado === 'informado';
  const pagoRechazado  = pagoEstado === 'rechazado';
  const montoAPagar    = (pagoConfirmado || pagoInformado)
    ? 0
    : Math.max(0, Math.round((total - reconocido) * 100) / 100);
  const yaPagoParcial  = !pagoConfirmado && !pagoInformado && reconocido > 0;

  const billetera_info = BILLETERAS.find(b => b.id === billetera);

  const copiar = async (texto, etiqueta) => {
    if (!texto) return;
    await Clipboard.setStringAsync(String(texto));
    setCopiado(`${etiqueta} copiado`);
    setTimeout(() => setCopiado(''), 2500);
  };

  const textoMonto = (n) => {
    const num = parseFloat(n) || 0;
    return num % 1 === 0 ? String(num) : num.toFixed(2);
  };

  // Abre la app de MercadoPago (si está instalada) y deja el alias copiado.
  const abrirMercadoPago = async () => {
    if (cuenta?.alias) {
      await Clipboard.setStringAsync(cuenta.alias);
      setCopiado('Alias copiado');
    }
    if (Platform.OS === 'android') {
      try {
        await IntentLauncher.openApplication('com.mercadopago.wallet');
        return;
      } catch {
        // App no instalada o no se pudo abrir: probamos alternativas.
      }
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

  const compartirDatos = async () => {
    if (!cuenta?.alias) {
      return Alert.alert(
        'Datos no disponibles',
        'No pudimos obtener los datos bancarios. Contactá al comercio para coordinar el pago.'
      );
    }
    const monto = pagoInformado ? total : montoAPagar;
    try {
      await Share.share({
        title: 'Datos para transferir',
        message:
          `Pedido #${numeroPedido} - Pintó\n\n` +
          `Alias: ${cuenta.alias}\n` +
          `CBU/CVU: ${cuenta.cbu || '-'}\n` +
          `Titular: ${cuenta.titular || '-'}\n` +
          `Banco: ${cuenta.banco || '-'}\n` +
          `Monto: $${fp(monto)}\n\n` +
          `Guardá el comprobante una vez que hagas la transferencia.`,
      });
    } catch {}
  };

  const yaTransferi = async () => {
    if (pagoInformado || informando) return;
    setInformando(true);
    try {
      await pagosAPI.informarTransferencia(pedidoId);
      setPedido(prev => prev
        ? { ...prev, pagoEstado: 'informado', montoInformado: parseFloat(prev.total) || total }
        : prev);
      Alert.alert(
        'Transferencia informada',
        'Le avisamos al comercio que ya transferiste. También podés compartir el comprobante para que lo verifique.'
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo avisar la transferencia. Intentá de nuevo.');
    } finally {
      setInformando(false);
    }
  };

  const elegirComprobante = async () => {
    if (subiendoComprobante) return;
    const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permiso.status !== 'granted') {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para compartir el comprobante.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (result.canceled) return;
    const asset = result.assets?.[0];
    if (!asset) return;

    setSubiendoComprobante(true);
    try {
      const formData = new FormData();
      formData.append('pedidoId', pedidoId);
      formData.append('comprobante', {
        uri: asset.uri,
        type: asset.mimeType || 'image/jpeg',
        name: `comprobante-${pedidoId}.jpg`,
      });
      const { data } = await pedidosAPI.subirComprobante(formData);
      setPedido(prev => prev
        ? {
            ...prev,
            comprobanteUrl: data.comprobanteUrl,
            comprobanteMonto: data.comprobanteMonto,
            pagoEstado: data.pagoEstado,
            montoInformado: data.pagoEstado === 'informado' ? (parseFloat(prev.total) || total) : prev.montoInformado,
          }
        : prev);
      Alert.alert(
        'Comprobante compartido',
        'El comerciante y el admin ya pueden ver tu comprobante. El pago se confirma manualmente.'
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo subir el comprobante. Intentá de nuevo.');
    } finally {
      setSubiendoComprobante(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        <Text style={styles.emoji}>🎉</Text>
        <Text style={styles.title}>¡Pedido confirmado!</Text>
        <Text style={styles.numero}>#{numeroPedido}</Text>

        {metodoPago === 'efectivo' && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardEmoji}>💵</Text>
            <Text style={styles.infoCardTitle}>Pagás en efectivo</Text>
            <Text style={styles.infoCardSub}>
              Abonás al delivery cuando recibas tu pedido. Pedí cambio si lo necesitás.
            </Text>
          </View>
        )}

        {metodoPago === 'transferencia' && pagoConfirmado && (
          <View style={[styles.infoCard, { borderWidth: 1.5, borderColor: COLORS.success + '55' }]}>
            <Text style={styles.infoCardEmoji}>✅</Text>
            <Text style={[styles.infoCardTitle, { color: COLORS.success }]}>Pago confirmado</Text>
            <Text style={styles.infoCardSub}>
              El comercio ya verificó tu pago de ${fp(total)}.
            </Text>
            {comprobanteUrl ? (
              <View style={styles.comprobanteBox}>
                <Text style={styles.comprobanteTitle}>Comprobante enviado</Text>
                <Image source={{ uri: comprobanteUrl }} style={styles.comprobanteImg} resizeMode="contain" />
              </View>
            ) : null}
          </View>
        )}

        {metodoPago === 'transferencia' && !pagoConfirmado && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardEmoji}>{billetera_info?.emoji || '💳'}</Text>
            <Text style={styles.infoCardTitle}>
              {pagoInformado ? 'Transferencia informada' : 'Transferí desde ' + (billetera_info?.label || 'tu banco')}
            </Text>
            <Text style={styles.infoCardSub}>
              {pagoInformado
                ? 'Estamos esperando que el comercio verifique y confirme tu pago.'
                : 'El comercio comenzará a preparar tu pedido cuando confirmemos la transferencia.'}
            </Text>

            {pagoRechazado && (
              <View style={styles.alertaBox}>
                <Text style={styles.alertaTxt}>
                  ⚠️ El pago fue rechazado. Transferí nuevamente al alias/CBU y compartí el comprobante.
                </Text>
              </View>
            )}

            {pedido?.alertaPagoEn && (
              <View style={styles.alertaBox}>
                <Text style={styles.alertaTxt}>
                  ⚠️ El comerciante avisó que el pago no fue confirmado. El pedido no se podrá entregar al delivery hasta acreditar el pago.
                </Text>
              </View>
            )}

            {reembolso > 0 && (
              <View style={styles.alertaBox}>
                <Text style={styles.alertaTxt}>
                  💸 Por el cambio del pedido te corresponde una devolución de ${fp(reembolso)}. Ya avisamos al comercio y al admin.
                </Text>
              </View>
            )}

            {pagoInformado && (
              <View style={styles.informadoBox}>
                <Text style={styles.informadoTxt}>
                  📩 Transferencia informada. El comercio verificará el pago manualmente.
                </Text>
              </View>
            )}

            {cuenta ? (
              <View style={styles.transferBox}>
                <DataRow label="Alias"   value={cuenta.alias || '-'}   onCopy={() => copiar(cuenta.alias, 'Alias')} />
                <DataRow label="CBU/CVU" value={cuenta.cbu || '-'}     mono onCopy={() => copiar(cuenta.cbu, 'CBU/CVU')} />
                <DataRow label="Titular" value={cuenta.titular || '-'} />
                <DataRow label="Banco"   value={cuenta.banco || '-'} />
                <View style={styles.montoRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.montoLabel}>
                      {pagoInformado
                        ? 'Monto transferido'
                        : yaPagoParcial ? 'Saldo a transferir' : 'Monto a transferir'}
                    </Text>
                    {yaPagoParcial && (
                      <Text style={styles.montoHint}>
                        Ya pagaste ${fp(reconocido)} de ${fp(total)}
                      </Text>
                    )}
                  </View>
                  <View style={styles.montoRight}>
                    <Text style={styles.montoVal}>
                      ${fp(pagoInformado ? total : montoAPagar)}
                    </Text>
                    {!pagoInformado && montoAPagar > 0 && (
                      <TouchableOpacity
                        style={styles.copyBtn}
                        onPress={() => copiar(textoMonto(montoAPagar), 'Monto')}
                      >
                        <Text style={styles.copyBtnTxt}>Copiar</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            ) : (
              <Text style={styles.infoCardSub}>
                {cuentaError
                  ? 'No pudimos cargar los datos bancarios. Contactá al comercio para coordinar el pago.'
                  : 'Cargando datos de transferencia...'}
              </Text>
            )}

            {copiado ? <Text style={styles.copiadoTxt}>✓ {copiado}</Text> : null}

            {/* Comprobante */}
            <View style={styles.comprobanteBox}>
              <Text style={styles.comprobanteTitle}>Comprobante de pago</Text>
              {comprobanteUrl ? (
                <>
                  <Image source={{ uri: comprobanteUrl }} style={styles.comprobanteImg} resizeMode="contain" />
                  <Text style={styles.comprobanteSub}>
                    Compartido con el comerciante y el admin.
                  </Text>
                  <TouchableOpacity
                    style={[styles.comprobanteBtn, styles.comprobanteBtnDisabled]}
                    disabled
                    activeOpacity={1}
                  >
                    <Text style={styles.comprobanteBtnTxt}>Comprobante ya enviado</Text>
                  </TouchableOpacity>
                  {pagoRechazado && !pagoConfirmado && (
                    <TouchableOpacity
                      style={styles.cambiarComprobanteBtn}
                      onPress={elegirComprobante}
                      disabled={subiendoComprobante}
                    >
                      {subiendoComprobante
                        ? <ActivityIndicator color={COLORS.primary} />
                        : <Text style={styles.cambiarComprobanteTxt}>Enviar nuevo comprobante</Text>
                      }
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <>
                  <Text style={styles.comprobanteSub}>
                    Subí una foto o captura de la transferencia para que el comerciante y el admin puedan verificarla.
                  </Text>
                  <TouchableOpacity
                    style={[styles.comprobanteBtn, subiendoComprobante && { opacity: 0.6 }]}
                    onPress={elegirComprobante}
                    disabled={subiendoComprobante}
                  >
                    {subiendoComprobante
                      ? <ActivityIndicator color={COLORS.white} />
                      : <Text style={styles.comprobanteBtnTxt}>Compartir comprobante</Text>
                    }
                  </TouchableOpacity>
                </>
              )}
            </View>

            {!pagoInformado && (
              <>
                {billetera === 'mercadopago' && (
                  <TouchableOpacity
                    style={styles.mpBtn}
                    onPress={abrirMercadoPago}
                    disabled={!cuenta}
                  >
                    <Text style={styles.mpBtnTxt}>Abrir MercadoPago</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity style={styles.shareBtn} onPress={compartirDatos} disabled={!cuenta}>
                  <Text style={styles.shareBtnTxt}>Compartir datos</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.doneBtn, (!cuenta || informando) && { opacity: 0.6 }]}
                  onPress={yaTransferi}
                  disabled={!cuenta || informando}
                >
                  {informando
                    ? <ActivityIndicator color={COLORS.white} />
                    : <Text style={styles.doneBtnTxt}>Ya transferí</Text>
                  }
                </TouchableOpacity>
              </>
            )}

            <Text style={styles.transferNote}>
              Guardá el comprobante. El pago será verificado por el comercio antes de preparar el pedido.
            </Text>
          </View>
        )}

        {reembolso > 0 && pagoConfirmado && (
          <View style={[styles.alertaBox, { width: '100%' }]}>
            <Text style={styles.alertaTxt}>
              💸 Te corresponde una devolución de ${fp(reembolso)} por el cambio del pedido. Ya avisamos al comercio y al admin.
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.trackBtn}
          onPress={() => navigation.replace('Tracking', { pedidoId })}
        >
          <Text style={styles.trackBtnText}>Seguir pedido</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.homeBtn}
          onPress={() => navigation.navigate('Tabs', { screen: 'Inicio' })}
        >
          <Text style={styles.homeBtnText}>Volver al inicio</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
};

// Fila de dato bancario con botón opcional para copiar
const DataRow = ({ label, value, mono, onCopy }) => (
  <View style={styles.dataRow}>
    <Text style={styles.dataLabel}>{label}</Text>
    <View style={styles.dataRight}>
      <Text style={[styles.dataValue, mono && styles.dataValueMono]}>{value}</Text>
      {onCopy && typeof value === 'string' && value !== '-' && (
        <TouchableOpacity style={styles.copyBtn} onPress={onCopy}>
          <Text style={styles.copyBtnTxt}>Copiar</Text>
        </TouchableOpacity>
      )}
    </View>
  </View>
);

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  content:        { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24, paddingBottom: 40 },
  emoji:          { fontSize: 64, marginBottom: 8 },
  title:          { fontSize: 26, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  numero:         { fontSize: 20, fontWeight: '700', color: COLORS.primary, marginTop: 6, marginBottom: 22 },

  infoCard:       { width: '100%', backgroundColor: COLORS.white, borderRadius: 20, padding: 20, alignItems: 'center', elevation: 3, marginBottom: 22 },
  infoCardEmoji:  { fontSize: 40, marginBottom: 8 },
  infoCardTitle:  { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginBottom: 6 },
  infoCardSub:    { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 16 },

  alertaBox:      { width: '100%', backgroundColor: COLORS.warning + '18', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: COLORS.warning + '55' },
  alertaTxt:      { fontSize: 12, color: '#92400E', lineHeight: 18, fontWeight: '600' },

  transferBox:    { width: '100%', backgroundColor: COLORS.background, borderRadius: 12, padding: 14, marginBottom: 10 },
  dataRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid, gap: 8 },
  dataRight:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 1, gap: 8 },
  dataLabel:      { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  dataValue:      { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  dataValueMono:  { fontFamily: 'monospace', fontSize: 12, letterSpacing: 0.5 },
  copyBtn:        { backgroundColor: COLORS.primary + '18', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  copyBtnTxt:     { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  montoRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, marginTop: 4, gap: 8 },
  montoLabel:     { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  montoHint:      { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  montoRight:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  montoVal:       { fontSize: 18, fontWeight: '900', color: COLORS.primary },

  copiadoTxt:     { fontSize: 12, fontWeight: '700', color: COLORS.success, marginBottom: 10 },

  comprobanteBox: { width: '100%', backgroundColor: COLORS.background, borderRadius: 12, padding: 14, marginBottom: 12, alignItems: 'center' },
  comprobanteTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  comprobanteSub: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 17, marginBottom: 8 },
  comprobanteImg: { width: '100%', height: 160, borderRadius: 10, backgroundColor: COLORS.white, marginBottom: 8 },
  comprobanteBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', width: '100%' },
  comprobanteBtnTxt: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  comprobanteBtnDisabled: { backgroundColor: COLORS.gray, opacity: 0.75 },
  cambiarComprobanteBtn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: COLORS.primary },
  cambiarComprobanteTxt: { fontSize: 13, fontWeight: '700', color: COLORS.primary },

  mpBtn:          { backgroundColor: '#009EE3', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', width: '100%', marginBottom: 10 },
  mpBtnTxt:       { color: COLORS.white, fontSize: 16, fontWeight: '800' },

  shareBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, width: '100%', marginBottom: 10 },
  shareBtnTxt:    { color: COLORS.primary, fontWeight: '700', fontSize: 14 },

  doneBtn:        { backgroundColor: COLORS.success, borderRadius: 14, paddingVertical: 14, alignItems: 'center', width: '100%', marginBottom: 12 },
  doneBtnTxt:     { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  informadoBox:   { backgroundColor: COLORS.success + '15', borderRadius: 12, padding: 12, width: '100%', marginBottom: 12 },
  informadoTxt:   { color: COLORS.success, fontSize: 13, fontWeight: '700', textAlign: 'center', lineHeight: 19 },

  transferNote:   { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 17 },

  trackBtn:       { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 32, width: '100%', alignItems: 'center', marginBottom: 12 },
  trackBtnText:   { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  homeBtn:        { paddingVertical: 14, width: '100%', alignItems: 'center' },
  homeBtnText:    { fontSize: 15, color: COLORS.textSecondary, fontWeight: '600' },
});

export default PedidoConfirmadoScreen;
