import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faShop, faMotorcycle, faUser } from '@fortawesome/free-solid-svg-icons';
import { comerciosAPI } from '../../api';
import { COLORS } from '../../constants';

const INTERVALO_MS = 10_000; // refresca cada 10 segundos

/**
 * Barra de estadísticas en tiempo real (pública):
 *   🏪 X abiertos  |  🛵 Y disponibles  |  👤 Z clientes
 *
 * Props:
 *   style       — estilos externos (márgenes, etc.)
 *   refreshKey  — incrementar este valor desde el padre para forzar un fetch inmediato
 *                 (ideal para conectarlo al pull-to-refresh de la pantalla)
 */
const StatsBar = ({ style, refreshKey }) => {
  const [stats, setStats] = useState({
    comerciosAbiertos: 0,
    deliverysEnLinea:  0,
    clientesActivos:   0,
  });

  const fetchStats = useCallback(() => {
    comerciosAPI.stats()
      .then(res => setStats(res.data))
      .catch(() => {});
  }, []);

  // Refresca inmediatamente cuando el padre cambia refreshKey (pull-to-refresh)
  useEffect(() => {
    if (refreshKey !== undefined) fetchStats();
  }, [refreshKey]);

  // Auto-refresh cada 10 s mientras la pantalla tiene foco
  useFocusEffect(
    useCallback(() => {
      fetchStats();
      const interval = setInterval(fetchStats, INTERVALO_MS);
      return () => clearInterval(interval);
    }, [fetchStats])
  );

  const items = [
    { icon: faShop,       color: COLORS.primary,   num: stats.comerciosAbiertos,  singular: 'abierto',    plural: 'abiertos'    },
    { icon: faMotorcycle, color: COLORS.secondary,  num: stats.deliverysEnLinea,   singular: 'delivery',   plural: 'deliverys'   },
    { icon: faUser,       color: COLORS.success,    num: stats.clientesActivos,    singular: 'cliente',    plural: 'clientes'    },
  ];

  return (
    <View style={[styles.bar, style]}>
      {items.map((item, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && <View style={styles.divider} />}
          <View style={styles.item}>
            <FontAwesomeIcon icon={item.icon} size={14} color={item.color} />
            <Text style={styles.num}>{item.num}</Text>
            <Text style={styles.label}>
              {item.num === 1 ? item.singular : item.plural}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  bar:     {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 14,
    paddingVertical: 10,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  item:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  divider: { width: 1, height: 22, backgroundColor: COLORS.grayMid },
  num:     { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  label:   { fontSize: 13, color: COLORS.textSecondary },
});

export default StatsBar;
