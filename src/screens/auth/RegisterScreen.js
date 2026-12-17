import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import { COLORS } from '../../constants';
import SafeAreaView from '../../components/common/SafeAreaView';

const ROLES = [
  { value: 'cliente',     label: 'Soy cliente' },
  { value: 'delivery',    label: 'Soy repartidor' },
  { value: 'comerciante', label: 'Tengo un comercio' },
];

const AVISO_COMERCIANTE =
  'Tu cuenta quedará pendiente hasta que el administrador la apruebe. ' +
  'Recibirás acceso una vez que sea revisada.';

const RegisterScreen = ({ navigation }) => {
  const { register } = useAuth();
  const [form, setForm] = useState({ nombre: '', email: '', telefono: '', password: '', rol: 'cliente' });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors]   = useState({});

  const set = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: undefined }));
  };

  const validate = () => {
    const e = {};
    if (!form.nombre.trim())     e.nombre   = 'El nombre es requerido';
    if (!form.email.trim())      e.email    = 'El email es requerido';
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Email inválido';
    if (!form.telefono.trim())   e.telefono = 'El teléfono es requerido';
    else if (!/^[\d\s\-\+\(\)]{6,}$/.test(form.telefono.trim())) e.telefono = 'Solo números, sin letras';
    if (!form.password)          e.password = 'La contraseña es requerida';
    else if (form.password.length < 6) e.password = 'Mínimo 6 caracteres';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const result = await register({ ...form, email: form.email.trim().toLowerCase() });
      if (result?.pending) {
        Alert.alert(
          '¡Solicitud enviada!',
          'Tu cuenta de comerciante está pendiente de aprobación. El administrador te avisará cuando esté activa.',
          [{ text: 'Entendido', onPress: () => navigation.navigate('Login') }]
        );
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo registrar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Text style={styles.backText}>← Volver</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Crear cuenta</Text>

        <View style={styles.rolesRow}>
          {ROLES.map(r => (
            <TouchableOpacity
              key={r.value}
              style={[styles.roleBtn, form.rol === r.value && styles.roleBtnActive]}
              onPress={() => set('rol', r.value)}
            >
              <Text style={[styles.roleTxt, form.rol === r.value && styles.roleTxtActive]}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.form}>
          {form.rol === 'comerciante' && (
            <View style={styles.avisoBox}>
              <Text style={styles.avisoTxt}>⚠️  {AVISO_COMERCIANTE}</Text>
            </View>
          )}
          <Input label="Nombre completo" value={form.nombre} onChangeText={v => set('nombre', v)} placeholder="Juan García" error={errors.nombre} />
          <Input label="Email" value={form.email} onChangeText={v => set('email', v)} placeholder="tu@email.com" keyboardType="email-address" autoCapitalize="none" error={errors.email} />
          <Input label="Teléfono" value={form.telefono} onChangeText={v => set('telefono', v)} placeholder="2390 123456" keyboardType="phone-pad" error={errors.telefono} />
          <Input label="Contraseña" value={form.password} onChangeText={v => set('password', v)} placeholder="Mínimo 6 caracteres" secureTextEntry error={errors.password} />

          <Button title="CREAR CUENTA" onPress={handleRegister} loading={loading} size="lg" style={styles.btn} />

          <View style={styles.loginRow}>
            <Text style={styles.loginText}>¿Ya tenés cuenta? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.loginLink}>Iniciar sesión</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  scroll:        { flexGrow: 1, backgroundColor: COLORS.background, padding: 24 },
  back:          { marginTop: 8, marginBottom: 8 },
  backText:      { color: COLORS.primary, fontSize: 16, fontWeight: '600' },
  title:         { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 24 },
  rolesRow:      { flexDirection: 'row', gap: 8, marginBottom: 24, flexWrap: 'wrap' },
  roleBtn:       { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, borderWidth: 2, borderColor: COLORS.grayMid },
  roleBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  roleTxt:       { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  roleTxtActive: { color: COLORS.primary },
  avisoBox:      { backgroundColor: '#FFF8E1', borderRadius: 10, padding: 12, marginBottom: 16, borderLeftWidth: 3, borderLeftColor: '#F59E0B' },
  avisoTxt:      { fontSize: 13, color: '#92400E', lineHeight: 18 },
  form:          { backgroundColor: COLORS.white, borderRadius: 24, padding: 24, elevation: 4 },
  btn:           { marginTop: 8 },
  loginRow:      { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  loginText:     { color: COLORS.textSecondary, fontSize: 14 },
  loginLink:     { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
});

export default RegisterScreen;
