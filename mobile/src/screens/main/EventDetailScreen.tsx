import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Linking, Platform, Modal,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { formatEventDate } from '../../utils/dateUtils';
import { POSITION_LABELS } from '../../utils/positions';
import { TileMap } from '../../components/TileMap';

export function EventDetailScreen({ route, navigation }: any) {
  const { eventId } = route.params;
  const { user } = useAuthStore();
  const [event, setEvent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [ratingValues, setRatingValues] = useState<Record<string, number>>({});
  const [mvpVote, setMvpVote] = useState<string | null>(null);
  const [submittingRating, setSubmittingRating] = useState(false);

  useEffect(() => { loadEvent(); }, [eventId]);

  const loadEvent = async () => {
    try {
      const { data } = await api.get(`/events/${eventId}`);
      setEvent(data);
    } catch {
      Alert.alert('Error', 'No se pudo cargar el evento');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const handleBook = async () => {
    setBooking(true);
    try {
      const { data } = await api.post(`/events/${eventId}/book`);

      if (data.status === 'WAITING') {
        Alert.alert('Lista de espera', 'El partido está completo. Te hemos añadido a la lista de espera.');
        loadEvent();
      } else if (data.status === 'PENDING_PAYMENT' && data.checkoutUrl) {
        // openBrowserAsync abre SFSafariViewController sin diálogos del sistema
        // La reserva se confirma en el servidor cuando carga la página de éxito
        await WebBrowser.openBrowserAsync(data.checkoutUrl);
        // Al cerrar el navegador (botón Listo), recargamos — la reserva ya está confirmada
        loadEvent();
      } else {
        Alert.alert('¡Reserva confirmada! ✅', 'Ya estás apuntado al partido.', [
          { text: 'OK', onPress: loadEvent },
        ]);
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo completar la reserva');
    } finally {
      setBooking(false);
    }
  };

  const handleCancel = async () => {
    const startTime = event?.startTime ? new Date(event.startTime) : null;
    const hoursLeft = startTime ? (startTime.getTime() - Date.now()) / 3_600_000 : 99;
    const isLate = hoursLeft < 24;

    const warningMsg = isLate
      ? '⚠️ Quedan menos de 24h para el partido. Cancelar ahora supone perder el importe pagado (sin reembolso).'
      : 'Cancelar con más de 24h de antelación devuelve el importe a tu monedero como créditos.';

    Alert.alert('Cancelar reserva', warningMsg, [
      { text: 'No volver' },
      {
        text: isLate ? 'Cancelar igualmente' : 'Sí, cancelar',
        style: 'destructive',
        onPress: async () => {
          try {
            const { data } = await api.delete(`/events/${eventId}/book`);
            if (data.penalty) {
              Alert.alert('Reserva cancelada', 'Cancelación tardía: no se aplica reembolso.');
            } else {
              Alert.alert('Reserva cancelada', 'El importe se ha acreditado a tu monedero como créditos.');
            }
            loadEvent();
          } catch (err: any) {
            Alert.alert('Error', err.response?.data?.error ?? 'No se pudo cancelar');
          }
        },
      },
    ]);
  };

  const openMaps = () => {
    if (!event?.field?.latitude) return;
    const lat = event.field.latitude;
    const lng = event.field.longitude;
    const label = encodeURIComponent(event.field.name);
    const url = Platform.OS === 'ios'
      ? `maps:0,0?q=${label}@${lat},${lng}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${label})`;
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://maps.google.com/?q=${lat},${lng}`)
    );
  };

  if (loading) return <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />;
  if (!event) return null;

  const confirmedBookings = event.bookings?.filter((b: any) => b.status === 'CONFIRMED') ?? [];
  const waitingBookings = event.bookings?.filter((b: any) => b.status === 'WAITING') ?? [];
  const myBooking = event.myBooking;
  const isConfirmed = myBooking?.status === 'CONFIRMED';
  const isPendingPayment = myBooking?.status === 'WAITING' && myBooking?.paymentStatus === 'PENDING';
  const isWaiting = myBooking?.status === 'WAITING' && myBooking?.paymentStatus !== 'PENDING';
  const spotsLeft = event.maxPlayers - confirmedBookings.length;
  const isCompleted = event.status === 'COMPLETED';
  const isInProgress = event.status === 'IN_PROGRESS';
  // Puede valorar: partido terminado, participó y aún no ha valorado
  const canRate = isCompleted && isConfirmed && !event.hasRated;
  // Admin puede introducir/corregir resultado en partidos terminados o en juego
  const canEnterResults = user?.isAdmin && (isCompleted || isInProgress);
  // Otros participantes (para valorar), excluyendo al propio usuario
  const otherParticipants = confirmedBookings.filter((b: any) => b.user?.id !== user?.id);

  const hasCoords = event.field?.latitude && event.field?.longitude;
  const hasGoalkeeper = confirmedBookings.some((b: any) => b.user?.position === 'GOALKEEPER');

  const handleSubmitRating = async () => {
    const ratings = otherParticipants.map((b: any) => ({
      userId: b.user.id,
      attitude: ratingValues[b.user.id] ?? 3,
      isMvp: mvpVote === b.user.id,
    }));
    setSubmittingRating(true);
    try {
      await api.post(`/events/${eventId}/rate`, { ratings });
      setShowRating(false);
      Alert.alert('¡Gracias!', 'Tu valoración ha sido enviada.');
      loadEvent();
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo enviar la valoración');
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* ── Modal de valoración ──────────────────────────────────────────────── */}
      <Modal visible={showRating} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.ratingModal}>
          <View style={styles.ratingHeader}>
            <Text style={styles.ratingTitle}>Valorar partido</Text>
            <TouchableOpacity onPress={() => setShowRating(false)}>
              <Ionicons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          <Text style={styles.ratingSubtitle}>Puntúa la actitud de tus compañeros</Text>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
            {otherParticipants.map((b: any) => (
              <View key={b.user.id} style={styles.ratingPlayerRow}>
                <View style={styles.ratingPlayerAvatar}>
                  <Text style={styles.playerAvatarText}>{b.user.name?.[0]?.toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ratingPlayerName}>{b.user.name}</Text>
                  <View style={styles.starsRow}>
                    {[1,2,3,4,5].map(s => (
                      <TouchableOpacity key={s} onPress={() => setRatingValues(v => ({ ...v, [b.user.id]: s }))}>
                        <Text style={[styles.star, { color: (ratingValues[b.user.id] ?? 3) >= s ? '#FFD700' : COLORS.textMuted }]}>★</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

              </View>
            ))}
          </ScrollView>
          <View style={styles.ratingFooter}>
            <TouchableOpacity
              style={styles.btnBook}
              onPress={handleSubmitRating}
              disabled={submittingRating}
            >
              {submittingRating
                ? <ActivityIndicator color="#fff" />
                : <Text style={styles.btnBookText}>Enviar valoración</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ScrollView>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <View style={styles.typeBadge}>
            <Text style={styles.typeBadgeText}>⚽ Diario</Text>
          </View>
          {isCompleted && (
            <View style={styles.completedBadge}>
              <Text style={styles.completedText}>Finalizado</Text>
            </View>
          )}
          {isInProgress && (
            <View style={styles.inProgressBadge}>
              <Text style={styles.inProgressText}>🟢 En juego</Text>
            </View>
          )}
        </View>

        <View style={styles.content}>
          <Text style={styles.title}>{event.title}</Text>

          {/* Resultado si está completado */}
          {isCompleted && event.team1Score != null && (
            <View style={styles.scoreCard}>
              <Text style={styles.scoreLabel}>Resultado final</Text>
              <Text style={styles.score}>{event.team1Score} - {event.team2Score}</Text>
            </View>
          )}

          {/* Info básica */}
          <View style={styles.infoCard}>
            <InfoRow icon="location" text={`${event.field?.name} · ${event.field?.address}`} />
            <InfoRow icon="calendar" text={formatEventDate(event.startTime)} />
            <InfoRow icon="time" text="Duración: 1 hora" />
            <InfoRow icon="shirt" text={`Superficie: ${surfaceLabel(event.field?.surfaceType)}`} />
          </View>

          {/* Localización */}
          <TouchableOpacity style={styles.locationCard} onPress={hasCoords ? openMaps : undefined} activeOpacity={hasCoords ? 0.75 : 1}>
            {hasCoords && (
              <TileMap
                latitude={event.field.latitude}
                longitude={event.field.longitude}
                height={140}
                zoom={16}
              />
            )}
            <View style={styles.locationInfo}>
              <View style={styles.locationRow}>
                <Ionicons name="location" size={16} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.locationName}>{event.field?.name}</Text>
                  <Text style={styles.locationAddress}>{event.field?.address}</Text>
                </View>
              </View>
              {hasCoords && (
                <View style={styles.directionsBtn}>
                  <Ionicons name="navigate" size={14} color="#fff" />
                  <Text style={styles.directionsBtnText}>Cómo llegar</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>

          {/* Precio */}
          <View style={styles.priceCard}>
            <Text style={styles.priceLabel}>Precio por persona</Text>
            <Text style={styles.price}>€{Number(event.pricePerPerson).toFixed(2)}</Text>
          </View>

          {/* Nota portero */}
          {!isCompleted && (
            <View style={styles.goalkeeperNote}>
              <Ionicons name="information-circle-outline" size={16} color={COLORS.accent} />
              <Text style={styles.goalkeeperNoteText}>
                {hasGoalkeeper
                  ? '🧤 Hay portero apuntado.'
                  : '🔄 Sin portero — se rotará cada 8 minutos entre todos los jugadores.'}
              </Text>
            </View>
          )}

          {/* Jugadores */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Jugadores confirmados ({confirmedBookings.length}/{event.maxPlayers})
            </Text>
            <View style={styles.playersBar}>
              <View style={[styles.playersBarFill, {
                width: `${Math.min((confirmedBookings.length / event.maxPlayers) * 100, 100)}%`,
              }]} />
            </View>

            <View style={styles.playersList}>
              {confirmedBookings.map((b: any) => (
                <View key={b.id} style={styles.playerRow}>
                  <View style={styles.playerAvatar}>
                    <Text style={styles.playerAvatarText}>{b.user?.name?.[0]?.toUpperCase()}</Text>
                  </View>
                  <View style={styles.playerInfo}>
                    <Text style={styles.playerName}>{b.user?.name}</Text>
                    <Text style={styles.playerLevel}>
                      Nivel {b.user?.level?.toFixed(0)} · {(POSITION_LABELS as any)[b.user?.position]?.emoji ?? '⚽'} {(POSITION_LABELS as any)[b.user?.position]?.label ?? ''}
                    </Text>
                  </View>
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.success} />
                </View>
              ))}
              {Array.from({ length: Math.max(0, spotsLeft) }).map((_, i) => (
                <View key={`empty-${i}`} style={[styles.playerRow, styles.emptySlot]}>
                  <View style={[styles.playerAvatar, styles.emptyAvatar]}>
                    <Ionicons name="person-outline" size={16} color={COLORS.textMuted} />
                  </View>
                  <Text style={styles.emptyText}>Plaza libre</Text>
                </View>
              ))}
            </View>
          </View>

          {waitingBookings.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Lista de espera ({waitingBookings.length})</Text>
              {waitingBookings.map((b: any) => (
                <View key={b.id} style={styles.playerRow}>
                  <View style={[styles.playerAvatar, styles.waitingAvatar]}>
                    <Text style={styles.playerAvatarText}>{b.user?.name?.[0]?.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.playerName}>{b.user?.name}</Text>
                  <Ionicons name="time-outline" size={20} color={COLORS.warning} />
                </View>
              ))}
            </View>
          )}

          {/* Estadísticas del partido (solo COMPLETED) */}
          {isCompleted && event.statistics?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Estadísticas del partido</Text>
              {event.statistics.map((stat: any) => {
                const delta = (stat.levelAfter - stat.levelBefore).toFixed(1);
                const positive = stat.levelAfter >= stat.levelBefore;
                return (
                  <View key={stat.id} style={styles.statRow}>
                    <View style={[styles.resultDot, {
                      backgroundColor: stat.result === 'WIN' ? COLORS.win : stat.result === 'DRAW' ? COLORS.draw : COLORS.loss,
                    }]}>
                      <Text style={styles.resultDotText}>
                        {stat.result === 'WIN' ? 'V' : stat.result === 'DRAW' ? 'E' : 'D'}
                      </Text>
                    </View>
                    <View style={styles.statPlayerInfo}>
                      <Text style={styles.statPlayerName} numberOfLines={1}>
                        {stat.mvpWon ? '🏆 ' : ''}{stat.user?.name}
                      </Text>
                      <Text style={styles.statPlayerMeta}>
                        Actitud: {'★'.repeat(stat.attitudeRating)}{'☆'.repeat(5 - stat.attitudeRating)}
                        {stat.goalsReceived > 0 ? `  ·  ${stat.goalsReceived} goles enc.` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.statDelta, { color: positive ? COLORS.win : COLORS.loss }]}>
                      {positive ? '+' : ''}{delta}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {event.description && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Descripción</Text>
              <Text style={styles.description}>{event.description}</Text>
            </View>
          )}

          {/* Política de cancelación */}
          {!isCompleted && (
            <View style={styles.cancelPolicyCard}>
              <Text style={styles.cancelPolicyTitle}>Política de cancelación</Text>
              <View style={styles.cancelPolicyRow}>
                <Text style={styles.cancelPolicyIcon}>✅</Text>
                <Text style={styles.cancelPolicyText}>
                  <Text style={{ fontWeight: '700' }}>Más de 24h antes:</Text> cancelación gratuita — el importe vuelve a tu monedero como créditos para futuros partidos.
                </Text>
              </View>
              <View style={styles.cancelPolicyRow}>
                <Text style={styles.cancelPolicyIcon}>🚫</Text>
                <Text style={styles.cancelPolicyText}>
                  <Text style={{ fontWeight: '700' }}>Menos de 24h antes:</Text> sin reembolso. El importe pagado se pierde.
                </Text>
              </View>
              <View style={styles.cancelPolicyRow}>
                <Text style={styles.cancelPolicyIcon}>🔄</Text>
                <Text style={styles.cancelPolicyText}>
                  <Text style={{ fontWeight: '700' }}>Si el partido se cancela</Text> por no alcanzar el mínimo de jugadores, todos los participantes reciben el reembolso en créditos.
                </Text>
              </View>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Indumentaria requerida</Text>
            {['Camiseta roja y azul (una de cada)', 'Botas adecuadas al campo', 'Pantalón corto', 'Calcetines de fútbol'].map(item => (
              <View key={item} style={styles.bulletRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.bulletText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Footer unificado: admin results + valorar + reserva/cancelar */}
      {(canEnterResults || canRate || (!isCompleted && !isInProgress)) && (
        <View style={styles.footer}>
          {canEnterResults && (
            <TouchableOpacity
              style={[styles.btnEnterResults, (canRate || (!isCompleted && !isInProgress)) && { marginBottom: 8 }]}
              onPress={() => navigation.navigate('EnterResults', { eventId })}
            >
              <Text style={styles.btnBookText}>
                {event.resultsEnteredAt ? '✏️ Corregir resultado' : '📋 Introducir resultado'}
              </Text>
            </TouchableOpacity>
          )}

          {canRate && (
            <TouchableOpacity
              style={[styles.btnRate, !isCompleted && !isInProgress && { marginBottom: 8 }]}
              onPress={() => setShowRating(true)}
            >
              <Text style={styles.btnBookText}>⭐ Valorar partido</Text>
            </TouchableOpacity>
          )}

          {!isCompleted && !isInProgress && (
            isConfirmed ? (
              <TouchableOpacity style={styles.btnCancel} onPress={handleCancel}>
                <Text style={styles.btnCancelText}>Cancelar reserva</Text>
              </TouchableOpacity>
            ) : isPendingPayment ? (
              <TouchableOpacity style={styles.btnPendingPay} onPress={handleBook} disabled={booking}>
                {booking ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnBookText}>
                    Completar pago · €{Number(event.pricePerPerson).toFixed(2)}
                  </Text>
                )}
              </TouchableOpacity>
            ) : isWaiting ? (
              <View style={styles.btnWaiting}>
                <Text style={styles.btnWaitingText}>⏳ En lista de espera</Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.btnBook} onPress={handleBook} disabled={booking}>
                {booking ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnBookText}>
                    Reservar · €{Number(event.pricePerPerson).toFixed(2)}
                  </Text>
                )}
              </TouchableOpacity>
            )
          )}
        </View>
      )}
    </View>
  );
}

function surfaceLabel(type: string): string {
  const map: Record<string, string> = {
    ARTIFICIAL_GRASS: 'Hierba artificial',
    GRASS: 'Hierba natural',
    FUTSAL: 'Parqué / Fútbol sala',
    CONCRETE: 'Hormigón',
  };
  return map[type] ?? type;
}

function InfoRow({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 }}>
      <Ionicons name={`${icon}-outline` as any} size={16} color={COLORS.textSecondary} style={{ marginRight: 6, marginTop: 1 }} />
      <Text style={{ color: COLORS.text, fontSize: FONT.sizes.sm, flex: 1 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    paddingHorizontal: SPACING.md, paddingTop: 52, paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  backBtn: { padding: 4, marginRight: 4 },
  typeBadge: { backgroundColor: '#1a3a1a', borderRadius: 8, paddingHorizontal: SPACING.sm, paddingVertical: 4 },
  typeBadgeText: { fontSize: FONT.sizes.xs, color: COLORS.primary, fontWeight: '700' },
  completedBadge: { backgroundColor: COLORS.surfaceLight, borderRadius: 8, paddingHorizontal: SPACING.sm, paddingVertical: 4 },
  completedText: { fontSize: FONT.sizes.xs, color: COLORS.textSecondary, fontWeight: '700' },
  content: { padding: SPACING.md },
  title: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text, marginBottom: SPACING.md },
  scoreCard: {
    backgroundColor: COLORS.surfaceLight, borderRadius: 12, padding: SPACING.md,
    marginBottom: SPACING.sm, alignItems: 'center',
  },
  scoreLabel: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, marginBottom: 4 },
  score: { fontSize: 32, fontWeight: '900', color: COLORS.text },
  infoCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md, marginBottom: SPACING.sm },
  locationCard: {
    backgroundColor: COLORS.surface, borderRadius: 12,
    overflow: 'hidden', marginBottom: SPACING.sm,
  },
  locationInfo: { padding: SPACING.md },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: SPACING.sm },
  locationName: { color: COLORS.text, fontWeight: '700', fontSize: FONT.sizes.md },
  locationAddress: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, marginTop: 2 },
  directionsBtn: {
    backgroundColor: COLORS.primary, borderRadius: 20,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 8, paddingHorizontal: 14, alignSelf: 'flex-start',
  },
  directionsBtnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.sm },
  priceCard: {
    backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md,
    marginBottom: SPACING.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  priceLabel: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm },
  price: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.primary },
  goalkeeperNote: {
    backgroundColor: COLORS.accent + '18', borderRadius: 10, padding: SPACING.sm,
    flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: SPACING.sm,
  },
  goalkeeperNoteText: { color: COLORS.accent, fontSize: FONT.sizes.sm, flex: 1, lineHeight: 18 },
  section: { backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md, marginBottom: SPACING.sm },
  sectionTitle: { fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.sm },
  playersBar: { height: 4, backgroundColor: COLORS.surfaceLight, borderRadius: 2, overflow: 'hidden', marginBottom: SPACING.md },
  playersBarFill: { height: '100%', backgroundColor: COLORS.primary },
  playersList: { gap: 8 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  emptySlot: { opacity: 0.4 },
  playerAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center' },
  emptyAvatar: { backgroundColor: COLORS.surfaceLight },
  waitingAvatar: { backgroundColor: '#3a2a00' },
  playerAvatarText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.sm },
  playerInfo: { flex: 1 },
  playerName: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  playerLevel: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs },
  emptyText: { color: COLORS.textMuted, fontSize: FONT.sizes.sm },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  resultDot: { width: 28, height: 28, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  resultDotText: { color: '#fff', fontWeight: '900', fontSize: FONT.sizes.xs },
  statPlayerInfo: { flex: 1 },
  statPlayerName: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '600' },
  statPlayerMeta: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs },
  statDelta: { fontSize: FONT.sizes.sm, fontWeight: '700', minWidth: 36, textAlign: 'right' },
  description: { color: COLORS.text, fontSize: FONT.sizes.sm, lineHeight: 20 },
  cancelPolicyCard: {
    backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md,
    marginBottom: SPACING.sm, borderWidth: 1, borderColor: COLORS.border,
  },
  cancelPolicyTitle: { fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.sm },
  cancelPolicyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  cancelPolicyIcon: { fontSize: 16, lineHeight: 20 },
  cancelPolicyText: { flex: 1, color: COLORS.textSecondary, fontSize: FONT.sizes.sm, lineHeight: 18 },
  bulletRow: { flexDirection: 'row', marginBottom: 4 },
  bullet: { color: COLORS.primary, marginRight: 6, fontSize: FONT.sizes.sm },
  bulletText: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, flex: 1 },
  footer: {
    padding: SPACING.md, paddingBottom: 28,
    backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  btnBook: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  btnPendingPay: { backgroundColor: '#E67E22', borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  btnBookText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
  btnCancel: { borderWidth: 1, borderColor: COLORS.error, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  btnCancelText: { color: COLORS.error, fontWeight: '700', fontSize: FONT.sizes.md },
  btnWaiting: { backgroundColor: COLORS.surfaceLight, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  btnWaitingText: { color: COLORS.warning, fontWeight: '700', fontSize: FONT.sizes.md },
  btnRate: { backgroundColor: '#7B2FBE', borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  btnEnterResults: { backgroundColor: '#0f766e', borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  inProgressBadge: { backgroundColor: '#0a2e0a', borderRadius: 8, paddingHorizontal: SPACING.sm, paddingVertical: 4 },
  inProgressText: { fontSize: FONT.sizes.xs, color: '#4ade80', fontWeight: '700' },
  // ── Rating modal ──
  ratingModal: { flex: 1, backgroundColor: COLORS.background },
  ratingHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.lg, paddingTop: 52, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  ratingTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },
  ratingSubtitle: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  ratingPlayerRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  ratingPlayerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primaryDark, justifyContent: 'center', alignItems: 'center' },
  ratingPlayerName: { color: COLORS.text, fontWeight: '600', fontSize: FONT.sizes.sm, marginBottom: 4 },
  starsRow: { flexDirection: 'row', gap: 4 },
  star: { fontSize: 22 },
  mvpBtn: {
    borderWidth: 1, borderColor: COLORS.primary, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  mvpBtnActive: { backgroundColor: COLORS.primary },
  mvpBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: FONT.sizes.xs },
  ratingFooter: { padding: SPACING.md, paddingBottom: 28, borderTopWidth: 1, borderTopColor: COLORS.border },
});
