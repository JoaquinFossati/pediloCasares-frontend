import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  Image, ActivityIndicator, Alert, Modal, ScrollView, Dimensions, TextInput,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faCartShopping, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { comerciosAPI } from '../../api';
import { useCart } from '../../context/CartContext';
import { COLORS, fp } from '../../constants';

const FILTROS_FECHA = [
  { key: 'todo', label: 'Todo' },
  { key: 'mes',  label: 'Este mes' },
  { key: 'sem',  label: 'Esta semana' },
  { key: 'hoy',  label: 'Hoy' },
];

function getRango(key) {
  const hoy = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  if (key === 'hoy') return { desde: fmt(hoy), hasta: fmt(hoy) };
  if (key === 'sem') { const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7)); return { desde: fmt(lunes), hasta: fmt(hoy) }; }
  if (key === 'mes') { const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1); return { desde: fmt(inicio), hasta: fmt(hoy) }; }
  return {};
}

// Deriva los 3 colores del tema del comercio, con fallback a los defaults
const getTheme = (comercio) => ({
  bg:  (comercio.colorFondo   || COLORS.white).toUpperCase(),
  txt: (comercio.colorTexto   || COLORS.textPrimary).toUpperCase(),
  acc: (comercio.colorAccento || COLORS.primary).toUpperCase(),
});

