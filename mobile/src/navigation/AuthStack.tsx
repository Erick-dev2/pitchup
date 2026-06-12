import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { OnboardingScreen } from '../screens/auth/OnboardingScreen';
import { CompleteProfileScreen } from '../screens/auth/CompleteProfileScreen';
import { PhoneVerificationScreen } from '../screens/auth/PhoneVerificationScreen';

export type AuthStackParamList = {
  Onboarding: undefined;
  CompleteProfile: undefined;
  PhoneVerification: undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
      <Stack.Screen name="PhoneVerification" component={PhoneVerificationScreen} />
    </Stack.Navigator>
  );
}
