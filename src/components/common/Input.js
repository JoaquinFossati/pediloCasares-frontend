import React, { useState } from 'react';
import { View, TextInput, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { COLORS } from '../../constants';

const Input = ({
  label, error, secureTextEntry, rightIcon, onRightIconPress,
  style, containerStyle, ...props
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = secureTextEntry;

  return (
    <View style={[styles.container, containerStyle]}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.inputWrapper, error && styles.inputError]}>
        <TextInput
          style={[styles.input, style]}
          placeholderTextColor={COLORS.gray}
          secureTextEntry={isPassword && !showPassword}
          {...props}
        />
        {isPassword && (
          <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={styles.iconBtn}>
            <FontAwesomeIcon icon={showPassword ? faEye : faEyeSlash} size={18} color={COLORS.gray} />
          </TouchableOpacity>
        )}
        {rightIcon && !isPassword && (
          <TouchableOpacity onPress={onRightIconPress} style={styles.iconBtn}>
            {rightIcon}
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container:    { marginBottom: 16 },
  label:        { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6 },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.grayLight,
    borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid,
    paddingHorizontal: 16,
  },
  inputError:   { borderColor: COLORS.error },
  input:        { flex: 1, height: 52, fontSize: 15, color: COLORS.textPrimary },
  iconBtn:      { padding: 8 },
  errorText:    { fontSize: 12, color: COLORS.error, marginTop: 4 },
});

export default Input;
