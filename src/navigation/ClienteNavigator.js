import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { COLORS } from '../constants';
import LogoHeader from '../components/common/LogoHeader';

import HomeScreen             from '../screens/cliente/HomeScreen';
import ComercioDetalleScreen  from '../screens/cliente/ComercioDetalleScreen';
import CarritoScreen          from '../screens/cliente/CarritoScreen';
import CheckoutScreen         from '../screens/cliente/CheckoutScreen';
import PedidoConfirmadoScreen from '../screens/cliente/PedidoConfirmadoScreen';
import TrackingScreen         from '../screens/cliente/TrackingScreen';
import PedidosScreen          from '../screens/cliente/PedidosScreen';
import ChatScreen             from '../screens/shared/ChatScreen';
import PerfilScreen           from '../screens/shared/PerfilScreen';
import NotificacionesScreen   from '../screens/shared/NotificacionesScreen';

const Tab   = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Stacks de tabs: solo la pantalla principal de cada tab
const HomeStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="HomeList" component={HomeScreen} />
  </Stack.Navigator>
);

const PedidosStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="PedidosList" component={PedidosScreen} />
  </Stack.Navigator>
);

const icon = (emoji) => ({ focused }) => (
  <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>
);

const ClienteTabs = () => {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ navigation }) => ({
        headerShown: true,
        header: () => <LogoHeader onPress={() => navigation.navigate('Inicio')} />,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray,
        tabBarStyle: { height: 60 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 4 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      })}
    >
      <Tab.Screen name="Inicio"  component={HomeStack}    options={{ tabBarIcon: icon('🏠'), title: 'Inicio' }}  listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Pedidos" component={PedidosStack} options={{ tabBarIcon: icon('📦'), title: 'Pedidos' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Perfil"  component={PerfilScreen} options={{ tabBarIcon: ({ color }) => <FontAwesomeIcon icon={faUser} size={22} color={color} />, title: 'Perfil' }}  listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
    </Tab.Navigator>
  );
};

// Pantallas de detalle en el RootStack: renderizan sobre las tabs (sin LogoHeader ni tab bar)
const RootStack = createNativeStackNavigator();

const ClienteNavigator = () => (
  <RootStack.Navigator screenOptions={{ headerShown: false }}>
    <RootStack.Screen name="Tabs"            component={ClienteTabs} />
    <RootStack.Screen name="ComercioDetalle" component={ComercioDetalleScreen} />
    <RootStack.Screen name="Carrito"         component={CarritoScreen} />
    <RootStack.Screen name="Checkout"        component={CheckoutScreen} />
    <RootStack.Screen name="PedidoConfirmado" component={PedidoConfirmadoScreen} />
    <RootStack.Screen name="Tracking"        component={TrackingScreen} />
    <RootStack.Screen name="Chat"            component={ChatScreen} />
    <RootStack.Screen name="Notificaciones"  component={NotificacionesScreen} />
  </RootStack.Navigator>
);

export default ClienteNavigator;