/* â”€â”€â”€ Utilidad de formato de peso â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const formatPeso = (valor, unidad) => {
  const num = parseFloat(valor);
  if (isNaN(num)) return `0 ${unidad || ''}`;
  // kg/lt con valor < 1 -> mostrar en g/ml
  if ((unidad === 'kg' || unidad === 'L') && num > 0 && num < 1) {
    const sub = unidad === 'kg' ? 'g' : 'ml';
    return `${Math.round(num * 1000)} ${sub}`;
  }
  const str = num % 1 === 0 ? String(num) : parseFloat(num.toFixed(3)).toString();
  return `${str} ${unidad || ''}`;
};

/* â”€â”€â”€ Weight picker modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const PesoModal = ({ visible, producto, onClose, onConfirm }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  const paso     = parseFloat(producto.pasoPeso  || 0.25);
  const minPeso  = parseFloat(producto.pesoMinimo || paso);
  const unidad   = producto.unidadPeso || 'kg';
  const [peso, setPeso] = useState(minPeso);

  useEffect(() => {
    if (producto) setPeso(parseFloat(producto.pesoMinimo || producto.pasoPeso || 0.25));
  }, [producto]);

  if (!producto) return null;

  const precioUnit = parseFloat(producto.precio || 0);
  const subtotal   = Math.round(precioUnit * peso * 100) / 100;

  const incrementar = () => setPeso(prev => Math.round((prev + paso) * 1000) / 1000);
  const decrementar = () => {
    const nuevo = Math.round((peso - paso) * 1000) / 1000;
    if (nuevo >= minPeso - 0.0001) setPeso(nuevo);
  };

  const handleConfirm = () => {
    onConfirm(peso);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pv.overlay}>
        <View style={[pv.sheet, { paddingBottom: 36 + bottomInset }]}>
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
              <Text style={pv.stepBtnTxt}>−</Text>
            </TouchableOpacity>
          </View>

          <Text style={pv.subtotalTxt}>Subtotal: ${fp(subtotal)}</Text>

          <View style={pv.footer}>
            <TouchableOpacity style={pv.confirmBtn} onPress={handleConfirm}>
              <Text style={pv.confirmBtnTxt}>Agregar al carrito</Text>
            </TouchableOpacity>
            <TouchableOpacity style={pv.cancelBtn} onPress={onClose}>
              <Text style={pv.cancelBtnTxt}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

/* â”€â”€â”€ Variant picker modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const VarianteModal = ({ visible, producto, onClose, onConfirm, numProductosInicial = 1 }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  const [cantidades, setCantidades]     = useState({});
  const [numProductos, setNumProductos] = useState(numProductosInicial);

  const precioVariable = producto.precioVariable === true;

  useEffect(() => {
    if (producto) {
      const init = {};
      (producto.variantes || []).forEach(v => { init[v.id] = 0; });
      setCantidades(init);
      setNumProductos(numProductosInicial);
    }
  }, [producto]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!producto) return null;

  // precioVariable products: no per-product counter, no unidades limit, no media
  const permiteMedia  = !precioVariable && producto.permiteMedia === true;
  const maxUnidades   = !precioVariable ? (producto.unidadesMaximas || null) : null;
  const maxEfectivo   = maxUnidades !== null ? Math.ceil(maxUnidades * numProductos) : null;
  const total         = Object.values(cantidades).reduce((s, c) => s + c, 0);
  const precio        = parseFloat(producto.precio || 0);
  const restantes     = maxEfectivo !== null ? (maxEfectivo - total) : null;
  const agotado       = maxEfectivo !== null && total >= maxEfectivo;
  const minProductos  = permiteMedia ? 0.5 : 1;

  // Total calculado para productos con precio por variante
  const totalPrecioVariable = precioVariable
     (producto.variantes || []).reduce(
        (sum, v) => sum + (parseFloat(v.precio || 0) * (cantidades[v.id] || 0)),
        0,
      )
    : 0;

  const formatNum = (n) => {
    if (n === 0.5) return '½';
    const whole = Math.floor(n);
    const dec   = parseFloat((n - whole).toFixed(1));
    return dec === 0.5  `${whole}½` : String(n);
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
    if (total === 0) { Alert.alert('', 'Elegí al menos una variante'); return; }
    const variantes = (producto.variantes || [])
      .filter(v => cantidades[v.id] > 0)
      .map(v => ({ varianteId: v.id, nombre: v.nombre, cantidad: cantidades[v.id] }));
    // Para precioVariable pasamos el precio calculado; de lo contrario null
    onConfirm(variantes, precioVariable  1 : numProductos, precioVariable  totalPrecioVariable : null);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={mv.overlay}>
        <View style={[mv.sheet, { paddingBottom: 32 + bottomInset }]}>
          <View style={mv.handle} />
          <Text style={mv.titulo}>{producto.nombre}</Text>

          {/* Contador de productos - solo para precio fijo */}
          {!precioVariable && (
            <View style={mv.cantRow}>
              {permiteMedia && (
                <TouchableOpacity
                  style={[mv.mediaBtn, numProductos <= minProductos && mv.mediaBtnDisabled]}
                  onPress={() => cambiarNumProductos(-0.5)}
                  disabled={numProductos <= minProductos}
                >
                  <Text style={[mv.mediaBtnTxt, numProductos <= minProductos && mv.mediaBtnTxtDisabled]}>− ½</Text>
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
                {formatNum(numProductos)} {numProductos <= 1  'producto' : 'productos'}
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

          {!precioVariable && maxEfectivo !== null  (
            <View style={mv.contadorBox}>
              <Text style={[mv.contadorTxt, total === maxEfectivo && { color: COLORS.success }]}>
                {total} / {maxEfectivo} unidades
              </Text>
              {restantes > 0 && <Text style={mv.restantesTxt}>Faltan {restantes}</Text>}
            </View>
          ) : (
            <Text style={mv.subtitulo}>
              {precioVariable  'Elegí la cantidad de cada variante' : 'Elegí las variantes'}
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
                        <Text style={[mv.quickBtnTxt, (cantidades[v.id] || 0) === 0 && mv.quickBtnTxtDisabled]}>
                          − ½
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[mv.quickBtn, cantidades[v.id] === Math.ceil(maxEfectivo / 2) && mv.quickBtnActivo]}
                        onPress={() => asignarMitad(v.id)}
                      >
                        <Text style={[mv.quickBtnTxt, cantidades[v.id] === Math.ceil(maxEfectivo / 2) && mv.quickBtnTxtActivo]}>
                          ½
                        </Text>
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
            {precioVariable  (
              <Text style={mv.totalTxt}>
                {total} {total === 1  'unidad' : 'unidades'} · ${fp(totalPrecioVariable)}
              </Text>
            ) : (
              <Text style={mv.totalTxt}>
                {total} {total === 1  'unidad' : 'unidades'} · ${fp(precio * numProductos)}
              </Text>
            )}
            <TouchableOpacity
              style={[mv.confirmBtn, total === 0 && mv.confirmBtnDisabled]}
              onPress={handleConfirm}
            >
              <Text style={mv.confirmBtnText}>Agregar al carrito</Text>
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

/* â”€â”€â”€ Product row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const ProductoItem = ({ producto, onAdd, onAddMedia, onAddVariante, onAddVarianteMedia, onAddPeso, onFotoPress, theme }) => {
  const esPeso = producto.vendePorPeso === true;

  // Label de precio segÃºn el tipo de producto
  const precioLabel = (() => {
    if (esPeso) return `$${fp(producto.precio)} / ${producto.unidadPeso || 'kg'}`;
    if (producto.precioVariable && producto.variantes.length > 0) {
      const precios = producto.variantes
        .map(v => parseFloat(v.precio || 0))
        .filter(p => p > 0);
      if (precios.length > 0) return `Desde $${fp(Math.min(...precios))}`;
    }
    return `$${fp(producto.precio)}`;
  })();

  const handlePress = () => {
    if (!producto.disponible) return;
    if (esPeso) return onAddPeso(producto);
    if (producto.tieneVariantes) return onAddVariante(producto);
    onAdd(producto);
  };

  return (
  <View style={[styles.productoRow, { backgroundColor: theme.bg }]}>
    <View style={styles.productoInfo}>
      <Text style={[styles.productoNombre, { color: theme.txt }]}>{producto.nombre}</Text>
      {producto.descripcion  (
        <Text style={[styles.productoDesc, { color: theme.txt + 'AA' }]} numberOfLines={2}>
          {producto.descripcion}
        </Text>
      ) : null}
      <Text style={[styles.productoPrecio, { color: theme.acc }]}>{precioLabel}</Text>
      {producto.tiempoPreparacion > 0 && (
        <Text style={[styles.productoTiempo, { color: theme.txt + '88' }]}>⏱ {producto.tiempoPreparacion} min</Text>
      )}
      {esPeso && (
        <Text style={[styles.variantesHint, { color: theme.acc }]}>Elegí el peso →</Text>
      )}
      {!esPeso && !!producto.tieneVariantes && (
        <Text style={[styles.variantesHint, { color: theme.acc }]}>Elegí variantes →</Text>
      )}
    </View>
    {producto.foto  (
      <TouchableOpacity onPress={() => onFotoPress(producto.foto)} activeOpacity={0.85}>
        <Image source={{ uri: producto.foto }} style={styles.productoFoto} />
      </TouchableOpacity>
    ) : (
      <View style={[styles.productoFoto, styles.productoFotoPlaceholder, { backgroundColor: theme.acc + '22' }]}>
        <Text style={{ fontSize: 28 }}>ðŸ½ï¸</Text>
      </View>
    )}
    <View style={styles.addBtns}>
      {/* Media porciÃ³n solo para productos normales (no peso, no precio-variable) */}
      {!esPeso && producto.permiteMedia && (
        <TouchableOpacity
          style={[styles.addBtnMedia, { backgroundColor: theme.acc + 'BB' }, !producto.disponible && styles.addBtnDisabled]}
          onPress={() => producto.tieneVariantes  onAddVarianteMedia(producto) : onAddMedia(producto)}
          disabled={!producto.disponible}
        >
          <Text style={styles.addBtnMediaText}>+½</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={[styles.addBtn, { backgroundColor: theme.acc }, !producto.disponible && styles.addBtnDisabled]}
        onPress={handlePress}
        disabled={!producto.disponible}
      >
        <Text style={styles.addBtnText}>+</Text>
      </TouchableOpacity>
    </View>
  </View>
  );
};

/* â”€â”€â”€ Main screen â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const ComercioDetalleScreen = ({ route, navigation }) => {
  const { comercioId, nombre } = route.params;
  const { addItem, totalItems } = useCart();
  const { bottom: bottomInset } = useLayoutInsets();
  const [comercio, setComercio]           = useState(null);
  const [loading, setLoading]             = useState(true);
  const [varModal, setVarModal]           = useState({ visible: false, producto: null, numProductosInicial: 1 });
  const [pesoModal, setPesoModal]         = useState({ visible: false, producto: null });
  const [fotoModal, setFotoModal]         = useState(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [resenas, setResenas] = useState([]);
  const [resenasTotal, setResenasTotal] = useState(0);
  const [verResenas, setVerResenas] = useState(false);
  const [filtroResenas, setFiltroResenas] = useState('todo');
  const [loadingResenas, setLoadingResenas] = useState(false);

  useEffect(() => {
    const fetchComercio = async () => {
      try {
        const { data } = await comerciosAPI.detalle(comercioId);
        setComercio(data);
      } catch {
        Alert.alert('Error', 'No se pudo cargar el comercio');
      } finally {
        setLoading(false);
      }
    };
    const fetchResenas = async () => {
      setLoadingResenas(true);
      try {
        const { data } = await comerciosAPI.calificaciones(comercioId, { limit: 50, ...getRango('todo') });
        setResenas(data.resenas || []);
        setResenasTotal(data.total || 0);
      } catch (e) {
        console.log('No se pudieron cargar calificaciones:', e.message);
      } finally {
        setLoadingResenas(false);
      }
    };
    fetchComercio();
    fetchResenas();
  }, [comercioId]);

  useEffect(() => {
    const fetchResenas = async () => {
      setLoadingResenas(true);
      try {
        const { data } = await comerciosAPI.calificaciones(comercioId, { limit: 50, ...getRango(filtroResenas) });
        setResenas(data.resenas || []);
        setResenasTotal(data.total || 0);
      } catch (e) {
        console.log('No se pudieron cargar calificaciones:', e.message);
      } finally {
        setLoadingResenas(false);
      }
    };
    fetchResenas();
  }, [filtroResenas, comercioId]);

  // Tema derivado del comercio - se recalcula solo cuando cambia el comercio
  const theme = useMemo(() => getTheme(comercio), [comercio]);

  const handleAdd = (producto, cantidad = 1) => {
    addItem(
      {
        id: producto.id, nombre: producto.nombre, precio: producto.precio,
        permiteMedia: producto.permiteMedia === true,
        vendePorPeso: producto.vendePorPeso === true,
        unidadPeso: producto.unidadPeso || null,
        pasoPeso: producto.pasoPeso || null,
        pesoMinimo: producto.pesoMinimo || null,
      },
      comercioId,
      nombre,
      comercio.costoEnvioEfectivo  comercio.costoEnvio  0,
      cantidad,
      null,
      comercio.comisionPorcentajeEfectivo  comercio.comisionPorcentaje  0,
    );
  };

  const handleAddMedia = (producto) => handleAdd(producto, 0.5);

  const handleAddPeso = useCallback((producto) => {
    setPesoModal({ visible: true, producto });
  }, []);

  const handleConfirmPeso = (pesoSeleccionado) => {
    handleAdd(pesoModal.producto, pesoSeleccionado);
    setPesoModal({ visible: false, producto: null });
  };

  const handleAddVariante = useCallback((producto) => {
    setVarModal({ visible: true, producto, numProductosInicial: 1 });
  }, []);

  const handleAddVarianteMedia = useCallback((producto) => {
    setVarModal({ visible: true, producto, numProductosInicial: 0.5 });
  }, []);

    const handleConfirmVariantes = (variantes, numProductos, precioCalculado) => {
    const producto = varModal.producto;
    if (!producto) { setVarModal({ visible: false, producto: null, numProductosInicial: 1 }); return; }
    // Para precioVariable: usamos el precio calculado (suma de variantePrice * cantidad)
    const precioFinal = (precioCalculado !== null && precioCalculado !== undefined)
       (Number(precioCalculado) || 0)
      : (Number(producto.precio) || 0);
    addItem(
      {
        id: producto.id,
        nombre: producto.nombre || 'Producto',
        precio: precioFinal,
        permiteMedia: producto.permiteMedia === true,
        tieneVariantes: producto.tieneVariantes === true,
        precioVariable: producto.precioVariable === true,
      },
      comercioId,
      nombre,
      comercio.costoEnvioEfectivo  comercio.costoEnvio  0,
      numProductos || 1,
      variantes,
      comercio.comisionPorcentajeEfectivo  comercio.comisionPorcentaje  0,
    );
    setVarModal({ visible: false, producto: null, numProductosInicial: 1 });
  };

  const categoriasConProductos = useMemo(
    () => (comercio.categorias || []).filter(cat => cat.productos.length > 0),
    [comercio],
  );

  const tiempoEstimado = useMemo(() => {
    const tiempos = (comercio.categorias || [])
      .flatMap(c => c.productos || [])
      .map(p => p.tiempoPreparacion)
      .filter(t => t > 0);
    if (!tiempos.length) return null;
    return Math.max(...tiempos);
  }, [comercio]);

  const productosPorCategoria = useMemo(() => {
    const query = busqueda.trim().toLowerCase();
    return categoriasConProductos
      .filter(cat => !categoriaFiltro || cat.id === categoriaFiltro)
      .map(cat => ({
        categoria: cat,
        items: query
           cat.productos.filter(p =>
              p.nombre.toLowerCase().includes(query) ||
              p.descripcion.toLowerCase().includes(query)
            )
          : cat.productos,
      }))
      .filter(g => g.items.length > 0);
  }, [categoriasConProductos, categoriaFiltro, busqueda]);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.bg, borderBottomColor: theme.acc + '33' }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={theme.txt} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.txt }]} numberOfLines={1}>{nombre}</Text>
        {totalItems > 0  (
          <TouchableOpacity style={styles.cartBtn} onPress={() => navigation.navigate('Carrito')}>
            <FontAwesomeIcon icon={faCartShopping} size={24} color={COLORS.textPrimary} />
            <View style={[styles.cartBadge, { backgroundColor: theme.acc }]}>
              <Text style={styles.cartBadgeText}>{totalItems}</Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Products */}
      <FlatList
        data={productosPorCategoria}
        keyExtractor={g => g.categoria.id}
        ListHeaderComponent={comercio  (
          <View style={styles.comercioInfo}>
            {/* Banner */}
            {comercio.foto  (
              <Image source={{ uri: comercio.foto }} style={styles.banner} />
            ) : (
              <View style={[styles.banner, styles.bannerPlaceholder, { backgroundColor: theme.acc + '33' }]}>
                <Text style={{ fontSize: 48 }}>ðŸª</Text>
              </View>
            )}

            {/* Meta */}
            <View style={[styles.comercioMeta, { backgroundColor: theme.bg }]}>
              <Text style={[styles.comercioNombre, { color: theme.txt }]}>{comercio.nombre}</Text>
              <Text style={[styles.comercioDesc, { color: theme.txt + 'AA' }]}>{comercio.descripcion}</Text>
              <View style={styles.metaRow}>
                {tiempoEstimado !== null && (
                  <>
                    <Text style={[styles.metaItem, { color: theme.txt + '99' }]}>~{tiempoEstimado} min</Text>
                    <Text style={[styles.metaDot, { color: theme.txt + '44' }]}>·</Text>
                  </>
                )}
                <Text style={[styles.metaItem, { color: comercio.estado === 'abierto'  COLORS.success : COLORS.error }]}>
                  {comercio.estado === 'abierto'  'Abierto' : 'Cerrado'}
                </Text>
              </View>

              {/* Calificaciones y comentarios */}
              <TouchableOpacity style={[styles.resenasToggle, { borderColor: theme.acc + '44' }]} onPress={() => setVerResenas(v => !v)} activeOpacity={0.8}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.resenasTitle, { color: theme.txt }]}>Calificaciones y comentarios</Text>
                  <Text style={[styles.resenasSub, { color: theme.txt + '99' }]}>
                    {resenasTotal > 0
                      ★ `${(comercio.rating || 0).toFixed(1)} · ${resenasTotal} ${resenasTotal === 1  'opinión' : 'opiniones'}`
                      : 'Todavía no hay opiniones'}
                  </Text>
                </View>
                <Text style={[styles.resenasChevron, { color: theme.acc }]}>{verResenas  '▲' : '▼'}</Text>
              </TouchableOpacity>

              {verResenas && (
                <View style={styles.resenasList}>
                  <View style={styles.filtrosRow}>
                    {FILTROS_FECHA.map(f => (
                      <TouchableOpacity key={f.key} style={[styles.filtroBtn, filtroResenas === f.key && styles.filtroBtnActive, { borderColor: filtroResenas === f.key  theme.acc : theme.acc + '44', backgroundColor: filtroResenas === f.key  theme.acc + '22' : 'transparent' }]} onPress={() => setFiltroResenas(f.key)}>
                        <Text style={[styles.filtroTxt, { color: filtroResenas === f.key  theme.acc : theme.txt + '99' }]}>{f.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {loadingResenas  (
                    <ActivityIndicator color={theme.acc} style={{ marginVertical: 10 }} />
                  ) : resenas.length === 0  (
                    <Text style={[styles.resenaVacia, { color: theme.txt + '88' }]}>Cuando los clientes califiquen, sus comentarios van a aparecer acá.</Text>
                  ) : (
                    resenas.map((r) => (
                      <View key={r.id} style={[styles.resenaCard, { borderColor: theme.acc + '22', backgroundColor: theme.acc + '08' }]}>
                        <View style={styles.resenaTop}>
                          <Text style={[styles.resenaCliente, { color: theme.txt }]} numberOfLines={1}>{r.cliente}</Text>
                          <Text style={styles.resenaEstrellas}>{'★'.repeat(Math.max(1, Math.min(5, Number(r.calificacion) || 0)))}{'☆'.repeat(5 - Math.max(1, Math.min(5, Number(r.calificacion) || 0)))}</Text>
                        </View>
                        {r.comentario  (
                          <Text style={[styles.resenaComentario, { color: theme.txt + 'CC' }]}>{r.comentario}</Text>
                        ) : (
                          <Text style={[styles.resenaSinComentario, { color: theme.txt + '77' }]}>Sin comentario</Text>
                        )}
                        <Text style={[styles.resenaFecha, { color: theme.txt + '66' }]}>{new Date(r.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
                      </View>
                    ))
                  )}
                </View>
              )}
            </View>

            {/* Filtros de categorÃ­a */}
            {categoriasConProductos.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={[styles.filtrosContainer, { backgroundColor: theme.bg }]}
                contentContainerStyle={styles.filtrosScroll}
              >
                <TouchableOpacity
                  style={[
                    styles.filtroChip,
                    { borderColor: theme.acc + '55' },
                    !categoriaFiltro && { backgroundColor: theme.acc, borderColor: theme.acc },
                  ]}
                  onPress={() => setCategoriaFiltro(null)}
                >
                  <Text style={[styles.filtroChipTxt, !categoriaFiltro && styles.filtroChipTxtActivo]}>
                    Todos
                  </Text>
                </TouchableOpacity>
                {categoriasConProductos.map(cat => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.filtroChip,
                      { borderColor: theme.acc + '55' },
                      categoriaFiltro === cat.id && { backgroundColor: theme.acc, borderColor: theme.acc },
                    ]}
                    onPress={() => setCategoriaFiltro(cat.id)}
                  >
                    <Text style={[styles.filtroChipTxt, categoriaFiltro === cat.id && styles.filtroChipTxtActivo]}>
                      {cat.nombre}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {/* Búsqueda de productos */}
            <View style={[styles.menuSearch, { backgroundColor: theme.bg }]}>
              <View style={[styles.menuSearchBox, { borderColor: theme.acc + '55' }]}>
                <Text style={styles.menuSearchIcon}>ðŸ”</Text>
                <TextInput
                  style={[styles.menuSearchInput, { color: theme.txt }]}
                  placeholder="Buscar en el menú..."
                  placeholderTextColor={theme.txt + '66'}
                  value={busqueda}
                  onChangeText={setBusqueda}
                />
                {busqueda.length > 0 && (
                  <TouchableOpacity onPress={() => setBusqueda('')}>
                    <Text style={[styles.menuSearchClear, { color: theme.txt + '88' }]}>âœ•</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        ) : null}
        renderItem={({ item: grupo }) => (
          <View style={styles.grupo}>
            {/* Título de categoría con acento lateral */}
            <View style={[styles.grupoTitleRow, { backgroundColor: theme.acc + '18', borderLeftColor: theme.acc }]}>
              <Text style={[styles.grupoTitle, { color: theme.txt }]}>{grupo.categoria.nombre}</Text>
            </View>
            {grupo.items.map(p => (
              <ProductoItem
                key={p.id}
                producto={p}
                theme={theme}
                onAdd={handleAdd}
                onAddMedia={handleAddMedia}
                onAddVariante={handleAddVariante}
                onAddVarianteMedia={handleAddVarianteMedia}
                onAddPeso={handleAddPeso}
                onFotoPress={setFotoModal}
              />
            ))}
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: theme.txt + '88' }]}>No hay productos disponibles</Text>
          </View>
        }
        contentContainerStyle={{ paddingBottom: 100 + Math.max(0, bottomInset) }}
      />

      {/* Floating cart button */}
      {totalItems > 0  (
        <TouchableOpacity
          style={[styles.floatingCart, { backgroundColor: theme.acc, bottom: 20 + bottomInset }]}
          onPress={() => navigation.navigate('Carrito')}
        >
          <Text style={styles.floatingCartText}>Ver carrito ({totalItems} items)</Text>
        </TouchableOpacity>
      ) : null}

      {/* Foto ampliada */}
      <Modal visible={!!fotoModal} transparent animationType="fade" onRequestClose={() => setFotoModal(null)}>
        <TouchableOpacity style={styles.fotoOverlay} activeOpacity={1} onPress={() => setFotoModal(null)}>
          <Image
            source={{ uri: fotoModal }}
            style={styles.fotoAmpliada}
            resizeMode="contain"
          />
          <Text style={styles.fotoCerrarHint}>Tocá para cerrar</Text>
        </TouchableOpacity>
      </Modal>

      {/* Peso modal */}
      <PesoModal
        visible={pesoModal.visible}
        producto={pesoModal.producto}
        onClose={() => setPesoModal({ visible: false, producto: null })}
        onConfirm={handleConfirmPeso}
      />

      {/* Variant modal */}
      <VarianteModal
        visible={varModal.visible}
        producto={varModal.producto}
        numProductosInicial={varModal.numProductosInicial}
        onClose={() => setVarModal({ visible: false, producto: null, numProductosInicial: 1 })}
        onConfirm={handleConfirmVariantes}
      />
    </SafeAreaView>
  );
};

/* â”€â”€â”€ Styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const styles = StyleSheet.create({
  container:    { flex: 1 },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, elevation: 2 },
  backBtn:      { padding: 4, marginRight: 12 },
  backIcon:     { fontSize: 22 },
  headerTitle:  { flex: 1, fontSize: 18, fontWeight: '700' },
  cartBtn:      { position: 'relative', padding: 4 },
  cartBadge:    { position: 'absolute', top: 0, right: 0, borderRadius: 10, width: 18, height: 18, justifyContent: 'center', alignItems: 'center' },
  cartBadgeText:{ color: COLORS.white, fontSize: 10, fontWeight: '800' },
  banner:       { width: '100%', height: 160 },
  bannerPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  comercioInfo: {},
  comercioMeta: { padding: 16, marginBottom: 4 },
  comercioNombre:   { fontSize: 20, fontWeight: '800' },
  comercioDesc:     { fontSize: 13, marginTop: 4 },
  metaRow:          { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 4 },
  metaItem:         { fontSize: 13 },
  metaDot:          { fontSize: 13 },
  filtrosContainer:    { maxHeight: 52 },
  filtrosScroll:       { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  filtroChip:          { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, backgroundColor: 'transparent', borderWidth: 1.5 },
  filtroChipTxt:       { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  filtroChipTxtActivo: { color: COLORS.white },
  menuSearch:      { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  menuSearchBox:   { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  menuSearchIcon:  { fontSize: 16 },
  menuSearchInput: { flex: 1, fontSize: 14 },
  menuSearchClear: { fontSize: 16 },
  grupo:              { marginBottom: 4 },
  grupoTitleRow:      { borderLeftWidth: 4, paddingHorizontal: 16, paddingVertical: 11 },
  grupoTitle:         { fontSize: 15, fontWeight: '800' },
  productoRow:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight + '44' },
  productoInfo:       { flex: 1, marginRight: 12 },
  productoNombre:     { fontSize: 15, fontWeight: '600' },
  productoDesc:       { fontSize: 12, marginTop: 2 },
  productoPrecio:     { fontSize: 15, fontWeight: '800', marginTop: 6 },
  productoTiempo:     { fontSize: 11, marginTop: 2 },
  variantesHint:      { fontSize: 11, marginTop: 3, fontStyle: 'italic' },
  productoFoto:       { width: 72, height: 72, borderRadius: 10 },
  productoFotoPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  addBtns:            { flexDirection: 'column', alignItems: 'center', gap: 4, marginLeft: 10 },
  addBtn:             { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  addBtnDisabled:     { backgroundColor: COLORS.grayMid },
  addBtnText:         { color: COLORS.white, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  addBtnMedia:        { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  addBtnMediaText:    { color: COLORS.white, fontSize: 12, fontWeight: '800' },
  empty:              { alignItems: 'center', paddingTop: 60 },
  emptyText:          { fontSize: 15 },
  floatingCart:       { position: 'absolute', left: 20, right: 20, borderRadius: 16, paddingVertical: 16, alignItems: 'center', elevation: 6 },
  floatingCartText:   { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  fotoOverlay:        { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  fotoAmpliada:       { width: Dimensions.get('window').width, height: Dimensions.get('window').width, maxHeight: '80%' },
  fotoCerrarHint:     { marginTop: 20, fontSize: 13, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
});

/* â”€â”€â”€ Variant modal styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const mv = StyleSheet.create({
  overlay:     { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:       { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 32, maxHeight: '80%' },
  handle:      { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginTop: 10, marginBottom: 16 },
  titulo:      { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, paddingHorizontal: 20, marginBottom: 4 },
  subtitulo:   { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: 20, marginBottom: 12 },
  lista:       { paddingHorizontal: 20, maxHeight: 320 },
  row:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  varInfo:     { flex: 1, flexDirection: 'column', justifyContent: 'center' },
  varNombre:   { fontSize: 15, color: COLORS.textPrimary },
  varPrecio:   { fontSize: 13, color: COLORS.primary, fontWeight: '700', marginTop: 2 },
  stepper:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn:     { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  stepBtnText: { color: COLORS.white, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  stepNum:     { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, minWidth: 24, textAlign: 'center' },
  footer:      { paddingHorizontal: 20, paddingTop: 16 },
  totalTxt:    { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 12 },
  confirmBtn:  { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  confirmBtnDisabled: { backgroundColor: COLORS.grayMid },
  confirmBtnText:     { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  cancelBtn:      { alignItems: 'center', paddingVertical: 8 },
  cancelBtnText:  { fontSize: 14, color: COLORS.textSecondary },
  cantRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  cantBtn:        { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  cantBtnDisabled:{ backgroundColor: COLORS.grayMid },
  cantBtnTxt:     { color: COLORS.white, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  cantTxt:        { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, minWidth: 110, textAlign: 'center' },
  mediaBtn:            { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: COLORS.primary + '15', borderWidth: 1.5, borderColor: COLORS.primary },
  mediaBtnDisabled:    { backgroundColor: COLORS.grayLight, borderColor: COLORS.grayMid },
  mediaBtnTxt:         { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  mediaBtnTxtDisabled: { color: COLORS.gray },
  contadorBox:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 },
  contadorTxt:    { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  restantesTxt:   { fontSize: 13, color: COLORS.textSecondary },
  rowRight:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quickBtns:         { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quickBtn:           { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, borderWidth: 1.5, borderColor: COLORS.primary },
  quickBtnActivo:     { backgroundColor: COLORS.primary },
  quickBtnDisabled:   { borderColor: COLORS.grayMid },
  quickBtnTxt:        { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  quickBtnTxtActivo:  { color: COLORS.white },
  quickBtnTxtDisabled:{ color: COLORS.grayMid },
  rellenarBtn:       { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, borderWidth: 1.5, borderColor: COLORS.success, backgroundColor: COLORS.success + '15' },
  rellenarBtnTxt:    { fontSize: 12, fontWeight: '700', color: COLORS.success },
});

/* â”€â”€â”€ Peso modal styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const pv = StyleSheet.create({
  overlay:      { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 36, maxHeight: '60%' },
  handle:       { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginTop: 10, marginBottom: 16 },
  titulo:       { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, paddingHorizontal: 24, marginBottom: 4 },
  precioUnit:   { fontSize: 14, color: COLORS.textSecondary, paddingHorizontal: 24, marginBottom: 28 },
  stepperRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24, marginBottom: 20 },
  stepBtn:      { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  stepBtnDisabled: { backgroundColor: COLORS.grayMid },
  stepBtnTxt:   { color: COLORS.white, fontSize: 28, lineHeight: 34, fontWeight: '700' },
  pesoTxt:      { fontSize: 26, fontWeight: '800', color: COLORS.textPrimary, minWidth: 110, textAlign: 'center' },
  subtotalTxt:  { fontSize: 16, fontWeight: '700', color: COLORS.primary, textAlign: 'center', marginBottom: 28 },
  footer:       { paddingHorizontal: 24 },
  confirmBtn:   { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  confirmBtnTxt:{ color: COLORS.white, fontSize: 16, fontWeight: '800' },
  cancelBtn:    { alignItems: 'center', paddingVertical: 10 },
  cancelBtnTxt: { fontSize: 14, color: COLORS.textSecondary },
});

export default ComercioDetalleScreen;
