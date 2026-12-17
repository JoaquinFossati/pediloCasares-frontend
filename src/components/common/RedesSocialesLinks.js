import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, Alert } from 'react-native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faInstagram, faFacebook, faWhatsapp, faTiktok } from '@fortawesome/free-brands-svg-icons';
import { faGlobe } from '@fortawesome/free-solid-svg-icons';
import { COLORS } from '../../constants';
import { obtenerLinksRedes } from '../../utils/redesSociales';

const ICONOS = {
  instagram: faInstagram,
  facebook: faFacebook,
  whatsapp: faWhatsapp,
  tiktok: faTiktok,
  web: faGlobe,
};

const abrirUrl = async (url) => {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('No se pudo abrir el enlace', 'Probá de nuevo o revisá que la app correspondiente esté instalada.');
  }
};

/**
 * Muestra las redes sociales configuradas como botones-link.
 * redes: { instagram, facebook, whatsapp, tiktok, web }
 */
const RedesSocialesLinks = ({ redes, color = COLORS.primary, style, whatsappMensaje, compact = false }) => {
  const links = obtenerLinksRedes(redes, { whatsappMensaje });
  if (!links.length) return null;

  return (
    <View style={[styles.row, style]}>
      {links.map((link) => (
        <TouchableOpacity
          key={link.key}
          style={[styles.chip, compact && styles.chipCompact, { borderColor: color + '55', backgroundColor: color + '12' }]}
          onPress={() => abrirUrl(link.url)}
          activeOpacity={0.75}
        >
          <FontAwesomeIcon icon={ICONOS[link.key] || faGlobe} size={compact ? 14 : 16} color={color} />
          <Text style={[styles.chipTxt, compact && styles.chipTxtCompact, { color }]}>{link.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1.5,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 13,
  },
  chipCompact: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  chipTxt: {
    fontSize: 13,
    fontWeight: '700',
  },
  chipTxtCompact: {
    fontSize: 12,
  },
});

export default RedesSocialesLinks;
