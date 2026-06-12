import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatEventDate } from '../../utils/dateUtils';
import { format, addDays, subDays, isToday, isSameDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { TileMap } from '../../components/TileMap';

const DAYS_BACK  = 1;   // solo ayer
const DAYS_AHEAD = 14;
const REFRESH_INTERVAL = 5 * 60 * 1000; // 5 min

function buildDays(): Date[] {
  const yesterday = subDays(new Date(), 1);
  const future    = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => addDays(new Date(), i));
  return [yesterday, ...future];
}

function isPast(event: any): boolean {
  return new Date(event.startTime) < new Date();
}

export function HomeScreen({ navigation }: any) {
  const days = buildDays();
  const todayIndex = 1; // índice 0=ayer, 1=hoy
  const [selectedDay, setSelectedDay] = useState(days[todayIndex]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dayScrollRef = useRef<any>(null);

  const loadEvents = useCallback(async () => {
    try {
      const dateStr = format(selectedDay, 'yyyy-MM-dd');
      const { data } = await api.get('/events', {
        params: { date: dateStr, limit: 50 },
      });
      setEvents(data.events.filter((e: any) => e.status !== 'CANCELLED'));
    } catch {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDay]);

  useEffect(() => {
    setLoading(true);
    loadEvents();
  }, [loadEvents]);

  // Auto-refresh cada 5 min cuando el día seleccionado es hoy
  useEffect(() => {
    if (isToday(selectedDay)) {
      intervalRef.current = setInterval(loadEvents, REFRESH_INTERVAL);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [selectedDay, loadEvents]);

  const selectedIsPast = selectedDay < new Date() && !isToday(selectedDay);
  const todayEvents = isToday(selectedDay);
  // Días pasados: todos son "ya jugados". Hoy: split por hora.
  const pastEvents   = selectedIsPast ? events : todayEvents ? events.filter(isPast) : [];
  const upcomingEvents = selectedIsPast ? [] : todayEvents ? events.filter(e => !isPast(e)) : events;

  const renderEvent = ({ item }: { item: any }) => {
    const confirmedCount = item._count?.bookings ?? 0;
    const spotsLeft = item.maxPlayers - confirmedCount;
    const isFull = spotsLeft <= 0;
    const past = isPast(item);

    const hasCoords = item.field?.latitude && item.field?.longitude;

    return (
      <TouchableOpacity
        style={[styles.card, past && styles.cardPast]}
        onPress={() => navigation.navigate('EventDetail', { eventId: item.id })}
        activeOpacity={0.85}
      >
        {hasCoords && (
          <View style={styles.cardMap}>
            <TileMap
              latitude={item.field.latitude}
              longitude={item.field.longitude}
              height={90}
              zoom={15}
            />
            <View style={styles.cardMapBadge}>
              <Text style={styles.cardMapBadgeText}>⚽ Diario</Text>
            </View>
            <Text style={[styles.cardMapPrice, past && styles.pricePast]}>
              €{Number(item.pricePerPerson).toFixed(0)}
            </Text>
          </View>
        )}

        <View style={styles.cardBody}>
        {!hasCoords && (
          <View style={styles.cardHeader}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>⚽ Diario</Text>
            </View>
            <Text style={[styles.price, past && styles.pricePast]}>€{Number(item.pricePerPerson).toFixed(0)}</Text>
          </View>
        )}
        <Text style={[styles.title, past && styles.titlePast]} numberOfLines={1}>{item.title}</Text>

        <View style={styles.row}>
          <Ionicons name="location-outline" size={14} color={COLORS.textSecondary} />
          <Text style={styles.meta} numberOfLines={1}>{item.field?.name}</Text>
        </View>
        <View style={styles.row}>
          <Ionicons name="time-outline" size={14} color={COLORS.textSecondary} />
          <Text style={styles.meta}>{formatEventDate(item.startTime)}</Text>
        </View>

        {past ? (
          <View style={styles.pastBadge}>
            {item.team1Score != null ? (
              <Text style={styles.pastScore}>{item.team1Score} - {item.team2Score} · Finalizado</Text>
            ) : (
              <Text style={styles.pastScore}>Partido jugado</Text>
            )}
          </View>
        ) : (
          <View style={styles.footer}>
            <View style={styles.playersBar}>
              <View style={[styles.playersBarFill, { width: `${Math.min((confirmedCount / item.maxPlayers) * 100, 100)}%` }]} />
            </View>
            <Text style={[styles.spots, isFull && styles.spotsRed]}>
              {isFull ? 'Lista de espera' : `${spotsLeft} plazas libres`}
            </Text>
          </View>
        )}
        </View>
      </TouchableOpacity>
    );
  };

  const EmptyList = () => (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>🏟️</Text>
      <Text style={styles.emptyText}>Sin partidos este día</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>⚽ PitchUp</Text>
        <Text style={styles.headerSub}>Encuentra tu partido</Text>
      </View>

      {/* Selector de días */}
      <View style={styles.dayScroll}>
        <ScrollView
          ref={dayScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayScrollContent}
          onLayout={() => {
            // Arranca en "Hoy" (índice 1, el segundo elemento)
            dayScrollRef.current?.scrollTo({ x: 0, animated: false });
          }}
        >
          {days.map(day => {
            const selected = isSameDay(day, selectedDay);
            const today = isToday(day);
            const isPastDay = day < new Date() && !today;
            return (
              <TouchableOpacity
                key={day.toISOString()}
                style={[styles.dayBtn, selected && styles.dayBtnActive, isPastDay && styles.dayBtnPast]}
                onPress={() => setSelectedDay(day)}
              >
                <Text style={[styles.dayName, selected && styles.dayNameActive, isPastDay && !selected && styles.dayNamePast]}>
                  {today ? 'Hoy' : format(day, 'EEE', { locale: es })}
                </Text>
                <Text style={[styles.dayNum, selected && styles.dayNumActive, isPastDay && !selected && styles.dayNumPast]}>
                  {format(day, 'd')}
                </Text>
                {today && <View style={[styles.todayDot, selected && styles.todayDotActive]} />}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />
      ) : (
        <FlatList
          data={[
            ...(pastEvents.length > 0 ? [{ _section: 'past' }] : []),
            ...pastEvents,
            ...(upcomingEvents.length > 0 ? [{ _section: 'upcoming' }] : []),
            ...upcomingEvents,
          ]}
          keyExtractor={(item: any) => item._section ?? item.id}
          renderItem={({ item }: { item: any }) => {
            if (item._section === 'past') {
              return (
                <View style={styles.sectionHeader}>
                  <Ionicons name="checkmark-circle" size={14} color={COLORS.textMuted} />
                  <Text style={styles.sectionLabel}>{selectedIsPast ? 'Partidos jugados' : 'Ya jugados hoy'}</Text>
                </View>
              );
            }
            if (item._section === 'upcoming') {
              return (
                <View style={styles.sectionHeader}>
                  <Ionicons name="football" size={14} color={COLORS.primary} />
                  <Text style={[styles.sectionLabel, { color: COLORS.text }]}>Próximos</Text>
                </View>
              );
            }
            return renderEvent({ item });
          }}
          contentContainerStyle={[styles.list, events.length === 0 && { flex: 1 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); loadEvents(); }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={<EmptyList />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: SPACING.lg, paddingTop: 56, paddingBottom: SPACING.sm, backgroundColor: COLORS.surface },
  headerTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },
  headerSub: { fontSize: FONT.sizes.sm, color: COLORS.textSecondary, marginTop: 2 },
  dayScroll: { backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  dayScrollContent: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, gap: 8 },
  dayBtn: {
    alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12, backgroundColor: COLORS.surfaceLight, minWidth: 52,
  },
  dayBtnActive: { backgroundColor: COLORS.primary },
  dayBtnPast: { opacity: 0.6 },
  dayName: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary, textTransform: 'capitalize' },
  dayNameActive: { color: '#fff' },
  dayNamePast: { color: COLORS.textMuted },
  dayNum: { fontSize: FONT.sizes.lg, fontWeight: '800', color: COLORS.text, lineHeight: 22 },
  dayNumActive: { color: '#fff' },
  dayNumPast: { color: COLORS.textMuted },
  todayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.primary, marginTop: 2 },
  todayDotActive: { backgroundColor: '#fff' },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
  },
  sectionLabel: { fontSize: FONT.sizes.sm, color: COLORS.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  list: { paddingBottom: 20 },
  card: {
    backgroundColor: COLORS.surface, borderRadius: 16,
    overflow: 'hidden', marginHorizontal: SPACING.md, marginBottom: SPACING.sm,
  },
  cardPast: { opacity: 0.65 },
  cardMap: { position: 'relative', overflow: 'hidden' },
  cardMapBadge: {
    position: 'absolute', top: 8, left: 8,
    backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 7,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  cardMapBadgeText: { fontSize: FONT.sizes.xs, color: COLORS.primary, fontWeight: '700' },
  cardMapPrice: {
    position: 'absolute', top: 8, right: 8,
    backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 7,
    paddingHorizontal: 8, paddingVertical: 3,
    fontSize: FONT.sizes.md, fontWeight: '800', color: COLORS.primary,
  },
  cardBody: { padding: SPACING.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  typeBadge: { backgroundColor: '#1a3a1a', borderRadius: 8, paddingHorizontal: SPACING.sm, paddingVertical: 3 },
  typeBadgeText: { fontSize: FONT.sizes.xs, color: COLORS.primary, fontWeight: '700' },
  title: { fontSize: FONT.sizes.lg, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  titlePast: { color: COLORS.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  meta: { fontSize: FONT.sizes.sm, color: COLORS.textSecondary, flex: 1 },
  price: { fontSize: FONT.sizes.lg, fontWeight: '800', color: COLORS.primary },
  pricePast: { color: COLORS.textMuted },
  footer: { marginTop: SPACING.sm },
  playersBar: { height: 4, backgroundColor: COLORS.surfaceLight, borderRadius: 2, overflow: 'hidden', marginBottom: 4 },
  playersBarFill: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 2 },
  spots: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary },
  spotsRed: { color: COLORS.warning },
  pastBadge: { marginTop: SPACING.sm, backgroundColor: COLORS.surfaceLight, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, alignSelf: 'flex-start' },
  pastScore: { fontSize: FONT.sizes.xs, color: COLORS.textMuted, fontWeight: '600' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: SPACING.md },
  emptyText: { fontSize: FONT.sizes.md, color: COLORS.textSecondary },
});
