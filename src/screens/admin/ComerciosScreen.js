import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Modal,
  TextInput, ScrollView, KeyboardAvoidingView, Platform, DeviceEventEmitter,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { comerciosAPI, usuariosAPI, configuracionAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const ESTADO_CONFIG = {
  abierto:  { color: COLORS.success, bg: COLORS.success + '20', label: 'Abierto' },
  cerrado:  { color: '#FF9800',       bg: '#FFF3E0',             label: 'Cerrado' },
  inactivo: { color: COLORS.gray,     bg: '#F5F5F5',             label: 'Inactivo' },
};

const FORM_VACIO = {
  nombre: '', descripcion: '', direccion: '',
  telefono: '', horarioApertura: '', horarioCierre: '', costoEnvio: '', comisionPorcentaje: '',
  instagram: '', facebook: '', whatsapp: '', tiktok: '', web: '',
};

/* Fila de solo lectura para el detalle del comercio/dueño */
const InfoRow = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value || '—'}</Text>
  </View>
);

const AdminComerciosScreen = () => {
  const navigation = useNavigation();
  const [comercios, setComerciosState]   = useState([]);
  const [loading, setLoading]            = useState(true);
  const [refreshing, setRefreshing]      = useState(false);
  const [comisionGlobal, setComisionGlobal] = useState(2);
  const [comisionGlobalInput, setComisionGlobalInput] = useState('2');
  const [guardandoGlobal, setGuardandoGlobal] = useState(false);
  const [costoEnvioGlobal, setCostoEnvioGlobal] = useState(50);
  const [costoEnvioGlobalInput, setCostoEnvioGlobalInput] = useState('50');
  const [guardandoGlobalEnvio, setGuardandoGlobalEnvio] = useState(false);
  const [limpiandoEnvio, setLimpiandoEnvio] = useState(false);
  const [limpiandoComision, setLimpiandoComision] = useState(false);
  const flatListRef = useRef(null);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  // Modal de formulario
  const [modalVisible, setModalVisible]  = useState(false);
  const [editando, setEditando]          = useState(null); // comercio completo si es edición
  const [form, setForm]                  = useState(FORM_VACIO);
  const [guardando, setGuardando]        = useState(false);
  const [errors, setErrors]              = useState({});

  // Picker de propietario
  const [pickerVisible, setPickerVisible] = useState(false);
  const [comerciantes, setComerciantes]   = useState([]);
  const [propietario, setPropietario]     = useState(null); // { id, nombre }

  const fetchComerciosFn = async () => {
    try {
      const { data } = await comerciosAPI.listar({ todos: true });
      setComerciosState(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchComisionGlobalFn = async () => {
    try {
      const { data } = await configuracionAPI.obtener();
      const pct = Number(data.comisionGlobal);
      if (Number.isFinite(pct)) {
        setComisionGlobal(pct);
        setComisionGlobalInput(String(pct));
      }
      const envio = Number(data.costoEnvioGlobal);
      if (Number.isFinite(envio)) {
        setCostoEnvioGlobal(envio);
        setCostoEnvioGlobalInput(String(envio));
      }
    } catch (err) {
      console.error(err);
    }
  };

  useFocusEffect(useCallback(() => { fetchComerciosFn(); fetchComisionGlobalFn(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchComerciosFn(); fetchComisionGlobalFn(); }, []);

  const set = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: undefined }));
  };

  const abrirCrear = async () => {
    setEditando(null);
    setForm(FORM_VACIO);
    setPropietario(null);
    setErrors({});
    // Cargar lista de comerciantes
    try {
      const { data } = await usuariosAPI.listarUsuarios({ rol: 'comerciante' });
      setComerciantes(data.rows || data);
    } catch {
      setComerciantes([]);
    }
    setModalVisible(true);
  };

  const abrirEditar = (comercio) => {
    setEditando(comercio);
    setForm({
      nombre:          comercio.nombre || '',
      descripcion:     comercio.descripcion || '',
      direccion:       comercio.direccion || '',
      telefono:        comercio.telefono || '',
      horarioApertura: comercio.horarioApertura || '',
      horarioCierre:   comercio.horarioCierre || '',
      costoEnvio:          comercio.costoEnvio != null ? String(comercio.costoEnvio) : '',
      comisionPorcentaje:  comercio.comisionPorcentaje != null ? String(comercio.comisionPorcentaje) : '',
      instagram:           comercio.redesSociales?.instagram || '',
      facebook:            comercio.redesSociales?.facebook || '',
      whatsapp:            comercio.redesSociales?.whatsapp || '',
      tiktok:              comercio.redesSociales?.tiktok || '',
      web:                 comercio.redesSociales?.web || '',
    });
    setPropietario(comercio.propietario
      ? { id: comercio.propietario.id, nombre: comercio.propietario.nombre }
      : null
    );
    setErrors({});
    setModalVisible(true);
  };

  const validar = () => {
    const e = {};
    if (editando) {
      if (form.costoEnvio !== '') {
        const envio = parseFloat(form.costoEnvio);
        if (!Number.isFinite(envio) || envio < 0) e.costoEnvio = 'Ingresá un costo válido';
      }
      if (form.comisionPorcentaje !== '') {
        const pct = parseFloat(form.comisionPorcentaje);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) e.comisionPorcentaje = 'Entre 0 y 100';
      }
      setErrors(e);
      return Object.keys(e).length === 0;
    }
    if (!form.nombre.trim())    e.nombre    = 'El nombre es requerido';
    if (!form.direccion.trim()) e.direccion = 'La dirección es requerida';
    if (!propietario) e.propietario = 'Seleccioná un propietario';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const guardar = async () => {
    if (!validar()) return;
    setGuardando(true);
    try {
      const redesSociales = {
        instagram: form.instagram,
        facebook: form.facebook,
        whatsapp: form.whatsapp,
        tiktok: form.tiktok,
        web: form.web,
      };
      if (editando) {
        // El admin puede modificar costo de envío, comisión y redes sociales;
        // el resto de los datos del local es lectura.
        const payload = {
          costoEnvio: form.costoEnvio === '' ? null : parseFloat(form.costoEnvio),
          comisionPorcentaje: form.comisionPorcentaje === '' ? null : parseFloat(form.comisionPorcentaje),
          redesSociales,
        };
        const { data } = await comerciosAPI.actualizar(editando.id, payload);
        setComerciosState(prev => prev.map(c => c.id === editando.id ? { ...c, ...data } : c));
      } else {
        const { data } = await comerciosAPI.crear({ ...form, redesSociales, usuarioId: propietario.id });
        setComerciosState(prev => [data, ...prev]);
      }
      setModalVisible(false);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  const verPerfilDuenio = () => {
    const uid = editando?.propietario?.id;
    if (!uid) return;
    setModalVisible(false);
    // Cerrar el modal nativo antes de navegar para que no quede encima.
    setTimeout(() => navigation.navigate('UsuarioDetalle', { usuarioId: uid }), 250);
  };

  const guardarComisionGlobal = async () => {
    const pct = parseFloat(comisionGlobalInput);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      Alert.alert('Comisión inválida', 'Ingresá un número entre 0 y 100.');
      return;
    }
    setGuardandoGlobal(true);
    try {
      const { data } = await configuracionAPI.actualizarComision(pct);
      const nuevo = Number(data.comisionGlobal);
      setComisionGlobal(nuevo);
      setComisionGlobalInput(String(nuevo));
      await fetchComerciosFn();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar la comisión general');
    } finally {
      setGuardandoGlobal(false);
    }
  };

  const guardarCostoEnvioGlobal = async () => {
    const monto = parseFloat(costoEnvioGlobalInput);
    if (!Number.isFinite(monto) || monto < 0) {
      Alert.alert('Costo inválido', 'Ingresá un número mayor o igual a 0.');
      return;
    }
    setGuardandoGlobalEnvio(true);
    try {
      const { data } = await configuracionAPI.actualizarCostoEnvio(monto);
      const nuevo = Number(data.costoEnvioGlobal);
      setCostoEnvioGlobal(nuevo);
      setCostoEnvioGlobalInput(String(nuevo));
      await fetchComerciosFn();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el costo de envío general');
    } finally {
      setGuardandoGlobalEnvio(false);
    }
  };

  const limpiarCostosEnvio = () => {
    Alert.alert(
      'Limpiar costos de envío',
      'Todos los comercios van a pasar a usar el costo de envío general. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpiar',
          style: 'destructive',
          onPress: async () => {
            setLimpiandoEnvio(true);
            try {
              const { data } = await comerciosAPI.resetearCostosEnvio();
              await fetchComerciosFn();
              Alert.alert('Listo', `${data.afectados || 0} comercio(s) pasaron al envío general.`);
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudieron limpiar los costos de envío');
            } finally {
              setLimpiandoEnvio(false);
            }
          },
        },
      ]
    );
  };

  const limpiarComisiones = () => {
    Alert.alert(
      'Limpiar comisiones propias',
      'Todos los comercios van a pasar a usar la comisión general. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpiar',
          style: 'destructive',
          onPress: async () => {
            setLimpiandoComision(true);
            try {
              const { data } = await comerciosAPI.resetearComisiones();
              await fetchComerciosFn();
              Alert.alert('Listo', `${data.afectados || 0} comercio(s) pasaron a la comisión general.`);
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudieron limpiar las comisiones');
            } finally {
              setLimpiandoComision(false);
            }
          },
        },
      ]
    );
  };

  const cambiarEstado = (comercio) => {
    const opciones = ['abierto', 'cerrado', 'inactivo'].filter(e => e !== comercio.estado);
    Alert.alert('Cambiar estado', comercio.nombre, [
      { text: 'Cancelar', style: 'cancel' },
      ...opciones.map(estado => ({
        text: estado.charAt(0).toUpperCase() + estado.slice(1),
        onPress: async () => {
          try {
            await comerciosAPI.cambiarEstado(comercio.id, { estado });
            setComerciosState(prev => prev.map(c => c.id === comercio.id ? { ...c, estado } : c));
          } catch {
            Alert.alert('Error', 'No se pudo cambiar el estado');
          }
        },
      })),
    ]);
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const listHeader = (
    <View>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Comercios</Text>
          <Text style={styles.count}>{comercios.length} total</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={abrirCrear}>
          <Text style={styles.addBtnTxt}>+ Nuevo</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.globalCard}>
        <View style={styles.globalInfo}>
          <Text style={styles.globalTitle}>Comisión general</Text>
          <Text style={styles.globalHint}>
            Se aplica a los comercios sin comisión propia.
          </Text>
        </View>
        <View style={styles.globalRow}>
          <TextInput
            style={styles.globalInput}
            value={comisionGlobalInput}
            onChangeText={setComisionGlobalInput}
            keyboardType="numeric"
            placeholder="2"
            placeholderTextColor={COLORS.gray}
          />
          <Text style={styles.globalPct}>%</Text>
          <TouchableOpacity
            style={[styles.globalSave, guardandoGlobal && { opacity: 0.5 }]}
            onPress={guardarComisionGlobal}
            disabled={guardandoGlobal}
          >
            <Text style={styles.globalSaveTxt}>{guardandoGlobal ? '...' : 'Aplicar'}</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={[styles.globalReset, limpiandoComision && { opacity: 0.5 }]}
          onPress={limpiarComisiones}
          disabled={limpiandoComision}
        >
          <Text style={styles.globalResetTxt}>
            {limpiandoComision ? 'Limpiando...' : 'Limpiar comisiones propias (usar general)'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.globalCard}>
        <View style={styles.globalInfo}>
          <Text style={styles.globalTitle}>Costo de envío general</Text>
          <Text style={styles.globalHint}>
            Se aplica a los comercios sin costo propio.
          </Text>
        </View>
        <View style={styles.globalRow}>
          <Text style={styles.globalPct}>$</Text>
          <TextInput
            style={styles.globalInput}
            value={costoEnvioGlobalInput}
            onChangeText={setCostoEnvioGlobalInput}
            keyboardType="numeric"
            placeholder="50"
            placeholderTextColor={COLORS.gray}
          />
          <TouchableOpacity
            style={[styles.globalSave, guardandoGlobalEnvio && { opacity: 0.5 }]}
            onPress={guardarCostoEnvioGlobal}
            disabled={guardandoGlobalEnvio}
          >
            <Text style={styles.globalSaveTxt}>{guardandoGlobalEnvio ? '...' : 'Aplicar'}</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={[styles.globalReset, limpiandoEnvio && { opacity: 0.5 }]}
          onPress={limpiarCostosEnvio}
          disabled={limpiandoEnvio}
        >
          <Text style={styles.globalResetTxt}>
            {limpiandoEnvio ? 'Limpiando...' : 'Limpiar costos propios (usar general)'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <FlatList keyboardShouldPersistTaps="handled"
        ref={flatListRef}
        ListHeaderComponent={listHeader}
        data={comercios}
        keyExtractor={c => c.id}
        renderItem={({ item }) => {
          const cfg = ESTADO_CONFIG[item.estado] || ESTADO_CONFIG.cerrado;
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => abrirEditar(item)}
              onLongPress={() => cambiarEstado(item)}
            >
              <View style={styles.cardLeft}>
                <Text style={styles.nombre}>{item.nombre}</Text>
                <Text style={styles.propietarioTxt}>
                  {item.propietario?.nombre || '—'}
                </Text>
                <Text style={styles.direccionTxt} numberOfLines={1}>
                  {item.direccion}
                </Text>
                <Text style={styles.envioTxt}>Envío: ${fp(item.costoEnvioEfectivo ?? item.costoEnvio ?? costoEnvioGlobal)}{item.costoEnvio == null ? ' (general)' : ''}  ·  Comisión cliente: {item.comisionPorcentaje != null ? `${item.comisionPorcentaje}%` : `General (${item.comisionPorcentajeEfectivo ?? comisionGlobal}%)`}</Text>
              </View>
              <View style={styles.cardRight}>
                <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
                  <Text style={[styles.estadoText, { color: cfg.color }]}>{cfg.label}</Text>
                </View>
                <Text style={styles.editHint}>Tocar para ver detalle</Text>
              </View>
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
      />

      {/* Modal formulario crear/editar */}
      <Modal visible={modalVisible} animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{editando ? 'Editar comercio' : 'Nuevo comercio'}</Text>
              <TouchableOpacity onPress={guardar} disabled={guardando}>
                <Text style={[styles.saveBtn, guardando && { opacity: 0.5 }]}>
                  {guardando ? 'Guardando...' : 'Guardar'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">

              {/* Propietario — solo al crear */}
              {!editando && (
                <View style={styles.field}>
                  <Text style={styles.label}>Propietario *</Text>
                  <TouchableOpacity
                    style={[styles.pickerRow, errors.propietario && styles.inputError]}
                    onPress={() => setPickerVisible(true)}
                  >
                    <Text style={propietario ? styles.pickerVal : styles.pickerPlaceholder}>
                      {propietario ? propietario.nombre : 'Seleccioná un comerciante'}
                    </Text>
                    <Text style={styles.pickerArrow}>›</Text>
                  </TouchableOpacity>
                  {errors.propietario && <Text style={styles.errorTxt}>{errors.propietario}</Text>}
                </View>
              )}

              {!editando && (
                <>
                  <View style={styles.field}>
                    <Text style={styles.label}>Nombre *</Text>
                    <TextInput style={[styles.input, errors.nombre && styles.inputError]}
                      value={form.nombre} onChangeText={v => set('nombre', v)}
                      placeholder="Ej: Pizza Master" placeholderTextColor={COLORS.gray} />
                    {errors.nombre && <Text style={styles.errorTxt}>{errors.nombre}</Text>}
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>Descripción</Text>
                    <TextInput style={[styles.input, styles.inputMulti]}
                      value={form.descripcion} onChangeText={v => set('descripcion', v)}
                      placeholder="Breve descripción del comercio" placeholderTextColor={COLORS.gray}
                      multiline numberOfLines={3} />
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>Dirección *</Text>
                    <TextInput style={[styles.input, errors.direccion && styles.inputError]}
                      value={form.direccion} onChangeText={v => set('direccion', v)}
                      placeholder="Ej: Av. San Martín 450" placeholderTextColor={COLORS.gray} />
                    {errors.direccion && <Text style={styles.errorTxt}>{errors.direccion}</Text>}
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>Teléfono</Text>
                    <TextInput style={styles.input}
                      value={form.telefono} onChangeText={v => set('telefono', v)}
                      placeholder="Ej: 2390 123456" placeholderTextColor={COLORS.gray}
                      keyboardType="phone-pad" />
                  </View>

                  <View style={styles.row}>
                    <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
                      <Text style={styles.label}>Apertura</Text>
                      <TextInput style={styles.input}
                        value={form.horarioApertura} onChangeText={v => set('horarioApertura', v)}
                        placeholder="11:00" placeholderTextColor={COLORS.gray} />
                    </View>
                    <View style={[styles.field, { flex: 1 }]}>
                      <Text style={styles.label}>Cierre</Text>
                      <TextInput style={styles.input}
                        value={form.horarioCierre} onChangeText={v => set('horarioCierre', v)}
                        placeholder="23:00" placeholderTextColor={COLORS.gray} />
                    </View>
                  </View>
                </>
              )}

              {editando && (
                <>
                  <View style={styles.infoCard}>
                    <Text style={styles.infoCardTitle}>Datos del comercio</Text>
                    <InfoRow label="Nombre"            value={form.nombre} />
                    <InfoRow label="Descripción"       value={form.descripcion} />
                    <InfoRow label="Dirección"         value={form.direccion} />
                    <InfoRow label="Teléfono"          value={form.telefono} />
                    <InfoRow
                      label="Horario"
                      value={(form.horarioApertura || form.horarioCierre)
                        ? `${form.horarioApertura || '—'} a ${form.horarioCierre || '—'}`
                        : ''}
                    />
                  </View>

                  <View style={styles.infoCard}>
                    <Text style={styles.infoCardTitle}>Dueño del local</Text>
                    <InfoRow label="Nombre y apellido" value={editando.propietario?.nombre} />
                    <InfoRow label="Email"             value={editando.propietario?.email} />
                    <InfoRow label="Contacto personal" value={editando.propietario?.telefono} />
                    {editando.propietario?.id && (
                      <TouchableOpacity style={styles.profileLink} onPress={verPerfilDuenio}>
                        <Text style={styles.profileLinkTxt}>Ver perfil del usuario ›</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                </>
              )}

              <Text style={styles.sectionTitle}>Redes sociales</Text>
              {[
                { key: 'instagram', label: 'Instagram', placeholder: 'ej: @pizzamaster o link completo' },
                { key: 'facebook', label: 'Facebook', placeholder: 'ej: pizzamaster o link completo' },
                { key: 'whatsapp', label: 'WhatsApp', placeholder: 'ej: 5492390123456' },
                { key: 'tiktok', label: 'TikTok', placeholder: 'ej: @pizzamaster' },
                { key: 'web', label: 'Sitio web', placeholder: 'ej: www.pizzamaster.com' },
              ].map((red) => (
                <View key={red.key} style={styles.field}>
                  <Text style={styles.label}>{red.label}</Text>
                  <TextInput
                    style={styles.input}
                    value={form[red.key] || ''}
                    onChangeText={v => set(red.key, v)}
                    placeholder={red.placeholder}
                    placeholderTextColor={COLORS.gray}
                    autoCapitalize="none"
                  />
                </View>
              ))}

              <Text style={styles.sectionTitle}>Configuración</Text>
              <View style={styles.row}>
                <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.label}>Costo de envío ($)</Text>
                  <TextInput style={[styles.input, errors.costoEnvio && styles.inputError]}
                    value={form.costoEnvio} onChangeText={v => set('costoEnvio', v)}
                    placeholder={`General ($${fp(costoEnvioGlobal)})`} placeholderTextColor={COLORS.gray}
                    keyboardType="numeric" />
                  {errors.costoEnvio
                    ? <Text style={styles.errorTxt}>{errors.costoEnvio}</Text>
                    : <Text style={styles.helperTxt}>Dejalo vacío para usar el general.</Text>}
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>Comisión propia (%)</Text>
                  <TextInput style={[styles.input, errors.comisionPorcentaje && styles.inputError]}
                    value={form.comisionPorcentaje} onChangeText={v => set('comisionPorcentaje', v)}
                    placeholder={`General (${comisionGlobal}%)`} placeholderTextColor={COLORS.gray}
                    keyboardType="numeric" />
                  {errors.comisionPorcentaje
                    ? <Text style={styles.errorTxt}>{errors.comisionPorcentaje}</Text>
                    : <Text style={styles.helperTxt}>Dejalo vacío para usar la general. La paga el cliente además del pedido y el envío.</Text>}
                </View>
              </View>

            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal picker de propietario */}
      <Modal visible={pickerVisible} animationType="slide" onRequestClose={() => setPickerVisible(false)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setPickerVisible(false)}>
              <Text style={styles.cancelBtn}>Cancelar</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Seleccioná un comerciante</Text>
            <View style={{ width: 70 }} />
          </View>
          <FlatList keyboardShouldPersistTaps="handled"
            data={comerciantes}
            keyExtractor={u => u.id}
            contentContainerStyle={{ padding: 16 }}
            ListEmptyComponent={
              <Text style={{ textAlign: 'center', color: COLORS.textSecondary, marginTop: 40 }}>
                No hay comerciantes registrados
              </Text>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.card, propietario?.id === item.id && styles.cardSelected]}
                onPress={() => {
                  setPropietario({ id: item.id, nombre: item.nombre });
                  if (errors.propietario) setErrors(e => ({ ...e, propietario: undefined }));
                  setPickerVisible(false);
                }}
              >
                <Text style={styles.nombre}>{item.nombre}</Text>
                <Text style={styles.propietarioTxt}>{item.email}</Text>
              </TouchableOpacity>
            )}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  headerTitle:  { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  count:        { fontSize: 13, color: COLORS.textSecondary },
  addBtn:       { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  addBtnTxt:    { color: COLORS.white, fontWeight: '700', fontSize: 14 },
  globalCard:   { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginHorizontal: 16, marginTop: 4, marginBottom: 10, elevation: 2 },
  globalInfo:   { marginBottom: 10 },
  globalTitle:  { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  globalHint:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  globalRow:    { flexDirection: 'row', alignItems: 'center' },
  globalInput:  { flex: 1, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: COLORS.textPrimary },
  globalPct:    { fontSize: 15, fontWeight: '700', color: COLORS.textSecondary, marginHorizontal: 8 },
  globalSave:   { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  globalSaveTxt:{ color: COLORS.white, fontWeight: '700', fontSize: 14 },
  globalReset:  { marginTop: 10, alignItems: 'center', paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: COLORS.grayMid },
  globalResetTxt:{ color: COLORS.error, fontWeight: '600', fontSize: 13 },
  list:         { padding: 16, paddingBottom: 24 },
  card:         { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 10, flexDirection: 'row', elevation: 2 },
  cardSelected: { borderWidth: 2, borderColor: COLORS.primary },
  cardLeft:     { flex: 1 },
  nombre:       { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  propietarioTxt: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  direccionTxt: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  envioTxt:     { fontSize: 12, color: COLORS.primary, fontWeight: '600', marginTop: 4 },
  cardRight:    { justifyContent: 'center', alignItems: 'flex-end', gap: 6 },
  estadoBadge:  { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  estadoText:   { fontSize: 12, fontWeight: '700' },
  editHint:     { fontSize: 10, color: COLORS.textSecondary },
  // Modal
  modalContainer: { flex: 1, backgroundColor: COLORS.background },
  modalHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid },
  modalTitle:   { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  cancelBtn:    { fontSize: 15, color: COLORS.textSecondary, width: 70 },
  saveBtn:      { fontSize: 15, fontWeight: '700', color: COLORS.primary, width: 70, textAlign: 'right' },
  modalScroll:  { padding: 20, paddingBottom: 60 },
  field:        { marginBottom: 16 },
  label:        { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6 },
  helperTxt:    { fontSize: 11, color: COLORS.textSecondary, marginTop: 4, lineHeight: 15 },
  input:        { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary },
  inputMulti:   { minHeight: 80, textAlignVertical: 'top' },
  inputError:   { borderColor: COLORS.error },
  errorTxt:     { fontSize: 12, color: COLORS.error, marginTop: 4 },
  // Detalle de solo lectura (edición)
  infoCard:      { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: COLORS.grayMid },
  infoCardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  infoRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 5 },
  infoLabel:     { flex: 1, fontSize: 13, color: COLORS.textSecondary },
  infoValue:     { flex: 1.4, fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, textAlign: 'right' },
  profileLink:   { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  profileLinkTxt:{ fontSize: 14, fontWeight: '700', color: COLORS.primary },
  sectionTitle:  { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  row:          { flexDirection: 'row' },
  pickerRow:    { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickerVal:    { fontSize: 15, color: COLORS.textPrimary },
  pickerPlaceholder: { fontSize: 15, color: COLORS.gray },
  pickerArrow:  { fontSize: 20, color: COLORS.gray },
});

export default AdminComerciosScreen;
