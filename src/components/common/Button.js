import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { COLORS } from '../../constants';

const Button = ({
  title, onPress, loading = false, disabled = false,
  variant = 'primary', size = 'md', style, textStyle,
}) => {
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      style={[
        styles.base,
        styles[variant],
        styles[size],
        isDisabled && styles.disabled,
        style,
      ]}
      activeOpacity={0.8}
    >
      {loading
        ? <ActivityIndicator color={variant === 'outline' ? COLORS.primary : COLORS.white} />
        : <Text style={[styles.text, styles[`text_${variant}`], styles[`text_${size}`], textStyle]}>
            {title}
          </Text>
      }
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base:     { borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primary:  { backgroundColor: COLORS.primary },
  secondary:{ backgroundColor: COLORS.secondary },
  outline:  { backgroundColor: 'transparent', borderWidth: 2, borderColor: COLORS.primary },
  ghost:    { backgroundColor: 'transparent' },
  danger:   { backgroundColor: COLORS.error },
  success:  { backgroundColor: COLORS.success },
  sm:  { paddingVertical: 8,  paddingHorizontal: 16 },
  md:  { paddingVertical: 14, paddingHorizontal: 24 },
  lg:  { paddingVertical: 18, paddingHorizontal: 32 },
  disabled: { opacity: 0.5 },
  text:          { fontWeight: '700' },
  text_primary:  { color: COLORS.white },
  text_secondary:{ color: COLORS.white },
  text_outline:  { color: COLORS.primary },
  text_ghost:    { color: COLORS.primary },
  text_danger:   { color: COLORS.white },
  text_success:  { color: COLORS.white },
  text_sm: { fontSize: 13 },
  text_md: { fontSize: 16 },
  text_lg: { fontSize: 18 },
});

export default Button;
