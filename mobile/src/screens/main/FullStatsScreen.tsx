import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatShortDate } from '../../utils/dateUtils';

const MONTHS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const YEARS = [2024, 2025, 2026];

export function FullStatsScreen({ navigation }: any) {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  useEffect(() => {
    loadStats();
  }, [selectedMonth, selectedYear]);

  const loadStats = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { year: selectedYear.toString() };
      if (selectedMonth !== null) params.month = (selectedMonth + 1).toString();
      const { data } = await api.get(`/users/${user!.id}/stats`, { params });
      setStats(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Estadísticas completas</Text>
      </View>

      {/* Filtros año */}
      <View style={styles.yearRow}>
        {YEARS.map(y => (
          <TouchableOpacity key={y} style={[styles.yearBtn, selectedYear === y && styles.yearBtnActive]} onPress={() => setSelectedYear(y)}>
            <Text style={[styles.yearText, selectedYear === y && styles.yearTextActive]}>{y}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Filtros mes */}
      <View style={styles.monthsRow}>
        <TouchableOpacity style={[styles.monthBtn, selectedMonth === null && styles.monthBtnActive]} onPress={() => setSelectedMonth(null)}>
          <Text style={[styles.monthText, selectedMonth === null && styles.monthTextActive]}>Todo</Text>
        </TouchableOpacity>
        {MONTHS.map((m, i) => (
          <TouchableOpacity key={m} style={[styles.monthBtn, selectedMonth === i && styles.monthBtnActive]} onPress={() => setSelectedMonth(i)}>
            <Text style={[styles.monthText, selectedMonth === i && styles.monthTextActive]}>{m}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} />
      ) : (
        <FlatList
          data={stats}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: SPACING.md, gap: SPACING.sm }}
          ListHeaderComponent={stats.length > 0 ? (
            <View style={styles.summary}>
              <Text style={styles.summaryText}>{stats.length} partidos</Text>
              <Text style={[styles.summaryText, { color: COLORS.win }]}>{stats.filter(s => s.result === 'WIN').length}V</Text>
              <Text style={[styles.summaryText, { color: COLORS.draw }]}>{stats.filter(s => s.result === 'DRAW').length}E</Text>
              <Text style={[styles.summaryText, { color: COLORS.loss }]}>{stats.filter(s => s.result === 'LOSS').length}D</Text>
            </View>
          ) : null}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={[styles.resultBadge, { backgroundColor: item.result === 'WIN' ? COLORS.win + '22' : item.result === 'DRAW' ? COLORS.draw + '22' : COLORS.loss + '22' }]}>
                <Text style={[styles.resultText, { color: item.result === 'WIN' ? COLORS.win : item.result === 'DRAW' ? COLORS.draw : COLORS.loss }]}>
                  {item.result === 'WIN' ? 'V' : item.result === 'DRAW' ? 'E' : 'D'}
                </Text>
              </View>
              <View style={styles.info}>
                <Text style={styles.eventTitle} numberOfLines={1}>{item.event?.title}</Text>
                <Text style={styles.meta}>{item.event?.field?.name} · {formatShortDate(item.event?.date)}</Text>
                <Text style={styles.attitude}>Actitud: {'★'.repeat(item.attitudeRating)}{'☆'.repeat(5 - item.attitudeRating)}</Text>
              </View>
              <View style={styles.right}>
                <Text style={[styles.delta, { color: item.levelAfter >= item.levelBefore ? COLORS.win : COLORS.loss }]}>
                  {item.levelAfter >= item.levelBefore ? '↑' : '↓'}{Math.abs(item.levelAfter - item.levelBefore).toFixed(1)}
                </Text>
                {item.mvpWon && <Text>🏆</Text>}
                {item.mvpNominated && !item.mvpWon && <Text style={styles.nomText}>nom.</Text>}
              </View>
            </View>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Sin partidos en este período</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingHorizontal: SPACING.md, paddingTop: 52, paddingBottom: SPACING.md, backgroundColor: COLORS.surface },
  headerTitle: { fontSize: FONT.sizes.lg, fontWeight: '700', color: COLORS.text },
  yearRow: { flexDirection: 'row', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, gap: SPACING.sm, backgroundColor: COLORS.surface },
  yearBtn: { paddingHorizontal: SPACING.md, paddingVertical: 6, borderRadius: 20, backgroundColor: COLORS.surfaceLight },
  yearBtnActive: { backgroundColor: COLORS.primary },
  yearText: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm },
  yearTextActive: { color: '#fff', fontWeight: '700' },
  monthsRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, gap: 6, backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  monthBtn: { paddingHorizontal: SPACING.sm, paddingVertical: 4, borderRadius: 16, backgroundColor: COLORS.surfaceLight },
  monthBtnActive: { backgroundColor: COLORS.primaryDark },
  monthText: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs },
  monthTextActive: { color: '#fff', fontWeight: '700' },
  summary: { flexDirection: 'row', gap: SPACING.md, marginBottom: SPACING.sm, backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: 12 },
  summaryText: { color: COLORS.text, fontWeight: '700', fontSize: FONT.sizes.md },
  card: { backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  resultBadge: { width: 36, height: 36, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  resultText: { fontWeight: '900', fontSize: FONT.sizes.md },
  info: { flex: 1 },
  eventTitle: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  meta: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, marginTop: 1 },
  attitude: { color: '#FFD700', fontSize: FONT.sizes.xs, marginTop: 1 },
  right: { alignItems: 'flex-end', gap: 2 },
  delta: { fontWeight: '700', fontSize: FONT.sizes.sm },
  nomText: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary },
  empty: { textAlign: 'center', color: COLORS.textSecondary, paddingVertical: SPACING.xxl },
});
