import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, SectionList, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, ActivityIndicator, Switch, Image,
  ScrollView, Modal, TextInput, KeyboardAvoidingView, Platform,
  DeviceEventEmitter,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faPenToSquare, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { productosAPI, comerciosAPI, dashboardAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const FORM_VACIO = {
  nombre: '', descripcion: '', precio: '', categoriaId: null,
  disponible: true, permiteMedia: false, tiempoPreparacion: '',
  tieneVariantes: false, precioVariable: false, variantes: [], unidadesMaximas: '',
  vendePorPeso: false, unidadPeso: 'kg', pasoPeso: '0.25', pesoMinimo: '',
};

const UNIDADES_PESO = ['kg', 'g', 'L', 'ml', 'unidad'];

const ProductosScreen = ({ navigation }) => {
  const [productos, setProductos]     = useState([]);
  const [categorias, setCategorias]   = useState([]);
  const [comercioId, setComercioId]   = useState(null);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const { bottom: bottomInset } = useLayoutInsets();

  // Modal crear/editar producto
  const [modalVisible, setModalVisible] = useState(false);
  const [editando, setEditando]         = useState(null);
  const [form, setForm]                 = useState(FORM_VACIO);
  const [guardando, setGuardando]       = useState(false);
  const [errors, setErrors]             = useState({});

  // Modal categoría
  const [catModal, setCatModal]         = useState(false);
  const [catModalNombre, setCatModalNombre] = useState('');
  const [catModalEditar, setCatModalEditar] = useState(null);
  const [catGuardando, setCatGuardando] = useState(false);

  // ── Fetch ──────────────────────────────────────────────────────
  const fetchTodo = async () => {
    try {
      const [prodRes, dashRes] = await Promise.all([
        productosAPI.misComercioProd(),
        dashboardAPI.comercio(),
      ]);
      setProductos(prodRes.data);
      const cid = dashRes.data.comercio?.id;
      setComercioId(cid);
      if (cid) {
        const catRes = await comerciosAPI.listarCategorias(cid);
        setCategorias(catRes.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchTodo(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchTodo(); }, []);

  // ── Sections ───────────────────────────────────────────────────
  const sections = useMemo(() => {
    const result = categorias
      .map(cat => ({
        title: cat.nombre,
        catId: cat.id,
        data: productos.filter(p => p.categoriaId === cat.id),
      }))
      .filter(s => s.data.length > 0);
    const sinCat = productos.filter(p => !p.categoriaId);
    if (sinCat.length > 0) result.push({ title: 'Sin categoría', catId: null, data: sinCat });
    return result;
  }, [productos, categorias]);

  // ── Form helpers ───────────────────────────────────────────────
  const set = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: undefined }));
  };

  const agregarVariante = () => setForm(f => ({ ...f, variantes: [...f.variantes, { nombre: '', precio: '' }] }));

  const setVariante = (idx, campo, valor) =>
    setForm(f => ({ ...f, variantes: f.variantes.map((v, i) => i === idx ? { ...v, [campo]: valor } : v) }));

  const eliminarVariante = (idx) =>
    setForm(f => ({ ...f, variantes: f.variantes.filter((_, i) => i !== idx) }));

  // ── Categorías ─────────────────────────────────────────────────
  const abrirCrearCategoria = () => {
    setCatModalNombre('');
    setCatModalEditar(null);
    setCatModal(true);
  };

  const abrirEditarCategoria = (cat) => {
    setCatModalNombre(cat.nombre);
    setCatModalEditar(cat);
    setCatModal(true);
  };

  const guardarCategoria = async () => {
    if (!catModalNombre.trim()) return;
    setCatGuardando(true);
    try {
      if (catModalEditar) {
        await comerciosAPI.editarCategoria(catModalEditar.id, { nombre: catModalNombre.trim() });
        setCategorias(prev => prev.map(c =>
          c.id === catModalEditar.id ? { ...c, nombre: catModalNombre.trim() } : c
        ));
      } else {
        const { data } = await comerciosAPI.crearCategoria(comercioId, { nombre: catModalNombre.trim() });
        setCategorias(prev => [...prev, data]);
      }
      setCatModal(false);
    } catch {
      Alert.alert('Error', 'No se pudo guardar la categoría');
    } finally {
      setCatGuardando(false);
    }
  };

  const eliminarCategoria = (cat) => {
    Alert.alert(`Eliminar "${cat.nombre}"`, 'Los productos de esta categoría quedarán sin categoría.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar', style: 'destructive',
        onPress: async () => {
          try {
            await comerciosAPI.eliminarCategoria(cat.id);
            setCategorias(prev => prev.filter(c => c.id !== cat.id));
            setProductos(prev => prev.map(p =>
              p.categoriaId === cat.id ? { ...p, categoriaId: null, categoria: null } : p
            ));
          } catch {
            Alert.alert('Error', 'No se pudo eliminar la categoría');
          }
        },
      },
    ]);
  };

  // ── CRUD productos ─────────────────────────────────────────────
  const abrirCrear = () => {
    setEditando(null);
    setForm(FORM_VACIO);
    setErrors({});
    setModalVisible(true);
  };

  const abrirEditar = (producto) => {
    setEditando(producto);
    setForm({
      nombre:            producto.nombre || '',
      descripcion:       producto.descripcion || '',
      precio:            String(producto.precio ?? ''),
      categoriaId:       producto.categoriaId || null,
      disponible:        producto.disponible !== false,
      permiteMedia:      producto.permiteMedia === true,
      tiempoPreparacion: producto.tiempoPreparacion ? String(producto.tiempoPreparacion) : '',
      tieneVariantes:    producto.tieneVariantes || false,
      precioVariable:    producto.precioVariable || false,
      variantes:         (producto.variantes || []).map(v => ({ id: v.id, nombre: v.nombre, precio: v.precio ? String(v.precio) : '' })),
      unidadesMaximas:   producto.unidadesMaximas ? String(producto.unidadesMaximas) : '',
      vendePorPeso:      producto.vendePorPeso === true,
      unidadPeso:        producto.unidadPeso || 'kg',
      pasoPeso:          producto.pasoPeso ? String(producto.pasoPeso) : '0.25',
      pesoMinimo:        producto.pesoMinimo ? String(producto.pesoMinimo) : '',
    });
    setErrors({});
    setModalVisible(true);
  };

  const validar = () => {
    const e = {};
    if (!form.nombre.trim()) e.nombre = 'El nombre es requerido';
    if (form.vendePorPeso) {
      const p = parseFloat(form.precio);
      if (!form.precio || isNaN(p) || p <= 0) e.precio = 'Ingresá el precio por unidad (ej: precio por kg)';
      const paso = parseFloat(form.pasoPeso);
      if (!form.pasoPeso || isNaN(paso) || paso <= 0) e.pasoPeso = 'El paso debe ser mayor a 0';
    } else if (form.precioVariable) {
      const variantesConPrecio = form.variantes.filter(v => v.nombre.trim() && parseFloat(v.precio) > 0);
      if (!variantesConPrecio.length) e.precio = 'Con precio por variante, cada variante necesita un precio mayor a $0';
    } else {
      const p = parseFloat(form.precio);
      if (!form.precio || isNaN(p) || p <= 0) e.precio = 'Ingresá un precio válido mayor a $0';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const guardar = async () => {
    if (!validar()) return;
    setGuardando(true);
    try {
      const variantesLimpias = form.tieneVariantes
        ? form.variantes
            .filter(v => v.nombre.trim())
            .map((v, i) => ({
              nombre: v.nombre.trim(),
              orden: i,
              precio: form.precioVariable && v.precio ? parseFloat(v.precio) : null,
            }))
        : [];

      const esPeso    = form.vendePorPeso;
      const precioBase = form.precioVariable ? 0 : parseFloat(form.precio);

      const payload = {
        nombre:            form.nombre.trim(),
        descripcion:       form.descripcion.trim(),
        precio:            precioBase,
        categoriaId:       form.categoriaId || null,
        disponible:        form.disponible,
        // vendePorPeso es incompatible con permiteMedia y tieneVariantes
        permiteMedia:      (esPeso || form.precioVariable) ? false : form.permiteMedia,
        tiempoPreparacion: form.tiempoPreparacion ? parseInt(form.tiempoPreparacion, 10) : null,
        tieneVariantes:    esPeso ? false : form.tieneVariantes,
        precioVariable:    (!esPeso && form.tieneVariantes) ? form.precioVariable : false,
        unidadesMaximas:   (!esPeso && form.tieneVariantes && !form.precioVariable && form.unidadesMaximas) ? parseInt(form.unidadesMaximas, 10) : null,
        vendePorPeso:      esPeso,
        unidadPeso:        esPeso ? (form.unidadPeso || 'kg') : null,
        pasoPeso:          esPeso ? (parseFloat(form.pasoPeso) || 0.25) : null,
        pesoMinimo:        (esPeso && form.pesoMinimo) ? parseFloat(form.pesoMinimo) : null,
      };

      if (editando) {
        const { data } = await productosAPI.actualizar(editando.id, payload);
        if (form.tieneVariantes) {
          await productosAPI.actualizarVariantes(editando.id, variantesLimpias);
        }
        const catObj = categorias.find(c => c.id === data.categoriaId) || null;
        setProductos(prev => prev.map(p =>
          p.id === editando.id ? { ...p, ...data, categoria: catObj, variantes: form.tieneVariantes ? variantesLimpias : [] } : p
        ));
      } else {
        const { data } = await productosAPI.crear({ ...payload, comercioId });
        if (form.tieneVariantes && variantesLimpias.length > 0) {
          await productosAPI.actualizarVariantes(data.id, variantesLimpias);
        }
        const catObj = categorias.find(c => c.id === data.categoriaId) || null;
        setProductos(prev => [{ ...data, categoria: catObj, variantes: variantesLimpias }, ...prev]);
      }
      setModalVisible(false);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el producto');
    } finally {
      setGuardando(false);
    }
  };

  const eliminarProducto = (producto) => {
    Alert.alert(`Eliminar "${producto.nombre}"`, 'Esta acción no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar', style: 'destructive',
        onPress: async () => {
          try {
            await productosAPI.eliminar(producto.id);
            setProductos(prev => prev.filter(p => p.id !== producto.id));
          } catch {
            Alert.alert('Error', 'No se pudo eliminar el producto');
          }
        },
      },
    ]);
  };

  const toggleDisponible = async (producto) => {
    try {
      await productosAPI.actualizar(producto.id, { disponible: !producto.disponible });
      setProductos(prev => prev.map(p => p.id === producto.id ? { ...p, disponible: !p.disponible } : p));
    } catch {
      Alert.alert('Error', 'No se pudo actualizar el producto');
    }
  };

  const cambiarCategoria = (producto) => {
    const opciones = [
      { text: 'Sin categoría', onPress: () => asignarCategoria(producto, null) },
      ...categorias.map(c => ({ text: c.nombre, onPress: () => asignarCategoria(producto, c) })),
      { text: 'Cancelar', style: 'cancel' },
    ];
    Alert.alert('Categoría del producto', producto.nombre, opciones);
  };

  const asignarCategoria = async (producto, cat) => {
    try {
      await productosAPI.actualizar(producto.id, { categoriaId: cat?.id || null });
      setProductos(prev => prev.map(p =>
        p.id === producto.id ? { ...p, categoriaId: cat?.id || null, categoria: cat } : p
      ));
    } catch {
      Alert.alert('Error', 'No se pudo cambiar la categoría');
    }
  };

  const subirFoto = async (producto) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para subir fotos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [1, 1], quality: 0.7,
    });
    if (result.canceled) return;

    const asset = result.assets[0];
    setUploadingId(producto.id);
    try {
      const formData = new FormData();
      formData.append('foto', { uri: asset.uri, type: asset.mimeType || 'image/jpeg', name: `producto-${producto.id}.jpg` });
      const { data: uploadData } = await productosAPI.subirFoto(formData);
      await productosAPI.actualizar(producto.id, { foto: uploadData.url });
      setProductos(prev => prev.map(p => p.id === producto.id ? { ...p, foto: uploadData.url } : p));
    } catch {
      Alert.alert('Error', 'No se pudo subir la foto. Intentá de nuevo.');
    } finally {
      setUploadingId(null);
    }
  };

  // ── Scroll to top ──────────────────────────────────────────────
  const listRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      try {
        listRef.current?.scrollToLocation({ sectionIndex: 0, itemIndex: 0, animated: true, viewOffset: 200 });
      } catch {}
    });
    return () => sub.remove();
  }, []);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  // ── Product card render ────────────────────────────────────────
  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <TouchableOpacity style={styles.fotoBtn} onPress={() => subirFoto(item)} disabled={uploadingId === item.id}>
        {uploadingId === item.id ? (
          <ActivityIndicator size="small" color={COLORS.primary} />
        ) : item.foto ? (
          <Image source={{ uri: item.foto }} style={styles.fotoImg} />
        ) : (
          <Text style={styles.fotoPlaceholder}>📷</Text>
        )}
      </TouchableOpacity>

      <View style={styles.cardLeft}>
        <Text style={styles.productNombre}>{item.nombre}</Text>
        {item.tieneVariantes && item.variantes?.length > 0 && (
          <Text style={styles.variantesHint}>
            🎨 {item.variantes.map(v => v.nombre).join(', ')}
          </Text>
        )}
        <TouchableOpacity
          onPress={() => categorias.length > 0 ? cambiarCategoria(item) : null}
          disabled={categorias.length === 0}
        >
          <Text style={[styles.productCat, item.categoria && styles.productCatActiva]}>
            {item.categoria ? item.categoria.nombre : categorias.length > 0 ? 'Sin categoría ›' : ''}
          </Text>
        </TouchableOpacity>
        <Text style={styles.productPrecio}>
          {item.vendePorPeso ? `$${fp(item.precio)}/${item.unidadPeso || 'kg'}` : `$${fp(item.precio)}`}
        </Text>
      </View>

      <View style={styles.cardRight}>
        <Text style={styles.switchLabel}>{item.disponible ? 'Activo' : 'Pausado'}</Text>
        <Switch
          value={item.disponible}
          onValueChange={() => toggleDisponible(item)}
          trackColor={{ false: COLORS.grayMid, true: COLORS.success + '80' }}
          thumbColor={item.disponible ? COLORS.success : COLORS.gray}
        />
        <View style={styles.cardBtns}>
          <TouchableOpacity style={styles.editBtn} onPress={() => abrirEditar(item)}>
            <FontAwesomeIcon icon={faPenToSquare} size={16} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.delBtn} onPress={() => eliminarProducto(item)}>
            <FontAwesomeIcon icon={faTrashCan} size={16} color={COLORS.error} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderSectionHeader = ({ section }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderTxt}>{section.title}</Text>
    </View>
  );

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Mis productos</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.importBtn} onPress={() => navigation.navigate('Cupones')}>
            <Text style={styles.importBtnTxt}>🎟️ Cupones</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.importBtn} onPress={() => navigation.navigate('ImportarProductos')}>
            <Text style={styles.importBtnTxt}>Importar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={abrirCrear}>
            <Text style={styles.addBtnTxt}>+ Nuevo</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Categorías */}
      <View style={styles.catSection}>
        <Text style={styles.catSectionTitle}>Categorías</Text>
        <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScroll}>
          {categorias.map(cat => (
            <View key={cat.id} style={styles.catChip}>
              <TouchableOpacity onPress={() => abrirEditarCategoria(cat)}>
                <Text style={styles.catChipTxt}>{cat.nombre}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => eliminarCategoria(cat)} style={styles.catChipDel}>
                <Text style={styles.catChipDelTxt}>×</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity style={styles.catAddBtn} onPress={abrirCrearCategoria}>
            <Text style={styles.catAddBtnTxt}>+ Agregar</Text>
          </TouchableOpacity>
        </ScrollView>
        {categorias.length > 0 && (
          <Text style={styles.catHint}>Tocá el nombre para editar · × para eliminar</Text>
        )}
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <SectionList keyboardShouldPersistTaps="handled"
        ref={listRef}
        ListHeaderComponent={listHeader}
        sections={sections}
        keyExtractor={p => p.id}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>🍕</Text>
            <Text style={styles.emptyTitle}>No hay productos</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={abrirCrear}>
              <Text style={styles.emptyBtnTxt}>+ Crear primer producto</Text>
            </TouchableOpacity>
          </View>
        }
        stickySectionHeadersEnabled={false}
      />

      {/* ── Modal crear / editar producto ─────────────────────── */}
      <Modal visible={modalVisible} animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{editando ? 'Editar producto' : 'Nuevo producto'}</Text>
              <TouchableOpacity onPress={guardar} disabled={guardando}>
                <Text style={[styles.saveBtn, guardando && { opacity: 0.5 }]}>
                  {guardando ? 'Guardando...' : 'Guardar'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">

              <View style={styles.field}>
                <Text style={styles.label}>Nombre *</Text>
                <TextInput
                  style={[styles.input, errors.nombre && styles.inputError]}
                  value={form.nombre}
                  onChangeText={v => set('nombre', v)}
                  placeholder="Ej: Pizza Mozzarella"
                  placeholderTextColor={COLORS.gray}
                />
                {errors.nombre && <Text style={styles.errorTxt}>{errors.nombre}</Text>}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Descripción</Text>
                <TextInput
                  style={[styles.input, styles.inputMulti]}
                  value={form.descripcion}
                  onChangeText={v => set('descripcion', v)}
                  placeholder="Ingredientes, tamaño, etc."
                  placeholderTextColor={COLORS.gray}
                  multiline numberOfLines={3}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Tiempo de preparación (minutos)</Text>
                <TextInput
                  style={styles.input}
                  value={form.tiempoPreparacion}
                  onChangeText={v => set('tiempoPreparacion', v.replace(/\D/g, ''))}
                  placeholder="Ej: 25"
                  placeholderTextColor={COLORS.gray}
                  keyboardType="number-pad"
                />
              </View>

              {categorias.length > 0 && (
                <View style={styles.field}>
                  <Text style={styles.label}>Categoría</Text>
                  <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catPickerScroll}>
                    <TouchableOpacity
                      style={[styles.catPickerChip, !form.categoriaId && styles.catPickerChipActive]}
                      onPress={() => set('categoriaId', null)}
                    >
                      <Text style={[styles.catPickerTxt, !form.categoriaId && styles.catPickerTxtActive]}>Sin categoría</Text>
                    </TouchableOpacity>
                    {categorias.map(c => (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.catPickerChip, form.categoriaId === c.id && styles.catPickerChipActive]}
                        onPress={() => set('categoriaId', c.id)}
                      >
                        <Text style={[styles.catPickerTxt, form.categoriaId === c.id && styles.catPickerTxtActive]}>{c.nombre}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={styles.field}>
                <View style={styles.switchRow}>
                  <Text style={styles.label}>Disponible</Text>
                  <Switch
                    value={form.disponible}
                    onValueChange={v => set('disponible', v)}
                    trackColor={{ false: COLORS.grayMid, true: COLORS.success + '80' }}
                    thumbColor={form.disponible ? COLORS.success : COLORS.gray}
                  />
                </View>
                <Text style={styles.switchHint}>
                  {form.disponible ? 'El producto aparecerá en el menú' : 'El producto estará oculto en el menú'}
                </Text>
              </View>

              {/* Media porción — oculto si vende por peso */}
              {!form.vendePorPeso && (
                <View style={styles.field}>
                  <View style={styles.switchRow}>
                    <Text style={styles.label}>Permite media porción</Text>
                    <Switch
                      value={form.permiteMedia}
                      onValueChange={v => set('permiteMedia', v)}
                      trackColor={{ false: COLORS.grayMid, true: COLORS.primary + '80' }}
                      thumbColor={form.permiteMedia ? COLORS.primary : COLORS.gray}
                    />
                  </View>
                  <Text style={styles.switchHint}>
                    {form.permiteMedia ? 'Los clientes podrán pedir ½ porción' : 'Solo se vende en porciones enteras'}
                  </Text>
                </View>
              )}

              {/* Vender por peso */}
              <View style={styles.field}>
                <View style={styles.switchRow}>
                  <Text style={styles.label}>Vender por peso / volumen</Text>
                  <Switch
                    value={form.vendePorPeso}
                    onValueChange={v => set('vendePorPeso', v)}
                    trackColor={{ false: COLORS.grayMid, true: COLORS.warning + '80' }}
                    thumbColor={form.vendePorPeso ? COLORS.warning : COLORS.gray}
                  />
                </View>
                <Text style={styles.switchHint}>
                  {form.vendePorPeso
                    ? 'El cliente elige la cantidad (ej: 500 g, 1 kg)'
                    : 'Activar para productos como carne, queso, etc.'}
                </Text>

                {form.vendePorPeso && (
                  <View style={styles.pesoBox}>
                    {/* Unidad */}
                    <Text style={[styles.label, { marginTop: 14, marginBottom: 8 }]}>Unidad de medida</Text>
                    <View style={styles.unidadRow}>
                      {UNIDADES_PESO.map(u => (
                        <TouchableOpacity
                          key={u}
                          style={[styles.unidadChip, form.unidadPeso === u && styles.unidadChipActivo]}
                          onPress={() => set('unidadPeso', u)}
                        >
                          <Text style={[styles.unidadChipTxt, form.unidadPeso === u && styles.unidadChipTxtActivo]}>{u}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Precio por unidad */}
                    <Text style={[styles.label, { marginTop: 14 }]}>Precio por {form.unidadPeso} ($) *</Text>
                    <TextInput
                      style={[styles.input, { marginTop: 6 }, errors.precio && styles.inputError]}
                      value={form.precio}
                      onChangeText={v => set('precio', v)}
                      placeholder={`Ej: 1200 (precio por ${form.unidadPeso})`}
                      placeholderTextColor={COLORS.gray}
                      keyboardType="numeric"
                    />
                    {errors.precio && <Text style={styles.errorTxt}>{errors.precio}</Text>}

                    {/* Paso */}
                    <Text style={[styles.label, { marginTop: 14 }]}>Incremento ({form.unidadPeso}) *</Text>
                    <TextInput
                      style={[styles.input, { marginTop: 6 }, errors.pasoPeso && styles.inputError]}
                      value={form.pasoPeso}
                      onChangeText={v => set('pasoPeso', v)}
                      placeholder={`Ej: 0.25 → el cliente elige 0.25, 0.5, 0.75 ${form.unidadPeso}...`}
                      placeholderTextColor={COLORS.gray}
                      keyboardType="decimal-pad"
                    />
                    {errors.pasoPeso && <Text style={styles.errorTxt}>{errors.pasoPeso}</Text>}

                    {/* Mínimo opcional */}
                    <Text style={[styles.label, { marginTop: 14 }]}>Pedido mínimo ({form.unidadPeso}) <Text style={{ fontWeight: '400', color: COLORS.gray }}>(opcional)</Text></Text>
                    <TextInput
                      style={[styles.input, { marginTop: 6 }]}
                      value={form.pesoMinimo}
                      onChangeText={v => set('pesoMinimo', v)}
                      placeholder={`Ej: 0.5 — si vacío, usa el peso mínimo del paso`}
                      placeholderTextColor={COLORS.gray}
                      keyboardType="decimal-pad"
                    />
                  </View>
                )}
              </View>

              {/* Precio — oculto si precioVariable o si vendePorPeso (ya se muestra arriba) */}
              {!form.precioVariable && !form.vendePorPeso && (
                <View style={styles.field}>
                  <Text style={styles.label}>Precio ($) *</Text>
                  <TextInput
                    style={[styles.input, errors.precio && styles.inputError]}
                    value={form.precio}
                    onChangeText={v => set('precio', v)}
                    placeholder="Ej: 3500"
                    placeholderTextColor={COLORS.gray}
                    keyboardType="numeric"
                  />
                  {errors.precio && <Text style={styles.errorTxt}>{errors.precio}</Text>}
                </View>
              )}

              {/* Variantes — ocultas si vende por peso */}
              {!form.vendePorPeso && <View style={styles.field}>
                <View style={styles.switchRow}>
                  <Text style={styles.label}>Tiene variantes</Text>
                  <Switch
                    value={form.tieneVariantes}
                    onValueChange={v => { set('tieneVariantes', v); if (!v) set('precioVariable', false); }}
                    trackColor={{ false: COLORS.grayMid, true: COLORS.primary + '80' }}
                    thumbColor={form.tieneVariantes ? COLORS.primary : COLORS.gray}
                  />
                </View>
                <Text style={styles.switchHint}>
                  {form.tieneVariantes ? 'El cliente elegirá la cantidad de cada variante' : 'Sabores, tamaños, rellenos, etc.'}
                </Text>

                {form.tieneVariantes && (
                  <View style={styles.variantesContainer}>

                    {/* Toggle precio por variante */}
                    <View style={[styles.switchRow, { marginBottom: 8 }]}>
                      <Text style={styles.label}>Precio por variante</Text>
                      <Switch
                        value={form.precioVariable}
                        onValueChange={v => set('precioVariable', v)}
                        trackColor={{ false: COLORS.grayMid, true: COLORS.secondary + '80' }}
                        thumbColor={form.precioVariable ? COLORS.secondary : COLORS.gray}
                      />
                    </View>
                    <Text style={[styles.switchHint, { marginBottom: 12 }]}>
                      {form.precioVariable
                        ? 'Cada variante tiene su propio precio (ej: Coca 500ml $1500, 1L $2500)'
                        : 'Todas las variantes comparten el mismo precio (ej: docena de empanadas)'}
                    </Text>

                    {form.variantes.map((v, i) => (
                      <View key={i} style={styles.varianteRow}>
                        <TextInput
                          style={[styles.input, styles.varianteInput]}
                          value={v.nombre}
                          onChangeText={n => setVariante(i, 'nombre', n)}
                          placeholder={`Variante ${i + 1} (ej: Carne)`}
                          placeholderTextColor={COLORS.gray}
                        />
                        {form.precioVariable && (
                          <TextInput
                            style={[styles.input, styles.variantePrecioInput]}
                            value={v.precio}
                            onChangeText={p => setVariante(i, 'precio', p)}
                            placeholder="$"
                            placeholderTextColor={COLORS.gray}
                            keyboardType="numeric"
                          />
                        )}
                        <TouchableOpacity style={styles.varianteDelBtn} onPress={() => eliminarVariante(i)}>
                          <Text style={styles.varianteDelTxt}>×</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                    {errors.precio && <Text style={styles.errorTxt}>{errors.precio}</Text>}
                    <TouchableOpacity style={styles.varianteAddBtn} onPress={agregarVariante}>
                      <Text style={styles.varianteAddTxt}>+ Agregar variante</Text>
                    </TouchableOpacity>

                    {/* Unidades máximas — solo para mismo precio */}
                    {!form.precioVariable && (
                      <View style={styles.unidadesBox}>
                        <Text style={styles.unidadesLabel}>Unidades máximas</Text>
                        <TextInput
                          style={[styles.input, styles.unidadesInput]}
                          value={form.unidadesMaximas}
                          onChangeText={v => set('unidadesMaximas', v.replace(/\D/g, ''))}
                          placeholder="Ej: 12 (docena)"
                          placeholderTextColor={COLORS.gray}
                          keyboardType="number-pad"
                        />
                        <Text style={styles.unidadesHint}>
                          Total de unidades que el cliente distribuye entre las variantes. Dejá vacío si no aplica.
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>}

            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal categoría ────────────────────────────────────── */}
      <Modal visible={catModal} transparent animationType="slide" onRequestClose={() => setCatModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.catModalOverlay}>
          <View style={[styles.catModalBox, { paddingBottom: 40 + bottomInset }]}>
            <Text style={styles.catModalTitle}>
              {catModalEditar ? 'Editar categoría' : 'Nueva categoría'}
            </Text>
            <TextInput
              style={styles.catModalInput}
              value={catModalNombre}
              onChangeText={setCatModalNombre}
              placeholder="Ej: Pizzas, Empanadas, Bebidas..."
              placeholderTextColor={COLORS.gray}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={guardarCategoria}
            />
            <View style={styles.catModalBtns}>
              <TouchableOpacity style={styles.catModalCancelBtn} onPress={() => setCatModal(false)}>
                <Text style={styles.catModalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.catModalConfirmBtn, catGuardando && { opacity: 0.6 }]}
                onPress={guardarCategoria}
                disabled={catGuardando}
              >
                <Text style={styles.catModalConfirmTxt}>{catGuardando ? 'Guardando...' : 'Guardar'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:         { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  headerTitle:    { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  headerActions:  { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  importBtn:      { backgroundColor: COLORS.white, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.primary },
  importBtnTxt:   { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  addBtn:         { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  addBtnTxt:      { color: COLORS.white, fontWeight: '700', fontSize: 14 },
  // Categorías header
  catSection:     { backgroundColor: COLORS.white, paddingVertical: 12, marginBottom: 4, elevation: 1 },
  catSectionTitle:{ fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', paddingHorizontal: 16, marginBottom: 8 },
  catScroll:      { paddingHorizontal: 16, gap: 8 },
  catChip:        { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.primary + '15', borderRadius: 20, paddingVertical: 6, paddingLeft: 12, paddingRight: 8, borderWidth: 1, borderColor: COLORS.primary + '40' },
  catChipTxt:     { fontSize: 13, fontWeight: '600', color: COLORS.primary, marginRight: 4 },
  catChipDel:     { width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.primary + '30', justifyContent: 'center', alignItems: 'center' },
  catChipDelTxt:  { fontSize: 14, color: COLORS.primary, fontWeight: '800', lineHeight: 18 },
  catAddBtn:      { backgroundColor: COLORS.grayLight, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 14, borderWidth: 1, borderColor: COLORS.grayMid, borderStyle: 'dashed' },
  catAddBtnTxt:   { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  catHint:        { fontSize: 11, color: COLORS.textSecondary, paddingHorizontal: 16, marginTop: 8 },
  // SectionList
  list:           { paddingBottom: 24 },
  sectionHeader:  { backgroundColor: COLORS.grayLight, paddingHorizontal: 16, paddingVertical: 8 },
  sectionHeaderTxt: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, textTransform: 'uppercase', letterSpacing: 0.5 },
  // Product card
  card:           { backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, flexDirection: 'row', alignItems: 'center', gap: 12 },
  fotoBtn:        { width: 56, height: 56, borderRadius: 10, backgroundColor: COLORS.grayLight, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  fotoImg:        { width: 56, height: 56 },
  fotoPlaceholder:{ fontSize: 24 },
  cardLeft:       { flex: 1 },
  productNombre:  { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  variantesHint:  { fontSize: 11, color: COLORS.textSecondary, marginTop: 2, fontStyle: 'italic' },
  productCat:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  productCatActiva: { color: COLORS.primary, fontWeight: '600' },
  productPrecio:  { fontSize: 15, fontWeight: '800', color: COLORS.primary, marginTop: 6 },
  cardRight:      { alignItems: 'center', gap: 6 },
  switchLabel:    { fontSize: 11, color: COLORS.textSecondary },
  cardBtns:       { flexDirection: 'row', gap: 6, marginTop: 4 },
  editBtn:        { width: 32, height: 32, borderRadius: 8, backgroundColor: COLORS.primary + '15', justifyContent: 'center', alignItems: 'center' },
  delBtn:         { width: 32, height: 32, borderRadius: 8, backgroundColor: COLORS.error + '15', justifyContent: 'center', alignItems: 'center' },
  empty:          { alignItems: 'center', paddingTop: 80 },
  emptyEmoji:     { fontSize: 52 },
  emptyTitle:     { fontSize: 18, fontWeight: '600', color: COLORS.textSecondary, marginTop: 14 },
  emptyBtn:       { marginTop: 20, backgroundColor: COLORS.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 20 },
  emptyBtnTxt:    { color: COLORS.white, fontWeight: '700', fontSize: 15 },
  // Modal producto
  modalContainer: { flex: 1, backgroundColor: COLORS.background },
  modalHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid },
  modalTitle:     { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  cancelBtn:      { fontSize: 15, color: COLORS.textSecondary, width: 70 },
  saveBtn:        { fontSize: 15, fontWeight: '700', color: COLORS.primary, width: 70, textAlign: 'right' },
  modalScroll:    { padding: 20, paddingBottom: 60 },
  field:          { marginBottom: 20 },
  label:          { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6 },
  input:          { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary },
  inputMulti:     { minHeight: 80, textAlignVertical: 'top' },
  inputError:     { borderColor: COLORS.error },
  errorTxt:       { fontSize: 12, color: COLORS.error, marginTop: 4 },
  switchRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  switchHint:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  catPickerScroll:  { gap: 8, paddingBottom: 4 },
  catPickerChip:    { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white },
  catPickerChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  catPickerTxt:     { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  catPickerTxtActive: { color: COLORS.primary },
  // Variantes en el form
  variantesContainer: { marginTop: 12, gap: 8 },
  varianteRow:        { flexDirection: 'row', alignItems: 'center', gap: 8 },
  varianteInput:      { flex: 1, marginBottom: 0 },
  varianteDelBtn:     { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.error + '20', justifyContent: 'center', alignItems: 'center' },
  varianteDelTxt:     { fontSize: 22, color: COLORS.error, fontWeight: '700', lineHeight: 26 },
  varianteAddBtn:     { paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: COLORS.primary + '60', borderRadius: 10, borderStyle: 'dashed', marginTop: 4 },
  varianteAddTxt:     { fontSize: 14, color: COLORS.primary, fontWeight: '600' },
  // Peso / volumen
  pesoBox:            { marginTop: 4, padding: 14, backgroundColor: COLORS.warning + '08', borderRadius: 10, borderWidth: 1, borderColor: COLORS.warning + '40' },
  unidadRow:          { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unidadChip:         { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white },
  unidadChipActivo:   { borderColor: COLORS.warning, backgroundColor: COLORS.warning + '15' },
  unidadChipTxt:      { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  unidadChipTxtActivo:{ color: COLORS.warning },
  variantePrecioInput:{ width: 80, marginBottom: 0 },
  // Unidades máximas
  unidadesBox:        { marginTop: 14, padding: 14, backgroundColor: COLORS.primary + '08', borderRadius: 10, borderWidth: 1, borderColor: COLORS.primary + '30' },
  unidadesLabel:      { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 8 },
  unidadesInput:      { backgroundColor: COLORS.white, marginBottom: 0 },
  unidadesHint:       { fontSize: 11, color: COLORS.textSecondary, marginTop: 6, lineHeight: 16 },
  // Modal categoría
  catModalOverlay:    { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  catModalBox:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  catModalTitle:      { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 16 },
  catModalInput:      { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: COLORS.textPrimary, marginBottom: 16 },
  catModalBtns:       { flexDirection: 'row', gap: 12 },
  catModalCancelBtn:  { flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid, alignItems: 'center' },
  catModalCancelTxt:  { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  catModalConfirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center' },
  catModalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
});

export default ProductosScreen;
