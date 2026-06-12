import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  ActivityIndicator, ScrollView,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { AuthStackParamList } from '../../navigation/AuthStack';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_WEB_CLIENT_ID = '555037650638-a6po8ftec1gq8i8932i0gkvhd21229i6.apps.googleusercontent.com';

type Props = { navigation: NativeStackNavigationProp<AuthStackParamList, 'Onboarding'> };

export function OnboardingScreen({ navigation }: Props) {
  const { login } = useAuthStore();
  const [googleLoading, setGoogleLoading] = useState(false);

  const discovery = AuthSession.useAutoDiscovery('https://accounts.google.com');
  const redirectUri = AuthSession.makeRedirectUri({ useProxy: true });

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: GOOGLE_WEB_CLIENT_ID,
      scopes: ['openid', 'profile', 'email'],
      responseType: AuthSession.ResponseType.Token,
      redirectUri,
      usePKCE: false,
    },
    discovery,
  );

  useEffect(() => {
    if (response?.type === 'success') {
      const accessToken = response.params?.access_token;
      if (accessToken) handleGoogleSuccess(accessToken);
      else Alert.alert('Error', 'No se recibió token de Google');
    } else if (response?.type === 'error') {
      Alert.alert('Error', 'No se pudo completar el inicio de sesión con Google');
    }
  }, [response]);

  const handleGoogleSuccess = async (accessToken: string) => {
    setGoogleLoading(true);
    try {
      const { data } = await api.post('/auth/google', { accessToken });
      await login(data.accessToken, data.refreshToken, data.user);
      if (data.isNewUser) navigation.navigate('CompleteProfile');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo iniciar sesión');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      bounces={false}
    >
      <View style={styles.hero}>
        <Text style={styles.logo}>⚽</Text>
        <Text style={styles.title}>PitchUp</Text>
        <Text style={styles.subtitle}>Reserva tu pachanga en Mallorca</Text>
      </View>

      <View style={styles.features}>
        {[
          ['🏟️', 'Encuentra partidos cerca'],
          ['📊', 'Sigue tu ELO y estadísticas'],
          ['🏆', 'Compite en el ranking'],
          ['👥', 'Juega con amigos'],
        ].map(([icon, text]) => (
          <View key={text} style={styles.featureRow}>
            <Text style={styles.featureIcon}>{icon}</Text>
            <Text style={styles.featureText}>{text}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.btnGoogle, (googleLoading || !request) && styles.btnDisabled]}
        onPress={() => promptAsync({ useProxy: true })}
        disabled={googleLoading || !request}
      >
        {googleLoading ? (
          <ActivityIndicator color="#1a1a1a" />
        ) : (
          <>
            <Text style={styles.googleIcon}>G</Text>
            <Text style={styles.btnGoogleText}>Continuar con Google</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.legal}>Al continuar aceptas los Términos y Condiciones</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
    paddingTop: 80,
    paddingBottom: SPACING.xl,
  },
  hero: { alignItems: 'center', marginBottom: SPACING.xl },
  logo: { fontSize: 80 },
  title: { fontSize: FONT.sizes.title, fontWeight: '800', color: COLORS.text, marginTop: SPACING.sm },
  subtitle: { fontSize: FONT.sizes.md, color: COLORS.textSecondary, marginTop: SPACING.xs },
  features: { marginBottom: SPACING.xl },
  featureRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.md },
  featureIcon: { fontSize: 24, marginRight: SPACING.md },
  featureText: { fontSize: FONT.sizes.md, color: COLORS.text },
  btnGoogle: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#ddd',
    marginBottom: SPACING.md,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  btnDisabled: { opacity: 0.6 },
  googleIcon: { fontSize: 18, fontWeight: '900', color: '#4285F4' },
  btnGoogleText: { color: '#1a1a1a', fontWeight: '700', fontSize: FONT.sizes.md },
  legal: { textAlign: 'center', color: COLORS.textMuted, fontSize: FONT.sizes.xs, marginTop: SPACING.sm },
});
