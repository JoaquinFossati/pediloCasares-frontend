import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, Share, Linking, Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as IntentLauncher from 'expo-intent-launcher';
import SafeAreaView from '../../components/common/SafeAreaView';
import { pagosAPI } from '../../api';
import { COLORS, fp, BILLETERAS } from '../../constants';

const PedidoConfirmadoScreen = ({ route, navigation }) => {
  const { pedidoId, numeroPedido, metodoPago, billetera, pagoEstado, total } = route.params || {};
  const [cuenta, setCuenta]             = useState(null);
  const [cuentaError, setCuentaError]   = useState(false);
  const [copiado, setCopiado]           = useState('');
  const [informando, setInformando]     = useState(false);
  const [informado, setInformado]       = useState(pagoEstado === 'informado' || pagoEstado === 'pagado');

  useEffect(() => {
    let mounted = true;
    pagosAPI.infoCuenta()
      .then(({ data }) => { if (mounted) setCuenta(data); })
      .catch(() => { if (mounted) setCuentaError(true); });
    return () => { mounted = false; };
  }, []);

  const billetera_info = BILLETERAS.find(b => b.id === billetera);

  const copiar = async (texto, etiqueta) => {
    if (!texto) return;
    await Clipboard.setStringAsync(String(texto));
    setCopiado(`${etiqueta} copiado`);
    setTimeout(() => setCopiado(''), 2500);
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
    try {
      await Share.share({
        title: 'Datos para transferir',
        message:
          `Pedido #${numeroPedido} - Pintó\n\n` +
          `Alias: ${cuenta.alias}\n` +
          `CBU/CVU: ${cuenta.cbu || '-'}\n` +
          `Titular: ${cuenta.titular || '-'}\n` +
          `Banco: ${cuenta.banco || '-'}\n` +
          `Monto: $${fp(total)}\n\n` +
          `Guardá el comprobante una vez que hagas la transferencia.`,
      });
    } catch {}
  };

  const yaTransferi = async () => {
    if (informado || informando) return;
    setInformando(true);
    try {
      await pagosAPI.informarTransferencia(pedidoId);
      setInformado(true);
      Alert.alert(
        'Transferencia informada',
        'Le avisamos al comercio que ya transferiste. El pedido se prepara cuando confirmen el pago.'
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo avisar la transferencia. Intentá de nuevo.');
    } finally {
      setInformando(false);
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

        {metodoPago === 'transferencia' && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardEmoji}>{billetera_info?.emoji || '💳'}</Text>
            <Text style={styles.infoCardTitle}>
              Transferí desde {billetera_info?.label || 'tu banco'}
            </Text>
            <Text style={styles.infoCardSub}>
              El comercio comenzará a preparar tu pedido cuando confirmemos la transferencia.
            </Text>

            {cuenta ? (
              <View style={styles.transferBox}>
                <DataRow label="Alias"   value={cuenta.alias || '-'}           onCopy={() => copiar(cuenta.alias, 'Alias')} />
                <DataRow label="CBU/CVU" value={cuenta.cbu || '-'}             mono onCopy={() => copiar(cuenta.cbu, 'CBU/CVU')} />
                <DataRow label="Titular" value={cuenta.titular || '-'} />
                <DataRow label="Banco"   value={cuenta.banco || '-'} />
                <View style={styles.montoRow}>
                  <Text style={styles.montoLabel}>Monto a transferir</Text>
                  <View style={styles.montoRight}>
                    <Text style={styles.montoVal}>${fp(total)}</Text>
                    <TouchableOpacity style={styles.copyBtn} onPress={() => copiar(Math.round(parseFloat(total) || 0), 'Monto')}>
                      <Text style={styles.copyBtnTxt}>Copiar</Text>
                    </TouchableOpacity>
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

            {informado ? (
              <View style={styles.informadoBox}>
                <Text style={styles.informadoTxt}>
                  ✓ Transferencia informada. Estamos esperando la confirmación del pago.
                </Text>
              </View>
            ) : (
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
            )}

            <Text style={styles.transferNote}>
              Guardá el comprobante. El pago será verificado por el comercio antes de preparar el pedido.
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
          onPress={() => navigation.navigate('HomeList')}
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
  montoRight:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  montoVal:       { fontSize: 18, fontWeight: '900', color: COLORS.primary },

  copiadoTxt:     { fontSize: 12, fontWeight: '700', color: COLORS.success, marginBottom: 10 },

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
