import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, Image, StyleSheet, DeviceEventEmitter, Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { useNotificaciones } from '../../context/NotificacionesContext';
import { COLORS } from '../../constants';
import { getHeaderContentHeight, getLayoutScale, getTopInset } from '../../utils/layout';

/**
 * TOP APP BAR de la app.
 *
 * Importante (edge-to-edge Android / iOS):
 * - paddingTop = top inset real => reserva la STATUS BAR del sistema.
 * - El contenido del header va DEBAJO de esa reserva.
 * Así nunca se superpone con hora/wifi/batería/señal.
 */
const LogoHeader = ({ onPress }) => {
  const insets     = useSafeAreaInsets();
  const navigation = useNavigation();
  const { noLeidas } = useNotificaciones();
  const [width, setWidth] = useState(Dimensions.get('window').width);

  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }) => setWidth(window.width));
    return () => sub?.remove?.();
  }, []);

  const s = getLayoutScale();
  const topInset = getTopInset(insets.top);
  const contentHeight = getHeaderContentHeight();
  const logoWidth = Math.min(width * 0.56, 230 * s);
  const logoHeight = Math.min(52 * s, contentHeight - 10);

  return (
    <View style={[styles.container, { paddingTop: topInset, height: topInset + contentHeight }]}>
      <TouchableOpacity
        style={[styles.btn, { height: contentHeight }]}
        onPress={() => { DeviceEventEmitter.emit('scrollToTop'); onPress?.(); }}
        activeOpacity={0.75}
      >
        <Image
          source={require('../../../assets/logo-header.png')}
          style={[
            styles.logo,
            {
              width: logoWidth,
              height: logoHeight,
              marginLeft: -10 * s,
            },
          ]}
          resizeMode="contain"
        />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.bellBtn, { height: contentHeight, minWidth: 44 }]}
        onPress={() => navigation.navigate('Notificaciones')}
        activeOpacity={0.7}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <FontAwesomeIcon icon={faBell} size={22 * s} color={COLORS.gray} />
        {noLeidas > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeTxt}>{noLeidas > 9 ? '9+' : noLeidas}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingRight: 10,
    paddingBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.grayMid,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingRight: 4,
  },
  logo: {
    resizeMode: 'contain',
  },
  bellBtn: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 4,
    backgroundColor: COLORS.error,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  badgeTxt: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.white,
  },
});

export default LogoHeader;
