import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, ActivityIndicator, RefreshControl, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatShortDate } from '../../utils/dateUtils';
import { POSITION_LABELS } from '../../utils/positions';
import { EloChart } from '../../components/EloChart';

export function ProfileScreen({ navigation }: any) {
  const { user, refreshUser, logout } = useAuthStore();
  const [stats, setStats]         = useState<any[]>([]);
  const [eloHistory, setEloHistory] = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => { refreshUser(); loadData(); }, []);

  const loadData = async () => {
    try {
      const [statsRes, historyRes] = await Promise.all([
        api.get(`/users/${user?.id}/stats`, { params: { limit: 10 } }),
        api.get(`/users/${user?.id}/elo-history`),
      ]);
      setStats(statsRes.data);
      setEloHistory(historyRes.data);
    } catch { } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handlePickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images' as any,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.2,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]?.base64) return;
      setUploadingPhoto(true);
      try {
        const photo = 'data:image/jpeg;base64,' + result.assets[0].base64;
        await api.post('/users/me/photo', { photo });
        await refreshUser();
      } catch (err: any) {
        Alert.alert('Error', err?.response?.data?.error ?? 'No se pudo subir la foto');
      } finally {
        setUploadingPhoto(false);
      }
    } catch (err: any) {
      Alert.alert('Error al abrir galería', err?.message ?? String(err));
    }
  };

  if (!user) return null;

  // Nivel ELO con rangos visuales
  const level = user.level;
  const levelRank = getLevelRank(level);
  const winRate = user.gamesPlayed > 0 ? Math.round((user.wins / user.gamesPlayed) * 100) : 0;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); refreshUser(); loadData(); }} tintColor={COLORS.primary} />}
    >
      {/* Header con foto */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.navigate('EditProfile')} style={styles.editBtn}>
          <Ionicons name="create-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handlePickPhoto} style={styles.avatarWrap} disabled={uploadingPhoto}>
          {uploadingPhoto ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : user.photoUrl ? (
            <Image source={{ uri: user.photoUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarInitial}>{user.name[0].toUpperCase()}</Text>
            </View>
          )}
          <View style={styles.cameraIcon}>
            <Ionicons name="camera" size={14} color="#fff" />
          </View>
        </TouchableOpacity>
        <Text style={styles.name}>{user.name}</Text>
        <View style={styles.positionBadge}>
          <Text style={styles.positionText}>
            {POSITION_LABELS[user.position as keyof typeof POSITION_LABELS]
              ? `${POSITION_LABELS[user.position as keyof typeof POSITION_LABELS].emoji} ${POSITION_LABELS[user.position as keyof typeof POSITION_LABELS].label}`
              : '⚽ Jugador'}
          </Text>
        </View>
        <View style={styles.phoneRow}>
          <Ionicons name={user.phoneVerified ? 'shield-checkmark' : 'shield-outline'} size={14} color={user.phoneVerified ? COLORS.success : COLORS.textMuted} />
          <Text style={[styles.phoneText, !user.phoneVerified && styles.phoneTextMuted]}>
            {user.phoneVerified ? 'Teléfono verificado' : 'Teléfono sin verificar'}
          </Text>
        </View>
      </View>

      {/* ELO / Nivel */}
      <View style={styles.eloCard}>
        <View style={styles.eloLeft}>
          <Text style={styles.eloLabel}>Nivel ELO</Text>
          <Text style={styles.eloNumber}>{level.toFixed(1)}</Text>
          <View style={[styles.rankBadge, { backgroundColor: levelRank.color + '33' }]}>
            <Text style={[styles.rankText, { color: levelRank.color }]}>{levelRank.label}</Text>
          </View>
        </View>
        <View style={styles.eloRight}>
          <View style={styles.eloProgressBar}>
            <View style={[styles.eloProgressFill, { width: `${(level % 10) * 10}%`, backgroundColor: levelRank.color }]} />
          </View>
          <Text style={styles.eloProgressLabel}>
            {(10 - (level % 10)).toFixed(1)} para el siguiente nivel
          </Text>
          <Text style={styles.attitudeLabel}>Actitud: {'★'.repeat(Math.round(user.attitude))}{'☆'.repeat(5 - Math.round(user.attitude))}</Text>
        </View>
      </View>

      {/* Gráfico ELO */}
      <EloChart data={eloHistory} />

      {/* Stats resumen */}
      <View style={styles.statsGrid}>
        <StatBox label="Partidos" value={user.gamesPlayed} />
        <StatBox label="Victorias" value={user.wins} color={COLORS.win} />
        <StatBox label="Empates" value={user.draws} color={COLORS.draw} />
        <StatBox label="Derrotas" value={user.losses} color={COLORS.loss} />
        <StatBox label="% Victoria" value={`${winRate}%`} />
        <StatBox label="MVPs" value={user.mvpWins} color={COLORS.accent} />
      </View>

      {/* Historial de partidos */}
      <View style={styles.historySection}>
        <View style={styles.historyHeader}>
          <Text style={styles.historyTitle}>Historial reciente</Text>
          <TouchableOpacity onPress={() => navigation.navigate('FullStats')}>
            <Text style={styles.historyMore}>Ver todo →</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator color={COLORS.primary} />
        ) : stats.length === 0 ? (
          <Text style={styles.emptyStats}>Aún no tienes partidos jugados</Text>
        ) : (
          stats.map(stat => (
            <View key={stat.id} style={styles.statCard}>
              <View style={[styles.resultBadge, {
                backgroundColor: stat.result === 'WIN' ? COLORS.win + '22' : stat.result === 'DRAW' ? COLORS.draw + '22' : COLORS.loss + '22',
              }]}>
                <Text style={[styles.resultText, {
                  color: stat.result === 'WIN' ? COLORS.win : stat.result === 'DRAW' ? COLORS.draw : COLORS.loss,
                }]}>
                  {stat.result === 'WIN' ? 'V' : stat.result === 'DRAW' ? 'E' : 'D'}
                </Text>
              </View>
              <View style={styles.statInfo}>
                <Text style={styles.statEventTitle} numberOfLines={1}>{stat.event?.title}</Text>
                <Text style={styles.statMeta}>
                  {stat.event?.field?.name} · {formatShortDate(stat.event?.date)}
                </Text>
              </View>
              <View style={styles.statRight}>
                <Text style={[styles.levelDelta, { color: stat.levelAfter >= stat.levelBefore ? COLORS.win : COLORS.loss }]}>
                  {stat.levelAfter >= stat.levelBefore ? '↑' : '↓'} {Math.abs(stat.levelAfter - stat.levelBefore).toFixed(1)}
                </Text>
                {stat.mvpWon && <Text style={styles.mvpBadge}>🏆 MVP</Text>}
              </View>
            </View>
          ))
        )}
      </View>

      {/* Acciones */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('Friends')}>
          <Ionicons name="people-outline" size={20} color={COLORS.text} />
          <Text style={styles.actionText}>Amigos</Text>
        </TouchableOpacity>
        {(user.isOrganizer || user.isAdmin) && (
          <TouchableOpacity style={[styles.actionBtn, styles.actionBtnAdmin]} onPress={() => navigation.navigate('CreateEvent')}>
            <Ionicons name="add-circle-outline" size={20} color={COLORS.primary} />
            <Text style={[styles.actionText, { color: COLORS.primary }]}>Panel Admin · Crear Partido</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDanger]} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color={COLORS.error} />
          <Text style={[styles.actionText, { color: COLORS.error }]}>Cerrar sesión</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function StatBox({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <View style={statStyles.box}>
      <Text style={[statStyles.value, color ? { color } : {}]}>{value}</Text>
      <Text style={statStyles.label}>{label}</Text>
    </View>
  );
}

