import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView,
  TextInput, ActivityIndicator, Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import RedesSocialesLinks from '../../components/common/RedesSocialesLinks';
import CartelServicioTecnico from '../../components/common/CartelServicioTecnico';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faLock, faUser, faMotorcycle, faKey, faShop } from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../../context/AuthContext';
import { usuariosAPI, walletAPI, configuracionAPI } from '../../api';
import { obtenerLinksRedes } from '../../utils/redesSociales';
import { COLORS } from '../../constants';

const ROL_LABEL = {
  cliente:     'Cliente',
  comerciante: 'Comerciante',
  delivery:    'Delivery',
  admin:       'Administrador',
};

const ROL_ICON = {
  cliente:     faUser,
  comerciante: faShop,
  delivery:    faMotorcycle,
  admin:       faKey,
};

const PerfilScreen = ({ navigation }) => {
  const { user, logout, updateUser } = useAuth();

  // Modal editar datos
  const [editVisible, setEditVisible]   = useState(false);
  const [nombre, setNombre]             = useState('');
  const [telefono, setTelefono]         = useState('');
  const [guardando, setGuardando]       = useState(false);
  const [errEdit, setErrEdit]           = useState({});

  // Modal alias/CBU para devoluciones (cliente)
  const [aliasVisible, setAliasVisible]       = useState(false);
  const [aliasInput, setAliasInput]           = useState('');
  const [guardandoAlias, setGuardandoAlias]   = useState(false);

  // Redes sociales del perfil (admin) y cartel de Servicio técnico (admin/cliente)
  const [redesVisible, setRedesVisible]       = useState(false);
  const [redesForm, setRedesForm]             = useState({ instagram: '', facebook: '', whatsapp: '', tiktok: '', web: '' });
  const [guardandoRedes, setGuardandoRedes]   = useState(false);

  const [servicioConfig, setServicioConfig]   = useState(null);
  const [servicioVisible, setServicioVisible] = useState(false);
  const [servicioForm, setServicioForm]       = useState({ texto: '', instagram: '', facebook: '', whatsapp: '' });
  const [guardandoServicio, setGuardandoServicio] = useState(false);

  useFocusEffect(useCallback(() => {
    if (user?.rol !== 'cliente' && user?.rol !== 'admin') return;
    let activo = true;
    configuracionAPI.servicioTecnico()
      .then(({ data }) => { if (activo) setServicioConfig(data || {}); })
      .catch(() => {});
    return () => { activo = false; };
  }, [user?.rol]));

  // Modal cambiar password
  const [passVisible, setPassVisible]         = useState(false);
  const [passActual, setPassActual]           = useState('');
  const [passNueva, setPassNueva]             = useState('');
  const [passConfirm, setPassConfirm]         = useState('');
  const [guardandoPass, setGuardandoPass]     = useState(false);
  const [errPass, setErrPass]                 = useState({});

  const abrirEditar = () => {
    setNombre(user?.nombre || '');
    setTelefono(user?.telefono || '');
    setErrEdit({});
    setEditVisible(true);
  };

  const guardarPerfil = async () => {
    const e = {};
    if (!nombre.trim()) e.nombre = 'El nombre es requerido';
    if (telefono && !/^[\d\s\-\+\(\)]{6,}$/.test(telefono.trim())) e.telefono = 'Teléfono inválido';
    if (Object.keys(e).length) { setErrEdit(e); return; }

    setGuardando(true);
    try {
      const { data } = await usuariosAPI.actualizarPerfil({ nombre: nombre.trim(), telefono: telefono.trim() });
      updateUser(data);
      setEditVisible(false);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  const abrirAlias = () => {
    setAliasInput(user?.aliasRetiro || '');
    setAliasVisible(true);
  };

  const guardarAlias = async () => {
    if (!aliasInput.trim()) return Alert.alert('Error', 'Ingresá un alias o CBU válido');
    setGuardandoAlias(true);
    try {
      const { data } = await walletAPI.configurarAlias(aliasInput.trim());
      updateUser({ aliasRetiro: data.aliasRetiro });
      setAliasVisible(false);
      Alert.alert('Listo', 'Alias guardado. Lo vamos a usar si tenés una devolución.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el alias');
    } finally {
      setGuardandoAlias(false);
    }
  };

  const abrirRedes = () => {
    const r = user?.redesSociales && typeof user.redesSociales === 'object' ? user.redesSociales : {};
    setRedesForm({
      instagram: r.instagram || '',
      facebook: r.facebook || '',
      whatsapp: r.whatsapp || '',
      tiktok: r.tiktok || '',
      web: r.web || '',
    });
    setRedesVisible(true);
  };

  const setRedesField = (key, value) => setRedesForm((f) => ({ ...f, [key]: value }));

  const guardarRedes = async () => {
    setGuardandoRedes(true);
    try {
      const { data } = await usuariosAPI.actualizarPerfil({ redesSociales: redesForm });
      updateUser({ redesSociales: data.redesSociales || {} });
      setRedesVisible(false);
      Alert.alert('Listo', 'Redes sociales guardadas.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudieron guardar las redes sociales');
    } finally {
      setGuardandoRedes(false);
    }
  };

  const abrirServicio = () => {
    const c = servicioConfig || {};
    setServicioForm({
      texto: c.texto || '',
      instagram: c.instagram || '',
      facebook: c.facebook || '',
      whatsapp: c.whatsapp || '',
    });
    setServicioVisible(true);
  };

  const setServicioField = (key, value) => setServicioForm((f) => ({ ...f, [key]: value }));

  const guardarServicio = async () => {
    setGuardandoServicio(true);
    try {
      const { data } = await configuracionAPI.actualizarServicioTecnico(servicioForm);
      setServicioConfig(data || {});
      setServicioVisible(false);
      Alert.alert('Listo', 'El cartel de Servicio técnico fue guardado.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el cartel de Servicio técnico');
    } finally {
      setGuardandoServicio(false);
    }
  };

  const abrirCambiarPass = () => {
    setPassActual(''); setPassNueva(''); setPassConfirm('');
    setErrPass({});
    setPassVisible(true);
  };

  const guardarPassword = async () => {
    const e = {};
    if (!passActual) e.actual = 'Ingresá tu contraseña actual';
    if (!passNueva || passNueva.length < 6) e.nueva = 'Mínimo 6 caracteres';
    if (passNueva !== passConfirm) e.confirm = 'Las contraseñas no coinciden';
    if (Object.keys(e).length) { setErrPass(e); return; }

    setGuardandoPass(true);
    try {
      await usuariosAPI.cambiarPassword({ passwordActual: passActual, passwordNueva: passNueva });
      setPassVisible(false);
      Alert.alert('Listo', 'Contraseña actualizada correctamente');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo cambiar la contraseña');
    } finally {
      setGuardandoPass(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Cerrar sesión', '¿Estás seguro que querés salir?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: logout },
    ]);
  };

  const linksRedesAdmin = obtenerLinksRedes(user?.redesSociales);

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>

        {/* Avatar */}
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <FontAwesomeIcon icon={ROL_ICON[user?.rol] || faUser} size={48} color={COLORS.primary} />
          </View>
          <Text style={styles.nombre}>{user?.nombre}</Text>
          <View style={styles.rolBadge}>
            <Text style={styles.rolText}>{ROL_LABEL[user?.rol] || user?.rol}</Text>
          </View>
          {user?.rating != null && (
            <Text style={styles.rating}>★ {parseFloat(user.rating).toFixed(1)}</Text>
          )}
        </View>

        {/* Información */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Información</Text>
            <TouchableOpacity onPress={abrirEditar}>
              <Text style={styles.editLink}>Editar</Text>
            </TouchableOpacity>
          </View>
          <InfoRow label="Email"    value={user?.email} />
          <InfoRow label="Nombre"   value={user?.nombre} />
          {user?.telefono ? <InfoRow label="Teléfono" value={user.telefono} /> : null}
          <InfoRow
            label="Estado"
            value={user?.estado ? 'Activo' : 'Inactivo'}
            valueColor={user?.estado ? COLORS.success : COLORS.error}
          />
        </View>

        {user?.rol === 'cliente' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cobros y devoluciones</Text>
            <TouchableOpacity style={styles.actionRow} onPress={abrirAlias}>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionLabel}>Alias/CBU para devoluciones</Text>
                <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 4 }}>
                  {user?.aliasRetiro ? user.aliasRetiro : 'Sin configurar'}
                </Text>
              </View>
              <Text style={styles.editLink}>{user?.aliasRetiro ? 'Cambiar' : 'Configurar'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {user?.rol === 'cliente' && (
          <CartelServicioTecnico config={servicioConfig} />
        )}

        {user?.rol === 'admin' && (
          <>
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Redes sociales</Text>
                <TouchableOpacity onPress={abrirRedes}>
                  <Text style={styles.editLink}>Editar</Text>
                </TouchableOpacity>
              </View>
              {linksRedesAdmin.length > 0 ? (
                <RedesSocialesLinks redes={user?.redesSociales} />
              ) : (
                <Text style={styles.emptyHint}>Todavía no configuraste tus redes sociales.</Text>
              )}
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Cartel de Servicio técnico</Text>
                <TouchableOpacity onPress={abrirServicio}>
                  <Text style={styles.editLink}>Editar</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.sectionHint}>
                Este cartel lo ven los clientes en su Perfil. Configurá el texto, Instagram, Facebook y/o un
                número de WhatsApp para mensajes (solo mensajes, sin llamadas).
              </Text>
              <CartelServicioTecnico config={servicioConfig} />
              {obtenerLinksRedes({
                instagram: servicioConfig?.instagram,
                facebook: servicioConfig?.facebook,
                whatsapp: servicioConfig?.whatsapp,
              }).length === 0 && (
                <Text style={styles.emptyHint}>Todavía no cargaste contactos para el cartel.</Text>
              )}
            </View>
          </>
        )}

        {user?.rol === 'comerciante' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Redes sociales de tu comercio</Text>
            <Text style={[styles.emptyHint, { marginBottom: 6 }]}>
              Se muestran como links en la página pública de tu comercio. Podés cargarlas desde Mi comercio.
            </Text>
            <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('MiComercio')}>
              <Text style={styles.actionLabel}>Editar datos y redes de mi comercio</Text>
              <Text style={styles.editLink}>Ir a Mi comercio</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Seguridad */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Seguridad</Text>
          <TouchableOpacity style={styles.actionRow} onPress={abrirCambiarPass}>
            <View style={styles.actionLabelRow}>
              <FontAwesomeIcon icon={faLock} size={14} color={COLORS.textPrimary} />
              <Text style={[styles.actionLabel, { marginLeft: 8 }]}>Cambiar contraseña</Text>
            </View>
            <Text style={styles.actionArrow}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Cerrar sesión */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutBtnText}>Cerrar sesión</Text>
        </TouchableOpacity>

      </ScrollView>

      {/* Modal editar perfil */}
      <Modal visible={editVisible} animationType="slide" onRequestClose={() => setEditVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setEditVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Editar perfil</Text>
              <TouchableOpacity onPress={guardarPerfil} disabled={guardando}>
                <Text style={[styles.saveBtn, guardando && { opacity: 0.5 }]}>
                  {guardando ? 'Guardando...' : 'Guardar'}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <FieldInput
                label="Nombre completo *"
                value={nombre}
                onChangeText={setNombre}
                placeholder="Tu nombre"
                error={errEdit.nombre}
              />
              <FieldInput
                label="Teléfono"
                value={telefono}
                onChangeText={setTelefono}
                placeholder="2390 123456"
                keyboardType="phone-pad"
                error={errEdit.telefono}
              />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal cambiar contraseña */}
      <Modal visible={passVisible} animationType="slide" onRequestClose={() => setPassVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setPassVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Cambiar contraseña</Text>
              <TouchableOpacity onPress={guardarPassword} disabled={guardandoPass}>
                {guardandoPass
                  ? <ActivityIndicator size="small" color={COLORS.primary} />
                  : <Text style={styles.saveBtn}>Guardar</Text>
                }
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <FieldInput
                label="Contraseña actual"
                value={passActual}
                onChangeText={setPassActual}
                placeholder="••••••"
                secureTextEntry
                error={errPass.actual}
              />
              <FieldInput
                label="Nueva contraseña"
                value={passNueva}
                onChangeText={setPassNueva}
                placeholder="Mínimo 6 caracteres"
                secureTextEntry
                error={errPass.nueva}
              />
              <FieldInput
                label="Confirmar nueva contraseña"
                value={passConfirm}
                onChangeText={setPassConfirm}
                placeholder="Repetí la nueva contraseña"
                secureTextEntry
                error={errPass.confirm}
              />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
      {/* Modal alias/CBU para devoluciones */}
      <Modal visible={aliasVisible} animationType="slide" onRequestClose={() => setAliasVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setAliasVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Alias para devoluciones</Text>
              <TouchableOpacity onPress={guardarAlias} disabled={guardandoAlias}>
                {guardandoAlias
                  ? <ActivityIndicator size="small" color={COLORS.primary} />
                  : <Text style={styles.saveBtn}>Guardar</Text>
                }
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 14, lineHeight: 19 }}>
                Si tenés que recibir una devolución por un pedido, te vamos a transferir a este alias o CBU.
              </Text>
              <FieldInput
                label="Alias o CBU"
                value={aliasInput}
                onChangeText={setAliasInput}
                placeholder="ej: juan.perez.mp o tu CBU"
              />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
      {/* Modal redes sociales (admin) */}
      <Modal visible={redesVisible} animationType="slide" onRequestClose={() => setRedesVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setRedesVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Redes sociales</Text>
              <TouchableOpacity onPress={guardarRedes} disabled={guardandoRedes}>
                {guardandoRedes
                  ? <ActivityIndicator size="small" color={COLORS.primary} />
                  : <Text style={styles.saveBtn}>Guardar</Text>
                }
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalHintTxt}>
                Podés pegar el link completo o solo el usuario. Se muestran como links en tu perfil.
              </Text>
              <FieldInput
                label="Instagram"
                value={redesForm.instagram}
                onChangeText={(v) => setRedesField('instagram', v)}
                placeholder="ej: @pinto o https://instagram.com/pinto"
              />
              <FieldInput
                label="Facebook"
                value={redesForm.facebook}
                onChangeText={(v) => setRedesField('facebook', v)}
                placeholder="ej: pinto o link completo"
              />
              <FieldInput
                label="WhatsApp"
                value={redesForm.whatsapp}
                onChangeText={(v) => setRedesField('whatsapp', v)}
                placeholder="ej: 5492390123456"
                keyboardType="phone-pad"
              />
              <FieldInput
                label="TikTok"
                value={redesForm.tiktok}
                onChangeText={(v) => setRedesField('tiktok', v)}
                placeholder="ej: @pinto"
              />
              <FieldInput
                label="Sitio web"
                value={redesForm.web}
                onChangeText={(v) => setRedesField('web', v)}
                placeholder="ej: www.pinto.com.ar"
              />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal cartel Servicio técnico (admin) */}
      <Modal visible={servicioVisible} animationType="slide" onRequestClose={() => setServicioVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setServicioVisible(false)}>
                <Text style={styles.cancelBtn}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Servicio técnico</Text>
              <TouchableOpacity onPress={guardarServicio} disabled={guardandoServicio}>
                {guardandoServicio
                  ? <ActivityIndicator size="small" color={COLORS.primary} />
                  : <Text style={styles.saveBtn}>Guardar</Text>
                }
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalHintTxt}>
                Este cartel se muestra a los clientes en su Perfil. Los contactos se abren como links.
              </Text>
              <FieldTextArea
                label="Texto del cartel (opcional)"
                value={servicioForm.texto}
                onChangeText={(v) => setServicioField('texto', v)}
                placeholder="Ej: ¿Necesitás ayuda con la app? Escribinos y te respondemos."
                maxLength={220}
              />
              <FieldInput
                label="Instagram"
                value={servicioForm.instagram}
                onChangeText={(v) => setServicioField('instagram', v)}
                placeholder="ej: @pinto o https://instagram.com/pinto"
              />
              <FieldInput
                label="Facebook"
                value={servicioForm.facebook}
                onChangeText={(v) => setServicioField('facebook', v)}
                placeholder="ej: pinto o link completo"
              />
              <FieldInput
                label="WhatsApp / teléfono (solo mensajes, sin llamadas)"
                value={servicioForm.whatsapp}
                onChangeText={(v) => setServicioField('whatsapp', v)}
                placeholder="ej: 5492390123456"
                keyboardType="phone-pad"
              />
              <Text style={styles.modalHintTxt}>
                El número se abre con WhatsApp para enviar un mensaje; no se realizan llamadas. Incluí el código de país.
              </Text>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const InfoRow = ({ label, value, valueColor }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={[styles.infoVal, valueColor && { color: valueColor }]}>{value || '—'}</Text>
  </View>
);

