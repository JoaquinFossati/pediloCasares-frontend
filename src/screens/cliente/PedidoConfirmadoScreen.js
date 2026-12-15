import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, Share, Linking,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { pagosAPI } from '../../api';
import { COLORS, fp, BILLETERAS } from '../../constants';

const PedidoConfirmadoScreen = ({ route, navigation }) => {
  const { pedidoId, numeroPedido, metodoPago, billetera, total } = route.params || {};
  const [loadingMP, setLoadingMP] = useState(false);
  const [cuenta, setCuenta]         = useState(null);
  const [cuentaError, setCuentaError] = useState(false);

  useEffect(() => {
    let mounted = true;
    pagosAPI.infoCuenta()
      .then(({ data }) => { if (mounted) setCuenta(data); })
      .catch(() => { if (mounted) setCuentaError(true); });
    return () => { mounted = false; };
  }, []);

  const billetera_info = BILLETERAS.find(b => b.id === billetera);

  // ── MercadoPago: abre el link de pago en el browser ──────────────────
  const pagarConMP = async () => {
    setLoadingMP(true);
    try {
      const { data } = await pagosAPI.crearPreferenciaMP(pedidoId);
      // En DEV usamos sandbox, en producción usamos el link real
      const url = __DEV__ ? data.sandboxInitPoint : data.initPoint;
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'No se pudo abrir MercadoPago. Instalá la app o intentá desde el browser.');
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo generar el link de pago.');
    } finally {
      setLoadingMP(false);
    }
  };

  // ── Transferencia: comparte los datos bancarios ───────────────────────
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
          `Pedido #${numeroPedido} — Pintó\n\n` +
          `Alias: ${cuenta.alias}\n` +
          `CBU/CVU: ${cuenta.cbu || '-'}\n` +
          `Titular: ${cuenta.titular || '-'}\n` +
          `Monto: $${fp(total)}\n\n` +
          `Guardá el comprobante una vez que hagas la transferencia.`,
      });
    } catch {}
  };

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <Text style={styles.emoji}>🎉</Text>
        <Text style={styles.title}>¡Pedido confirmado!</Text>
        <Text style={styles.numero}>#{numeroPedido}</Text>

        {/* ── Efectivo ── */}
        {metodoPago === 'efectivo' && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardEmoji}>💵</Text>
            <Text style={styles.infoCardTitle}>Pagás en efectivo</Text>
            <Text style={styles.infoCardSub}>
              Abonás al delivery cuando recibas tu pedido. Pedí cambio si lo necesitás.
            </Text>
          </View>
        )}

        {/* ── MercadoPago ── */}
        {metodoPago === 'transferencia' && billetera === 'mercadopago' && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardEmoji}>💚</Text>
            <Text style={styles.infoCardTitle}>Completá el pago con MercadoPago</Text>
            <Text style={styles.infoCardSub}>
              El comercio empezará a preparar tu pedido una vez confirmado el pago.
            </Text>
            <TouchableOpacity
              style={[styles.mpBtn, loadingMP && { opacity: 0.6 }]}
              onPress={pagarConMP}
              disabled={loadingMP}
            >
              {loadingMP
                ? <ActivityIndicator color={COLORS.white} />
                : <Text style={styles.mpBtnTxt}>💚  Pagar ahora →</Text>
              }
            </TouchableOpacity>
            <Text style={styles.mpNote}>
              Serás redirigido a MercadoPago para completar el pago de forma segura.
            </Text>
          </View>
        )}

        {/* ── Transferencia bancaria (cualquier otra billetera) ── */}
        {metodoPago === 'transferencia' && billetera && billetera !== 'mercadopago' && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardEmoji}>{billetera_info?.emoji || '💳'}</Text>
            <Text style={styles.infoCardTitle}>
              Transferí desde {billetera_info?.label || 'tu banco'}
            </Text>
            <Text style={styles.infoCardSub}>
              El comercio comenzará a preparar tu pedido una vez verificado el pago.
            </Text>

            {/* Datos bancarios (se cargan desde el backend, nunca del bundle) */}
            {cuenta ? (
              <View style={styles.transferBox}>
                <DataRow label="Alias"   value={cuenta.alias   || '-'} />
                <DataRow label="CBU/CVU" value={cuenta.cbu     || '-'} mono />
                <DataRow label="Titular" value={cuenta.titular || '-'} />
                <DataRow label="Banco"   value={cuenta.banco   || '-'} />
                <View style={styles.montoRow}>
                  <Text style={styles.montoLabel}>Monto a transferir</Text>
                  <Text style={styles.montoVal}>${fp(total)}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.infoCardSub}>
                {cuentaError
                  ? 'No pudimos cargar los datos bancarios. Contactá al comercio para coordinar el pago.'
                  : 'Cargando datos de transferencia...'}
              </Text>
            )}

            <TouchableOpacity style={styles.shareBtn} onPress={compartirDatos} disabled={!cuenta}>
              <Text style={styles.shareBtnTxt}>📋  Compartir datos</Text>
            </TouchableOpacity>

            <Text style={styles.transferNote}>
              📌 Guardá el comprobante. El pago será verificado manualmente por el comercio.
            </Text>
          </View>
        )}

        {/* Acciones */}
        <TouchableOpacity
          style={styles.trackBtn}
          onPress={() => navigation.replace('Tracking', { pedidoId })}
        >
          <Text style={styles.trackBtnText}>📍 Seguir pedido</Text>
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

// Fila de dato bancario
const DataRow = ({ label, value, mono }) => (
  <View style={styles.dataRow}>
    <Text style={styles.dataLabel}>{label}</Text>
    <Text style={[styles.dataValue, mono && styles.dataValueMono]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  content:        { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 28, paddingBottom: 40 },
  emoji:          { fontSize: 72, marginBottom: 8 },
  title:          { fontSize: 26, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  numero:         { fontSize: 20, fontWeight: '700', color: COLORS.primary, marginTop: 6, marginBottom: 24 },

  // Card de info de pago
  infoCard:       { width: '100%', backgroundColor: COLORS.white, borderRadius: 20, padding: 20, alignItems: 'center', elevation: 3, marginBottom: 24 },
  infoCardEmoji:  { fontSize: 40, marginBottom: 8 },
  infoCardTitle:  { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginBottom: 6 },
  infoCardSub:    { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 16 },

  // MercadoPago
  mpBtn:          { backgroundColor: '#009EE3', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: 'center', width: '100%', marginBottom: 10 },
  mpBtnTxt:       { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  mpNote:         { fontSize: 11, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 16 },

  // Transferencia
  transferBox:    { width: '100%', backgroundColor: COLORS.background, borderRadius: 12, padding: 14, marginBottom: 12 },
  dataRow:        { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid },
  dataLabel:      { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  dataValue:      { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600', maxWidth: '60%', textAlign: 'right' },
  dataValueMono:  { fontFamily: 'monospace', fontSize: 12, letterSpacing: 0.5 },
  montoRow:       { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, marginTop: 4 },
  montoLabel:     { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  montoVal:       { fontSize: 18, fontWeight: '900', color: COLORS.primary },

  shareBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, width: '100%', marginBottom: 12 },
  shareBtnTxt:    { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  transferNote:   { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 17 },

  // Botones de acción
  trackBtn:       { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 32, width: '100%', alignItems: 'center', marginBottom: 12 },
  trackBtnText:   { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  homeBtn:        { paddingVertical: 14, width: '100%', alignItems: 'center' },
  homeBtnText:    { fontSize: 15, color: COLORS.textSecondary, fontWeight: '600' },
});

export default PedidoConfirmadoScreen;
