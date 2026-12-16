import React from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import LoadingScreen from '../components/common/LoadingScreen';

import AuthNavigator    from './AuthNavigator';
import ClienteNavigator from './ClienteNavigator';
import ComercianteNavigator from './ComercianteNavigator';
import DeliveryNavigator from './DeliveryNavigator';
import AdminNavigator   from './AdminNavigator';

const Stack = createNativeStackNavigator();
export const navigationRef = createNavigationContainerRef();

const RootNavigator = () => {
  const { isLoading, isAuthenticated, user } = useAuth();

  if (isLoading) return <LoadingScreen />;

  const getNavigator = () => {
    if (!isAuthenticated) return <AuthNavigator />;
    switch (user?.rol) {
      case 'cliente':     return <ClienteNavigator />;
      case 'comerciante': return <ComercianteNavigator />;
      case 'delivery':    return <DeliveryNavigator />;
      case 'admin':       return <AdminNavigator />;
      default:            return <AuthNavigator />;
    }
  };

  return (
    <NavigationContainer ref={navigationRef}>
      {getNavigator()}
    </NavigationContainer>
  );
};

export default RootNavigator;
