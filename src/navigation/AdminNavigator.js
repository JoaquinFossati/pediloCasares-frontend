import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { COLORS } from '../constants';
import LogoHeader from '../components/common/LogoHeader';

import AdminDashboardScreen   from '../screens/admin/DashboardScreen';
import AdminUsuariosScreen    from '../screens/admin/UsuariosScreen';
import AdminComerciosScreen   from '../screens/admin/ComerciosScreen';
import BilleteraAdminScreen   from '../screens/admin/BilleteraAdminScreen';
import PerfilScreen           from '../screens/shared/PerfilScreen';
import NotificacionesScreen   from '../screens/shared/NotificacionesScreen';

const Tab = createBottomTabNavigator();

const icon = (emoji) => ({ focused }) => (
  <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>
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
        tabBarStyle: { height: 60 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 4 },
      })}
    >
      <Tab.Screen name="Dashboard" component={AdminDashboardScreen} options={{ tabBarIcon: icon('📊'), title: 'Dashboard' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Usuarios"  component={AdminUsuariosScreen}  options={{ tabBarIcon: icon('👥'), title: 'Usuarios' }}  listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Comercios" component={AdminComerciosScreen}  options={{ tabBarIcon: icon('🏪'), title: 'Comercios' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Billetera" component={BilleteraAdminScreen}  options={{ tabBarIcon: icon('💰'), title: 'Billetera' }} listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
      <Tab.Screen name="Perfil"    component={PerfilScreen}          options={{ tabBarIcon: ({ color }) => <FontAwesomeIcon icon={faUser} size={22} color={color} />, title: 'Perfil' }}    listeners={({ navigation }) => ({ tabPress: () => { if (navigation.isFocused()) DeviceEventEmitter.emit('scrollToTop'); } })} />
    </Tab.Navigator>
  );
};

const RootStack = createNativeStackNavigator();

const AdminNavigator = () => (
  <RootStack.Navigator screenOptions={{ headerShown: false }}>
    <RootStack.Screen name="Tabs"           component={AdminTabs} />
    <RootStack.Screen name="Notificaciones" component={NotificacionesScreen} />
  </RootStack.Navigator>
);

export default AdminNavigator;
