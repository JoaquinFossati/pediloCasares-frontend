import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Modal, ScrollView, Alert,
} from 'react-native';
import { useSafeAreaInsets as useLayoutInsets } from '../common/SafeAreaView';
import { COLORS, fp } from '../../constants';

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

export const PesoModal = ({ visible, producto, initialPeso, onClose, onConfirm }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  const paso    = parseFloat(producto?.pasoPeso || 0.25);
  const minPeso = parseFloat(producto?.pesoMinimo || paso);
  const unidad  = producto?.unidadPeso || 'kg';
  const [peso, setPeso] = useState(minPeso);

  useEffect(() => {
    if (producto) {
      setPeso(parseFloat(initialPeso) > 0 ? parseFloat(initialPeso) : minPeso);
    }
  }, [producto, initialPeso, minPeso]);

  if (!producto) return null;

  const precioUnit = parseFloat(producto.precio || 0);
  const subtotal = Math.round(precioUnit * peso * 100) / 100;
  const incrementar = () => setPeso(prev => Math.round((prev + paso) * 1000) / 1000);
  const decrementar = () => {
    const nuevo = Math.round((peso - paso) * 1000) / 1000;
    if (nuevo >= minPeso - 0.0001) setPeso(nuevo);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pv.overlay}>
        <View style={[pv.sheet, { paddingBottom: 32 + bottomInset }]}>
          <View style={pv.handle} />
          <Text style={pv.titulo}>{producto.nombre}</Text>
          <Text style={pv.precioUnit}>${fp(precioUnit)} / {unidad}</Text>

          <View style={pv.stepperRow}>
            <TouchableOpacity
              style={[pv.stepBtn, peso <= minPeso + 0.0001 && pv.stepBtnDisabled]}
              onPress={decrementar}
              disabled={peso <= minPeso + 0.0001}
            >
              <Text style={pv.stepBtnTxt}>−</Text>
            </TouchableOpacity>
            <Text style={pv.pesoTxt}>{formatPeso(peso, unidad)}</Text>
            <TouchableOpacity style={pv.stepBtn} onPress={incrementar}>
              <Text style={pv.stepBtnTxt}>+</Text>
            </TouchableOpacity>
          </View>

          <Text style={pv.subtotalTxt}>Subtotal: ${fp(subtotal)}</Text>

          <TouchableOpacity style={pv.confirmBtn} onPress={() => onConfirm(peso)}>
            <Text style={pv.confirmBtnTxt}>{initialPeso ? 'Guardar cantidad' : 'Agregar al pedido'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={pv.cancelBtn} onPress={onClose}>
            <Text style={pv.cancelBtnTxt}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

export const VarianteModal = ({
  visible, producto, initialVariantes, initialNumProductos, onClose, onConfirm,
}) => {
  const { bottom: bottomInset } = useLayoutInsets();
  const [cantidades, setCantidades] = useState({});
  const [numProductos, setNumProductos] = useState(initialNumProductos || 1);

  const precioVariable = producto?.precioVariable === true;

  useEffect(() => {
    if (producto) {
      const init = {};
      const iniciales = Array.isArray(initialVariantes) ? initialVariantes : [];
      (producto.variantes || []).forEach(v => {
        const found = iniciales.find(x => (x.varianteId || x.id) === v.id);
        init[v.id] = found ? Number(found.cantidad) || 0 : 0;
      });
      setCantidades(init);
      setNumProductos(Number(initialNumProductos) > 0 ? Number(initialNumProductos) : 1);
    }
  }, [producto, initialVariantes, initialNumProductos]);

  if (!producto) return null;

  const permiteMedia = !precioVariable && producto.permiteMedia === true;
  const maxUnidades = !precioVariable ? (producto.unidadesMaximas || null) : null;
  const total = Object.values(cantidades).reduce((s, c) => s + c, 0);
  const maxEfectivo = maxUnidades !== null ? Math.ceil(maxUnidades * numProductos) : null;
  const precio = parseFloat(producto.precio || 0);
  const restantes = maxEfectivo !== null ? maxEfectivo - total : null;
  const agotado = maxEfectivo !== null && total >= maxEfectivo;
  const minProductos = permiteMedia ? 0.5 : 1;
  const totalPrecioVariable = precioVariable
    ? (producto.variantes || []).reduce(
        (sum, v) => sum + (parseFloat(v.precio || 0) * (cantidades[v.id] || 0)),
        0,
      )
    : 0;

  const formatNum = (n) => {
    if (n === 0.5) return '½';
    const whole = Math.floor(n);
    const dec = parseFloat((n - whole).toFixed(1));
    return dec === 0.5 ? `${whole}½` : String(n);
  };

  const cambiarNumProductos = (delta) => {
    const nuevo = parseFloat((Math.max(minProductos, numProductos + delta)).toFixed(1));
    if (nuevo === numProductos) return;
    setNumProductos(nuevo);
    if (maxUnidades !== null && nuevo < numProductos) {
      const nuevoMax = Math.ceil(maxUnidades * nuevo);
      const totalActual = Object.values(cantidades).reduce((s, c) => s + c, 0);
      if (totalActual > nuevoMax) {
        let restante = nuevoMax;
        const nuevas = {};
        (producto.variantes || []).forEach(v => {
          const c = Math.min(cantidades[v.id] || 0, restante);
          nuevas[v.id] = c;
          restante -= c;
        });
        setCantidades(nuevas);
      }
    }
  };

  const cambiar = (id, delta) => {
    setCantidades(prev => {
      if (delta > 0 && agotado) return prev;
      return { ...prev, [id]: Math.max(0, (prev[id] || 0) + delta) };
    });
  };

  const restarMitad = (id) => {
    setCantidades(prev => ({ ...prev, [id]: Math.floor((prev[id] || 0) / 2) }));
  };

  const asignarMitad = (id) => {
    const mitad = Math.ceil((maxEfectivo || 1) / 2);
    const nuevas = {};
    (producto.variantes || []).forEach(v => { nuevas[v.id] = 0; });
    nuevas[id] = mitad;
    setCantidades(nuevas);
  };

  const rellenar = (id) => {
    if (!restantes || restantes <= 0) return;
    setCantidades(prev => ({ ...prev, [id]: (prev[id] || 0) + restantes }));
  };

  const handleConfirm = () => {
    if (total === 0) {
      Alert.alert('', 'Elegí al menos una variante');
      return;
    }
    const variantes = (producto.variantes || [])
      .filter(v => cantidades[v.id] > 0)
      .map(v => ({
        varianteId: v.id,
        nombre: v.nombre,
        cantidad: cantidades[v.id],
        ...(precioVariable ? { precio: parseFloat(v.precio) || 0 } : {}),
      }));
    onConfirm({
      variantes,
      numProductos: precioVariable ? 1 : numProductos,
      precioCalculado: precioVariable ? totalPrecioVariable : null,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={mv.overlay}>
        <View style={[mv.sheet, { paddingBottom: 28 + bottomInset }]}>
          <View style={mv.handle} />
          <Text style={mv.titulo}>{producto.nombre}</Text>

          {!precioVariable && (
            <View style={mv.cantRow}>
              {permiteMedia && (
                <TouchableOpacity
                  style={[mv.mediaBtn, numProductos <= minProductos && mv.mediaBtnDisabled]}
                  onPress={() => cambiarNumProductos(-0.5)}
                  disabled={numProductos <= minProductos}
                >
                  <Text style={mv.mediaBtnTxt}>− ½</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[mv.cantBtn, numProductos <= minProductos && mv.cantBtnDisabled]}
                onPress={() => cambiarNumProductos(-1)}
                disabled={numProductos <= minProductos}
              >
                <Text style={mv.cantBtnTxt}>−</Text>
              </TouchableOpacity>
              <Text style={mv.cantTxt}>
                {formatNum(numProductos)} {numProductos <= 1 ? 'producto' : 'productos'}
              </Text>
              <TouchableOpacity style={mv.cantBtn} onPress={() => cambiarNumProductos(+1)}>
                <Text style={mv.cantBtnTxt}>+</Text>
              </TouchableOpacity>
              {permiteMedia && (
                <TouchableOpacity style={mv.mediaBtn} onPress={() => cambiarNumProductos(+0.5)}>
                  <Text style={mv.mediaBtnTxt}>+ ½</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {!precioVariable && maxEfectivo !== null ? (
            <View style={mv.contadorBox}>
              <Text style={[mv.contadorTxt, total === maxEfectivo && { color: COLORS.success }]}>
                {total} / {maxEfectivo} unidades
              </Text>
              {restantes > 0 && <Text style={mv.restantesTxt}>Faltan {restantes}</Text>}
            </View>
          ) : (
            <Text style={mv.subtitulo}>
              {precioVariable ? 'Elegí la cantidad de cada variante' : 'Elegí las variantes'}
            </Text>
          )}

          <ScrollView style={mv.lista} showsVerticalScrollIndicator={false}>
            {(producto.variantes || []).map(v => (
              <View key={v.id} style={mv.row}>
                <View style={mv.varInfo}>
                  <Text style={mv.varNombre}>{v.nombre}</Text>
                  {precioVariable && v.precio != null && (
                    <Text style={mv.varPrecio}>${fp(v.precio)}</Text>
                  )}
                </View>
                <View style={mv.rowRight}>
                  {!precioVariable && maxEfectivo !== null && (
                    <View style={mv.quickBtns}>
                      <TouchableOpacity
                        style={[mv.quickBtn, (cantidades[v.id] || 0) === 0 && mv.quickBtnDisabled]}
                        onPress={() => restarMitad(v.id)}
                        disabled={(cantidades[v.id] || 0) === 0}
                      >
                        <Text style={mv.quickBtnTxt}>− ½</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={mv.quickBtn} onPress={() => asignarMitad(v.id)}>
                        <Text style={mv.quickBtnTxt}>½</Text>
                      </TouchableOpacity>
                      {restantes > 0 && (
                        <TouchableOpacity style={mv.rellenarBtn} onPress={() => rellenar(v.id)}>
                          <Text style={mv.rellenarBtnTxt}>+{restantes}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                  <View style={mv.stepper}>
                    <TouchableOpacity style={mv.stepBtn} onPress={() => cambiar(v.id, -1)}>
                      <Text style={mv.stepBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={mv.stepNum}>{cantidades[v.id] || 0}</Text>
                    <TouchableOpacity
                      style={[mv.stepBtn, agotado && { backgroundColor: COLORS.grayMid }]}
                      onPress={() => cambiar(v.id, +1)}
                      disabled={agotado}
                    >
                      <Text style={mv.stepBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={mv.footer}>
            <Text style={mv.totalTxt}>
              {total} {total === 1 ? 'unidad' : 'unidades'} · ${fp(precioVariable ? totalPrecioVariable : precio * numProductos)}
            </Text>
            <TouchableOpacity
              style={[mv.confirmBtn, total === 0 && mv.confirmBtnDisabled]}
              onPress={handleConfirm}
              disabled={total === 0}
            >
              <Text style={mv.confirmBtnText}>{initialVariantes ? 'Guardar opciones' : 'Agregar al pedido'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={mv.cancelBtn} onPress={onClose}>
              <Text style={mv.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const pv = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  handle: { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  titulo: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4, textAlign: 'center' },
  precioUnit: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 18 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 16 },
  stepBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  stepBtnDisabled: { backgroundColor: COLORS.grayMid },
  stepBtnTxt: { color: COLORS.white, fontSize: 24, fontWeight: '700', lineHeight: 28 },
  pesoTxt: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, minWidth: 100, textAlign: 'center' },
  subtotalTxt: { fontSize: 15, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 18, fontWeight: '700' },
  confirmBtn: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  confirmBtnTxt: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  cancelBtn: { paddingVertical: 10, alignItems: 'center' },
  cancelBtnTxt: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '600' },
});

const mv = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '88%' },
  handle: { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  titulo: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12, textAlign: 'center' },
  cantRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 },
  cantBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  cantBtnDisabled: { backgroundColor: COLORS.grayMid },
  cantBtnTxt: { color: COLORS.white, fontSize: 20, fontWeight: '700' },
  mediaBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: COLORS.primary + '15', borderWidth: 1.5, borderColor: COLORS.primary },
  mediaBtnDisabled: { backgroundColor: COLORS.grayLight, borderColor: COLORS.grayMid },
  mediaBtnTxt: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  cantTxt: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, minWidth: 100, textAlign: 'center' },
  contadorBox: { backgroundColor: COLORS.background, borderRadius: 10, padding: 10, marginBottom: 10, alignItems: 'center' },
  contadorTxt: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  restantesTxt: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  subtitulo: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 10 },
  lista: { maxHeight: 280 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, gap: 8 },
  varInfo: { flex: 1 },
  varNombre: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  varPrecio: { fontSize: 12, color: COLORS.primary, fontWeight: '700', marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 6 },
  quickBtns: { flexDirection: 'row', gap: 4 },
  quickBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: COLORS.primary },
  quickBtnDisabled: { borderColor: COLORS.grayMid },
  quickBtnTxt: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  rellenarBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: COLORS.primary + '15' },
  rellenarBtnTxt: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  stepBtnText: { color: COLORS.white, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  stepNum: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, minWidth: 22, textAlign: 'center' },
  footer: { marginTop: 10 },
  totalTxt: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 10, fontWeight: '700' },
  confirmBtn: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  confirmBtnDisabled: { backgroundColor: COLORS.grayMid },
  confirmBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  cancelBtn: { paddingVertical: 8, alignItems: 'center' },
  cancelBtnText: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '600' },
});
