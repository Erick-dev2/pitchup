import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatRelativeDate } from '../../utils/dateUtils';

export function WalletScreen() {
  const { user, refreshUser } = useAuthStore();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading]           = useState(true);
  const [refreshing, setRefreshing]     = useState(false);

  const loadTxs = useCallback(async () => {
    try {
      const { data } = await api.get('/wallet/transactions');
      setTransactions(data);
    } catch { } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadTxs(); }, []);

  const onRefresh = () => {
    setRefreshing(true);
    refreshUser();
    loadTxs();
  };

  const balance = Number(user?.walletBalance ?? 0);

  const txIcon = (amount: number, type: string) => {
    if (type === 'PENALTY') return { name: 'warning-outline', color: COLORS.error };
    if (amount > 0) return { name: 'arrow-down-circle-outline', color: COLORS.win };
    return { name: 'arrow-up-circle-outline', color: COLORS.loss };
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>💰 Monedero</Text>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={i => i.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListHeaderComponent={() => (
          <>
            {/* Saldo */}
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Créditos disponibles</Text>
              <Text style={styles.balance}>€{balance.toFixed(2)}</Text>
              <Text style={styles.balanceSub}>
                {balance > 0
                  ? 'Se aplican automáticamente en tu próxima reserva'
                  : 'Acumula créditos cuando se cancele un partido'}
              </Text>
            </View>

            {/* Explicación */}
            <View style={styles.infoCard}>
              <View style={styles.infoRow}>
                <Text style={styles.infoIcon}>🔄</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoTitle}>¿Cómo funcionan los créditos?</Text>
                  <Text style={styles.infoBody}>
                    Tu saldo se acumula cuando un partido se cancela (mínimo de jugadores no alcanzado) o cuando cancelas tu reserva con más de 24h de antelación.
                  </Text>
                </View>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoIcon}>⚽</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoTitle}>¿Cómo se usan?</Text>
                  <Text style={styles.infoBody}>
                    Se descuentan automáticamente de tu próximo pago de Stripe. Si tus créditos cubren el total, no necesitas tarjeta.
                  </Text>
                </View>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoIcon}>🚫</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoTitle}>Cancelación tardía</Text>
                  <Text style={styles.infoBody}>
                    Si cancelas con menos de 24h de antelación, el importe pagado no se devuelve.
                  </Text>
                </View>
              </View>
            </View>

            <Text style={styles.historyTitle}>Historial de movimientos</Text>
          </>
        )}
        ListEmptyComponent={
          loading
            ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 24 }} />
            : <Text style={styles.emptyText}>Sin movimientos aún</Text>
        }
        renderItem={({ item }) => {
          const amt = Number(item.amount);
          const ic = txIcon(amt, item.type);
          return (
            <View style={styles.txRow}>
              <View style={[styles.txIconWrap, { backgroundColor: ic.color + '22' }]}>
                <Ionicons name={ic.name as any} size={20} color={ic.color} />
              </View>
              <View style={styles.txInfo}>
                <Text style={styles.txDesc} numberOfLines={2}>{item.description}</Text>
                <Text style={styles.txDate}>{formatRelativeDate(item.createdAt)}</Text>
              </View>
              <Text style={[styles.txAmount, { color: amt > 0 ? COLORS.win : COLORS.loss }]}>
                {amt > 0 ? '+' : ''}€{Math.abs(amt).toFixed(2)}
              </Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.lg, paddingTop: 56, paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  headerTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },

  balanceCard: {
    margin: SPACING.md, backgroundColor: COLORS.primary,
    borderRadius: 20, padding: SPACING.xl, alignItems: 'center',
  },
  balanceLabel: { color: '#fff', opacity: 0.85, fontSize: FONT.sizes.sm, marginBottom: 4 },
  balance: { fontSize: 52, fontWeight: '900', color: '#fff' },
  balanceSub: {
    color: '#fff', opacity: 0.75, fontSize: FONT.sizes.xs,
    marginTop: 6, textAlign: 'center', maxWidth: 240,
  },

  infoCard: {
    marginHorizontal: SPACING.md, marginBottom: SPACING.md,
    backgroundColor: COLORS.surface, borderRadius: 16, padding: SPACING.md,
    borderWidth: 1, borderColor: COLORS.border,
  },
  infoRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  infoIcon: { fontSize: 20, lineHeight: 24 },
  infoTitle: { color: COLORS.text, fontWeight: '700', fontSize: FONT.sizes.sm, marginBottom: 2 },
  infoBody: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, lineHeight: 16 },

  historyTitle: {
    fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text,
    paddingHorizontal: SPACING.md, marginBottom: SPACING.sm,
  },

  txRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.md,
    borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: SPACING.sm,
  },
  txIconWrap: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  txInfo: { flex: 1 },
  txDesc: { color: COLORS.text, fontSize: FONT.sizes.sm, lineHeight: 18 },
  txDate: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, marginTop: 2 },
  txAmount: { fontSize: FONT.sizes.md, fontWeight: '700', minWidth: 60, textAlign: 'right' },

  emptyText: {
    textAlign: 'center', color: COLORS.textSecondary,
    paddingVertical: SPACING.xl, fontSize: FONT.sizes.md,
  },
});
