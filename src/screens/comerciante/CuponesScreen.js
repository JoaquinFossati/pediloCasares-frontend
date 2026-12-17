import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  Alert, TextInput, Modal, KeyboardAvoidingView, Platform,
  Switch, ActivityIndicator, ScrollView,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { cuponesAPI } from '../../api';
import { COLORS, fp } from '../../constants';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';

const FORM_VACIO = {
  codigo: '', descripcion: '', tipo: 'porcentaje',
  valor: '', minimoCompra: '', usosMaximos: '', fechaVencimiento: '',
};

/* ─── Tarjeta de cupón ──────────────────────────────────────────── */
const CuponCard = ({ cupon, onToggle, onDelete }) => {
  const vencido = cupon.fechaVencimiento && new Date() > new Date(cupon.fechaVencimiento);
  const agotado = cupon.usosMaximos !== null && cupon.usosActuales >= cupon.usosMaximos;
  const estadoLabel = !cupon.activo ? 'Inactivo' : vencido ? 'Vencido' : agotado ? 'Agotado' : 'Activo';
  const estadoColor = cupon.activo && !vencido && !agotado ? COLORS.success : COLORS.textSecondary;

  return (
    <View style={[styles.card, (!cupon.activo || vencido || agotado) && styles.cardInactivo]}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardCodigo}>🎟️ {cupon.codigo}</Text>
          {cupon.descripcion ? <Text style={styles.cardDescripcion}>{cupon.descripcion}</Text> : null}
        </View>
        <View style={[styles.estadoBadge, { backgroundColor: estadoColor + '20' }]}>
          <Text style={[styles.estadoTxt, { color: estadoColor }]}>{estadoLabel}</Text>
        </View>
      </View>

      <View style={styles.cardInfo}>
        <Text style={styles.cardDescuento}>
          {cupon.tipo === 'porcentaje'
            ? `${cupon.valor}% de descuento`
            : `$${fp(cupon.valor)} de descuento`}
        </Text>
        <View style={styles.metaRow}>
          {cupon.minimoCompra && (
            <Text style={styles.cardMeta}>Mín. ${fp(cupon.minimoCompra)}</Text>
          )}
          {cupon.usosMaximos !== null && (
            <Text style={styles.cardMeta}>Usos: {cupon.usosActuales}/{cupon.usosMaximos}</Text>
          )}
          {cupon.usosMaximos === null && cupon.usosActuales > 0 && (
            <Text style={styles.cardMeta}>{cupon.usosActuales} usos</Text>
          )}
          {cupon.fechaVencimiento && (
            <Text style={[styles.cardMeta, vencido && { color: COLORS.error }]}>
              Vence: {new Date(cupon.fechaVencimiento).toLocaleDateString('es-AR')}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.switchRow}>
          <Switch
            value={cupon.activo}
            onValueChange={() => onToggle(cupon)}
            trackColor={{ false: COLORS.grayMid, true: COLORS.primary + '80' }}
            thumbColor={cupon.activo ? COLORS.primary : COLORS.gray}
          />
          <Text style={styles.switchLabel}>{cupon.activo ? 'Activo' : 'Inactivo'}</Text>
        </View>
        <TouchableOpacity style={styles.deleteBtn} onPress={() => onDelete(cupon)}>
          <Text style={styles.deleteBtnTxt}>Eliminar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

/* ─── Screen principal ──────────────────────────────────────────── */
const CuponesScreen = ({ navigation }) => {
  const [cupones,       setCupones]       = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [modalVisible,  setModalVisible]  = useState(false);
  const [form,          setForm]          = useState(FORM_VACIO);
  const [guardando,     setGuardando]     = useState(false);
  const [errors,        setErrors]        = useState({});
  const { bottom: bottomInset } = useLayoutInsets();

  const fetchCupones = async () => {
    try {
      const { data } = await cuponesAPI.listar();
      setCupones(data);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los cupones');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchCupones(); }, []));

  const setF = (k, v) => {
    setForm(p => ({ ...p, [k]: v }));
    if (errors[k]) setErrors(e => ({ ...e, [k]: undefined }));
  };

  const validarForm = () => {
    const e = {};
    if (!form.codigo.trim())
      e.codigo = 'El código es requerido';
    else if (!/^[A-Z0-9_-]+$/.test(form.codigo.trim()))
      e.codigo = 'Solo letras mayúsculas, números, - y _';
    const v = parseFloat(form.valor);
    if (!form.valor || isNaN(v) || v <= 0)
      e.valor = 'Ingresá un valor mayor a 0';
    else if (form.tipo === 'porcentaje' && v > 100)
      e.valor = 'El porcentaje no puede superar 100';
    return e;
  };

  const guardar = async () => {
    const e = validarForm();
    if (Object.keys(e).length) { setErrors(e); return; }
    setGuardando(true);
    try {
      await cuponesAPI.crear({
        codigo:           form.codigo.trim().toUpperCase(),
        descripcion:      form.descripcion.trim() || undefined,
        tipo:             form.tipo,
        valor:            parseFloat(form.valor),
        minimoCompra:     form.minimoCompra     ? parseFloat(form.minimoCompra)  : undefined,
        usosMaximos:      form.usosMaximos      ? parseInt(form.usosMaximos)     : undefined,
        fechaVencimiento: form.fechaVencimiento || undefined,
      });
      setModalVisible(false);
      setForm(FORM_VACIO);
      setErrors({});
      fetchCupones();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo crear el cupón');
    } finally {
      setGuardando(false);
    }
  };

  const handleToggle = async (cupon) => {
    try {
      const { data } = await cuponesAPI.toggleActivo(cupon.id);
      setCupones(prev => prev.map(c => c.id === cupon.id ? data : c));
    } catch {
      Alert.alert('Error', 'No se pudo actualizar el cupón');
    }
  };

  const handleDelete = (cupon) => {
    Alert.alert(
      'Eliminar cupón',
      `¿Eliminar el cupón "${cupon.codigo}"? Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await cuponesAPI.eliminar(cupon.id);
              setCupones(prev => prev.filter(c => c.id !== cupon.id));
            } catch {
              Alert.alert('Error', 'No se pudo eliminar el cupón');
            }
          },
        },
      ]
    );
  };

  const abrirModal = () => {
    setForm(FORM_VACIO);
    setErrors({});
    setModalVisible(true);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Cupones</Text>
        <TouchableOpacity style={styles.addBtn} onPress={abrirModal}>
          <Text style={styles.addBtnTxt}>+ Nuevo</Text>
        </TouchableOpacity>
      </View>

      {loading
        ? <ActivityIndicator style={{ marginTop: 60 }} size="large" color={COLORS.primary} />
        : (
        <FlatList keyboardShouldPersistTaps="handled"
          data={cupones}
          keyExtractor={c => c.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <CuponCard cupon={item} onToggle={handleToggle} onDelete={handleDelete} />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🎟️</Text>
              <Text style={styles.emptyTitle}>Sin cupones todavía</Text>
              <Text style={styles.emptySub}>Creá un cupón para ofrecer descuentos a tus clientes</Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={abrirModal}>
                <Text style={styles.emptyBtnTxt}>+ Crear primer cupón</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Modal crear cupón */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView style={ms.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[ms.sheet, { paddingBottom: 24 + bottomInset }]}>
            <View style={ms.handle} />
            <Text style={ms.titulo}>Nuevo cupón</Text>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={ms.body}>

              {/* Código */}
              <Text style={ms.label}>Código *</Text>
              <TextInput
                style={[ms.input, errors.codigo && ms.inputError]}
                placeholder="Ej: VERANO20"
                placeholderTextColor={COLORS.gray}
                value={form.codigo}
                onChangeText={v => setF('codigo', v.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                autoCapitalize="characters"
              />
              {errors.codigo ? <Text style={ms.error}>{errors.codigo}</Text> : null}

              {/* Descripción */}
              <Text style={ms.label}>Descripción (opcional)</Text>
              <TextInput
                style={ms.input}
                placeholder="Ej: 20% de descuento en verano"
                placeholderTextColor={COLORS.gray}
                value={form.descripcion}
                onChangeText={v => setF('descripcion', v)}
              />

              {/* Tipo */}
              <Text style={ms.label}>Tipo de descuento *</Text>
              <View style={ms.tipoRow}>
                <TouchableOpacity
                  style={[ms.tipoBtn, form.tipo === 'porcentaje' && ms.tipoBtnActivo]}
                  onPress={() => setF('tipo', 'porcentaje')}
                >
                  <Text style={[ms.tipoBtnTxt, form.tipo === 'porcentaje' && ms.tipoBtnTxtActivo]}>% Porcentaje</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[ms.tipoBtn, form.tipo === 'fijo' && ms.tipoBtnActivo]}
                  onPress={() => setF('tipo', 'fijo')}
                >
                  <Text style={[ms.tipoBtnTxt, form.tipo === 'fijo' && ms.tipoBtnTxtActivo]}>$ Monto fijo</Text>
                </TouchableOpacity>
              </View>

              {/* Valor */}
              <Text style={ms.label}>{form.tipo === 'porcentaje' ? 'Porcentaje (%)' : 'Monto ($)'} *</Text>
              <TextInput
                style={[ms.input, errors.valor && ms.inputError]}
                placeholder={form.tipo === 'porcentaje' ? 'Ej: 20' : 'Ej: 500'}
                placeholderTextColor={COLORS.gray}
                value={form.valor}
                onChangeText={v => setF('valor', v)}
                keyboardType="decimal-pad"
              />
              {errors.valor ? <Text style={ms.error}>{errors.valor}</Text> : null}

              {/* Mínimo de compra */}
              <Text style={ms.label}>Subtotal mínimo (opcional)</Text>
              <TextInput
                style={ms.input}
                placeholder="Ej: 2000 (dejar vacío = sin mínimo)"
                placeholderTextColor={COLORS.gray}
                value={form.minimoCompra}
                onChangeText={v => setF('minimoCompra', v)}
                keyboardType="decimal-pad"
              />

              {/* Usos máximos */}
              <Text style={ms.label}>Usos máximos (opcional)</Text>
              <TextInput
                style={ms.input}
                placeholder="Ej: 100 (dejar vacío = ilimitado)"
                placeholderTextColor={COLORS.gray}
                value={form.usosMaximos}
                onChangeText={v => setF('usosMaximos', v)}
                keyboardType="number-pad"
              />

              {/* Fecha de vencimiento */}
              <Text style={ms.label}>Fecha de vencimiento (opcional)</Text>
              <TextInput
                style={ms.input}
                placeholder="YYYY-MM-DD  Ej: 2025-12-31"
                placeholderTextColor={COLORS.gray}
                value={form.fechaVencimiento}
                onChangeText={v => setF('fechaVencimiento', v)}
              />

            </ScrollView>

            <View style={ms.footer}>
              <TouchableOpacity style={ms.confirmBtn} onPress={guardar} disabled={guardando}>
                {guardando
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={ms.confirmBtnTxt}>Crear cupón</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity style={ms.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={ms.cancelBtnTxt}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  header:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:      { padding: 4, marginRight: 12 },
  backIcon:     { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:  { flex: 1, fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  addBtn:       { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
  addBtnTxt:    { color: COLORS.white, fontWeight: '700', fontSize: 14 },
  list:         { padding: 16, paddingBottom: 40 },
  card:         { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 14, elevation: 2 },
  cardInactivo: { opacity: 0.65 },
  cardTop:      { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  cardCodigo:   { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  cardDescripcion: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  estadoBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  estadoTxt:    { fontSize: 12, fontWeight: '700' },
  cardInfo:     { marginBottom: 12 },
  cardDescuento:{ fontSize: 15, fontWeight: '700', color: COLORS.primary },
  metaRow:      { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  cardMeta:     { fontSize: 12, color: COLORS.textSecondary, backgroundColor: COLORS.grayLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  cardFooter:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: COLORS.grayLight, paddingTop: 10 },
  switchRow:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  switchLabel:  { fontSize: 13, color: COLORS.textSecondary },
  deleteBtn:    { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5, borderColor: COLORS.error },
  deleteBtnTxt: { fontSize: 13, fontWeight: '700', color: COLORS.error },
  empty:        { alignItems: 'center', paddingTop: 80 },
  emptyIcon:    { fontSize: 60, marginBottom: 16 },
  emptyTitle:   { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 8 },
  emptySub:     { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', paddingHorizontal: 40, lineHeight: 20 },
  emptyBtn:     { marginTop: 24, backgroundColor: COLORS.primary, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 },
  emptyBtnTxt:  { color: COLORS.white, fontWeight: '700', fontSize: 15 },
});

const ms = StyleSheet.create({
  overlay:    { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:      { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 24, maxHeight: '90%' },
  handle:     { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginTop: 10, marginBottom: 16 },
  titulo:     { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, paddingHorizontal: 20, marginBottom: 4 },
  body:       { paddingHorizontal: 20, maxHeight: 420 },
  label:      { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginTop: 14, marginBottom: 4 },
  input:      { borderWidth: 1.5, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: COLORS.textPrimary },
  inputError: { borderColor: COLORS.error },
  error:      { fontSize: 12, color: COLORS.error, marginTop: 4 },
  tipoRow:    { flexDirection: 'row', gap: 10 },
  tipoBtn:    { flex: 1, borderWidth: 1.5, borderColor: COLORS.grayMid, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  tipoBtnActivo:   { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '12' },
  tipoBtnTxt:      { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  tipoBtnTxtActivo:{ color: COLORS.primary },
  footer:     { paddingHorizontal: 20, paddingTop: 16 },
  confirmBtn: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  confirmBtnTxt: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  cancelBtn:  { alignItems: 'center', paddingVertical: 8 },
  cancelBtnTxt:  { fontSize: 14, color: COLORS.textSecondary },
});

export default CuponesScreen;
