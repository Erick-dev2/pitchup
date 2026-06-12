import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, TextInput } from 'react-native';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';

export function PhoneVerificationScreen() {
  const { refreshUser } = useAuthStore();
  const [phone, setPhone] = useState('+34');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const sendCode = async () => {
    setLoading(true);
    try {
      await api.post('/auth/phone/send-code', { phone });
      setCodeSent(true);
      Alert.alert('Código enviado', `SMS enviado a ${phone}. En modo mock el código es: 123456`);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'Error al enviar SMS');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    setLoading(true);
    try {
      await api.post('/auth/phone/verify', { phone, code });
      await refreshUser();
    } catch (err: any) {
      Alert.alert('Código incorrecto', err.response?.data?.error ?? 'Código inválido o expirado');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Verifica tu teléfono</Text>
      <Text style={styles.subtitle}>Necesitamos tu número para confirmar reservas y recibir notificaciones</Text>

      <TextInput
        style={styles.input}
        placeholder="+34 600 000 000"
        placeholderTextColor={COLORS.textMuted}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        editable={!codeSent}
      />

      {!codeSent ? (
        <TouchableOpacity style={styles.btn} onPress={sendCode} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Enviar código SMS</Text>}
        </TouchableOpacity>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="Código de 6 dígitos"
            placeholderTextColor={COLORS.textMuted}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
          />
          <TouchableOpacity style={styles.btn} onPress={verifyCode} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verificar</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnSkip} onPress={refreshUser}>
            <Text style={styles.btnSkipText}>Omitir por ahora</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: SPACING.lg, paddingTop: 60 },
  title: { fontSize: FONT.sizes.xxl, fontWeight: '800', color: COLORS.text, marginBottom: SPACING.xs },
  subtitle: { fontSize: FONT.sizes.md, color: COLORS.textSecondary, marginBottom: SPACING.xl },
  input: {
    backgroundColor: COLORS.surface, borderRadius: 10, padding: SPACING.md,
    color: COLORS.text, fontSize: FONT.sizes.lg, marginBottom: SPACING.md,
    textAlign: 'center',
  },
  btn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginBottom: SPACING.sm },
  btnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
  btnSkip: { paddingVertical: 12, alignItems: 'center' },
  btnSkipText: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm },
});
