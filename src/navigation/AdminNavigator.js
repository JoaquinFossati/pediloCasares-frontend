import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DeviceEventEmitter } from 'react-native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faChartColumn, faUsers, faShop, faSackDollar, faClipboardList } from '@fortawesome/free-solid-svg-icons';
import { faUser } from '@fortawesome/free-regular-svg-icons';
import { COLORS } from '../constants';
import LogoHeader from '../components/common/LogoHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFontScale, getTabBarStyle } from '../utils/layout';

import AdminDashboardScreen   from '../screens/admin/DashboardScreen';
import AdminUsuariosScreen    from '../screens/admin/UsuariosScreen';
import AdminComerciosScreen   from '../screens/admin/ComerciosScreen';
import AdminUsuarioDetalleScreen from '../screens/admin/UsuarioDetalleScreen';
import AdminReportesResenasScreen from '../screens/admin/ReportesResenasScreen';
import BilleteraAdminScreen   from '../screens/admin/BilleteraAdminScreen';
import AdminHistorialPedidosScreen from '../screens/admin/HistorialPedidosScreen';
import AdminDevolucionesScreen from '../screens/admin/DevolucionesScreen';
import AdminDevolucionPagoScreen from '../screens/admin/DevolucionPagoScreen';
import AdminRetirosSolicitadosScreen from '../screens/admin/RetirosSolicitadosScreen';
import AdminRetiroPagoScreen from '../screens/admin/RetiroPagoScreen';
import PerfilScreen           from '../screens/shared/PerfilScreen';
import NotificacionesScreen   from '../screens/shared/NotificacionesScreen';

const Tab = createBottomTabNavigator();

const faIcon = (iconDef) => ({ color }) => (
  <FontAwesomeIcon icon={iconDef} size={22} color={color} />
);

const AdminTabs = () => {
  const insets = useSafeAreaInsets();
  // React Navigation maneja el inset inferior de la system nav bar.
  return (
    <Tab.Navigator
      screenOptions={({ navigation }) => ({
        headerShown: true,
        header: () => <LogoHeader onPress={() => navigation.navigate('Dashboard')} />,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray,
        tabBarHideOnKeyboard: true,
        tabBarStyle: getTabBarStyle(insets.bottom),
        tabBarLabelStyle: { fontSize: Math.round(10 * getFontScale()), fontWeight: '600' },
        tabBarIconStyle: { marginTop: 2 },
      })}
    >
      <Tab.Screen name="Dashboard" component={AdminDashboardScreen} options={{ tabBarIcon: faIcon(faChartColumn), title: 'Dashboard' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Usuarios"  component={AdminUsuariosScreen}  options={{ tabBarIcon: faIcon(faUsers),       title: 'Usuarios' }}  listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Comercios" component={AdminComerciosScreen}  options={{ tabBarIcon: faIcon(faShop),        title: 'Comercios' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Pedidos"   component={AdminHistorialPedidosScreen} options={{ tabBarIcon: faIcon(faClipboardList), title: 'Pedidos' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Billetera" component={BilleteraAdminScreen}  options={{ tabBarIcon: faIcon(faSackDollar),  title: 'Billetera' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Perfil"    component={PerfilScreen}          options={{ tabBarIcon: faIcon(faUser),        title: 'Perfil' }}    listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
    </Tab.Navigator>
  );
};

const RootStack = createNativeStackNavigator();

const AdminNavigator = () => (
  <RootStack.Navigator screenOptions={{ headerShown: false }}>
    <RootStack.Screen name="Tabs"           component={AdminTabs} />
    <RootStack.Screen name="Notificaciones" component={NotificacionesScreen} />
    <RootStack.Screen name="UsuarioDetalle" component={AdminUsuarioDetalleScreen} />
    <RootStack.Screen name="ReportesResenas" component={AdminReportesResenasScreen} options={{ headerShown: true, title: 'Reportes de reseñas' }} />
    <RootStack.Screen name="Devoluciones" component={AdminDevolucionesScreen} options={{ headerShown: true, title: 'Devoluciones' }} />
    <RootStack.Screen name="DevolucionPago" component={AdminDevolucionPagoScreen} />
    <RootStack.Screen name="RetirosSolicitados" component={AdminRetirosSolicitadosScreen} options={{ headerShown: true, title: 'Retiros Solicitados' }} />
    <RootStack.Screen name="RetiroPago" component={AdminRetiroPagoScreen} />
  </RootStack.Navigator>
);

export default AdminNavigator;
