import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Modal,
  Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../constants';

/**
 * Modal reutilizable para pedir el motivo/mensaje de una devolución.
 * El motivo es obligatorio y se envía por `onSubmit(motivo)`.
 */
const MotivoDevolucionModal = ({
  visible,
  title = 'Solicitar devolución',
  subtitle = 'Contanos brevemente el motivo de la devolución.',
  placeholder = 'Ej: el pedido llegó incompleto...',
  buttonLabel = 'Enviar solicitud',
  enviando = false,
  onClose,
  onSubmit,
}) => {
  const { bottom } = useSafeAreaInsets();
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    if (!visible) setMotivo('');
  }, [visible]);

  const handleEnviar = () => {
    const texto = motivo.trim();
    if (!texto) {
      Alert.alert('Falta el motivo', 'Contanos brevemente por qué solicitás la devolución.');
      return;
    }
    onSubmit?.(texto);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!enviando) onClose?.(); }}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.sheet, { paddingBottom: 20 + bottom }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          <Text style={styles.label}>Motivo de la devolución *</Text>
          <TextInput
            style={styles.input}
            value={motivo}
            onChangeText={setMotivo}
            placeholder={placeholder}
            placeholderTextColor={COLORS.textSecondary}
            multiline
            maxLength={600}
            editable={!enviando}
            textAlignVertical="top"
          />
          <Text style={styles.counter}>{motivo.length}/600</Text>

          <View style={styles.buttons}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={enviando}
            >
              <Text style={styles.cancelBtnTxt}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.confirmBtn, enviando && { opacity: 0.6 }]}
              onPress={handleEnviar}
              disabled={enviando}
            >
              {enviando
                ? <ActivityIndicator color={COLORS.white} />
                : <Text style={styles.confirmBtnTxt}>{buttonLabel}</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 10,
  },
  handle: {
    width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2,
    alignSelf: 'center', marginBottom: 16,
  },
  title: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  subtitle: {
    fontSize: 13, color: COLORS.textSecondary, textAlign: 'center',
    marginTop: 4, marginBottom: 16, lineHeight: 18,
  },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6 },
  input: {
    backgroundColor: '#F7F8FA', borderWidth: 1, borderColor: COLORS.grayMid,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10,
    fontSize: 14, color: COLORS.textPrimary, minHeight: 90,
  },
  counter: { fontSize: 11, color: COLORS.textSecondary, textAlign: 'right', marginTop: 4, marginBottom: 12 },
  buttons: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1, borderWidth: 1.5, borderColor: COLORS.grayMid, borderRadius: 14,
    paddingVertical: 13, alignItems: 'center',
  },
  cancelBtnTxt: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  confirmBtn: {
    flex: 2, backgroundColor: COLORS.primary, borderRadius: 14,
    paddingVertical: 13, alignItems: 'center',
  },
  confirmBtnTxt: { fontSize: 14, fontWeight: '800', color: COLORS.white },
});

export default MotivoDevolucionModal;
