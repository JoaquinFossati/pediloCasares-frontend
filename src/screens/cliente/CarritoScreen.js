import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, TextInput,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faTrashCan, faCartShopping, faShop, faNoteSticky, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { useCart } from '../../context/CartContext';
import { comerciosAPI } from '../../api';
import { COLORS, fp } from '../../constants';
import { getBottomContentPadding } from '../../utils/layout';

// Formatea un valor de peso con su unidad de forma legible
const formatPeso = (valor, unidad) => {
  const num = parseFloat(valor);
  if (isNaN(num)) return `0 ${unidad || ''}`;
  if ((unidad === 'kg' || unidad === 'L') && num > 0 && num < 1) {
    const sub = unidad === 'kg' ? 'g' : 'ml';
    return `${Math.round(num * 1000)} ${sub}`;
  }
  const str = num % 1 === 0 ? String(num) : parseFloat(num.toFixed(3)).toString();
  return `${str} ${unidad || ''}`;
};

const CarritoScreen = ({ navigation }) => {
  const { items, removeItem, updateCantidad, updateObservaciones, clearCart, subtotal, comercioId, costoEnvio, comisionPorcentaje, tipoEntrega } = useCart();
  const { bottom: bottomInset } = useLayoutInsets();
  const [notaAbierta, setNotaAbierta] = useState(null); // id del item con nota abierta
  const [vigente, setVigente] = useState(null);         // envío/comisión actuales del comercio

  // Refrescar envío y comisión al entrar, por si el admin los cambió
  // después de que se agregaron los productos.
  useFocusEffect(useCallback(() => {
    if (!comercioId) { setVigente(null); return; }
    let activo = true;
    comerciosAPI.obtener(comercioId)
      .then(({ data }) => {
        if (!activo) return;
        setVigente({
          costoEnvio: parseFloat(data.costoEnvioEfectivo ?? data.costoEnvio),
          comision:   parseFloat(data.comisionPorcentajeEfectivo ?? data.comisionPorcentaje),
        });
      })
      .catch(() => { if (activo) setVigente(null); });
    return () => { activo = false; };
  }, [comercioId]));

  const envioBase  = Number.isFinite(vigente?.costoEnvio) ? vigente.costoEnvio : costoEnvio;
  const envio      = tipoEntrega === 'retiro' ? 0 : envioBase;
  const comisionPct = Number.isFinite(vigente?.comision) ? vigente.comision : (parseFloat(comisionPorcentaje) || 0);
  const comision = Math.round((subtotal * comisionPct / 100) * 100) / 100;
  const total = subtotal + envio + comision;

  const handleClearCart = () => {
    Alert.alert('Vaciar carrito', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Vaciar', style: 'destructive', onPress: clearCart },
    ]);
  };

  if (!items.length) return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mi carrito</Text>
      </View>
      <View style={styles.empty}>
        <FontAwesomeIcon icon={faCartShopping} size={64} color={COLORS.grayMid} />
        <Text style={styles.emptyTitle}>Tu carrito está vacío</Text>
        <Text style={styles.emptySubtitle}>Agregá productos de un comercio</Text>
        <TouchableOpacity style={styles.exploreBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.exploreBtnText}>Explorar comercios</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );

  const comercioNombre = items[0]?.comercioNombre || '';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mi carrito</Text>
        <TouchableOpacity onPress={handleClearCart}>
          <Text style={styles.clearText}>Vaciar</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.comercioTag}>
        <FontAwesomeIcon icon={faShop} size={14} color={COLORS.primary} />
        <Text style={[styles.comercioTagText, { marginLeft: 6 }]}>{comercioNombre}</Text>
      </View>

      <FlatList keyboardShouldPersistTaps="handled"
        data={items}
        keyExtractor={i => i.id}
        renderItem={({ item }) => {
          const esPeso  = item.vendePorPeso === true;
          const paso    = esPeso ? (parseFloat(item.pasoPeso) || 0.25) : (item.permiteMedia ? 0.5 : 1);
          const minCant = esPeso ? (parseFloat(item.pesoMinimo) || paso) : (item.permiteMedia ? 0.5 : 1);

          const handleMenos = () => {
            const nueva = Math.round((item.cantidad - paso) * 1000) / 1000;
            if (nueva < minCant - 0.0001) { removeItem(item.id); return; }
            updateCantidad(item.id, nueva);
          };
          const handleMas = () => {
            updateCantidad(item.id, Math.round((item.cantidad + paso) * 1000) / 1000);
          };

          return (
          <View style={styles.itemContainer}>
            <View style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemNombre}>{item.nombre}</Text>
                {esPeso ? (
                  <Text style={styles.itemPrecio}>
                    {formatPeso(item.cantidad, item.unidadPeso)} × ${fp(item.precio)}/{item.unidadPeso} = ${fp(item.precio * item.cantidad)}
                  </Text>
                ) : (
                  <Text style={styles.itemPrecio}>${fp(item.precio * item.cantidad)}</Text>
                )}
                {/* Variantes */}
                {(item.variantes?.length || 0) > 0 && (
                  <View style={styles.variantesRow}>
                    {item.variantes.map((v, i) => (
                      <Text key={i} style={styles.varianteTxt}>• {v?.nombre || 'Variante'} x{Number(v?.cantidad) || 0}</Text>
                    ))}
                  </View>
                )}
                {/* Nota */}
                {item.observaciones ? (
                  <TouchableOpacity onPress={() => setNotaAbierta(notaAbierta === item.id ? null : item.id)} style={styles.notaPreviewRow}>
                    <FontAwesomeIcon icon={faNoteSticky} size={12} color="#6366F1" />
                    <Text style={[styles.notaPreview, { marginLeft: 4 }]}>{item.observaciones}</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={() => setNotaAbierta(notaAbierta === item.id ? null : item.id)}>
                    <Text style={styles.notaAgregar}>+ Agregar nota</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.cantidadCol}>
                <View style={styles.cantidadRow}>
                  <TouchableOpacity style={styles.cantBtn} onPress={handleMenos}>
                    {item.cantidad <= minCant + 0.0001
                      ? <FontAwesomeIcon icon={faTrashCan} size={14} color={COLORS.error} />
                      : <Text style={styles.cantBtnText}>−</Text>
                    }
                  </TouchableOpacity>
                  <Text style={[styles.cantidad, esPeso && styles.cantidadPeso]}>
                    {esPeso
                      ? formatPeso(item.cantidad, item.unidadPeso)
                      : (item.cantidad % 1 !== 0 ? `${Math.floor(item.cantidad) || ''}½` : item.cantidad)
                    }
                  </Text>
                  <TouchableOpacity style={styles.cantBtn} onPress={handleMas}>
                    <Text style={styles.cantBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
            {/* Input de nota expandible */}
            {notaAbierta === item.id && (
              <View style={styles.notaInputContainer}>
                <TextInput
                  style={styles.notaInput}
                  placeholder="Ej: sin cebolla, Coca Zero, bien cocido..."
                  placeholderTextColor={COLORS.gray}
                  value={item.observaciones || ''}
                  onChangeText={(txt) => updateObservaciones(item.id, txt)}
                  maxLength={100}
                  autoFocus
                />
              </View>
            )}
          </View>
          );
        }}
        contentContainerStyle={{ paddingBottom: 160 + Math.max(0, bottomInset) }}
      />

      <View style={[styles.footer, { padding: 20, paddingBottom: getBottomContentPadding(bottomInset, 20) }]}>
        <View style={styles.subtotalRow}>
          <Text style={styles.subtotalLabel}>Subtotal</Text>
          <Text style={styles.subtotalVal}>${fp(subtotal)}</Text>
        </View>
        <View style={styles.subtotalRow}>
          <Text style={styles.subtotalLabel}>Envío</Text>
          <Text style={[styles.subtotalVal, envio === 0 && { color: COLORS.success, fontWeight: '700' }]}>
            {envio === 0 ? 'Gratis' : `$${fp(envio)}`}
          </Text>
        </View>
        {comision > 0 && (
          <View style={styles.subtotalRow}>
            <Text style={styles.subtotalLabel}>Servicio Pintó ({comisionPct}%)</Text>
            <Text style={styles.subtotalVal}>${fp(comision)}</Text>
          </View>
        )}
        <View style={[styles.subtotalRow, { marginTop: 8 }]}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalVal}>${fp(total)}</Text>
        </View>
        <TouchableOpacity
          style={styles.checkoutBtn}
          onPress={() => navigation.navigate('Checkout')}
        >
          <Text style={styles.checkoutBtnText}>Confirmar pedido</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  header:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:     { padding: 4, marginRight: 12 },
  backIcon:    { fontSize: 22, color: COLORS.textPrimary },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  clearText:   { fontSize: 14, color: COLORS.error, fontWeight: '600' },
  comercioTag: { backgroundColor: '#fce4e4', paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center' },
  comercioTagText: { fontSize: 14, fontWeight: '600', color: COLORS.primary },
  itemContainer:{ backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  itemRow:     { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 14, paddingHorizontal: 16 },
  itemInfo:    { flex: 1 },
  itemNombre:  { fontSize: 15, fontWeight: '600', color: COLORS.textPrimary },
  itemPrecio:  { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  variantesRow:   { marginTop: 4 },
  varianteTxt:    { fontSize: 12, color: COLORS.textSecondary },
  notaPreviewRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  notaPreview:    { fontSize: 12, color: '#6366F1', fontStyle: 'italic' },
  notaAgregar:    { fontSize: 12, color: COLORS.primary, marginTop: 6, fontWeight: '600' },
  notaInputContainer: { paddingHorizontal: 16, paddingBottom: 12 },
  notaInput:      { backgroundColor: COLORS.background, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.grayMid },
  cantidadCol:  { alignItems: 'flex-end' },
  cantidadRow:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cantBtn:      { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.grayLight, justifyContent: 'center', alignItems: 'center' },
  cantBtnText:  { fontSize: 16, color: COLORS.textPrimary },
  cantidad:     { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, minWidth: 20, textAlign: 'center' },
  cantidadPeso: { fontSize: 13, minWidth: 52 },
  footer:      { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: COLORS.white, elevation: 8, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  subtotalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  subtotalLabel: { fontSize: 14, color: COLORS.textSecondary },
  subtotalVal:   { fontSize: 14, color: COLORS.textPrimary },
  totalLabel:    { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  totalVal:      { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  checkoutBtn:   { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 14 },
  checkoutBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  empty:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyTitle:    { fontSize: 20, fontWeight: '700', color: COLORS.textPrimary, marginTop: 16 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, marginTop: 6 },
  exploreBtn:    { marginTop: 24, backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 28, paddingVertical: 14 },
  exploreBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
});

export default CarritoScreen;
