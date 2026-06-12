import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  TextInput, ActivityIndicator, Alert, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { POSITION_LABELS } from '../../utils/positions';

type Tab = 'friends' | 'search' | 'pending';

export function FriendsScreen({ navigation, route }: any) {
  const { user } = useAuthStore();
  const [tab, setTab] = useState<Tab>((route?.params?.initialTab as Tab) ?? 'friends');
  const [friends, setFriends] = useState<any[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());

  const loadFriends = useCallback(async () => {
    try {
      const [friendsRes, pendingRes] = await Promise.all([
        api.get('/users/friends'),
        api.get('/users/friends/pending'),
      ]);
      setFriends(friendsRes.data);
      setPending(pendingRes.data);
    } catch { } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadFriends(); }, [loadFriends]);

  useEffect(() => {
    if (tab !== 'search') return;
    if (searchQuery.trim().length < 2) { setSearchResults([]); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await api.get('/users/search', { params: { q: searchQuery.trim() } });
        setSearchResults(data);
      } catch { } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery, tab]);

  const handleAddFriend = async (targetId: string) => {
    try {
      await api.post(`/users/${targetId}/friend`);
      setSentRequests(prev => new Set(prev).add(targetId));
      Alert.alert('Solicitud enviada', 'Tu solicitud de amistad ha sido enviada.');
    } catch (err: any) {
      Alert.alert('', err.response?.data?.error ?? 'No se pudo enviar la solicitud');
    }
  };

  const handleRespond = async (requestId: string, accept: boolean) => {
    try {
      await api.put(`/users/friends/${requestId}/respond`, { accept });
      await loadFriends();
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo procesar la solicitud');
    }
  };

  const handleRemoveFriend = (friendId: string, name: string) => {
    Alert.alert('Eliminar amigo', `¿Eliminar a ${name} de tu lista de amigos?`, [
      { text: 'Cancelar' },
      {
        text: 'Eliminar', style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/users/friends/${friendId}`);
            setFriends(prev => prev.filter(f => f.id !== friendId));
          } catch { }
        },
      },
    ]);
  };

  const renderFriend = ({ item }: { item: any }) => {
    const pos = POSITION_LABELS[item.position as keyof typeof POSITION_LABELS];
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => navigation.navigate('PlayerPublicProfile', { userId: item.id })}
        onLongPress={() => handleRemoveFriend(item.id, item.name)}
      >
        {item.photoUrl ? (
          <Image source={{ uri: item.photoUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarInitial}>{item.name[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>{pos?.emoji} {pos?.label} · ELO {item.level?.toFixed(1)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
      </TouchableOpacity>
    );
  };

  const renderSearchResult = ({ item }: { item: any }) => {
    const pos = POSITION_LABELS[item.position as keyof typeof POSITION_LABELS];
    const isFriend = friends.some(f => f.id === item.id);
    const isSent = sentRequests.has(item.id);
    const shortId = item.id.substring(0, 8).toUpperCase();
    return (
      <View style={styles.row}>
        {item.photoUrl ? (
          <Image source={{ uri: item.photoUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarInitial}>{item.name[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>{pos?.emoji} {pos?.label} · #{shortId}</Text>
        </View>
        {isFriend ? (
          <View style={styles.addedChip}>
            <Text style={styles.addedChipText}>Amigo</Text>
          </View>
        ) : isSent ? (
          <View style={styles.sentChip}>
            <Text style={styles.sentChipText}>Enviado</Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.addBtn} onPress={() => handleAddFriend(item.id)}>
            <Ionicons name="person-add" size={16} color="#fff" />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderPending = ({ item }: { item: any }) => {
    const pos = POSITION_LABELS[item.position as keyof typeof POSITION_LABELS];
    return (
      <View style={styles.row}>
        {item.photoUrl ? (
          <Image source={{ uri: item.photoUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarInitial}>{item.name[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>{pos?.emoji} {pos?.label}</Text>
        </View>
        <View style={styles.respondBtns}>
          <TouchableOpacity style={styles.acceptBtn} onPress={() => handleRespond(item.requestId, true)}>
            <Ionicons name="checkmark" size={16} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.rejectBtn} onPress={() => handleRespond(item.requestId, false)}>
            <Ionicons name="close" size={16} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Amigos</Text>
        {user && (
          <Text style={styles.myId}>#{user.id.substring(0, 8).toUpperCase()}</Text>
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        {([
          { key: 'friends', label: `Amigos${friends.length > 0 ? ` (${friends.length})` : ''}` },
          { key: 'search',  label: 'Buscar' },
          { key: 'pending', label: `Solicitudes${pending.length > 0 ? ` (${pending.length})` : ''}` },
        ] as { key: Tab; label: string }[]).map(t => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key)}
          >
            <Text style={[styles.tabLabel, tab === t.key && styles.tabLabelActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'search' && (
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={COLORS.textMuted} style={{ marginRight: 6 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Nombre o ID (#ABC12345)..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
          />
          {searching && <ActivityIndicator size="small" color={COLORS.primary} />}
        </View>
      )}

      {loading && tab !== 'search' ? (
        <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />
      ) : tab === 'friends' ? (
        friends.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>👥</Text>
            <Text style={styles.emptyText}>Aún no tienes amigos</Text>
            <Text style={styles.emptySub}>Busca jugadores por nombre o ID en la pestaña Buscar</Text>
          </View>
        ) : (
          <FlatList
            data={friends}
            keyExtractor={i => i.id}
            renderItem={renderFriend}
            contentContainerStyle={{ paddingBottom: 20 }}
          />
        )
      ) : tab === 'search' ? (
        searchQuery.trim().length < 2 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🔍</Text>
            <Text style={styles.emptyText}>Busca por nombre o ID</Text>
            <Text style={styles.emptySub}>Escribe al menos 2 caracteres. El ID de cada usuario son los primeros 8 caracteres de su perfil.</Text>
          </View>
        ) : searchResults.length === 0 && !searching ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Sin resultados para "{searchQuery}"</Text>
          </View>
        ) : (
          <FlatList
            data={searchResults}
            keyExtractor={i => i.id}
            renderItem={renderSearchResult}
            contentContainerStyle={{ paddingBottom: 20 }}
          />
        )
      ) : (
        pending.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📩</Text>
            <Text style={styles.emptyText}>Sin solicitudes pendientes</Text>
          </View>
        ) : (
          <FlatList
            data={pending}
            keyExtractor={i => i.requestId}
            renderItem={renderPending}
            contentContainerStyle={{ paddingBottom: 20 }}
          />
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    paddingHorizontal: SPACING.md, paddingTop: 52, paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  headerTitle: { fontSize: FONT.sizes.lg, fontWeight: '700', color: COLORS.text, flex: 1 },
  myId: { fontSize: FONT.sizes.xs, color: COLORS.textMuted, fontWeight: '600' },
  tabRow: {
    flexDirection: 'row', backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm, gap: SPACING.sm,
  },
  tab: {
    flex: 1, paddingVertical: 8, borderRadius: 10,
    backgroundColor: COLORS.surfaceLight, alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.primary + '22' },
  tabLabel: { fontSize: FONT.sizes.xs, color: COLORS.textMuted, fontWeight: '600' },
  tabLabelActive: { color: COLORS.primary, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: 12,
    marginHorizontal: SPACING.md, marginVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm, paddingVertical: 10,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: FONT.sizes.md },
  row: {
    flexDirection: 'row', alignItems: 'center',
    padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: SPACING.sm,
  },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarPlaceholder: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center',
  },
  avatarInitial: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
  info: { flex: 1 },
  name: { color: COLORS.text, fontSize: FONT.sizes.md, fontWeight: '600', marginBottom: 2 },
  meta: { color: COLORS.textMuted, fontSize: FONT.sizes.xs },
  addBtn: {
    backgroundColor: COLORS.primary, borderRadius: 20, padding: 8,
  },
  addedChip: {
    backgroundColor: COLORS.primary + '22', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  addedChipText: { color: COLORS.primary, fontSize: FONT.sizes.xs, fontWeight: '700' },
  sentChip: {
    backgroundColor: COLORS.surfaceLight, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  sentChipText: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, fontWeight: '700' },
  respondBtns: { flexDirection: 'row', gap: 8 },
  acceptBtn: { backgroundColor: COLORS.success, borderRadius: 20, padding: 8 },
  rejectBtn: { backgroundColor: COLORS.error, borderRadius: 20, padding: 8 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl },
  emptyIcon: { fontSize: 48, marginBottom: SPACING.md },
  emptyText: { fontSize: FONT.sizes.lg, fontWeight: '700', color: COLORS.text, textAlign: 'center', marginBottom: SPACING.sm },
  emptySub: { fontSize: FONT.sizes.sm, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
});
