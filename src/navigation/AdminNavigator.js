import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faChartColumn, faUsers, faShop, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { faUser } from '@fortawesome/free-regular-svg-icons';
import { COLORS } from '../constants';
import LogoHeader from '../components/common/LogoHeader';

import AdminDashboardScreen   from '../screens/admin/DashboardScreen';
import AdminUsuariosScreen    from '../screens/admin/UsuariosScreen';
import AdminComerciosScreen   from '../screens/admin/ComerciosScreen';
import AdminUsuarioDetalleScreen from '../screens/admin/UsuarioDetalleScreen';
import BilleteraAdminScreen   from '../screens/admin/BilleteraAdminScreen';
import PerfilScreen           from '../screens/shared/PerfilScreen';
import NotificacionesScreen   from '../screens/shared/NotificacionesScreen';

const Tab = createBottomTabNavigator();

const faIcon = (iconDef) => ({ color }) => (
  <FontAwesomeIcon icon={iconDef} size={22} color={color} />
);

const AdminTabs = () => {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ navigation }) => ({
        headerShown: true,
        header: () => <LogoHeader onPress={() => navigation.navigate('Dashboard')} />,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray,
        tabBarHideOnKeyboard: true,
        tabBarStyle: { height: 60 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 4 },
      })}
    >
      <Tab.Screen name="Dashboard" component={AdminDashboardScreen} options={{ tabBarIcon: faIcon(faChartColumn), title: 'Dashboard' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Usuarios"  component={AdminUsuariosScreen}  options={{ tabBarIcon: faIcon(faUsers),       title: 'Usuarios' }}  listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Comercios" component={AdminComerciosScreen}  options={{ tabBarIcon: faIcon(faShop),        title: 'Comercios' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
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
  </RootStack.Navigator>
);

export default AdminNavigator;
