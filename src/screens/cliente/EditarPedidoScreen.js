import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator, TextInput,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faPlus, faMinus, faTrashCan, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI, comerciosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const EditarPedidoScreen = ({ route, navigation }) => {
  const { pedidoId } = route.params;

  const [pedido, setPedido]       = useState(null);
  const [catalogo, setCatalogo]   = useState([]);   // [{categoria, productos[]}]
  const [loading, setLoading]     = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [items, setItems]         = useState([]);
  const [comisionPorcentaje, setComisionPorcentaje] = useState(0);

  useEffect(() => {
    const fetchTodo = async () => {
      try {
        const { data } = await pedidosAPI.detalle(pedidoId);
        setPedido(data);
        setItems(
          (data.detalles || []).map(d => ({
            productoId:    d.productoId,
            nombre:        d.nombreProducto,
            precio:        parseFloat(d.precioUnitario),
            cantidad:      d.cantidad,
            tieneVariantes: false,   // items ya en el pedido no necesitan re-selección
            observaciones: d.observaciones || '',
          }))
        );

        // Cargar catálogo del comercio
        const comercioId = data.comercioId || data.comercio?.id || data.Comercio?.id;
        if (comercioId) {
          const { data: comercio } = await comerciosAPI.detalle(comercioId);
          setComisionPorcentaje(parseFloat(comercio.comisionPorcentajeEfectivo ?? comercio.comisionPorcentaje) || 0);
          const cats = (comercio.categorias || [])
            .map(cat => ({
              ...cat,
              productos: (cat.productos || []).filter(p => p.disponible),
            }))
            .filter(cat => cat.productos.length > 0);
          setCatalogo(cats);
        }
      } catch {
        Alert.alert('Error', 'No se pudo cargar el pedido');
        navigation.goBack();
      } finally {
        setLoading(false);
      }
    };
    fetchTodo();
  }, [pedidoId]);

  /* â”€â”€ Editar items existentes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const cambiarCantidad = (idx, delta) => {
    setItems(prev => {
      const next = [...prev];
      const nuevaCantidad = next[idx].cantidad + delta;
      if (nuevaCantidad <= 0) {
        Alert.alert(
          'Eliminar producto',
          `¿Querés quitar "${next[idx].nombre}" del pedido?`,
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Quitar', style: 'destructive', onPress: () => setItems(p => p.filter((_, i) => i !== idx)) },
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

  /* â”€â”€ Agregar producto del catálogo â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const agregarProducto = (producto) => {
    setItems(prev => {
      const idx = prev.findIndex(i => i.productoId === producto.id);
      if (idx !== -1) {
        // Ya está en el pedido â†’ incrementar cantidad
        const next = [...prev];
        next[idx] = { ...next[idx], cantidad: next[idx].cantidad + 1 };
        return next;
      }
      // Producto nuevo â†’ agregar al final
      return [...prev, {
        productoId:    producto.id,
        nombre:        producto.nombre,
        precio:        parseFloat(producto.precio),
        cantidad:      1,
        tieneVariantes: producto.tieneVariantes || false,
        observaciones: '',
      }];
    });
  };

  /* â”€â”€ Totales â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const subtotal  = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const costoEnvio = parseFloat(pedido?.costoEnvio || 0);
  const descuento  = parseFloat(pedido?.descuento || 0);
  const comisionPct = parseFloat(comisionPorcentaje) || 0;
  const comision   = Math.round((subtotal * comisionPct / 100) * 100) / 100;
  const total      = subtotal + costoEnvio + comision - descuento;

  /* â”€â”€ Guardar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const handleGuardar = async () => {
    if (!items.length) {
      Alert.alert('Sin productos', 'Agregá al menos un producto antes de guardar.');
      return;
    }
    setGuardando(true);
    try {
      await pedidosAPI.editarItems(pedidoId, items.map(i => ({
        productoId:  i.productoId,
        cantidad:    i.cantidad,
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
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Editar pedido #{pedido?.numeroPedido}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Aviso si ya está preparando */}
        {pedido?.estado === 'preparando' && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningTxt}>
              El comercio ya está preparando tu pedido. Los cambios pueden demorar en aplicarse.
            </Text>
          </View>
        )}

        {/* â”€â”€ Productos en el pedido â”€â”€ */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tu pedido</Text>
          {items.length === 0 && (
            <Text style={styles.emptyItemsTxt}>No hay productos. Agregá desde el catálogo de abajo.</Text>
          )}
          {items.map((item, idx) => (
            <View key={`${item.productoId}-${idx}`} style={styles.itemCard}>
              <View style={styles.itemTop}>
                <Text style={styles.itemNombre}>{item.nombre}</Text>
                <Text style={styles.itemPrecio}>${fp(item.precio)}</Text>
              </View>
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

        {/* â”€â”€ Catálogo del comercio â”€â”€ */}
        {catalogo.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Agregar mÃ¡s productos</Text>
            {catalogo.map(cat => (
              <View key={cat.id}>
                <Text style={styles.catNombre}>{cat.nombre}</Text>
                {cat.productos.map(prod => {
                  const enPedido = items.find(i => i.productoId === prod.id);
                  return (
                    <View key={prod.id} style={styles.catItem}>
                      <View style={styles.catItemInfo}>
                        <Text style={styles.catItemNombre}>{prod.nombre}</Text>
                        {prod.descripcion ? (
                          <Text style={styles.catItemDesc} numberOfLines={1}>{prod.descripcion}</Text>
                        ) : null}
                        <Text style={styles.catItemPrecio}>${fp(prod.precio)}</Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.catAddBtn, enPedido && styles.catAddBtnActivo]}
                        onPress={() => agregarProducto(prod)}
                      >
                        <FontAwesomeIcon icon={faPlus} size={16} color={COLORS.white} />
                        {enPedido ? (
                          <Text style={styles.catAddBtnTxt}>{enPedido.cantidad}</Text>
                        ) : null}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        {/* â”€â”€ Resumen â”€â”€ */}
        <View style={styles.section}>
          <View style={styles.resumenRow}>
            <Text style={styles.resumenLabel}>Subtotal</Text>
            <Text style={styles.resumenVal}>${fp(subtotal)}</Text>
          </View>
          {costoEnvio > 0 && (
            <View style={styles.resumenRow}>
              <Text style={styles.resumenLabel}>EnvÃ­o</Text>
              <Text style={styles.resumenVal}>${fp(costoEnvio)}</Text>
            </View>
          )}
          {comision > 0 && (
            <View style={styles.resumenRow}>
              <Text style={styles.resumenLabel}>Servicio PintÃ³ ({comisionPct}%)</Text>
              <Text style={styles.resumenVal}>${fp(comision)}</Text>
            </View>
          )}
          {descuento > 0 && (
            <View style={styles.resumenRow}>
              <Text style={[styles.resumenLabel, { color: COLORS.success }]}>Descuento</Text>
              <Text style={[styles.resumenVal, { color: COLORS.success }]}>âˆ’${fp(descuento)}</Text>
            </View>
          )}
          <View style={[styles.resumenRow, styles.resumenTotal]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalVal}>${fp(total)}</Text>
          </View>
        </View>

      </ScrollView>

      {/* BotÃ³n guardar */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.guardarBtn, (guardando || !items.length) && styles.btnDisabled]}
          onPress={handleGuardar}
          disabled={guardando || !items.length}
        >
          {guardando
            ? <ActivityIndicator color={COLORS.white} />
            : <Text style={styles.guardarBtnTxt}>Guardar cambios â€” ${fp(total)}</Text>
          }
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:        { padding: 4, marginRight: 12 },
  backIcon:       { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:    { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary, flexShrink: 1 },
  scroll:         { padding: 16, paddingBottom: 24 },
  warningBanner:  { backgroundColor: '#FEF3C7', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#FDE68A' },
  warningTxt:     { fontSize: 13, color: '#92400E', lineHeight: 18 },
  section:        { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 12, elevation: 2 },
  sectionTitle:   { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 12 },
  emptyItemsTxt:  { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', paddingVertical: 8 },
  // Items del pedido
  itemCard:       { borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, paddingBottom: 12, marginBottom: 12 },
  itemTop:        { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  itemNombre:     { fontSize: 15, fontWeight: '600', color: COLORS.textPrimary, flexShrink: 1, marginRight: 8 },
  itemPrecio:     { fontSize: 14, color: COLORS.textSecondary },
  itemControls:   { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  ctrlBtn:        { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.grayLight, alignItems: 'center', justifyContent: 'center' },
  ctrlCant:       { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, minWidth: 24, textAlign: 'center' },
  itemSubtotal:   { marginLeft: 'auto', fontSize: 15, fontWeight: '700', color: COLORS.primary },
  obsInput:       { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: COLORS.textPrimary },
  // Catálogo
  catNombre:      { fontSize: 13, fontWeight: '800', color: COLORS.textSecondary, textTransform: 'uppercase', marginTop: 8, marginBottom: 6 },
  catItem:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  catItemInfo:    { flex: 1, marginRight: 12 },
  catItemNombre:  { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  catItemDesc:    { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  catItemPrecio:  { fontSize: 14, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  catAddBtn:      { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.primary, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  catAddBtnActivo:{ backgroundColor: COLORS.success },
  catAddBtnTxt:   { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  // Resumen
  resumenRow:     { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  resumenLabel:   { fontSize: 14, color: COLORS.textSecondary },
  resumenVal:     { fontSize: 14, color: COLORS.textPrimary },
  resumenTotal:   { borderTopWidth: 1, borderTopColor: COLORS.grayLight, paddingTop: 10, marginTop: 4 },
  totalLabel:     { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  totalVal:       { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  footer:         { padding: 16, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  guardarBtn:     { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  guardarBtnTxt:  { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  btnDisabled:    { opacity: 0.5 },
});

export default EditarPedidoScreen;
