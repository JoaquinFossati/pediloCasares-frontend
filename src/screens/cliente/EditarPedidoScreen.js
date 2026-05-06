import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faPlus, faMinus, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const EditarPedidoScreen = ({ route, navigation }) => {
  const { pedidoId } = route.params;

  const [pedido, setPedido]       = useState(null);
  const [loading, setLoading]     = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [items, setItems]         = useState([]);

  useEffect(() => {
    const fetchPedido = async () => {
      try {
        const { data } = await pedidosAPI.detalle(pedidoId);
        setPedido(data);
        // Inicializar items editables desde los detalles del pedido
        setItems(
          (data.detalles || []).map(d => ({
            productoId:   d.productoId,
            nombre:       d.nombreProducto,
            precio:       parseFloat(d.precioUnitario),
            cantidad:     d.cantidad,
            observaciones: d.observaciones || '',
          }))
        );
      } catch {
        Alert.alert('Error', 'No se pudo cargar el pedido');
        navigation.goBack();
      } finally {
        setLoading(false);
      }
    };
    fetchPedido();
  }, [pedidoId]);

  const cambiarCantidad = (idx, delta) => {
    setItems(prev => {
      const next = [...prev];
      const nuevaCantidad = next[idx].cantidad + delta;
      if (nuevaCantidad <= 0) {
        // Confirmar antes de eliminar
        Alert.alert(
          'Eliminar producto',
          `¿Querés quitar "${next[idx].nombre}" del pedido?`,
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Quitar',
              style: 'destructive',
              onPress: () => setItems(p => p.filter((_, i) => i !== idx)),
            },
          ]
        );
        return next;
      }
      next[idx] = { ...next[idx], cantidad: nuevaCantidad };
      return next;
    });
  };

  const setObservaciones = (idx, text) => {
    setItems(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], observaciones: text };
      return next;
    });
  };

  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const costoEnvio = parseFloat(pedido?.costoEnvio || 0);
  const total = subtotal + costoEnvio;

  const handleGuardar = async () => {
    if (!items.length) {
      Alert.alert('Sin productos', 'Agregá al menos un producto antes de guardar.');
      return;
    }
    setGuardando(true);
    try {
      await pedidosAPI.editarItems(pedidoId, items.map(i => ({
        productoId:    i.productoId,
        cantidad:      i.cantidad,
        ...(i.observaciones ? { observaciones: i.observaciones } : {}),
      })));
      Alert.alert('Pedido actualizado', 'Tus cambios fueron guardados correctamente.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el pedido');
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
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Editar pedido #{pedido?.numeroPedido}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>

        {/* Estado */}
        {pedido?.estado === 'preparando' && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningTxt}>
              El comercio ya está preparando tu pedido. Podés editar pero los cambios pueden demorar en aplicarse.
            </Text>
          </View>
        )}

        {/* Items */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Productos</Text>
          {items.map((item, idx) => (
            <View key={`${item.productoId}-${idx}`} style={styles.itemCard}>
              <View style={styles.itemTop}>
                <Text style={styles.itemNombre}>{item.nombre}</Text>
                <Text style={styles.itemPrecio}>${fp(item.precio)}</Text>
              </View>

              {/* Contador */}
              <View style={styles.itemControls}>
                <TouchableOpacity style={styles.ctrlBtn} onPress={() => cambiarCantidad(idx, -1)}>
                  <FontAwesomeIcon
                    icon={item.cantidad === 1 ? faTrashCan : faMinus}
                    size={14}
                    color={item.cantidad === 1 ? COLORS.error : COLORS.primary}
                  />
                </TouchableOpacity>
                <Text style={styles.ctrlCant}>{item.cantidad}</Text>
                <TouchableOpacity style={styles.ctrlBtn} onPress={() => cambiarCantidad(idx, 1)}>
                  <FontAwesomeIcon icon={faPlus} size={14} color={COLORS.primary} />
                </TouchableOpacity>
                <Text style={styles.itemSubtotal}>${fp(item.precio * item.cantidad)}</Text>
              </View>

              {/* Observaciones */}
              <TextInput
                style={styles.obsInput}
                value={item.observaciones}
                onChangeText={t => setObservaciones(idx, t)}
                placeholder="Observaciones (opcional)"
                placeholderTextColor={COLORS.gray}
                maxLength={120}
              />
            </View>
          ))}
        </View>

        {/* Resumen */}
        <View style={styles.section}>
          <View style={styles.resumenRow}>
            <Text style={styles.resumenLabel}>Subtotal</Text>
            <Text style={styles.resumenVal}>${fp(subtotal)}</Text>
          </View>
          {costoEnvio > 0 && (
            <View style={styles.resumenRow}>
              <Text style={styles.resumenLabel}>Envío</Text>
              <Text style={styles.resumenVal}>${fp(costoEnvio)}</Text>
            </View>
          )}
          <View style={[styles.resumenRow, styles.resumenTotal]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalVal}>${fp(total)}</Text>
          </View>
        </View>

      </ScrollView>

      {/* Botón guardar */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.guardarBtn, (guardando || !items.length) && styles.btnDisabled]}
          onPress={handleGuardar}
          disabled={guardando || !items.length}
        >
          {guardando
            ? <ActivityIndicator color={COLORS.white} />
            : <Text style={styles.guardarBtnTxt}>Guardar cambios — ${fp(total)}</Text>
          }
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: COLORS.background },
  center:        { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:       { padding: 4, marginRight: 12 },
  backIcon:      { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:   { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary, flexShrink: 1 },
  scroll:        { padding: 16, paddingBottom: 24 },
  warningBanner: { backgroundColor: '#FEF3C7', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#FDE68A' },
  warningTxt:    { fontSize: 13, color: '#92400E', lineHeight: 18 },
  section:       { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 12, elevation: 2 },
  sectionTitle:  { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 12 },
  itemCard:      { borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, paddingBottom: 12, marginBottom: 12 },
  itemTop:       { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  itemNombre:    { fontSize: 15, fontWeight: '600', color: COLORS.textPrimary, flexShrink: 1, marginRight: 8 },
  itemPrecio:    { fontSize: 14, color: COLORS.textSecondary },
  itemControls:  { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  ctrlBtn:       { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.grayLight, alignItems: 'center', justifyContent: 'center' },
  ctrlCant:      { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, minWidth: 24, textAlign: 'center' },
  itemSubtotal:  { marginLeft: 'auto', fontSize: 15, fontWeight: '700', color: COLORS.primary },
  obsInput:      { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: COLORS.textPrimary },
  resumenRow:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  resumenLabel:  { fontSize: 14, color: COLORS.textSecondary },
  resumenVal:    { fontSize: 14, color: COLORS.textPrimary },
  resumenTotal:  { borderTopWidth: 1, borderTopColor: COLORS.grayLight, paddingTop: 10, marginTop: 4 },
  totalLabel:    { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  totalVal:      { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  footer:        { padding: 16, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  guardarBtn:    { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  guardarBtnTxt: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  btnDisabled:   { opacity: 0.5 },
});

export default EditarPedidoScreen;
