import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faHeadset } from '@fortawesome/free-solid-svg-icons';
import { COLORS } from '../../constants';
import RedesSocialesLinks from './RedesSocialesLinks';
import { obtenerLinksRedes } from '../../utils/redesSociales';

/**
 * Cartel de Servicio técnico para clientes. El contenido (texto, Instagram,
 * Facebook y WhatsApp/teléfono solo mensajes) lo configura el admin desde su
 * perfil. Los contactos se muestran como links clickeables.
 */
const CartelServicioTecnico = ({ config }) => {
  if (!config) return null;
  const whatsappMensaje = 'Hola, necesito servicio técnico.';
  const redes = {
    instagram: config.instagram,
    facebook: config.facebook,
    whatsapp: config.whatsapp,
  };
  const links = obtenerLinksRedes(redes, { whatsappMensaje });
  if (!links.length) return null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconBox}>
          <FontAwesomeIcon icon={faHeadset} size={18} color={COLORS.primary} />
        </View>
        <Text style={styles.title}>Servicio técnico</Text>
      </View>
      <Text style={styles.text}>
        {String(config.texto || '').trim() ||
          '¿Necesitás ayuda con la app? Contactanos por redes sociales o WhatsApp (solo mensajes, sin llamadas).'}
      </Text>
      <RedesSocialesLinks
        redes={redes}
        whatsappMensaje={whatsappMensaje}
        style={{ marginTop: 10 }}
      />
      {config.whatsapp ? (
        <Text style={styles.hint}>Atención solo por mensajes, sin llamadas.</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#EEF4FF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#C7DBFF',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary + '18',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  text: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19 },
  hint: { fontSize: 11, color: COLORS.textSecondary, marginTop: 8, fontStyle: 'italic' },
});

export default CartelServicioTecnico;
