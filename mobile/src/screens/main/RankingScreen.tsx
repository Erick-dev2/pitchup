import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, Image, TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { POSITION_LABELS } from '../../utils/positions';

type Tab = 'elo' | 'mvp' | 'friends';

function getLevelRank(level: number) {
  if (level >= 80) return { label: 'Élite',        color: '#FFD700' };
  if (level >= 60) return { label: 'Avanzado',     color: '#E91E63' };
  if (level >= 40) return { label: 'Competitivo',  color: '#9C27B0' };
  if (level >= 20) return { label: 'Intermedio',   color: '#2196F3' };
  return                 { label: 'Principiante',  color: '#4CAF50' };
}

export function RankingScreen({ navigation }: any) {
  const { user } = useAuthStore();
  const [tab, setTab]               = useState<Tab>('elo');
  const [players, setPlayers]       = useState<any[]>([]);
  const [loading, setLoading]       = useState(true);
  const [searching, setSearching]   = useState(false);
  const [query, setQuery]           = useState('');
  const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());

  const load = useCallback(async (currentTab: Tab, search?: string) => {
    if (search !== undefined) setSearching(true);
    try {
      let url = '/stats/rankings';
      const params: Record<string, string> = { limit: '50' };
      if (currentTab === 'mvp') {
        url = '/stats/rankings/mvp';
        if (search) params.search = search;
      } else if (currentTab === 'friends') {
        url = '/stats/rankings/friends';
      } else {
        if (search) params.search = search;
      }
      const { data } = await api.get(url, { params });
      setPlayers(data.users ?? []);
    } catch {
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }, []);

  // Tab change
  useEffect(() => {
    setLoading(true);
    setQuery('');
    setPlayers([]);
    load(tab);
  }, [tab, load]);

  // Debounced search (ELO + MVP tabs only)
  useEffect(() => {
    if (tab === 'friends') return;
    const t = setTimeout(() => load(tab, query || undefined), 300);
    return () => clearTimeout(t);
  }, [query, tab, load]);

  const handleAddFriend = async (targetId: string) => {
    try {
      await api.post(/users//friend);
      setSentRequests(prev => new Set(prev).add(targetId));
    } catch (err: any) {
      Alert.alert('', err.response?.data?.error ?? 'No se pudo enviar la solicitud');
    }
  };
  const renderPlayer = ({ item, index }: { item: any; index: number }) => {
    const rank  = getLevelRank(item.level);
    const isMe  = item.id === user?.id;
    const pos   = POSITION_LABELS[item.position as keyof typeof POSITION_LABELS];
    const showMedals = tab !== 'friends' && !query;

    return (
      <TouchableOpacity
        style={[styles.row, isMe && styles.rowHighlight]}
        onPress={() => navigation.navigate('PlayerPublicProfile', { userId: item.id })}
        activeOpacity={0.85}
      >
        <Text style={[styles.rankPos, index < 3 && showMedals && styles.rankPosTop]}>
          {showMedals && index === 0 ? '🥇' : showMedals && index === 1 ? '🥈' : showMedals && index === 2 ? '🥉' : `#${index + 1}`}
        </Text>
        {item.photoUrl ? (
          <Image source={{ uri: item.photoUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarInitial}>{item.name[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{item.name}{isMe ? ' (yo)' : ''}</Text>
          <View style={styles.meta}>
            <View style={[styles.rankBadge, { backgroundColor: rank.color + '22' }]}>
              <Text style={[styles.rankText, { color: rank.color }]}>{rank.label}</Text>
            </View>
            {pos && <Text style={styles.posText}>{pos.emoji} {pos.label}</Text>}
          </View>
        </View>
        <View style={styles.right}>
          {tab === 'mvp' ? (
            <>
              <Text style={styles.level}>🏆 {item.mvpNominations}</Text>
              <Text style={styles.levelLabel}>MVPS</Text>
            </>
          ) : (
            <>
              <Text style={styles.level}>{item.level.toFixed(1)}</Text>
              <Text style={styles.levelLabel}>ELO</Text>
            </>
          )}
          <Text style={styles.gamesLabel}>{item.gamesPlayed}P</Text>
          {!isMe && tab !== 'friends' && (
            <TouchableOpacity
              onPress={() => handleAddFriend(item.id)}
              style={[styles.addFriendBtn, sentRequests.has(item.id) && styles.addFriendBtnSent]}
            >
              <Text style={styles.addFriendBtnText}>{sentRequests.has(item.id) ? '✓' : '+'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const showSearch = tab !== 'friends';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🏆 Ranking</Text>

        {/* Tabs */}
        <View style={styles.tabRow}>
          {([
            { key: 'elo',     icon: 'trending-up',  label: 'ELO'     },
            { key: 'mvp',     icon: 'trophy',        label: 'MVP'     },
            { key: 'friends', icon: 'people',        label: 'Amigos'  },
          ] as { key: Tab; icon: string; label: string }[]).map(t => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, tab === t.key && styles.tabActive]}
              onPress={() => setTab(t.key)}
            >
              <Ionicons
                name={`${t.icon}-outline` as any}
                size={15}
                color={tab === t.key ? COLORS.primary : COLORS.textMuted}
              />
              <Text style={[styles.tabLabel, tab === t.key && styles.tabLabelActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Search (ELO + MVP only) */}
        {showSearch && (
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={COLORS.textMuted} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar jugador..."
              placeholderTextColor={COLORS.textMuted}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
            {searching && <ActivityIndicator size="small" color={COLORS.primary} style={{ marginLeft: 6 }} />}
          </View>
        )}

        {/* Friends hint */}
        {tab === 'friends' && (
          <Text style={styles.friendsHint}>
            Jugadores con quienes has conectado como amigos
          </Text>
        )}
      </View>

      {loading ? (
        <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />
      ) : players.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>
            {tab === 'friends' ? '👥' : tab === 'mvp' ? '🏆' : '🔍'}
          </Text>
          <Text style={styles.emptyText}>
            {tab === 'friends'
              ? 'Aún no tienes amigos añadidos'
              : tab === 'mvp'
              ? 'Sin datos de nominaciones MVP'
              : query
              ? `Sin resultados para "${query}"`
              : 'Sin jugadores en el ranking'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={players}
          keyExtractor={i => i.id}
          renderItem={renderPlayer}
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.lg, paddingTop: 56, paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surface, gap: SPACING.sm,
  },
  headerTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },

  tabRow: { flexDirection: 'row', gap: SPACING.sm },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingVertical: 8, borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
  },
  tabActive: { backgroundColor: COLORS.primary + '22' },
  tabLabel: { fontSize: FONT.sizes.sm, color: COLORS.textMuted, fontWeight: '600' },
  tabLabelActive: { color: COLORS.primary, fontWeight: '700' },

  searchBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceLight, borderRadius: 12,
    paddingHorizontal: SPACING.sm, paddingVertical: 8,
  },
  searchIcon: { marginRight: 6 },
  searchInput: { flex: 1, color: COLORS.text, fontSize: FONT.sizes.md },

  friendsHint: { fontSize: FONT.sizes.xs, color: COLORS.textMuted, textAlign: 'center', paddingBottom: 4 },

  row: {
    flexDirection: 'row', alignItems: 'center',
    padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: SPACING.sm,
  },
  rowHighlight: { backgroundColor: COLORS.primary + '11' },
  rankPos: { width: 36, textAlign: 'center', fontSize: FONT.sizes.md, color: COLORS.textSecondary, fontWeight: '700' },
  rankPosTop: { fontSize: 22 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarPlaceholder: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center' },
  avatarInitial: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
  info: { flex: 1 },
  name: { color: COLORS.text, fontSize: FONT.sizes.md, fontWeight: '600', marginBottom: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rankBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  rankText: { fontSize: FONT.sizes.xs, fontWeight: '700' },
  posText: { fontSize: FONT.sizes.xs, color: COLORS.textMuted },
  right: { alignItems: 'flex-end' },
  level: { fontSize: FONT.sizes.lg, fontWeight: '800', color: COLORS.text },
  levelLabel: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary },
  gamesLabel: { fontSize: FONT.sizes.xs, color: COLORS.textMuted },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  addFriendBtn: { marginTop: 4, backgroundColor: COLORS.primary + '22', borderRadius: 12, width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.primary + '44' },
  addFriendBtnSent: { backgroundColor: COLORS.success + '22', borderColor: COLORS.success + '44' },
  addFriendBtnText: { color: COLORS.primary, fontSize: 14, fontWeight: '900', lineHeight: 18 },
  emptyIcon: { fontSize: 40, marginBottom: SPACING.md },
  emptyText: { color: COLORS.textSecondary, fontSize: FONT.sizes.md, textAlign: 'center', paddingHorizontal: SPACING.xl },
});
