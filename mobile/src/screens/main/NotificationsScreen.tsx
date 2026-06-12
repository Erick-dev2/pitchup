import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { api } from '../../services/api';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatRelativeDate } from '../../utils/dateUtils';

const TYPE_ICONS: Record<string, string> = {
  EVENT_CANCELLED: '❌',
  EVENT_CONFIRMED: '✅',
  BOOKING_CONFIRMED: '🎟️',
  BOOKING_CANCELLED: '🚫',
  SUBSTITUTE_FOUND: '🔄',
  SUBSTITUTE_NEEDED: '⚠️',
  PENALTY_APPLIED: '💸',
  SUSPENSION_APPLIED: '🔒',
  SUSPENSION_LIFTED: '🔓',
  WALLET_CREDIT: '💰',
  MVP_VOTE_OPEN: '🏆',
  RESULTS_POSTED: '📊',
  FRIEND_REQUEST: '👥',
  SYSTEM: 'ℹ️',
};

export function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const [notifs, setNotifs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/notifications').then(({ data }) => setNotifs(data)).finally(() => setLoading(false));
  }, []);

  const markAllRead = async () => {
    await api.put('/notifications/read-all');
    setNotifs(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  const handlePress = (item: any) => {
    if (!item.isRead) {
      api.put(`/notifications/${item.id}/read`).catch(() => {});
      setNotifs(prev => prev.map(n => n.id === item.id ? { ...n, isRead: true } : n));
    }
    if (item.type === 'FRIEND_REQUEST') {
      navigation.navigate('Perfil', { screen: 'Friends', params: { initialTab: 'pending' } });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🔔 Notificaciones</Text>
        <TouchableOpacity onPress={markAllRead}>
          <Text style={styles.markAll}>Leer todas</Text>
        </TouchableOpacity>
      </View>
      {loading ? (
        <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />
      ) : (
        <FlatList
          data={notifs}
          keyExtractor={i => i.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.item, !item.isRead && styles.itemUnread]}
              onPress={() => handlePress(item)}
            >
              <Text style={styles.icon}>{TYPE_ICONS[item.type] ?? 'ℹ️'}</Text>
              <View style={styles.content}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
                <Text style={styles.date}>{formatRelativeDate(item.createdAt)}</Text>
              </View>
              {!item.isRead && <View style={styles.dot} />}
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Sin notificaciones</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: SPACING.lg, paddingTop: 56, paddingBottom: SPACING.md, backgroundColor: COLORS.surface },
  headerTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },
  markAll: { color: COLORS.primary, fontSize: FONT.sizes.sm },
  item: { flexDirection: 'row', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: SPACING.sm, alignItems: 'flex-start' },
  itemUnread: { backgroundColor: COLORS.primary + '08' },
  icon: { fontSize: 22, marginTop: 2 },
  content: { flex: 1 },
  title: { color: COLORS.text, fontWeight: '700', fontSize: FONT.sizes.sm },
  body: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, marginTop: 2 },
  date: { color: COLORS.textMuted, fontSize: FONT.sizes.xs, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary, marginTop: 6 },
  empty: { textAlign: 'center', color: COLORS.textSecondary, paddingVertical: SPACING.xxl },
});
