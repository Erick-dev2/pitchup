import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Image,
  ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatShortDate } from '../../utils/dateUtils';
import { POSITION_LABELS } from '../../utils/positions';

function getLevelRank(level: number) {
  if (level >= 80) return { label: 'Élite',       color: '#FFD700' };
  if (level >= 60) return { label: 'Avanzado',    color: '#E91E63' };
  if (level >= 40) return { label: 'Competitivo', color: '#9C27B0' };
  if (level >= 20) return { label: 'Intermedio',  color: '#2196F3' };
  return               { label: 'Principiante', color: '#4CAF50' };
}

export function PlayerPublicProfileScreen({ route, navigation }: any) {
  const { userId } = route.params;
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/users/${userId}/profile`)
      .then(({ data }) => setProfile(data))
      .finally(() => setLoading(false));
  }, [userId]);

  if (loading) return <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />;
  if (!profile) return null;

  const rank = getLevelRank(profile.level);
  const winRate = profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;
  const pos = POSITION_LABELS[profile.position as keyof typeof POSITION_LABELS];

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        {profile.photoUrl ? (
          <Image source={{ uri: profile.photoUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarInitial}>{profile.name[0].toUpperCase()}</Text>
          </View>
        )}
        <Text style={styles.name}>{profile.name}</Text>
        {pos && (
          <View style={styles.posBadge}>
            <Text style={styles.posText}>{pos.emoji} {pos.label}</Text>
          </View>
        )}
      </View>

      {/* ELO card */}
      <View style={styles.eloCard}>
        <View style={styles.eloLeft}>
          <Text style={styles.eloNumber}>{profile.level.toFixed(1)}</Text>
          <Text style={styles.eloLabel}>ELO</Text>
        </View>
        <View style={styles.eloRight}>
          <View style={[styles.rankBadge, { backgroundColor: rank.color + '33' }]}>
            <Text style={[styles.rankText, { color: rank.color }]}>{rank.label}</Text>
          </View>
          <Text style={styles.attitudeRow}>
            Actitud: {'★'.repeat(Math.round(profile.attitude))}{'☆'.repeat(5 - Math.round(profile.attitude))}
          </Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsGrid}>
        {([
          ['Partidos', profile.gamesPlayed, undefined],
          ['Victorias', profile.wins,       COLORS.win],
          ['Empates',   profile.draws,      COLORS.draw],
          ['Derrotas',  profile.losses,     COLORS.loss],
          ['% Victoria', `${winRate}%`,     undefined],
          ['MVPs',      profile.mvpWins,    COLORS.accent],
        ] as [string, string | number, string | undefined][]).map(([label, value, color]) => (
          <View key={label} style={styles.statBox}>
            <Text style={[styles.statValue, color ? { color } : {}]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        ))}
      </View>

      {/* Historial de partidos */}
      <View style={styles.history}>
        <Text style={styles.historyTitle}>Partidos jugados</Text>

        {profile.recentStats?.length === 0 && (
          <Text style={styles.emptyText}>Sin partidos aún</Text>
        )}

        {profile.recentStats?.map((stat: any) => {
          const delta = (stat.levelAfter - stat.levelBefore).toFixed(1);
          const positive = stat.levelAfter >= stat.levelBefore;
          return (
            <TouchableOpacity
              key={stat.id}
              style={styles.matchCard}
              onPress={() => navigation.navigate('EventDetail', { eventId: stat.event?.id })}
              activeOpacity={0.8}
            >
              {/* Resultado */}
              <View style={[styles.resultBadge, {
                backgroundColor:
                  stat.result === 'WIN'  ? COLORS.win  + '22' :
                  stat.result === 'DRAW' ? COLORS.draw + '22' : COLORS.loss + '22',
              }]}>
                <Text style={[styles.resultText, {
                  color: stat.result === 'WIN' ? COLORS.win : stat.result === 'DRAW' ? COLORS.draw : COLORS.loss,
                }]}>
                  {stat.result === 'WIN' ? 'V' : stat.result === 'DRAW' ? 'E' : 'D'}
                </Text>
              </View>

              {/* Info partido */}
              <View style={styles.matchInfo}>
                <Text style={styles.matchTitle} numberOfLines={1}>
                  {stat.mvpWon ? '🏆 ' : ''}{stat.event?.title}
                </Text>
                <Text style={styles.matchMeta}>
                  {stat.event?.field?.name} · {formatShortDate(stat.event?.date)}
                </Text>
                <Text style={styles.matchAttitude}>
                  Actitud: {'★'.repeat(stat.attitudeRating)}{'☆'.repeat(5 - stat.attitudeRating)}
                </Text>
              </View>

              {/* Delta ELO + flecha */}
              <View style={styles.matchRight}>
                <Text style={[styles.delta, { color: positive ? COLORS.win : COLORS.loss }]}>
                  {positive ? '+' : ''}{delta}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.surface, alignItems: 'center',
    paddingTop: 52, paddingBottom: SPACING.lg, paddingHorizontal: SPACING.lg,
  },
  backBtn: { position: 'absolute', top: 52, left: SPACING.lg, padding: 4 },
  avatar: { width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: COLORS.primary, marginBottom: SPACING.sm },
  avatarPlaceholder: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.sm,
  },
  avatarInitial: { fontSize: 32, fontWeight: '800', color: '#fff' },
  name: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  posBadge: { backgroundColor: COLORS.surfaceLight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  posText: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  eloCard: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.lg,
    margin: SPACING.md, backgroundColor: COLORS.surface, borderRadius: 16, padding: SPACING.lg,
  },
  eloLeft: { alignItems: 'center' },
  eloNumber: { fontSize: 52, fontWeight: '900', color: COLORS.text, lineHeight: 56 },
  eloLabel: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary },
  eloRight: { flex: 1, gap: SPACING.sm },
  rankBadge: { borderRadius: 8, paddingHorizontal: SPACING.sm, paddingVertical: 4, alignSelf: 'flex-start' },
  rankText: { fontSize: FONT.sizes.sm, fontWeight: '700' },
  attitudeRow: { fontSize: FONT.sizes.sm, color: '#FFD700' },
  statsGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: SPACING.md, gap: SPACING.sm, marginBottom: SPACING.sm,
  },
  statBox: {
    flex: 1, minWidth: '28%', backgroundColor: COLORS.surface,
    borderRadius: 12, padding: SPACING.md, alignItems: 'center',
  },
  statValue: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },
  statLabel: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary, marginTop: 2, textAlign: 'center' },
  history: { marginHorizontal: SPACING.md, marginBottom: 32 },
  historyTitle: { fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.sm },
  emptyText: { color: COLORS.textSecondary, textAlign: 'center', paddingVertical: SPACING.lg },
  matchCard: {
    backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md,
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm,
  },
  resultBadge: { width: 38, height: 38, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  resultText: { fontWeight: '900', fontSize: FONT.sizes.md },
  matchInfo: { flex: 1 },
  matchTitle: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  matchMeta: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, marginTop: 1 },
  matchAttitude: { color: '#FFD700', fontSize: FONT.sizes.xs, marginTop: 2 },
  matchRight: { alignItems: 'flex-end', gap: 2 },
  delta: { fontSize: FONT.sizes.sm, fontWeight: '700' },
});
