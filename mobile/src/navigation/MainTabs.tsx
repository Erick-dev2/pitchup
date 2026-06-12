import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import { HomeScreen } from '../screens/main/HomeScreen';
import { EventDetailScreen } from '../screens/main/EventDetailScreen';
import { BookingConfirmScreen } from '../screens/main/BookingConfirmScreen';
import { ProfileScreen } from '../screens/main/ProfileScreen';
import { EditProfileScreen } from '../screens/main/EditProfileScreen';
import { FullStatsScreen } from '../screens/main/FullStatsScreen';
import { FriendsScreen } from '../screens/main/FriendsScreen';
import { RankingScreen } from '../screens/main/RankingScreen';
import { PlayerPublicProfileScreen } from '../screens/main/PlayerPublicProfileScreen';
import { WalletScreen } from '../screens/main/WalletScreen';
import { NotificationsScreen } from '../screens/main/NotificationsScreen';
import { CreateEventScreen } from '../screens/admin/CreateEventScreen';
import { EnterResultsScreen } from '../screens/admin/EnterResultsScreen';
import { COLORS } from '../utils/theme';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const ProfileStack = createNativeStackNavigator();
const RankingStack = createNativeStackNavigator();

function HomeStackNav() {
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false }}>
      <HomeStack.Screen name="EventsList" component={HomeScreen} />
      <HomeStack.Screen name="EventDetail" component={EventDetailScreen} />
      <HomeStack.Screen name="BookingConfirm" component={BookingConfirmScreen} />
      <HomeStack.Screen name="EnterResults" component={EnterResultsScreen} />
    </HomeStack.Navigator>
  );
}

function ProfileStackNav() {
  return (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name="Profile" component={ProfileScreen} />
      <ProfileStack.Screen name="EditProfile" component={EditProfileScreen} />
      <ProfileStack.Screen name="FullStats" component={FullStatsScreen} />
      <ProfileStack.Screen name="Friends" component={FriendsScreen} />
      <ProfileStack.Screen name="CreateEvent" component={CreateEventScreen} />
    </ProfileStack.Navigator>
  );
}

function RankingStackNav() {
  return (
    <RankingStack.Navigator screenOptions={{ headerShown: false }}>
      <RankingStack.Screen name="Leaderboard" component={RankingScreen} />
      <RankingStack.Screen name="PlayerPublicProfile" component={PlayerPublicProfileScreen} />
      <RankingStack.Screen name="EventDetail" component={EventDetailScreen} />
      <RankingStack.Screen name="EnterResults" component={EnterResultsScreen} />
    </RankingStack.Navigator>
  );
}

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: { backgroundColor: COLORS.surface, borderTopColor: COLORS.border },
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textSecondary,
        tabBarIcon: ({ color, size, focused }) => {
          const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
            Inicio: focused ? 'football' : 'football-outline',
            Perfil: focused ? 'person' : 'person-outline',
            Ranking: focused ? 'trophy' : 'trophy-outline',
            Cartera: focused ? 'wallet' : 'wallet-outline',
            Notificaciones: focused ? 'notifications' : 'notifications-outline',
          };
          return <Ionicons name={icons[route.name] ?? 'ellipse'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Inicio" component={HomeStackNav} />
      <Tab.Screen name="Perfil" component={ProfileStackNav} />
      <Tab.Screen name="Ranking" component={RankingStackNav} />
      <Tab.Screen name="Cartera" component={WalletScreen} />
      <Tab.Screen name="Notificaciones" component={NotificationsScreen} />
    </Tab.Navigator>
  );
}