const FieldInput = ({ label, error, ...props }) => (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[styles.input, error && styles.inputError]}
      placeholderTextColor={COLORS.gray}
      autoCapitalize="none"
      {...props}
    />
    {error && <Text style={styles.errorTxt}>{error}</Text>}
  </View>
);

const FieldTextArea = ({ label, ...props }) => (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[styles.input, styles.inputMultiline]}
      placeholderTextColor={COLORS.gray}
      multiline
      textAlignVertical="top"
      {...props}
    />
  </View>
);

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: COLORS.background },
  scroll:          { padding: 20, paddingBottom: 40 },
  // Avatar
  avatarContainer: { alignItems: 'center', marginBottom: 28 },
  avatar:          { width: 100, height: 100, borderRadius: 50, backgroundColor: COLORS.grayLight, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  nombre:          { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  rolBadge:        { backgroundColor: COLORS.primary + '20', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 20, marginTop: 8 },
  rolText:         { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  rating:          { fontSize: 16, color: COLORS.textSecondary, marginTop: 8 },
  // Secciones
  section:         { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2 },
  sectionHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle:    { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase' },
  editLink:        { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  infoRow:         { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  infoLabel:       { fontSize: 14, color: COLORS.textSecondary },
  infoVal:         { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary, maxWidth: '60%', textAlign: 'right' },
  actionRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  actionLabelRow:  { flexDirection: 'row', alignItems: 'center' },
  actionLabel:     { fontSize: 15, color: COLORS.textPrimary },
  actionArrow:     { fontSize: 20, color: COLORS.gray },
  logoutBtn:       { backgroundColor: '#FFF0F0', borderRadius: 14, paddingVertical: 16, alignItems: 'center', borderWidth: 1, borderColor: COLORS.error },
  logoutBtnText:   { color: COLORS.error, fontSize: 16, fontWeight: '800' },
  // Modal
  modalContainer:  { flex: 1, backgroundColor: COLORS.background },
  modalHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid },
  modalTitle:      { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  cancelBtn:       { fontSize: 15, color: COLORS.textSecondary, width: 70 },
  saveBtn:         { fontSize: 15, fontWeight: '700', color: COLORS.primary, width: 70, textAlign: 'right' },
  modalScroll:     { padding: 20, paddingBottom: 60 },
  field:           { marginBottom: 20 },
  fieldLabel:      { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6 },
  input:           { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary },
  inputError:      { borderColor: COLORS.error },
  errorTxt:        { fontSize: 12, color: COLORS.error, marginTop: 4 },
  emptyHint:       { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18 },
  sectionHint:     { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 10 },
  modalHintTxt:    { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 14 },
  inputMultiline:  { minHeight: 84 },
});

export default PerfilScreen;
