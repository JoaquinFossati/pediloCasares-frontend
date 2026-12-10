import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { useNotificaciones } from '../../context/NotificacionesContext';
import { COLORS } from '../../constants';

const LogoHeader = ({ onPress }) => {
  const insets    = useSafeAreaInsets();
  const navigation = useNavigation();
  const { noLeidas } = useNotificaciones();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TouchableOpacity
        style={styles.btn}
        onPress={() => { DeviceEventEmitter.emit('scrollToTop'); onPress?.(); }}
        activeOpacity={0.75}
      >
        <Image
          source={require('../../../assets/logo-header.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bellBtn}
        onPress={() => navigation.navigate('Notificaciones')}
        activeOpacity={0.7}
      >
        <FontAwesomeIcon icon={faBell} size={22} color={COLORS.gray} />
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
    paddingLeft: 0,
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
    paddingVertical: 6,
    paddingLeft: 0,
  },
  logo: {
    width: 260,
    height: 64,
    marginLeft: -18,
  },
  bellBtn: {
    padding: 8,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 4,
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
