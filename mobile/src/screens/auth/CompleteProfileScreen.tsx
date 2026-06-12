import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  ActivityIndicator, ScrollView,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { ALL_POSITIONS, POSITION_LABELS, Position } from '../../utils/positions';
import { AuthStackParamList } from '../../navigation/AuthStack';

type Props = { navigation: NativeStackNavigationProp<AuthStackParamList, 'CompleteProfile'> };

export function CompleteProfileScreen({ navigation }: Props) {
  const { refreshUser } = useAuthStore();
  const [position, setPosition] = useState<Position>('CENTER');
  const [dateOfBirth, setDateOfBirth] = useState('1995-01-01');
  const [loading, setLoading] = useState(false);

  const handleComplete = async () => {
    setLoading(true);
    try {
      await api.put('/auth/complete-profile', { position, dateOfBirth });
      await refreshUser();
      navigation.navigate('PhoneVerification');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'Error al guardar perfil');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Completa tu perfil</Text>
      <Text style={styles.subtitle}>Necesitamos algunos datos para personalizar tu experiencia</Text>

      <Text style={styles.label}>¿Cuál es tu posición?</Text>
      <View style={styles.positionRow}>
        {ALL_POSITIONS.map((pos) => {
          const info = POSITION_LABELS[pos];
          return (
            <TouchableOpacity
              key={pos}
              style={[styles.posBtn, position === pos && styles.posBtnActive]}
              onPress={() => setPosition(pos)}
            >
              <Text style={styles.posIcon}>{info.emoji}</Text>
              <Text style={[styles.posText, position === pos && styles.posTextActive]}>
                {info.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Fecha de nacimiento</Text>
      <Text style={styles.hint}>Formato: AAAA-MM-DD (ej: 1995-06-15)</Text>
      <View style={styles.input}>
        <Text style={styles.inputText}>{dateOfBirth}</Text>
      </View>
      {/* En producción usar DateTimePicker */}

      <TouchableOpacity style={styles.btn} onPress={handleComplete} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Continuar</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: COLORS.background, padding: SPACING.lg, paddingTop: 60 },
  title: { fontSize: FONT.sizes.xxl, fontWeight: '800', color: COLORS.text, marginBottom: SPACING.xs },
  subtitle: { fontSize: FONT.sizes.md, color: COLORS.textSecondary, marginBottom: SPACING.xl },
  label: { fontSize: FONT.sizes.md, fontWeight: '600', color: COLORS.text, marginBottom: SPACING.sm },
  hint: { fontSize: FONT.sizes.sm, color: COLORS.textMuted, marginBottom: SPACING.sm },
  positionRow: { flexDirection: 'row', gap: SPACING.md, marginBottom: SPACING.xl },
  posBtn: {
    flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.lg,
    alignItems: 'center', borderWidth: 2, borderColor: 'transparent',
  },
  posBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surfaceLight },
  posIcon: { fontSize: 32, marginBottom: SPACING.sm },
  posText: { fontSize: FONT.sizes.md, color: COLORS.textSecondary, fontWeight: '600' },
  posTextActive: { color: COLORS.primary },
  input: {
    backgroundColor: COLORS.surface, borderRadius: 10, padding: SPACING.md,
    marginBottom: SPACING.xl,
  },
  inputText: { color: COLORS.text, fontSize: FONT.sizes.md },
  btn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
});
