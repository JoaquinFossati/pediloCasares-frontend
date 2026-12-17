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
import { PesoModal, VarianteModal } from '../../components/pedidos/ProductoModals';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const formatPeso = (valor, unidad) => {
  const num = parseFloat(valor);
  if (isNaN(num)) return `0 ${unidad || ''}`;
  if ((unidad === 'kg' || unidad === 'L') && num > 0 && num < 1) {
    return `${Math.round(num * 1000)} ${unidad === 'kg' ? 'g' : 'ml'}`;
  }
  const str = num % 1 === 0 ? String(num) : parseFloat(num.toFixed(3)).toString();
  return `${str} ${unidad || ''}`;
};

const fmtCant = (n) => {
  const num = Number(n) || 0;
  if (num === 0.5) return '½';
  const whole = Math.floor(num);
  const dec = Math.round((num - whole) * 100) / 100;
  if (dec === 0.5) return `${whole}½`;
  return String(num);
};

const EditarPedidoScreen = ({ route, navigation }) => {
  const { pedidoId } = route.params;

  const [pedido, setPedido]       = useState(null);
  const [catalogo, setCatalogo]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [items, setItems]         = useState([]);
  const [comisionPorcentaje, setComisionPorcentaje] = useState(0);
  const [motivoDevolucion, setMotivoDevolucion] = useState('');

  const [pesoModal, setPesoModal] = useState({ visible: false, producto: null, initialPeso: null, editIdx: null });
  const [varModal, setVarModal]   = useState({ visible: false, producto: null, initialVariantes: null, initialNumProductos: 1, editIdx: null });

  useEffect(() => {
    const fetchTodo = async () => {
      try {
        const { data } = await pedidosAPI.detalle(pedidoId);
        setPedido(data);

        const comercioId = data.comercioId || data.comercio?.id || data.Comercio?.id;
        let cats = [];
        if (comercioId) {
          const { data: comercio } = await comerciosAPI.detalle(comercioId);
          setComisionPorcentaje(parseFloat(comercio.comisionPorcentajeEfectivo ?? comercio.comisionPorcentaje) || 0);
          cats = (comercio.categorias || [])
            .map(cat => ({
              ...cat,
              productos: (cat.productos || []).filter(p => p.disponible),
            }))
            .filter(cat => cat.productos.length > 0);
          setCatalogo(cats);
        }

        const prodMap = {};
        cats.forEach(cat => cat.productos.forEach(p => { prodMap[p.id] = p; }));

        setItems((data.detalles || []).map(d => {
          const prod = prodMap[d.productoId] || {};
          const precioVariable = prod.precioVariable === true;
          const variantes = (d.variantes || []).map(v => {
            const pv = (prod.variantes || []).find(x => x.id === (v.varianteId || v.id));
            return {
              ...v,
              precio: pv ? (parseFloat(pv.precio) || 0) : (parseFloat(v.precio) || 0),
            };
          });
          return {
            productoId:      d.productoId,
            nombre:          d.nombreProducto,
            precioBase:      parseFloat(prod.precio ?? d.precioUnitario) || 0,
            precioUnitario:  parseFloat(d.precioUnitario) || 0,
            cantidad:        Number(d.cantidad) || 1,
            permiteMedia:    prod.permiteMedia === true,
            tieneVariantes:  prod.tieneVariantes === true || precioVariable,
            precioVariable,
            vendePorPeso:    prod.vendePorPeso === true,
            unidadPeso:      prod.unidadPeso || null,
            pasoPeso:        parseFloat(prod.pasoPeso) || 0.25,
            pesoMinimo:      prod.pesoMinimo ? parseFloat(prod.pesoMinimo) : null,
            variantes,
            observaciones:   d.observaciones || '',
          };
        }));
      } catch {
        Alert.alert('Error', 'No se pudo cargar el pedido');
        navigation.goBack();
      } finally {
        setLoading(false);
      }
    };
    fetchTodo();
  }, [pedidoId]);

  const buscarProducto = (productoId) => {
    for (const cat of catalogo) {
      const prod = (cat.productos || []).find(p => p.id === productoId);
      if (prod) return prod;
    }
    return null;
  };

  const subtotalItem = (item) => {
    if (item.precioVariable) {
      const suma = (item.variantes || []).reduce(
        (s, v) => s + (parseFloat(v.precio) || 0) * (Number(v.cantidad) || 0),
        0,
      );
      return round2(suma > 0 ? suma : (item.precioUnitario || 0));
    }
    return round2((Number(item.precioBase) || 0) * (Number(item.cantidad) || 0));
  };

  /* ── Editar items ────────────────────────────────────── */
  const quitarItem = (idx) => {
    const item = items[idx];
    if (!item) return;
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
    const permiteMedia = actual.permiteMedia === true;
    const min = permiteMedia ? 0.5 : 1;
    const step = permiteMedia ? 0.5 : 1;
    const nueva = Math.round(((Number(actual.cantidad) || 0) + delta * step) * 1000) / 1000;
    if (nueva < min - 0.0001) {
      quitarItem(idx);
      return;
    }
    setItems(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], cantidad: nueva };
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

  /* ── Agregar del catálogo ─────────────────────────────── */
  const agregarSimple = (prod, qty) => {
    setItems(prev => {
      const idx = prev.findIndex(i =>
        i.productoId === prod.id && !i.tieneVariantes && !i.precioVariable && !i.vendePorPeso
      );
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          cantidad: Math.round(((Number(next[idx].cantidad) || 0) + qty) * 1000) / 1000,
        };
        return next;
      }
      return [...prev, {
        productoId:     prod.id,
        nombre:         prod.nombre,
        precioBase:     parseFloat(prod.precio) || 0,
        precioUnitario: parseFloat(prod.precio) || 0,
        cantidad:       qty,
        permiteMedia:   prod.permiteMedia === true,
        tieneVariantes: false,
        precioVariable: false,
        vendePorPeso:   false,
        unidadPeso:     null,
        pasoPeso:       null,
        pesoMinimo:     null,
        variantes:      null,
        observaciones:  '',
      }];
    });
  };

  const abrirPeso = (prod, editIdx = null) => {
    const item = editIdx !== null ? items[editIdx] : null;
    setPesoModal({
      visible: true,
      producto: prod,
      initialPeso: item ? item.cantidad : null,
      editIdx,
    });
  };

  const abrirVariantes = (prod, editIdx = null) => {
    const item = editIdx !== null ? items[editIdx] : null;
    setVarModal({
      visible: true,
      producto: prod,
      initialVariantes: item ? item.variantes : null,
      initialNumProductos: item ? item.cantidad : 1,
      editIdx,
    });
  };

  const onPressCatalogo = (prod) => {
    if (prod.vendePorPeso) {
      abrirPeso(prod, null);
      return;
    }
    if (prod.tieneVariantes || prod.precioVariable) {
      abrirVariantes(prod, null);
      return;
    }
    agregarSimple(prod, 1);
  };

  const handleConfirmPeso = (peso) => {
    const { producto, editIdx } = pesoModal;
    if (!producto) return;
    setItems(prev => {
      if (editIdx !== null) {
        const next = [...prev];
        next[editIdx] = { ...next[editIdx], cantidad: peso };
        return next;
      }
      const idx = prev.findIndex(i => i.productoId === producto.id && i.vendePorPeso);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          cantidad: Math.round(((Number(next[idx].cantidad) || 0) + peso) * 1000) / 1000,
        };
        return next;
      }
      return [...prev, {
        productoId:     producto.id,
        nombre:         producto.nombre,
        precioBase:     parseFloat(producto.precio) || 0,
        precioUnitario: parseFloat(producto.precio) || 0,
        cantidad:       peso,
        permiteMedia:   false,
        tieneVariantes: false,
        precioVariable: false,
        vendePorPeso:   true,
        unidadPeso:     producto.unidadPeso || 'kg',
        pasoPeso:       parseFloat(producto.pasoPeso) || 0.25,
        pesoMinimo:     producto.pesoMinimo ? parseFloat(producto.pesoMinimo) : null,
        variantes:      null,
        observaciones:  '',
      }];
    });
    setPesoModal({ visible: false, producto: null, initialPeso: null, editIdx: null });
  };

  const handleConfirmVariantes = ({ variantes, numProductos, precioCalculado }) => {
    const { producto, editIdx } = varModal;
    if (!producto) return;
    const precioVariable = producto.precioVariable === true;
    const baseItem = {
      productoId:     producto.id,
      nombre:         producto.nombre,
      precioBase:     parseFloat(producto.precio) || 0,
      precioUnitario: precioVariable ? (precioCalculado || 0) : (parseFloat(producto.precio) || 0),
      cantidad:       numProductos,
      permiteMedia:   producto.permiteMedia === true,
      tieneVariantes: true,
      precioVariable,
      vendePorPeso:   false,
      unidadPeso:     null,
      pasoPeso:       null,
      pesoMinimo:     null,
      variantes,
      observaciones:  '',
    };
    setItems(prev => {
      if (editIdx !== null) {
        const next = [...prev];
        next[editIdx] = { ...next[editIdx], ...baseItem, observaciones: prev[editIdx]?.observaciones || '' };
        return next;
      }
      return [...prev, baseItem];
    });
    setVarModal({ visible: false, producto: null, initialVariantes: null, initialNumProductos: 1, editIdx: null });
  };

  /* ── Totales ──────────────────────────────────────────── */
  const subtotal    = round2(items.reduce((s, i) => s + subtotalItem(i), 0));
  const costoEnvio  = parseFloat(pedido?.costoEnvio || 0);
  const descuento   = parseFloat(pedido?.descuento || 0);
  const comisionPct = parseFloat(comisionPorcentaje) || 0;
  const comision    = round2(subtotal * comisionPct / 100);
  const total       = round2(subtotal + costoEnvio + comision - descuento);

  const esTransferencia = pedido?.metodoPago === 'transferencia';
  const montoPagado    = parseFloat(pedido?.montoPagado) || 0;
  const montoInformado = parseFloat(pedido?.montoInformado) || 0;
  const reconocido     = Math.max(montoPagado, pedido?.pagoEstado === 'informado' ? montoInformado : 0);
  const faltaPagar     = esTransferencia && reconocido > 0 ? Math.max(0, round2(total - reconocido)) : 0;
  const devolucion     = esTransferencia && reconocido > 0 ? Math.max(0, round2(reconocido - total)) : 0;

  /* ── Guardar ─────────────────────────────────────────── */
  const handleGuardar = async () => {
    if (!items.length) {
      Alert.alert('Sin productos', 'Agregá al menos un producto antes de guardar.');
      return;
    }
    if (devolucion > 0.009 && !motivoDevolucion.trim()) {
      Alert.alert('Falta el motivo', 'Contanos brevemente el motivo de la devolución.');
      return;
    }
    setGuardando(true);
    try {
      const payload = items.map(i => ({
        productoId:  i.productoId,
        cantidad:    i.cantidad,
        ...(i.variantes?.length ? {
          variantes: i.variantes.map(v => ({
            varianteId: v.varianteId || v.id,
            nombre:     v.nombre,
            cantidad:   v.cantidad,
          })),
        } : {}),
        ...(i.observaciones?.trim() ? { observaciones: i.observaciones.trim() } : {}),
      }));
      const extra = motivoDevolucion.trim() ? { motivoDevolucion: motivoDevolucion.trim() } : {};
      const { data } = await pedidosAPI.editarItems(pedidoId, payload, extra);

      const totalNuevo = parseFloat(data.total) || 0;
      const pagado     = parseFloat(data.montoPagado) || 0;
      const informado  = parseFloat(data.montoInformado) || 0;
      const cubierto   = Math.max(pagado, informado);
      const pagoEstado = data.pagoEstado;
      const reembolso  = parseFloat(data.reembolsoPendiente) || 0;
      const falta      = (data.metodoPago === 'transferencia' && pagoEstado === 'pendiente')
        ? Math.max(0, round2(totalNuevo - cubierto))
        : 0;

      if (falta > 0.009) {
        Alert.alert(
          'Pedido actualizado',
          `Tenés que pagar $${fp(falta)} para confirmar el pedido.`,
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

  const renderCatalogProduct = (prod) => {
    const itemsProd = items.filter(i => i.productoId === prod.id);
    const enPedido = itemsProd.length > 0;
    const esOpciones = prod.tieneVariantes || prod.precioVariable || prod.vendePorPeso;
    const precioLabel = prod.vendePorPeso
      ? `$${fp(prod.precio)}/${prod.unidadPeso || 'kg'}`
      : prod.precioVariable
        ? 'Precio según variante'
        : `$${fp(prod.precio)}`;
    return (
      <View key={prod.id} style={styles.catItem}>
        <View style={styles.catItemInfo}>
          <Text style={styles.catItemNombre} numberOfLines={2}>{prod.nombre}</Text>
          {prod.descripcion ? (
            <Text style={styles.catItemDesc} numberOfLines={1}>{prod.descripcion}</Text>
          ) : null}
          <Text style={styles.catItemPrecio}>{precioLabel}</Text>
          {enPedido && (
            <Text style={styles.catEnPedido}>En tu pedido</Text>
          )}
        </View>
        <View style={styles.catBtns}>
          {esOpciones ? (
            <TouchableOpacity
              style={[styles.catAddBtn, enPedido && styles.catAddBtnActivo]}
              onPress={() => onPressCatalogo(prod)}
            >
              <FontAwesomeIcon icon={faPlus} size={14} color={COLORS.white} />
              <Text style={styles.catAddBtnTxt}>{enPedido ? 'Otro' : 'Elegir'}</Text>
            </TouchableOpacity>
          ) : (
            <>
              {prod.permiteMedia && (
                <TouchableOpacity style={styles.catHalfBtn} onPress={() => agregarSimple(prod, 0.5)}>
                  <Text style={styles.catHalfBtnTxt}>½</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.catAddBtn, enPedido && styles.catAddBtnActivo]}
                onPress={() => agregarSimple(prod, 1)}
              >
                <FontAwesomeIcon icon={faPlus} size={14} color={COLORS.white} />
                {enPedido && (
                  <Text style={styles.catAddBtnTxt}>
                    {fmtCant(itemsProd
                      .filter(i => !i.tieneVariantes && !i.precioVariable && !i.vendePorPeso)
                      .reduce((s, i) => s + (Number(i.cantidad) || 0), 0))}
                  </Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Editar pedido #{pedido?.numeroPedido}</Text>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
            {items.map((item, idx) => {
              const permiteMedia = item.permiteMedia === true;
              const minCant = permiteMedia ? 0.5 : 1;
              return (
                <View key={`${item.productoId}-${idx}`} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemNombre} numberOfLines={2}>{item.nombre}</Text>
                      <Text style={styles.itemMeta}>
                        {item.vendePorPeso
                          ? `$${fp(item.precioBase)} / ${item.unidadPeso || 'kg'}`
                          : item.precioVariable
                            ? 'Precio por variante'
                            : `$${fp(item.precioBase)} c/u`}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => quitarItem(idx)}
                      style={styles.itemDelBtn}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <FontAwesomeIcon icon={faTrashCan} size={15} color={COLORS.error} />
                    </TouchableOpacity>
                  </View>

                  {item.variantes?.length > 0 && (
                    <Text style={styles.itemVariantes}>
                      {item.variantes.map(v =>
                        `${v.nombre || v.variante || 'Variante'} x${fmtCant(v.cantidad)}`
                      ).join(' · ')}
                    </Text>
                  )}

                  <View style={styles.itemControls}>
                    {item.vendePorPeso ? (
                      <TouchableOpacity
                        style={styles.optionBtn}
                        onPress={() => {
                          const prod = buscarProducto(item.productoId);
                          if (prod) abrirPeso(prod, idx);
                          else Alert.alert('Producto no disponible', 'No se puede editar la cantidad de este producto ahora.');
                        }}
                      >
                        <Text style={styles.optionBtnTxt}>
                          Editar cantidad ({formatPeso(item.cantidad, item.unidadPeso)})
                        </Text>
                      </TouchableOpacity>
                    ) : !item.precioVariable ? (
                      <>
                        <TouchableOpacity
                          style={styles.ctrlBtn}
                          onPress={() => cambiarCantidad(idx, -1)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <FontAwesomeIcon
                            icon={item.cantidad <= minCant + 0.0001 ? faTrashCan : faMinus}
                            size={14}
                            color={item.cantidad <= minCant + 0.0001 ? COLORS.error : COLORS.primary}
                          />
                        </TouchableOpacity>
                        <Text style={styles.ctrlCant}>{fmtCant(item.cantidad)}</Text>
                        <TouchableOpacity
                          style={styles.ctrlBtn}
                          onPress={() => cambiarCantidad(idx, 1)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <FontAwesomeIcon icon={faPlus} size={14} color={COLORS.primary} />
                        </TouchableOpacity>
                        {item.tieneVariantes && (
                          <TouchableOpacity
                            style={styles.optionBtn}
                            onPress={() => {
                              const prod = buscarProducto(item.productoId);
                              if (prod) abrirVariantes(prod, idx);
                              else Alert.alert('Producto no disponible', 'No se pueden editar las variantes de este producto ahora.');
                            }}
                          >
                            <Text style={styles.optionBtnTxt}>Variantes</Text>
                          </TouchableOpacity>
                        )}
                      </>
                    ) : (
                      <TouchableOpacity
                        style={styles.optionBtn}
                        onPress={() => {
                          const prod = buscarProducto(item.productoId);
                          if (prod) abrirVariantes(prod, idx);
                          else Alert.alert('Producto no disponible', 'No se pueden editar las variantes de este producto ahora.');
                        }}
                      >
                        <Text style={styles.optionBtnTxt}>Editar variantes</Text>
                      </TouchableOpacity>
                    )}
                    <Text style={styles.itemSubtotal}>${fp(subtotalItem(item))}</Text>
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
              );
            })}
          </View>

          {/* Catálogo */}
          {catalogo.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Agregar más productos</Text>
              {catalogo.map(cat => (
                <View key={cat.id} style={styles.catBlock}>
                  <Text style={styles.catNombre}>{cat.nombre}</Text>
                  {cat.productos.map(renderCatalogProduct)}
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
            {devolucion > 0.009 && (
              <View style={styles.motivoBox}>
                <Text style={styles.motivoLabel}>Motivo de la devolución *</Text>
                <Text style={styles.motivoHint}>Contale al admin por qué solicitás la devolución (obligatorio).</Text>
                <TextInput
                  style={styles.motivoInput}
                  value={motivoDevolucion}
                  onChangeText={setMotivoDevolucion}
                  placeholder="Ej: saqué productos del pedido..."
                  placeholderTextColor={COLORS.gray}
                  multiline
                  maxLength={600}
                  editable={!guardando}
                  textAlignVertical="top"
                />
              </View>
            )}
            {esTransferencia && reconocido === 0 && total > 0 && (
              <Text style={styles.pendingNote}>
                El pedido todavía no tiene pago confirmado. Podés pagar desde Seguimiento del pedido.
              </Text>
            )}
          </View>
        </ScrollView>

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

      <PesoModal
        visible={pesoModal.visible}
        producto={pesoModal.producto}
        initialPeso={pesoModal.initialPeso}
        onClose={() => setPesoModal({ visible: false, producto: null, initialPeso: null, editIdx: null })}
        onConfirm={handleConfirmPeso}
      />

      <VarianteModal
        visible={varModal.visible}
        producto={varModal.producto}
        initialVariantes={varModal.initialVariantes}
        initialNumProductos={varModal.initialNumProductos}
        onClose={() => setVarModal({ visible: false, producto: null, initialVariantes: null, initialNumProductos: 1, editIdx: null })}
        onConfirm={handleConfirmVariantes}
      />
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
  itemTop:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6, gap: 8 },
  itemNombre:     { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  itemMeta:       { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600', marginTop: 2 },
  itemDelBtn:     { padding: 4 },
  itemVariantes:  { fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic', marginBottom: 8, lineHeight: 17 },
  itemControls:   { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  ctrlBtn:        { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, alignItems: 'center', justifyContent: 'center' },
  ctrlCant:       { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, minWidth: 30, textAlign: 'center' },
  optionBtn:      { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: COLORS.primary + '12', borderWidth: 1, borderColor: COLORS.primary + '44' },
  optionBtnTxt:   { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  itemSubtotal:   { marginLeft: 'auto', fontSize: 15, fontWeight: '800', color: COLORS.primary },
  obsInput:       { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, color: COLORS.textPrimary, backgroundColor: COLORS.white },

  catBlock:       { marginBottom: 6 },
  catNombre:      { fontSize: 13, fontWeight: '800', color: COLORS.textSecondary, textTransform: 'uppercase', marginTop: 6, marginBottom: 4 },
  catItem:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, gap: 10 },
  catItemInfo:    { flex: 1 },
  catItemNombre:  { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  catItemDesc:    { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  catItemPrecio:  { fontSize: 14, fontWeight: '800', color: COLORS.primary, marginTop: 3 },
  catEnPedido:    { fontSize: 11, color: COLORS.success, marginTop: 2, fontWeight: '700' },
  catBtns:        { flexDirection: 'row', alignItems: 'center', gap: 6 },
  catHalfBtn:     { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white },
  catHalfBtnTxt:  { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  catAddBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.primary, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 9, minWidth: 46 },
  catAddBtnActivo:{ backgroundColor: COLORS.success },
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
  motivoBox:      { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  motivoLabel:    { fontSize: 13, fontWeight: '800', color: '#1E40AF', marginBottom: 3 },
  motivoHint:     { fontSize: 11, color: COLORS.textSecondary, marginBottom: 6, lineHeight: 16 },
  motivoInput:    { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, color: COLORS.textPrimary, backgroundColor: COLORS.white, minHeight: 70 },

  footer:         { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  guardarBtn:     { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 12, alignItems: 'center' },
  guardarBtnTxt:  { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  btnDisabled:    { opacity: 0.5 },
});

export default EditarPedidoScreen;
