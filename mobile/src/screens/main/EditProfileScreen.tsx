import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { ALL_POSITIONS, POSITION_LABELS, Position } from '../../utils/positions';

export function EditProfileScreen({ navigation }: any) {
  const { user, refreshUser } = useAuthStore();
  const [name, setName] = useState(user?.name ?? '');
  const [position, setPosition] = useState<Position>((user?.position as Position) ?? 'MIDFIELDER');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    setLoading(true);
    try {
      await api.put('/users/me', { name, position });
      await refreshUser();
      navigation.goBack();
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Editar perfil</Text>
        <TouchableOpacity onPress={handleSave} disabled={loading}>
          {loading ? <ActivityIndicator color={COLORS.primary} /> : <Text style={styles.saveBtn}>Guardar</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Nombre</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholderTextColor={COLORS.textMuted}
          placeholder="Tu nombre"
        />

        <Text style={styles.label}>Posición en el campo</Text>
        <View style={styles.posGrid}>
          {ALL_POSITIONS.map(p => {
            const info = POSITION_LABELS[p];
            const active = position === p;
            return (
              <TouchableOpacity
                key={p}
                style={[styles.posBtn, active && styles.posBtnActive]}
                onPress={() => setPosition(p)}
              >
                <Text style={styles.posIcon}>{info.emoji}</Text>
                <Text style={[styles.posText, active && styles.posTextActive]} numberOfLines={2}>
                  {info.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.md, paddingTop: 52, paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  headerTitle: { fontSize: FONT.sizes.lg, fontWeight: '700', color: COLORS.text },
  saveBtn: { color: COLORS.primary, fontWeight: '700', fontSize: FONT.sizes.md },
  form: { padding: SPACING.lg },
  label: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, marginBottom: SPACING.xs },
  input: {
    backgroundColor: COLORS.surface, borderRadius: 10,
    padding: SPACING.md, color: COLORS.text,
    fontSize: FONT.sizes.md, marginBottom: SPACING.lg,
  },
  posGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.lg,
  },
  posBtn: {
    width: '30%', backgroundColor: COLORS.surface, borderRadius: 12,
    padding: SPACING.sm, alignItems: 'center',
    borderWidth: 2, borderColor: 'transparent', minHeight: 72,
    justifyContent: 'center',
  },
  posBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '18' },
  posIcon: { fontSize: 22, marginBottom: 4 },
  posText: { color: COLORS.textSecondary, fontWeight: '600', fontSize: FONT.sizes.xs, textAlign: 'center' },
  posTextActive: { color: COLORS.primary },
});
