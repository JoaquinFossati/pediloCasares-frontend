import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faPlus, faMinus, faTrashCan, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI, comerciosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const EditarPedidoScreen = ({ route, navigation }) => {
  const { pedidoId } = route.params;

  const [pedido, setPedido]       = useState(null);
  const [catalogo, setCatalogo]   = useState([]);   // [{ categoria, productos[] }]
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
            precio:        parseFloat(d.precioUnitario) || 0,
            cantidad:      Number(d.cantidad) || 1,
            tieneVariantes: false,   // los items ya en el pedido conservan su detalle
            variantes:     d.variantes || null,
            observaciones: d.observaciones || '',
          }))
        );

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

  /* ── Editar items existentes ─────────────────────────── */
  const quitarItem = (idx) => {
    const item = items[idx];
    Alert.alert(
      'Eliminar producto',
      `¿Querés quitar "${item.nombre}" del pedido?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Quitar', style: 'destructive', onPress: () => setItems(prev => prev.filter((_, i) => i !== idx)) },
      ]
    );
  };

  const cambiarCantidad = (idx, delta) => {
    const actual = items[idx];
    if (!actual) return;
    const nuevaCantidad = actual.cantidad + delta;
    if (nuevaCantidad <= 0) {
      quitarItem(idx);
      return;
    }
    setItems(prev => {
      const next = [...prev];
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

  /* ── Agregar producto del catálogo ───────────────────── */
  const productoEditable = (prod) => !(prod.tieneVariantes || prod.precioVariable || prod.vendePorPeso);

  const agregarProducto = (producto) => {
    if (!productoEditable(producto)) {
      Alert.alert(
        'Producto con variantes o por peso',
        'Este producto se elige con variantes/peso desde el menú. Por ahora solo podés editar productos simples en el pedido.'
      );
      return;
    }
    setItems(prev => {
      const idx = prev.findIndex(i => i.productoId === producto.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], cantidad: next[idx].cantidad + 1 };
        return next;
      }
      return [...prev, {
        productoId:    producto.id,
        nombre:        producto.nombre,
        precio:        parseFloat(producto.precio) || 0,
        cantidad:      1,
        tieneVariantes: false,
        variantes:     null,
        observaciones: '',
      }];
    });
  };

  /* ── Totales ──────────────────────────────────────────── */
  const subtotal    = Math.round(items.reduce((s, i) => s + (Number(i.precio) || 0) * (Number(i.cantidad) || 0), 0) * 100) / 100;
  const costoEnvio  = parseFloat(pedido?.costoEnvio || 0);
  const descuento   = parseFloat(pedido?.descuento || 0);
  const comisionPct = parseFloat(comisionPorcentaje) || 0;
  const comision    = Math.round((subtotal * comisionPct / 100) * 100) / 100;
  const total       = Math.round((subtotal + costoEnvio + comision - descuento) * 100) / 100;

  const esTransferencia = pedido?.metodoPago === 'transferencia';
  const montoPagado    = parseFloat(pedido?.montoPagado) || 0;
  const montoInformado = parseFloat(pedido?.montoInformado) || 0;
  const reconocido     = Math.max(montoPagado, pedido?.pagoEstado === 'informado' ? montoInformado : 0);
  const faltaPagar     = esTransferencia && reconocido > 0 ? Math.max(0, Math.round((total - reconocido) * 100) / 100) : 0;
  const devolucion     = esTransferencia && reconocido > 0 ? Math.max(0, Math.round((reconocido - total) * 100) / 100) : 0;
  const totalOriginal  = parseFloat(pedido?.total) || 0;
  const cambioMonto    = Math.abs(total - totalOriginal) > 0.01;

  /* ── Guardar ─────────────────────────────────────────── */
  const handleGuardar = async () => {
    if (!items.length) {
      Alert.alert('Sin productos', 'Agregá al menos un producto antes de guardar.');
      return;
    }
    setGuardando(true);
    try {
      const payload = items.map(i => ({
        productoId:  i.productoId,
        cantidad:    i.cantidad,
        ...(i.variantes?.length ? { variantes: i.variantes } : {}),
        ...(i.observaciones?.trim() ? { observaciones: i.observaciones.trim() } : {}),
      }));
      const { data } = await pedidosAPI.editarItems(pedidoId, payload);

      const totalNuevo = parseFloat(data.total) || 0;
      const pagado     = parseFloat(data.montoPagado) || 0;
      const informado  = parseFloat(data.montoInformado) || 0;
      const cubierto   = Math.max(pagado, informado);
      const pagoEstado = data.pagoEstado;
      const reembolso  = parseFloat(data.reembolsoPendiente) || 0;
      const falta      = (data.metodoPago === 'transferencia' && pagoEstado === 'pendiente')
        ? Math.max(0, Math.round((totalNuevo - cubierto) * 100) / 100)
        : 0;

      if (falta > 0.009) {
        Alert.alert(
          'Pedido actualizado',
          `Agregaste productos. Tenés que pagar $${fp(falta)} para confirmar el pedido.`,
          [{
            text: 'Ir a pagar',
            onPress: () => navigation.replace('PedidoConfirmado', {
              pedidoId,
              numeroPedido: data.numeroPedido,
              metodoPago: data.metodoPago,
              billetera: data.billetera,
              pagoEstado: data.pagoEstado,
              total: data.total,
              montoPagado: data.montoPagado,
              montoInformado: data.montoInformado,
              comprobanteUrl: data.comprobanteUrl,
            }),
          }],
          { cancelable: false }
        );
      } else if (reembolso > 0.009) {
        Alert.alert(
          'Pedido actualizado',
          `Se avisó al comercio y al admin que hay que devolverte $${fp(reembolso)} por los productos que quitaste.`,
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      } else {
        Alert.alert('Pedido actualizado', 'Tus cambios fueron guardados correctamente.', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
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

  const textoBoton = () => {
    if (guardando) return 'Guardando...';
    if (faltaPagar > 0.009) return `Guardar y pagar $${fp(faltaPagar)}`;
    return `Guardar cambios — $${fp(total)}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Editar pedido #{pedido?.numeroPedido}</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {pedido?.estado === 'preparando' && (
            <View style={styles.warningBanner}>
              <Text style={styles.warningTxt}>
                ⚠️ El comercio ya está preparando tu pedido. Los cambios pueden demorar en aplicarse.
              </Text>
            </View>
          )}

          {esTransferencia && reconocido > 0 && (faltaPagar > 0.009 || devolucion > 0.009) && (
            <View style={[styles.avisoPago, devolucion > 0.009 && { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
              <Text style={[styles.avisoPagoTxt, devolucion > 0.009 && { color: '#1E40AF' }]}>
                {faltaPagar > 0.009
                  ? `💳 Al agregar productos falta pagar $${fp(faltaPagar)}. Al guardar te llevamos a la pantalla de pago.`
                  : `💸 Al quitar productos te corresponde una devolución de $${fp(devolucion)}. Se avisará al comercio y al admin.`}
              </Text>
            </View>
          )}

          {/* Productos en el pedido */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Tu pedido</Text>
            {items.length === 0 && (
              <Text style={styles.emptyItemsTxt}>No hay productos. Agregá desde el catálogo de abajo.</Text>
            )}
            {items.map((item, idx) => (
              <View key={`${item.productoId}-${idx}`} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <Text style={styles.itemNombre} numberOfLines={2}>{item.nombre}</Text>
                  <Text style={styles.itemPrecio}>${fp(item.precio)} c/u</Text>
                </View>
                {item.variantes?.length > 0 && (
                  <Text style={styles.itemVariantes}>
                    {item.variantes.map(v => `${v.nombre || v.variante || 'Variante'} x${v.cantidad || ''}`).join(' · ')}
                  </Text>
                )}
                <View style={styles.itemControls}>
                  <TouchableOpacity
                    style={styles.ctrlBtn}
                    onPress={() => cambiarCantidad(idx, -1)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <FontAwesomeIcon
                      icon={item.cantidad === 1 ? faTrashCan : faMinus}
                      size={14}
                      color={item.cantidad === 1 ? COLORS.error : COLORS.primary}
                    />
                  </TouchableOpacity>
                  <Text style={styles.ctrlCant}>{item.cantidad}</Text>
                  <TouchableOpacity
                    style={styles.ctrlBtn}
                    onPress={() => cambiarCantidad(idx, 1)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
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

          {/* Catálogo del comercio */}
          {catalogo.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Agregar más productos</Text>
              {catalogo.map(cat => (
                <View key={cat.id} style={styles.catBlock}>
                  <Text style={styles.catNombre}>{cat.nombre}</Text>
                  {cat.productos.map(prod => {
                    const enPedido = items.find(i => i.productoId === prod.id);
                    const editable = productoEditable(prod);
                    return (
                      <View key={prod.id} style={styles.catItem}>
                        <View style={styles.catItemInfo}>
                          <Text style={styles.catItemNombre} numberOfLines={2}>{prod.nombre}</Text>
                          {prod.descripcion ? (
                            <Text style={styles.catItemDesc} numberOfLines={1}>{prod.descripcion}</Text>
                          ) : null}
                          <Text style={styles.catItemPrecio}>
                            {prod.vendePorPeso
                              ? `$${fp(prod.precio)}/${prod.unidadPeso || 'kg'}`
                              : prod.precioVariable
                                ? 'Precio según variante'
                                : `$${fp(prod.precio)}`}
                          </Text>
                          {!editable && !enPedido ? (
                            <Text style={styles.catNoEditable}>Con variantes/peso: pedilo desde el menú</Text>
                          ) : null}
                        </View>
                        <TouchableOpacity
                          style={[
                            styles.catAddBtn,
                            enPedido && styles.catAddBtnActivo,
                            !editable && styles.catAddBtnDisabled,
                          ]}
                          onPress={() => agregarProducto(prod)}
                          disabled={!editable}
                        >
                          <FontAwesomeIcon icon={faPlus} size={14} color={COLORS.white} />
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

          {/* Resumen */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Resumen</Text>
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
            {comision > 0 && (
              <View style={styles.resumenRow}>
                <Text style={styles.resumenLabel}>Servicio Pintó ({comisionPct}%)</Text>
                <Text style={styles.resumenVal}>${fp(comision)}</Text>
              </View>
            )}
            {descuento > 0 && (
              <View style={styles.resumenRow}>
                <Text style={[styles.resumenLabel, { color: COLORS.success }]}>Descuento</Text>
                <Text style={[styles.resumenVal, { color: COLORS.success }]}>−${fp(descuento)}</Text>
              </View>
            )}
            <View style={[styles.resumenRow, styles.resumenTotal]}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalVal}>${fp(total)}</Text>
            </View>

            {esTransferencia && reconocido > 0 && (
              <>
                <View style={styles.resumenRow}>
                  <Text style={styles.resumenLabel}>Ya pagado / informado</Text>
                  <Text style={styles.resumenVal}>${fp(reconocido)}</Text>
                </View>
                {faltaPagar > 0.009 && (
                  <View style={styles.diffRow}>
                    <Text style={styles.diffLabel}>Falta pagar</Text>
                    <Text style={styles.diffVal}>${fp(faltaPagar)}</Text>
                  </View>
                )}
                {devolucion > 0.009 && (
                  <View style={styles.refundRow}>
                    <Text style={styles.refundLabel}>Devolución a tu favor</Text>
                    <Text style={styles.refundVal}>${fp(devolucion)}</Text>
                  </View>
                )}
              </>
            )}
            {esTransferencia && reconocido === 0 && total > 0 && (
              <Text style={styles.pendingNote}>
                El pedido todavía no tiene pago confirmado. Podés pagar desde Seguimiento del pedido.
              </Text>
            )}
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
              : <Text style={styles.guardarBtnTxt} numberOfLines={1}>{textoBoton()}</Text>
            }
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:        { padding: 4, marginRight: 10 },
  headerTitle:    { flex: 1, fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  scroll:         { padding: 16, paddingBottom: 28 },
  warningBanner:  { backgroundColor: '#FEF3C7', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#FDE68A' },
  warningTxt:     { fontSize: 13, color: '#92400E', lineHeight: 18, fontWeight: '600' },
  avisoPago:      { backgroundColor: '#FFF7E6', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#FBBF24' },
  avisoPagoTxt:   { fontSize: 13, color: '#92400E', lineHeight: 19, fontWeight: '600' },

  section:        { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 12, elevation: 2 },
  sectionTitle:   { fontSize: 14, fontWeight: '800', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 12, letterSpacing: 0.4 },
  emptyItemsTxt:  { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', paddingVertical: 8 },

  itemCard:       { borderWidth: 1, borderColor: COLORS.grayLight, borderRadius: 12, padding: 12, marginBottom: 10, backgroundColor: COLORS.background },
  itemTop:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8, gap: 8 },
  itemNombre:     { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  itemPrecio:     { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  itemVariantes:  { fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic', marginBottom: 6 },
  itemControls:   { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  ctrlBtn:        { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, alignItems: 'center', justifyContent: 'center' },
  ctrlCant:       { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, minWidth: 26, textAlign: 'center' },
  itemSubtotal:   { marginLeft: 'auto', fontSize: 15, fontWeight: '800', color: COLORS.primary },
  obsInput:       { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, color: COLORS.textPrimary, backgroundColor: COLORS.white },

  catBlock:       { marginBottom: 6 },
  catNombre:      { fontSize: 13, fontWeight: '800', color: COLORS.textSecondary, textTransform: 'uppercase', marginTop: 6, marginBottom: 4 },
  catItem:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, gap: 10 },
  catItemInfo:    { flex: 1 },
  catItemNombre:  { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  catItemDesc:    { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  catItemPrecio:  { fontSize: 14, fontWeight: '800', color: COLORS.primary, marginTop: 3 },
  catNoEditable:  { fontSize: 11, color: COLORS.warning, marginTop: 3, fontWeight: '600' },
  catAddBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.primary, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 9, minWidth: 46 },
  catAddBtnActivo:{ backgroundColor: COLORS.success },
  catAddBtnDisabled: { backgroundColor: COLORS.grayMid },
  catAddBtnTxt:   { color: COLORS.white, fontWeight: '800', fontSize: 13 },

  resumenRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  resumenLabel:   { fontSize: 14, color: COLORS.textSecondary },
  resumenVal:     { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  resumenTotal:   { borderTopWidth: 1, borderTopColor: COLORS.grayLight, paddingTop: 10, marginTop: 4, marginBottom: 10 },
  totalLabel:     { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  totalVal:       { fontSize: 19, fontWeight: '900', color: COLORS.primary },
  diffRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF7E6', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, marginTop: 4 },
  diffLabel:      { fontSize: 14, fontWeight: '800', color: '#92400E' },
  diffVal:        { fontSize: 16, fontWeight: '900', color: '#B45309' },
  refundRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#EFF6FF', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, marginTop: 6 },
  refundLabel:    { fontSize: 14, fontWeight: '800', color: '#1E40AF' },
  refundVal:      { fontSize: 16, fontWeight: '900', color: '#1D4ED8' },
  pendingNote:    { fontSize: 12, color: COLORS.textSecondary, lineHeight: 17, marginTop: 4 },

  footer:         { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  guardarBtn:     { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 12, alignItems: 'center' },
  guardarBtnTxt:  { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  btnDisabled:    { opacity: 0.5 },
});

export default EditarPedidoScreen;
