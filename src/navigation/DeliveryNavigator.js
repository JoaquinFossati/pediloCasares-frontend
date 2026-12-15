import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMotorcycle, faClipboardList, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { faUser } from '@fortawesome/free-regular-svg-icons';
import { COLORS } from '../constants';
import LogoHeader from '../components/common/LogoHeader';
import { getTabBarContentHeight, getFontScale } from '../utils/layout';

import DashboardDeliveryScreen from '../screens/delivery/DashboardScreen';
import DisponiblesScreen       from '../screens/delivery/DisponiblesScreen';
import EntregaActivaScreen     from '../screens/delivery/EntregaActivaScreen';
import HistorialDeliveryScreen from '../screens/delivery/HistorialScreen';
import ChatScreen              from '../screens/shared/ChatScreen';
import PerfilScreen            from '../screens/shared/PerfilScreen';
import BilleteraScreen         from '../screens/shared/BilleteraScreen';
import NotificacionesScreen    from '../screens/shared/NotificacionesScreen';

const Tab   = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Stack de tab: solo la pantalla principal
const HomeStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="DashboardDelivery" component={DashboardDeliveryScreen} />
  </Stack.Navigator>
);

const faIcon = (iconDef) => ({ color }) => (
  <FontAwesomeIcon icon={iconDef} size={22} color={color} />
);

const DeliveryTabs = () => {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ navigation }) => ({
        headerShown: true,
        header: () => <LogoHeader onPress={() => navigation.navigate('Inicio')} />,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: getTabBarContentHeight() + insets.bottom,
          paddingBottom: Math.max(4, insets.bottom - 2),
          paddingTop: 4,
          minHeight: 48,
        },
        tabBarLabelStyle: { fontSize: Math.round(11 * getFontScale()), fontWeight: '600' },
        tabBarIconStyle: { marginTop: 2 },
      })}
    >
      <Tab.Screen name="Inicio"    component={HomeStack}               options={{ tabBarIcon: faIcon(faMotorcycle),    title: 'Inicio' }}    listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Historial" component={HistorialDeliveryScreen} options={{ tabBarIcon: faIcon(faClipboardList), title: 'Historial' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Billetera" component={BilleteraScreen}         options={{ tabBarIcon: faIcon(faSackDollar),    title: 'Billetera' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Perfil"    component={PerfilScreen}            options={{ tabBarIcon: faIcon(faUser),          title: 'Perfil' }}    listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
    </Tab.Navigator>
  );
};

// Pantallas de detalle en el RootStack: renderizan sobre las tabs (sin LogoHeader ni tab bar)
const RootStack = createNativeStackNavigator();

const DeliveryNavigator = () => (
  <RootStack.Navigator screenOptions={{ headerShown: false }}>
    <RootStack.Screen name="Tabs"           component={DeliveryTabs} />
    <RootStack.Screen name="Disponibles"    component={DisponiblesScreen} />
    <RootStack.Screen name="EntregaActiva"  component={EntregaActivaScreen} />
    <RootStack.Screen name="Chat"           component={ChatScreen} />
    <RootStack.Screen name="Notificaciones" component={NotificacionesScreen} />
  </RootStack.Navigator>
);

export default DeliveryNavigator;