const statStyles = StyleSheet.create({
  box: { backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md, flex: 1, minWidth: '22%', alignItems: 'center' },
  value: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },
  label: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary, marginTop: 2, textAlign: 'center' },
});

function getLevelRank(level: number) {
  if (level >= 80) return { label: 'Élite', color: '#FFD700' };
  if (level >= 60) return { label: 'Avanzado', color: '#E91E63' };
  if (level >= 40) return { label: 'Competitivo', color: '#9C27B0' };
  if (level >= 20) return { label: 'Intermedio', color: '#2196F3' };
  return { label: 'Principiante', color: '#4CAF50' };
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { backgroundColor: COLORS.surface, alignItems: 'center', paddingTop: 56, paddingBottom: SPACING.lg, paddingHorizontal: SPACING.lg },
  editBtn: { position: 'absolute', top: 52, right: SPACING.lg, padding: 4 },
  avatarWrap: { width: 90, height: 90, marginBottom: SPACING.sm, position: 'relative' },
  avatar: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: COLORS.primary },
  avatarPlaceholder: { width: 90, height: 90, borderRadius: 45, backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center' },
  avatarInitial: { fontSize: 36, fontWeight: '800', color: '#fff' },
  cameraIcon: { position: 'absolute', bottom: 0, right: 0, backgroundColor: COLORS.primary, borderRadius: 12, padding: 4, borderWidth: 2, borderColor: COLORS.background },
  name: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  positionBadge: { backgroundColor: COLORS.surfaceLight, borderRadius: 12, paddingHorizontal: SPACING.md, paddingVertical: 4, marginBottom: 6 },
  positionText: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  phoneText: { fontSize: FONT.sizes.xs, color: COLORS.success },
  phoneTextMuted: { color: COLORS.textMuted },
  eloCard: { margin: SPACING.md, backgroundColor: COLORS.surface, borderRadius: 16, padding: SPACING.md, flexDirection: 'row', gap: SPACING.md },
  eloLeft: { alignItems: 'center', justifyContent: 'center', minWidth: 90 },
  eloLabel: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary },
  eloNumber: { fontSize: FONT.sizes.title, fontWeight: '900', color: COLORS.text },
  rankBadge: { borderRadius: 8, paddingHorizontal: SPACING.sm, paddingVertical: 2, marginTop: 4 },
  rankText: { fontSize: FONT.sizes.xs, fontWeight: '700' },
  eloRight: { flex: 1, justifyContent: 'center' },
  eloProgressBar: { height: 6, backgroundColor: COLORS.surfaceLight, borderRadius: 3, overflow: 'hidden', marginBottom: 4 },
  eloProgressFill: { height: '100%', borderRadius: 3 },
  eloProgressLabel: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary, marginBottom: 6 },
  attitudeLabel: { fontSize: FONT.sizes.sm, color: '#FFD700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.md, gap: SPACING.sm, marginBottom: SPACING.sm },
  historySection: { marginHorizontal: SPACING.md, marginBottom: SPACING.md },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  historyTitle: { fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text },
  historyMore: { fontSize: FONT.sizes.sm, color: COLORS.primary },
  emptyStats: { textAlign: 'center', color: COLORS.textSecondary, paddingVertical: SPACING.lg },
  statCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  resultBadge: { width: 36, height: 36, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  resultText: { fontWeight: '900', fontSize: FONT.sizes.md },
  statInfo: { flex: 1 },
  statEventTitle: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  statMeta: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs },
  statRight: { alignItems: 'flex-end' },
  levelDelta: { fontSize: FONT.sizes.sm, fontWeight: '700' },
  mvpBadge: { fontSize: FONT.sizes.xs },
  actions: { marginHorizontal: SPACING.md, marginBottom: 40, gap: SPACING.sm },
  actionBtn: { backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  actionBtnAdmin: { borderWidth: 1, borderColor: COLORS.primary + '44' },
  actionBtnDanger: { borderWidth: 1, borderColor: COLORS.error + '44' },
  actionText: { color: COLORS.text, fontSize: FONT.sizes.md, fontWeight: '600' },
});
