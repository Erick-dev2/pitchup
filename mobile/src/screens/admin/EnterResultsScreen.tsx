import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { POSITION_LABELS } from '../../utils/positions';

interface PlayerEntry {
  userId: string;
  name: string;
  position: string;
  team: 'TEAM1' | 'TEAM2';
  attitudeRating: number;
}

export function EnterResultsScreen({ route, navigation }: any) {
  const { eventId } = route.params;
  const [event, setEvent]           = useState<any>(null);
  const [loading, setLoading]       = useState(true);
  const [team1Score, setTeam1Score] = useState('');
  const [team2Score, setTeam2Score] = useState('');
  const [players, setPlayers]       = useState<PlayerEntry[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { loadEvent(); }, [eventId]);

  const loadEvent = async () => {
    try {
      const { data } = await api.get(`/events/${eventId}`);
      setEvent(data);
      const confirmed = (data.bookings ?? []).filter((b: any) => b.status === 'CONFIRMED');
      setPlayers(confirmed.map((b: any) => ({
        userId: b.user.id,
        name: b.user.name,
        position: b.user.position,
        team: b.team === 'TEAM2' ? 'TEAM2' : 'TEAM1',
        attitudeRating: 3,
      })));
      if (data.team1Score != null) setTeam1Score(String(data.team1Score));
      if (data.team2Score != null) setTeam2Score(String(data.team2Score));
    } catch {
      Alert.alert('Error', 'No se pudo cargar el evento');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const update = (userId: string, field: keyof PlayerEntry, value: any) =>
    setPlayers(prev => prev.map(p => p.userId === userId ? { ...p, [field]: value } : p));

  const handleSubmit = async () => {
    const s1 = parseInt(team1Score, 10);
    const s2 = parseInt(team2Score, 10);
    if (isNaN(s1) || isNaN(s2) || s1 < 0 || s2 < 0) {
      return Alert.alert('Error', 'Introduce marcadores válidos (números enteros)');
    }
    if (players.length === 0) {
      return Alert.alert('Error', 'No hay jugadores confirmados en este partido');
    }

    setSubmitting(true);
    try {
      await api.post(`/events/${eventId}/results`, {
        team1Score: s1,
        team2Score: s2,
        playerStats: players.map(p => ({
          userId: p.userId,
          team: p.team,
          attitudeRating: p.attitudeRating,
        })),
      });
      Alert.alert('¡Resultado guardado! ✅', '', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo guardar el resultado');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />;
  if (!event) return null;

  const isReEntry = event.team1Score != null;
  const t1Count = players.filter(p => p.team === 'TEAM1').length;
  const t2Count = players.filter(p => p.team === 'TEAM2').length;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>

        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {isReEntry ? 'Corregir resultado' : 'Introducir resultado'}
          </Text>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {isReEntry && (
            <View style={styles.reEntryBanner}>
              <Ionicons name="warning-outline" size={16} color="#f59e0b" />
              <Text style={styles.reEntryText}>Corrigiendo resultado ya registrado</Text>
            </View>
          )}

          <Text style={styles.eventTitle} numberOfLines={2}>{event.title}</Text>

          {/* Marcador */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreTeam}>
              <Text style={styles.scoreTeamLabel}>Equipo 1</Text>
              <TextInput
                style={styles.scoreInput}
                value={team1Score}
                onChangeText={setTeam1Score}
                keyboardType="number-pad"
                maxLength={2}
                placeholder="0"
                placeholderTextColor={COLORS.textMuted}
                textAlign="center"
              />
            </View>
            <Text style={styles.scoreSep}>–</Text>
            <View style={styles.scoreTeam}>
              <Text style={styles.scoreTeamLabel}>Equipo 2</Text>
              <TextInput
                style={styles.scoreInput}
                value={team2Score}
                onChangeText={setTeam2Score}
                keyboardType="number-pad"
                maxLength={2}
                placeholder="0"
                placeholderTextColor={COLORS.textMuted}
                textAlign="center"
              />
            </View>
          </View>

          <View style={styles.teamSplitRow}>
            <View style={styles.teamSplitChip}>
              <Text style={styles.teamSplitText}>T1 · {t1Count} jug.</Text>
            </View>
            <View style={[styles.teamSplitChip, styles.teamSplitChip2]}>
              <Text style={[styles.teamSplitText, { color: '#60a5fa' }]}>T2 · {t2Count} jug.</Text>
            </View>
          </View>

          {/* Players */}
          <Text style={styles.sectionLabel}>Jugadores ({players.length})</Text>
          {players.map((p) => (
            <View key={p.userId} style={styles.playerCard}>
              <View style={styles.playerCardTop}>
                <View style={styles.playerAvatar}>
                  <Text style={styles.playerAvatarText}>{p.name?.[0]?.toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.playerName}>{p.name}</Text>
                  <Text style={styles.playerPos}>
                    {(POSITION_LABELS as any)[p.position]?.emoji ?? '⚽'} {(POSITION_LABELS as any)[p.position]?.label ?? ''}
                  </Text>
                </View>
              </View>

              {/* Team */}
              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Equipo</Text>
                <View style={styles.teamBtns}>
                  <TouchableOpacity
                    style={[styles.teamBtn, p.team === 'TEAM1' && styles.teamBtn1Active]}
                    onPress={() => update(p.userId, 'team', 'TEAM1')}
                  >
                    <Text style={[styles.teamBtnText, p.team === 'TEAM1' && { color: '#fff' }]}>T1</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.teamBtn, p.team === 'TEAM2' && styles.teamBtn2Active]}
                    onPress={() => update(p.userId, 'team', 'TEAM2')}
                  >
                    <Text style={[styles.teamBtnText, p.team === 'TEAM2' && { color: '#fff' }]}>T2</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Attitude */}
              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Actitud</Text>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map(s => (
                    <TouchableOpacity key={s} onPress={() => update(p.userId, 'attitudeRating', s)}>
                      <Text style={[styles.star, { color: p.attitudeRating >= s ? '#FFD700' : COLORS.textMuted }]}>★</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          ))}

          <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
            {submitting
              ? <ActivityIndicator color="#fff" />
              : <>
                  <Ionicons name="checkmark-circle" size={20} color="#fff" />
                  <Text style={styles.submitBtnText}>
                    {isReEntry ? 'Actualizar resultado' : 'Guardar resultado'}
                  </Text>
                </>
            }
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    paddingHorizontal: SPACING.md, paddingTop: 52, paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text, flex: 1 },
  scroll: { padding: SPACING.md, paddingBottom: 48 },

  reEntryBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#f59e0b22', borderRadius: 10, padding: SPACING.sm,
    marginBottom: SPACING.md, borderWidth: 1, borderColor: '#f59e0b44',
  },
  reEntryText: { color: '#f59e0b', fontWeight: '700', fontSize: FONT.sizes.sm },

  eventTitle: {
    fontSize: FONT.sizes.lg, fontWeight: '700', color: COLORS.text,
    marginBottom: SPACING.md,
  },

  scoreSection: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: SPACING.lg, backgroundColor: COLORS.surface, borderRadius: 16,
    padding: SPACING.lg, marginBottom: SPACING.sm,
  },
  scoreTeam: { alignItems: 'center', flex: 1 },
  scoreTeamLabel: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, fontWeight: '700', marginBottom: 6 },
  scoreInput: {
    width: '100%', backgroundColor: COLORS.surfaceLight, borderRadius: 12,
    borderWidth: 1.5, borderColor: COLORS.border,
    color: COLORS.text, fontSize: 40, fontWeight: '900',
    paddingVertical: SPACING.sm,
  },
  scoreSep: { fontSize: 32, fontWeight: '900', color: COLORS.textMuted },

  teamSplitRow: { flexDirection: 'row', gap: 8, marginBottom: SPACING.md },
  teamSplitChip: {
    flex: 1, backgroundColor: COLORS.primary + '18', borderRadius: 8,
    paddingVertical: 6, alignItems: 'center', borderWidth: 1, borderColor: COLORS.primary + '44',
  },
  teamSplitChip2: { backgroundColor: '#60a5fa18', borderColor: '#60a5fa44' },
  teamSplitText: { color: COLORS.primary, fontWeight: '700', fontSize: FONT.sizes.sm },

  sectionLabel: {
    fontSize: FONT.sizes.sm, fontWeight: '700',
    color: COLORS.textSecondary, marginBottom: SPACING.sm,
  },

  playerCard: {
    backgroundColor: COLORS.surface, borderRadius: 14, padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  playerCardTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  playerAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center',
  },
  playerAvatarText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
  playerName: { color: COLORS.text, fontWeight: '700', fontSize: FONT.sizes.sm },
  playerPos: { color: COLORS.textMuted, fontSize: FONT.sizes.xs, marginTop: 2 },

  fieldRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 6, borderTopWidth: 1, borderTopColor: COLORS.border + '66',
  },
  fieldLabel: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, fontWeight: '600' },

  teamBtns: { flexDirection: 'row', gap: 6 },
  teamBtn: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8,
    borderWidth: 1.5, borderColor: COLORS.border,
  },
  teamBtn1Active: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  teamBtn2Active: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  teamBtnText: { fontWeight: '700', fontSize: FONT.sizes.sm, color: COLORS.textSecondary },

  starsRow: { flexDirection: 'row', gap: 4 },
  star: { fontSize: 24 },

  submitBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    marginTop: SPACING.lg,
  },
  submitBtnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
});
