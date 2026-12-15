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
import { getHeaderContentHeight, getLayoutScale } from '../../utils/layout';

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
  const contentHeight = getHeaderContentHeight();
  // El logo se adapta al ancho del dispositivo: en pantallas chicas se achica
  // y en tablet/grandes se mantiene dentro del header.
  const logoWidth = Math.min(width * 0.58, 240 * s);
  const logoHeight = Math.min(56 * s, contentHeight - 8);

  return (
    <View style={[styles.container, { paddingTop: insets.top, minHeight: insets.top + contentHeight }]}>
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
              marginLeft: -12 * s,
            },
          ]}
          resizeMode="contain"
        />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.bellBtn, { padding: 8 * s }]}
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 12,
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
    justifyContent: 'center',
    paddingRight: 4,
  },
  logo: {
    resizeMode: 'contain',
  },
  bellBtn: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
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
