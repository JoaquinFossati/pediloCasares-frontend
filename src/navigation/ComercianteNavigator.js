import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faChartColumn, faCartShopping, faPizzaSlice, faClipboardList, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { faUser } from '@fortawesome/free-regular-svg-icons';
import { COLORS } from '../constants';
import LogoHeader from '../components/common/LogoHeader';
import { getTabBarContentHeight, getFontScale } from '../utils/layout';

import DashboardComercioScreen from '../screens/comerciante/DashboardScreen';
import PedidosActivosScreen    from '../screens/comerciante/PedidosActivosScreen';
import ProductosScreen         from '../screens/comerciante/ProductosScreen';
import HistorialScreen         from '../screens/comerciante/HistorialScreen';
import MiComercioScreen        from '../screens/comerciante/MiComercioScreen';
import ChatScreen              from '../screens/shared/ChatScreen';
import PerfilScreen            from '../screens/shared/PerfilScreen';
import BilleteraScreen         from '../screens/shared/BilleteraScreen';
import NotificacionesScreen    from '../screens/shared/NotificacionesScreen';
import ImportarProductosScreen from '../screens/comerciante/ImportarProductosScreen';
import CuponesScreen          from '../screens/comerciante/CuponesScreen';

const Tab   = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Stacks de tabs: solo la pantalla principal de cada tab
const DashboardStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="DashboardMain" component={DashboardComercioScreen} />
  </Stack.Navigator>
);

const PedidosStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="PedidosActivos" component={PedidosActivosScreen} />
  </Stack.Navigator>
);

const faIcon = (iconDef) => ({ color }) => (
  <FontAwesomeIcon icon={iconDef} size={22} color={color} />
);

const ComercianteTabs = () => {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ navigation }) => ({
        headerShown: true,
        header: () => <LogoHeader onPress={() => navigation.navigate('Dashboard')} />,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: getTabBarContentHeight() + insets.bottom,
          paddingBottom: Math.max(4, insets.bottom - 2),
          paddingTop: 4,
          minHeight: 48,
        },
        tabBarLabelStyle: { fontSize: Math.round(10 * getFontScale()), fontWeight: '600' },
        tabBarIconStyle: { marginTop: 2 },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardStack}  options={{ tabBarIcon: faIcon(faChartColumn),   title: 'Dashboard' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Pedidos"   component={PedidosStack}    options={{ tabBarIcon: faIcon(faCartShopping),  title: 'Pedidos' }}   listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Productos" component={ProductosScreen}  options={{ tabBarIcon: faIcon(faPizzaSlice),    title: 'Productos' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Historial" component={HistorialScreen}  options={{ tabBarIcon: faIcon(faClipboardList), title: 'Historial' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Billetera" component={BilleteraScreen}  options={{ tabBarIcon: faIcon(faSackDollar),    title: 'Billetera' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Perfil"    component={PerfilScreen}     options={{ tabBarIcon: faIcon(faUser),          title: 'Perfil' }}    listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
    </Tab.Navigator>
  );
};

// Pantallas de detalle en el RootStack: renderizan sobre las tabs (sin LogoHeader ni tab bar)
const RootStack = createNativeStackNavigator();

const ComercianteNavigator = () => (
  <RootStack.Navigator screenOptions={{ headerShown: false }}>
    <RootStack.Screen name="Tabs"           component={ComercianteTabs} />
    <RootStack.Screen name="MiComercio"     component={MiComercioScreen} />
    <RootStack.Screen name="Chat"              component={ChatScreen} />
    <RootStack.Screen name="Notificaciones"    component={NotificacionesScreen} />
    <RootStack.Screen name="ImportarProductos" component={ImportarProductosScreen} />
    <RootStack.Screen name="Cupones"           component={CuponesScreen} />
  </RootStack.Navigator>
);

export default ComercianteNavigator;
