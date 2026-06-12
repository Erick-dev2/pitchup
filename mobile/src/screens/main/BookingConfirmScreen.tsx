import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, FONT } from '../../utils/theme';

export function BookingConfirmScreen({ navigation }: any) {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <Ionicons name="checkmark-circle" size={80} color={COLORS.success} />
      </View>
      <Text style={styles.title}>¡Reserva confirmada!</Text>
      <Text style={styles.sub}>Recibirás una notificación recordatorio antes del partido</Text>
      <TouchableOpacity style={styles.btn} onPress={() => navigation.navigate('EventsList')}>
        <Text style={styles.btnText}>Ver más partidos</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl },
  iconWrap: { marginBottom: SPACING.xl },
  title: { fontSize: FONT.sizes.xxl, fontWeight: '800', color: COLORS.text, textAlign: 'center', marginBottom: SPACING.sm },
  sub: { fontSize: FONT.sizes.md, color: COLORS.textSecondary, textAlign: 'center', marginBottom: SPACING.xl },
  btn: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, paddingHorizontal: SPACING.xxl },
  btnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
});
