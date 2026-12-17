import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { authAPI } from '../../api';
import { COLORS } from '../../constants';

const ForgotPasswordScreen = ({ navigation }) => {
  const [email, setEmail]     = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent]       = useState(false);

  const handleSubmit = async () => {
    if (!email.trim()) return Alert.alert('Error', 'Ingresá tu email');
    setLoading(true);
    try {
      await authAPI.forgotPassword({ email: email.trim().toLowerCase() });
      navigation.navigate('ResetPassword');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo enviar el email');
    } finally {
      setLoading(false);
    }
  };

  if (sent) return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.emoji}>📧</Text>
        <Text style={styles.title}>Email enviado</Text>
        <Text style={styles.subtitle}>
          Si el email existe en nuestro sistema, recibirás instrucciones para restablecer tu contraseña.
        </Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Volver al login</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>← Volver</Text>
        </TouchableOpacity>

        <Text style={styles.emoji}>🔑</Text>
        <Text style={styles.title}>Recuperar contraseña</Text>
        <Text style={styles.subtitle}>
          Ingresá tu email y te enviaremos las instrucciones para recuperar tu cuenta.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="tu@email.com"
          placeholderTextColor={COLORS.gray}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <TouchableOpacity
          style={[styles.submitBtn, loading && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color={COLORS.white} />
            : <Text style={styles.submitBtnText}>Enviar instrucciones</Text>
          }
        </TouchableOpacity>
      </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: COLORS.background },
  content:    { flex: 1, padding: 24 },
  headerBack: { marginBottom: 32 },
  headerBackText: { fontSize: 16, color: COLORS.primary, fontWeight: '600' },
  emoji:      { fontSize: 52, textAlign: 'center' },
  title:      { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginTop: 16 },
  subtitle:   { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: 10, lineHeight: 22, marginBottom: 32 },
  input:      { backgroundColor: COLORS.white, borderRadius: 14, padding: 16, fontSize: 16, color: COLORS.textPrimary, elevation: 2, marginBottom: 16 },
  submitBtn:  { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  submitBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  backBtn:    { marginTop: 24, alignItems: 'center' },
  backBtnText: { color: COLORS.primary, fontSize: 15, fontWeight: '600' },
});

export default ForgotPasswordScreen;
