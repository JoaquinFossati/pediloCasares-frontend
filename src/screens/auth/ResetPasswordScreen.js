import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { authAPI } from '../../api';
import { COLORS } from '../../constants';

const ResetPasswordScreen = ({ navigation }) => {
  const [codigo, setCodigo]         = useState('');
  const [password, setPassword]     = useState('');
  const [password2, setPassword2]   = useState('');
  const [loading, setLoading]       = useState(false);
  const [errors, setErrors]         = useState({});

  const validate = () => {
    const e = {};
    if (codigo.length !== 6)          e.codigo   = 'El cÃ³digo tiene 6 dÃ­gitos';
    if (!password)                    e.password  = 'IngresÃ¡ la nueva contraseÃ±a';
    else if (password.length < 6)     e.password  = 'MÃ­nimo 6 caracteres';
    if (password !== password2)       e.password2 = 'Las contraseÃ±as no coinciden';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleReset = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await authAPI.resetPassword({ token: codigo, password });
      Alert.alert(
        'Â¡ContraseÃ±a actualizada!',
        'Ya podÃ©s iniciar sesiÃ³n con tu nueva contraseÃ±a.',
        [{ text: 'Ir al login', onPress: () => navigation.navigate('Login') }]
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'CÃ³digo invÃ¡lido o expirado');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Volver</Text>
          </TouchableOpacity>

          <Text style={styles.emoji}>ðŸ”</Text>
          <Text style={styles.title}>Nueva contraseÃ±a</Text>
          <Text style={styles.subtitle}>
            IngresÃ¡ el cÃ³digo de 6 dÃ­gitos que te enviamos por email y tu nueva contraseÃ±a.
          </Text>

          <View style={styles.field}>
            <Text style={styles.label}>CÃ³digo de verificaciÃ³n</Text>
            <TextInput
              style={[styles.input, styles.codigoInput, errors.codigo && styles.inputError]}
              value={codigo}
              onChangeText={v => { setCodigo(v.replace(/\D/g, '').slice(0, 6)); setErrors(e => ({ ...e, codigo: undefined })); }}
              placeholder="000000"
              placeholderTextColor={COLORS.gray}
              keyboardType="number-pad"
              maxLength={6}
              textAlign="center"
            />
            {errors.codigo && <Text style={styles.errorTxt}>{errors.codigo}</Text>}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Nueva contraseÃ±a</Text>
            <TextInput
              style={[styles.input, errors.password && styles.inputError]}
              value={password}
              onChangeText={v => { setPassword(v); setErrors(e => ({ ...e, password: undefined })); }}
              placeholder="MÃ­nimo 6 caracteres"
              placeholderTextColor={COLORS.gray}
              secureTextEntry
            />
            {errors.password && <Text style={styles.errorTxt}>{errors.password}</Text>}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Repetir contraseÃ±a</Text>
            <TextInput
              style={[styles.input, errors.password2 && styles.inputError]}
              value={password2}
              onChangeText={v => { setPassword2(v); setErrors(e => ({ ...e, password2: undefined })); }}
              placeholder="RepetÃ­ la contraseÃ±a"
              placeholderTextColor={COLORS.gray}
              secureTextEntry
            />
            {errors.password2 && <Text style={styles.errorTxt}>{errors.password2}</Text>}
          </View>

          <TouchableOpacity
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={handleReset}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={COLORS.white} />
              : <Text style={styles.btnText}>Cambiar contraseÃ±a</Text>
            }
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  scroll:      { padding: 24, paddingBottom: 48 },
  back:        { marginBottom: 24 },
  backText:    { color: COLORS.primary, fontSize: 16, fontWeight: '600' },
  emoji:       { fontSize: 52, textAlign: 'center' },
  title:       { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginTop: 16 },
  subtitle:    { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: 10, lineHeight: 22, marginBottom: 32 },
  field:       { marginBottom: 16 },
  label:       { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6 },
  input:       { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: COLORS.textPrimary },
  codigoInput: { fontSize: 32, fontWeight: '800', letterSpacing: 8 },
  inputError:  { borderColor: COLORS.error },
  errorTxt:    { fontSize: 12, color: COLORS.error, marginTop: 4 },
  btn:         { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  btnText:     { color: COLORS.white, fontSize: 16, fontWeight: '800' },
});

export default ResetPasswordScreen;
