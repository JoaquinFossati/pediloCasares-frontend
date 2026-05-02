import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants';

const PedidoConfirmadoScreen = ({ route, navigation }) => {
  const { pedidoId, numeroPedido } = route.params || {};

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.emoji}>🎉</Text>
        <Text style={styles.title}>¡Pedido confirmado!</Text>
        <Text style={styles.numero}>#{numeroPedido}</Text>
        <Text style={styles.subtitle}>
          Tu pedido fue recibido. El comercio lo está preparando.
        </Text>

        <TouchableOpacity
          style={styles.trackBtn}
          onPress={() => navigation.replace('Tracking', { pedidoId })}
        >
          <Text style={styles.trackBtnText}>📍 Seguir pedido</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.homeBtn}
          onPress={() => navigation.navigate('HomeList')}
        >
          <Text style={styles.homeBtnText}>Volver al inicio</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content:   { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emoji:     { fontSize: 72 },
  title:     { fontSize: 26, fontWeight: '800', color: COLORS.textPrimary, marginTop: 20, textAlign: 'center' },
  numero:    { fontSize: 20, fontWeight: '700', color: COLORS.primary, marginTop: 8 },
  subtitle:  { fontSize: 15, color: COLORS.textSecondary, marginTop: 12, textAlign: 'center', lineHeight: 22 },
  trackBtn:  { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 32, marginTop: 36, width: '100%', alignItems: 'center' },
  trackBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  homeBtn:   { marginTop: 14, paddingVertical: 14, width: '100%', alignItems: 'center' },
  homeBtnText: { fontSize: 15, color: COLORS.textSecondary, fontWeight: '600' },
});

export default PedidoConfirmadoScreen;
