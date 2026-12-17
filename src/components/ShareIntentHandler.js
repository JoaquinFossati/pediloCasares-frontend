import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Modal, Alert, ActivityIndicator, DeviceEventEmitter,
} from 'react-native';
import { useShareIntentContext } from 'expo-share-intent';
import { useAuth } from '../context/AuthContext';
import { pedidosAPI } from '../api';
import { navigationRef } from '../navigation';
import { COLORS, fp } from '../constants';

const ShareIntentHandler = () => {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const { user, isLoading } = useAuth();

  const processingRef = useRef(false);
  const [navTick, setNavTick] = useState(0);
  const [picker, setPicker] = useState({ visible: false, files: [], pedidos: [] });
  const [uploading, setUploading] = useState(false);

  const cerrarPicker = (limpiar = true) => {
    setPicker({ visible: false, files: [], pedidos: [] });
    processingRef.current = false;
    if (limpiar) resetShareIntent();
  };

  const subir = async (file, pedido) => {
    setUploading(true);
    try {
      const uri = file.path || file.filePath || file.contentUri;
      if (!uri) throw new Error('No se pudo leer la imagen compartida');
      const formData = new FormData();
      formData.append('pedidoId', pedido.id);
      formData.append('comprobante', {
        uri,
        type: file.mimeType || 'image/jpeg',
        name: file.fileName || `comprobante-${pedido.id}.jpg`,
      });
      const { data } = await pedidosAPI.subirComprobante(formData);
      DeviceEventEmitter.emit('comprobante:subido', {
        pedidoId: pedido.id,
        comprobanteUrl: data.comprobanteUrl,
        comprobanteMonto: data.comprobanteMonto,
        pagoEstado: data.pagoEstado,
      });
      cerrarPicker(true);
      Alert.alert(
        'Comprobante compartido',
        `Se cargó el comprobante en el pedido #${pedido.numeroPedido}.`,
        [
          { text: 'Cerrar', style: 'cancel' },
          {
            text: 'Ver pedido',
            onPress: () => {
              if (navigationRef.isReady()) {
                navigationRef.navigate('PedidoConfirmado', {
                  pedidoId: pedido.id,
                  numeroPedido: pedido.numeroPedido,
                  metodoPago: pedido.metodoPago,
                  billetera: pedido.billetera,
                  pagoEstado: data.pagoEstado || 'informado',
                  total: pedido.total,
                  comprobanteUrl: data.comprobanteUrl,
                });
              }
            },
          },
        ]
      );
    } catch (err) {
      setUploading(false);
      cerrarPicker(true);
      Alert.alert(
        'No se pudo cargar el comprobante',
        err.response?.data?.error || err.message || 'Probá de nuevo desde la pantalla de pago.'
      );
      return;
    }
    setUploading(false);
  };

  useEffect(() => {
    if (!hasShareIntent || processingRef.current) return;
    if (picker.visible) return;

    const archivos = (shareIntent?.files || []).filter((f) => {
      const mime = String(f.mimeType || '').toLowerCase();
      const name = String(f.fileName || '').toLowerCase();
      return mime.startsWith('image/') || /\.(jpe?g|png|webp)$/.test(name);
    });

    if (!archivos.length) {
      // Si compartieron texto/otro archivo que no es imagen, lo ignoramos.
      if (shareIntent?.files?.length || shareIntent?.text) {
        Alert.alert(
          'Formato no compatible',
          'Compartí una imagen del comprobante (captura o foto) desde MercadoPago.'
        );
        resetShareIntent();
      }
      return;
    }

    if (isLoading) return;

    if (!user) {
      Alert.alert('Iniciá sesión', 'Iniciá sesión como cliente y volvé a compartir el comprobante.');
      resetShareIntent();
      return;
    }
    if (user.rol !== 'cliente') {
      Alert.alert('Solo clientes', 'Compartir comprobantes está disponible para usuarios cliente.');
      resetShareIntent();
      return;
    }
    if (!navigationRef.isReady()) {
      const t = setTimeout(() => setNavTick((x) => x + 1), 300);
      return () => clearTimeout(t);
    }

    processingRef.current = true;
    (async () => {
      try {
        const { data } = await pedidosAPI.misPedidos({ limit: 20 });
        const rows = data.rows || data.pedidos || [];
        const pendientes = rows.filter(
          (p) => p.metodoPago === 'transferencia' && p.pagoEstado !== 'pagado' && !['entregado', 'cancelado'].includes(p.estado)
        );
        if (!pendientes.length) {
          Alert.alert(
            'Sin pedidos pendientes',
            'No tenés pedidos por transferencia esperando pago. El comprobante no se pudo asociar.'
          );
          cerrarPicker(true);
          return;
        }
        if (pendientes.length === 1) {
          await subir(archivos[0], pendientes[0]);
        } else {
          setPicker({ visible: true, files: archivos, pedidos: pendientes.slice(0, 6) });
          processingRef.current = false;
        }
      } catch (err) {
        cerrarPicker(true);
        Alert.alert(
          'No se pudo asociar el comprobante',
          err.response?.data?.error || 'Revisá tu conexión e intentá de nuevo.'
        );
      }
    })();
  }, [hasShareIntent, shareIntent, user, isLoading, picker.visible, navTick]);

  return (
    <Modal
      visible={picker.visible}
      transparent
      animationType="fade"
      onRequestClose={() => { if (!uploading) cerrarPicker(true); }}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>¿A qué pedido corresponde el comprobante?</Text>
          <Text style={styles.subtitle}>Elegí el pedido pendiente de pago para asociarlo.</Text>
          {picker.pedidos.map((p) => (
            <TouchableOpacity
              key={p.id}
              style={styles.pedidoBtn}
              disabled={uploading}
              onPress={() => subir(picker.files[0], p)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.pedidoNum}>Pedido #{p.numeroPedido}</Text>
                <Text style={styles.pedidoMeta}>
                  {p.comercio?.nombre || 'Comercio'} · ${fp(p.total)}
                </Text>
              </View>
              <Text style={styles.pedidoEstado}>
                {p.pagoEstado === 'informado' ? 'Informado' : 'Pendiente'}
              </Text>
            </TouchableOpacity>
          ))}
          {uploading && <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 10 }} />}
          <TouchableOpacity
            style={styles.cancelBtn}
            disabled={uploading}
            onPress={() => cerrarPicker(true)}
          >
            <Text style={styles.cancelTxt}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card:      { backgroundColor: COLORS.white, borderRadius: 20, padding: 20, width: '100%', maxWidth: 420 },
  title:     { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  subtitle:  { fontSize: 13, color: COLORS.textSecondary, marginBottom: 14 },
  pedidoBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.grayLight },
  pedidoNum: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  pedidoMeta:{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  pedidoEstado: { fontSize: 11, fontWeight: '800', color: COLORS.warning },
  cancelBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  cancelTxt: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
});

export default ShareIntentHandler;
