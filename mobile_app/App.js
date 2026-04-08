// =============================================================
//  App.js — Root of DT Desk Mobile App
//  Two-tab navigation: Dashboard (control) + Settings (config)
// =============================================================

import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';

import DashboardScreen from './src/screens/DashboardScreen';
import SettingsScreen  from './src/screens/SettingsScreen';

const Tab = createBottomTabNavigator();

const TAB_STYLE = {
  tabBarStyle: {
    backgroundColor: '#0d0d1a',
    borderTopColor:  '#2a2a46',
    height: 60,
    paddingBottom: 8,
  },
  tabBarActiveTintColor:   '#7c6ef8',
  tabBarInactiveTintColor: '#7070a0',
  headerStyle:  { backgroundColor: '#0d0d1a' },
  headerTintColor: '#e8e8f0',
  headerTitleStyle: { fontWeight: '700' },
};

export default function App() {
  return (
    <NavigationContainer>
      <Tab.Navigator screenOptions={TAB_STYLE}>
        <Tab.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{
            title: 'Dashboard',
            tabBarLabel: 'Control',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 20 }}>🖥️</Text>,
          }}
        />
        <Tab.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            title: 'Settings',
            tabBarLabel: 'Settings',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 20 }}>⚙️</Text>,
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
