import React, { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity, RefreshControl,
  ActivityIndicator, Alert, Linking, Platform, Modal, TextInput,
  KeyboardAvoidingView, Share,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faArrowLeft, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import * as Clipboard from 'expo-clipboard';
import * as IntentLauncher from 'expo-intent-launcher';
import { walletAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const ESTADO_CFG = {
  pendiente: { label: 'Pendiente', color: '#B45309', bg: '#FEF3C7' },
  pagado:    { label: 'Pagado',    color: '#15803D', bg: '#DCFCE7' },
  rechazado: { label: 'Rechazado', color: '#B91C1C', bg: '#FEE2E2' },
};

const ROL_LABEL = {
  comerciante: 'Comerciante',
  delivery: 'Delivery',
  admin: 'Admin',
  cliente: 'Cliente',
};

const formatFecha = (iso) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
};

const textoMonto = (n) => {
  const num = parseFloat(n) || 0;
  return num % 1 === 0 ? String(num) : num.toFixed(2);
};

const DataRow = ({ label, value, mono, onCopy }) => (
  <View style={styles.dataRow}>
    <Text style={styles.dataLabel}>{label}</Text>
    <View style={styles.dataRight}>
      <Text style={[styles.dataValue, mono && styles.dataValueMono]}>{value || '-'}</Text>
      {onCopy && typeof value === 'string' && value !== '-' ? (
        <TouchableOpacity style={styles.copyBtn} onPress={onCopy}>
          <Text style={styles.copyBtnTxt}>Copiar</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);

const InfoRow = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value || '-'}</Text>
  </View>
);

const AdminRetiroPagoScreen = ({ route, navigation }) => {
  const { retiroId } = route.params || {};
  const { bottom: bottomInset } = useLayoutInsets();

  const [data, setData]             = useState(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [procesando, setProcesando] = useState('');
  const [copiado, setCopiado]       = useState('');
  const [rechazoVisible, setRechazoVisible] = useState(false);
  const [motivoRechazo, setMotivoRechazo]   = useState('');

  const fetchData = useCallback(async () => {
    try {
      const { data: res } = await walletAPI.obtenerRetiroAdmin(retiroId);
      setData(res);
    } catch (err) {
      console.error('[retiro pago] fetch error:', err?.message || err);
      Alert.alert('Error', err?.response?.data?.error || 'No se pudo cargar la solicitud de retiro.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [retiroId]);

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

  // Copia el alias y abre la app de MercadoPago (o el sitio si no está instalada).
  const abrirMercadoPago = async () => {
    if (data?.alias) await copiar(data.alias, 'Alias');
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

  const compartirDatos = async () => {
    if (!data) return;
    try {
      await Share.share({
        title: 'Datos para transferir el retiro',
        message:
          `Retiro solicitado - Pintó\n\n` +
          `Usuario: ${data.usuario?.nombre || '-'} (${ROL_LABEL[data.usuario?.rol] || data.usuario?.rol || '-'})\n` +
          `Alias/CBU: ${data.alias || '-'}\n` +
          `Monto: $${fp(data.monto)}\n`,
      });
    } catch {}
  };

  const ejecutarPagar = () => {
    if (!data || procesando) return;
    Alert.alert(
      'Confirmar retiro pagado',
      `¿Ya transferiste $${fp(data.monto)} a ${data.alias} (${data.usuario?.nombre || 'usuario'})? Se marcará como pagado y se avisará al usuario.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, ya transferí',
          onPress: async () => {
            setProcesando('pagar');
            try {
              await walletAPI.pagarRetiro(data.id);
              await fetchData();
              Alert.alert('Retiro pagado', 'Se marcó el retiro como pagado y se notificó al usuario.');
            } catch (err) {
              Alert.alert('Error', err?.response?.data?.error || 'No se pudo marcar el retiro como pagado');
            } finally {
              setProcesando('');
            }
          },
        },
      ]
    );
  };

  const abrirRechazo = () => {
    if (procesando) return;
    setMotivoRechazo('');
    setRechazoVisible(true);
  };

  const confirmarRechazo = async () => {
    if (!data || procesando) return;
    setProcesando('rechazar');
    try {
      await walletAPI.rechazarRetiro(data.id, motivoRechazo.trim());
      setRechazoVisible(false);
      await fetchData();
      Alert.alert('Retiro rechazado', 'Se devolvió el saldo a la billetera del usuario.');
    } catch (err) {
      Alert.alert('Error', err?.response?.data?.error || 'No se pudo rechazar el retiro');
    } finally {
      setProcesando('');
    }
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
          <Text style={styles.headerTitle}>Retiro solicitado</Text>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.center}>
          <Text style={styles.errorTxt}>No se encontró la solicitud de retiro.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const cfg = ESTADO_CFG[data.estado] || ESTADO_CFG.pendiente;
  const pendiente = data.estado === 'pendiente';
  const rolLabel = ROL_LABEL[data.usuario?.rol] || data.usuario?.rol || '-';
  const montoNum = parseFloat(data.monto) || 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Retiro solicitado</Text>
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
          <Text style={styles.topLabel}>Solicitud de retiro</Text>
          <Text style={styles.monto}>${fp(montoNum)}</Text>
          <Text style={styles.topUser}>
            {data.usuario?.nombre || 'Usuario'} · {rolLabel}
          </Text>
          <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.estadoTxt, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
          <Text style={styles.topFecha}>Solicitado el {formatFecha(data.createdAt)}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Usuario</Text>
          <InfoRow label="Nombre" value={data.usuario?.nombre} />
          <InfoRow label="Rol" value={rolLabel} />
          <InfoRow label="Email" value={data.usuario?.email} />
          <InfoRow label="Teléfono" value={data.usuario?.telefono} />
          <InfoRow label="Alias configurado" value={data.usuario?.aliasRetiro} />
          <InfoRow label="Saldo actual en billetera" value={`$${fp(data.usuario?.saldo ?? 0)}`} />
          <Text style={styles.cardHintSmall}>
            El monto del retiro ya fue debitado de la billetera del usuario al hacer la solicitud.
          </Text>
        </View>

        {pendiente ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Datos para transferir</Text>
            <Text style={styles.cardHint}>
              Transferí el monto al alias/CBU indicado por el usuario. Podés copiar los datos o abrir
              MercadoPago. Cuando termines, marcá el retiro como pagado.
            </Text>

            <View style={styles.transferBox}>
              <DataRow
                label="Alias / CBU destino"
                value={data.alias}
                mono
                onCopy={() => copiar(data.alias, 'Alias')}
              />
              <DataRow
                label="Titular"
                value={data.usuario?.nombre}
              />
              <DataRow
                label="Monto a transferir"
                value={`$${fp(montoNum)}`}
                onCopy={() => copiar(textoMonto(montoNum), 'Monto')}
              />
            </View>

            {copiado ? <Text style={styles.copiado}>✓ {copiado}</Text> : null}

            <TouchableOpacity style={styles.mpBtn} onPress={abrirMercadoPago}>
              <Text style={styles.mpBtnTxt}>Abrir MercadoPago</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.shareBtn} onPress={compartirDatos}>
              <Text style={styles.shareBtnTxt}>Compartir datos</Text>
            </TouchableOpacity>

            <Text style={styles.transferNote}>
              El retiro es manual. El usuario recibe el aviso cuando lo marques como pagado.
            </Text>
          </View>
        ) : null}

        <View style={styles.actionsCard}>
          {pendiente ? (
            <>
              <TouchableOpacity
                style={[styles.pagarBtn, !!procesando && { opacity: 0.6 }]}
                onPress={ejecutarPagar}
                disabled={!!procesando}
              >
                {procesando === 'pagar' ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.pagarBtnTxt}>Ya transferí el retiro</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.rechazarBtn}
                onPress={abrirRechazo}
                disabled={!!procesando}
              >
                <Text style={styles.rechazarBtnTxt}>Rechazar retiro</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.finalBox}>
              <Text style={styles.finalTxt}>
                {data.estado === 'pagado'
                  ? `✅ Retiro pagado${data.resueltoEn ? ` el ${formatFecha(data.resueltoEn)}` : ''}${data.resueltoPor?.nombre ? ` por ${data.resueltoPor.nombre}` : ''}. Se notificó al usuario.`
                  : `❌ Retiro rechazado. Se devolvió $${fp(montoNum)} al saldo de la billetera de ${data.usuario?.nombre || 'el usuario'}.${data.motivoRechazo ? ` Motivo: ${data.motivoRechazo}` : ''}`}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal rechazo con motivo opcional */}
      <Modal
        visible={rechazoVisible}
        animationType="slide"
        transparent
        onRequestClose={() => { if (!procesando) setRechazoVisible(false); }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Rechazar retiro</Text>
            <Text style={styles.modalHint}>
              Se devolverán ${fp(montoNum)} al saldo de la billetera de {data.usuario?.nombre || 'el usuario'}.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Motivo del rechazo (opcional)"
              placeholderTextColor={COLORS.gray}
              value={motivoRechazo}
              onChangeText={setMotivoRechazo}
              maxLength={300}
              multiline
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRechazoVisible(false)}
                disabled={!!procesando}
              >
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: COLORS.error }]}
                onPress={confirmarRechazo}
                disabled={!!procesando}
              >
                {procesando === 'rechazar' ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.modalConfirmTxt}>Rechazar retiro</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  topLabel: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  monto: { fontSize: 34, fontWeight: '900', color: COLORS.primary, marginTop: 2 },
  topUser: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, marginTop: 6, textAlign: 'center' },
  estadoBadge: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  estadoTxt: { fontSize: 12, fontWeight: '800' },
  topFecha: { fontSize: 11, color: COLORS.textSecondary, marginTop: 8 },

  card: {
    backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 14, elevation: 2,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  cardHint: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 12 },
  cardHintSmall: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 17, marginTop: 8 },

  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7,
    borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, gap: 10,
  },
  infoLabel: { fontSize: 13, color: COLORS.textSecondary },
  infoValue: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, flex: 1, textAlign: 'right' },

  transferBox: { backgroundColor: COLORS.background, borderRadius: 12, padding: 14, marginBottom: 10 },
  dataRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid, gap: 8,
  },
  dataLabel: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  dataRight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 1, gap: 8 },
  dataValue: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  dataValueMono: { fontFamily: 'monospace', fontSize: 12, letterSpacing: 0.5 },
  copyBtn: { backgroundColor: COLORS.primary + '18', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  copyBtnTxt: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  copiado: { fontSize: 12, fontWeight: '700', color: COLORS.success, marginBottom: 10 },

  mpBtn: {
    backgroundColor: '#009EE3', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24,
    alignItems: 'center', width: '100%', marginBottom: 10,
  },
  mpBtnTxt: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  shareBtn: {
    borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center', width: '100%',
  },
  shareBtnTxt: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  transferNote: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 17, marginTop: 12 },

  actionsCard: { gap: 10 },
  pagarBtn: {
    backgroundColor: COLORS.success, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
  },
  pagarBtnTxt: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  rechazarBtn: {
    borderWidth: 1.5, borderColor: COLORS.error + '66', borderRadius: 14,
    paddingVertical: 13, alignItems: 'center',
  },
  rechazarBtnTxt: { fontSize: 14, fontWeight: '800', color: COLORS.error },
  finalBox: {
    backgroundColor: COLORS.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.grayLight,
  },
  finalTxt: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, textAlign: 'center', lineHeight: 19 },

  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalHint: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19, marginBottom: 14 },
  modalInput: {
    borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14,
    paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary, marginBottom: 16,
    minHeight: 76, textAlignVertical: 'top',
  },
  modalBtns: { flexDirection: 'row', gap: 12, marginTop: 4 },
  modalCancelBtn: {
    flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.grayMid,
  },
  modalCancelTxt: { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12 },
  modalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
});

export default AdminRetiroPagoScreen;
