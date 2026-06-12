import { Response } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { sendNotificationToUser } from '../services/notification.service';
import { creditWallet, debitWallet } from '../services/wallet.service';
import { calculateLevel } from '../services/level.service';

const createEventSchema = z.object({
  fieldId: z.string().min(1),
  type: z.enum(['DAILY', 'LEVEL_UP']),
  title: z.string().min(3).max(100),
  description: z.string().optional(),
  date: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  startTime: z.string().datetime(),
  endTime: z.string().datetime().optional(),
  maxPlayers: z.number().int().min(8).max(22).default(14),
  minPlayers: z.number().int().min(4).default(12),
  pricePerPerson: z.number().positive(),
  equipmentNotes: z.string().optional(),
});

const resultsSchema = z.object({
  team1Score: z.number().int().min(0),
  team2Score: z.number().int().min(0),
  playerStats: z.array(z.object({
    userId: z.string(),
    team: z.enum(['TEAM1', 'TEAM2']).optional(),
    attitudeRating: z.number().int().min(1).max(5),
    goalsReceived: z.number().int().min(0).default(0),
    mvpNominated: z.boolean().default(false),
  })),
});

// ─── Listar eventos ───────────────────────────────────────────────────────────

export async function getEvents(req: AuthRequest, res: Response) {
  const { type, date, fieldId, status, page = '1', limit = '20' } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const where: Record<string, unknown> = {};
  if (type) where.type = type;
  if (fieldId) where.fieldId = fieldId;
  if (status) where.status = status;
  if (date) {
    const d = new Date(date as string);
    const next = new Date(d);
    next.setDate(next.getDate() + 1);
    where.date = { gte: d, lt: next };
  }

  const [events, total] = await Promise.all([
    prisma.event.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { startTime: 'asc' },
      include: {
        field: { select: { id: true, name: true, address: true, surfaceType: true, latitude: true, longitude: true } },
        organizer: { select: { id: true, name: true, photoUrl: true } },
        _count: { select: { bookings: { where: { status: 'CONFIRMED' } } } },
      },
    }),
    prisma.event.count({ where }),
  ]);

  res.json({ events, total, page: Number(page), limit: Number(limit) });
}

export async function getEventById(req: AuthRequest, res: Response) {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    include: {
      field: true,
      organizer: { select: { id: true, name: true, photoUrl: true } },
      bookings: {
        where: { status: { in: ['CONFIRMED', 'WAITING', 'NO_SHOW'] } },
        include: {
          user: { select: { id: true, name: true, photoUrl: true, level: true, position: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
      statistics: {
        include: {
          user: { select: { id: true, name: true, photoUrl: true, position: true } },
        },
        orderBy: { levelAfter: 'desc' },
      },
    },
  });
  if (!event) throw new AppError(404, 'Evento no encontrado');

  let myBooking = null;
  let myRating = null;
  if (req.user) {
    [myBooking, myRating] = await Promise.all([
      prisma.booking.findUnique({
        where: { eventId_userId: { eventId: event.id, userId: req.user.id } },
      }),
      prisma.playerRating.findUnique({
        where: { eventId_raterId: { eventId: event.id, raterId: req.user.id } },
      }),
    ]);
  }

  res.json({ ...event, myBooking, hasRated: !!myRating });
}

// ─── Crear / editar eventos ───────────────────────────────────────────────────

export async function createEvent(req: AuthRequest, res: Response) {
  const data = createEventSchema.parse(req.body);

  // Validación de fechas: solo mañana hasta 2 semanas vista
  const start = new Date(data.startTime);
  const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);
  const tomorrowMidnight = new Date(todayMidnight); tomorrowMidnight.setDate(todayMidnight.getDate() + 1);
  const maxDate = new Date(todayMidnight); maxDate.setDate(todayMidnight.getDate() + 14);

  if (start < tomorrowMidnight) {
    throw new AppError(400, 'No se pueden crear partidos para hoy ni fechas pasadas. El primer día disponible es mañana.');
  }
  if (start > maxDate) {
    throw new AppError(400, 'No se pueden crear partidos con más de 2 semanas de antelación.');
  }

  const field = await prisma.field.findUnique({ where: { id: data.fieldId } });
  if (!field) throw new AppError(404, 'Campo no encontrado');

  const event = await prisma.event.create({
    data: {
      ...data,
      date: new Date(data.date),
      startTime: new Date(data.startTime),
      endTime: data.endTime ? new Date(data.endTime) : undefined,
      pricePerPerson: data.pricePerPerson,
      organizerId: req.user!.id,
      qrCode: uuidv4(),
    },
    include: { field: { select: { name: true } } },
  });

  res.status(201).json(event);
}

export async function updateEvent(req: AuthRequest, res: Response) {
  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!event) throw new AppError(404, 'Evento no encontrado');
  if (event.organizerId !== req.user!.id && !req.user!.isAdmin) {
    throw new AppError(403, 'Solo el organizador puede editar este evento');
  }
  if (event.status === 'COMPLETED' || event.status === 'CANCELLED') {
    throw new AppError(400, 'No se puede editar un evento completado o cancelado');
  }

  const data = createEventSchema.partial().parse(req.body);
  const updated = await prisma.event.update({ where: { id: req.params.id }, data });
  res.json(updated);
}

// ─── Reservas ─────────────────────────────────────────────────────────────────

export async function bookEvent(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const eventId = req.params.id;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { _count: { select: { bookings: { where: { status: 'CONFIRMED' } } } } },
  });
  if (!event) throw new AppError(404, 'Evento no encontrado');
  if (event.status === 'CANCELLED' || event.status === 'COMPLETED' || event.status === 'IN_PROGRESS') {
    throw new AppError(400, 'Este evento no admite reservas');
  }

  const existing = await prisma.booking.findUnique({
    where: { eventId_userId: { eventId, userId } },
  });
  if (existing && existing.status === 'CONFIRMED') {
    throw new AppError(409, 'Ya tienes una reserva en este evento');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'Usuario no encontrado');
  if (user.accountStatus !== 'ACTIVE') {
    throw new AppError(403, 'Tu cuenta está suspendida');
  }

  const confirmedCount = event._count.bookings;
  const isFull = confirmedCount >= event.maxPlayers;
  const price = Number(event.pricePerPerson);

  if (isFull) {
    await prisma.booking.upsert({
      where: { eventId_userId: { eventId, userId } },
      create: { eventId, userId, status: 'WAITING', paymentMethod: 'STRIPE' },
      update: { status: 'WAITING' },
    });
    res.status(202).json({ status: 'WAITING', message: 'Añadido a la lista de espera' });
    return;
  }

  // Si tiene créditos de monedero (de reembolsos por cancelaciones), descontarlos primero
  const walletBalance = Number(user.walletBalance);
  const walletDeduction = Math.min(walletBalance, price);
  const stripeAmount   = Math.round((price - walletDeduction) * 100) / 100;

  // Si los créditos cubren el total, pagar directo desde wallet
  if (stripeAmount <= 0) {
    await debitWallet(userId, price, `Reserva con créditos · ${event.title}`, undefined, eventId);
    await prisma.booking.upsert({
      where: { eventId_userId: { eventId, userId } },
      create: { eventId, userId, status: 'CONFIRMED', paymentMethod: 'WALLET', paymentStatus: 'PAID', amountPaid: price },
      update: { status: 'CONFIRMED', paymentStatus: 'PAID', amountPaid: price },
    });
    res.status(201).json({ status: 'CONFIRMED', paymentMethod: 'WALLET', walletUsed: price });
    return;
  }

  // Pagar con Stripe — se crea como WAITING hasta que el webhook confirme el pago
  const { createBookingCheckoutSession } = await import('../services/payment.service');

  const booking = await prisma.booking.upsert({
    where: { eventId_userId: { eventId, userId } },
    create: { eventId, userId, status: 'WAITING', paymentMethod: 'STRIPE', paymentStatus: 'PENDING', amountPaid: price },
    update: { status: 'WAITING', paymentStatus: 'PENDING', amountPaid: price, stripePaymentIntentId: null },
  });

  const { checkoutUrl, sessionId } = await createBookingCheckoutSession(
    stripeAmount, userId, eventId, event.title, booking.id,
    walletDeduction > 0 ? walletDeduction : undefined,
  );

  await prisma.booking.update({
    where: { id: booking.id },
    data: { stripePaymentIntentId: sessionId },
  });

  // Descontar créditos del wallet solo cuando el pago Stripe se confirme (via webhook)
  // Guardamos el walletDeduction en el metadata de la sesión para aplicarlo en el webhook

  res.status(201).json({ status: 'PENDING_PAYMENT', checkoutUrl, sessionId, walletUsed: walletDeduction });
}

export async function cancelBooking(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const eventId = req.params.id;

  const booking = await prisma.booking.findUnique({
    where: { eventId_userId: { eventId, userId } },
    include: { event: true },
  });
  if (!booking || booking.status === 'CANCELLED') {
    throw new AppError(404, 'Reserva no encontrada');
  }

  const hoursUntilEvent = (booking.event.startTime.getTime() - Date.now()) / (1000 * 60 * 60);

  if (hoursUntilEvent > 24) {
    // Cancelación libre (>24h) → reembolso de créditos al monedero
    await prisma.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
    if (booking.amountPaid) {
      await creditWallet(
        userId,
        Number(booking.amountPaid),
        `Reembolso por cancelación · ${booking.event.title}`,
        booking.id,
        eventId,
      );
    }
    res.json({ cancelled: true, refunded: true, hoursUntilEvent: Math.round(hoursUntilEvent) });
  } else {
    // Cancelación tardía (<24h) → sin reembolso, sin penalización adicional
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED' },
    });

    await sendNotificationToUser(userId, {
      type: 'BOOKING_CANCELLED',
      title: 'Reserva cancelada — sin reembolso',
      body: `Has cancelado tu plaza en "${booking.event.title}" con menos de 24h de antelación. El importe pagado no se devuelve.`,
      data: { eventId },
    });

    res.json({
      cancelled: true,
      refunded: false,
      penalty: false,
      message: 'Reserva cancelada. Por cancelar con menos de 24h de antelación no se aplica reembolso.',
    });
  }
}

export async function joinWaitingList(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const eventId = req.params.id;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new AppError(404, 'Evento no encontrado');

  await prisma.booking.upsert({
    where: { eventId_userId: { eventId, userId } },
    create: { eventId, userId, status: 'WAITING' },
    update: { status: 'WAITING' },
  });

  res.json({ status: 'WAITING' });
}

// ─── Check-in QR ──────────────────────────────────────────────────────────────

export async function checkinPlayer(req: AuthRequest, res: Response) {
  const { qrToken, userId: targetUserId } = req.body;
  const eventId = req.params.id;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new AppError(404, 'Evento no encontrado');
  if (event.qrCode !== qrToken) throw new AppError(400, 'Código QR inválido');

  const booking = await prisma.booking.findUnique({
    where: { eventId_userId: { eventId, userId: targetUserId } },
  });
  if (!booking || booking.status !== 'CONFIRMED') {
    throw new AppError(404, 'El jugador no tiene reserva confirmada en este evento');
  }
  if (booking.checkedIn) {
    throw new AppError(409, 'El jugador ya hizo check-in');
  }

  const now = new Date();
  const minutesEarly = (event.startTime.getTime() - now.getTime()) / (1000 * 60);
  const isPunctual = minutesEarly >= 10;
  const isLate = minutesEarly < -10;

  await prisma.booking.update({
    where: { id: booking.id },
    data: { checkedIn: true, checkInTime: now, isLate },
  });

  await prisma.user.update({ where: { id: targetUserId }, data: { lastActivityAt: now } });

  res.json({ checkedIn: true, isPunctual, isLate });
}

// ─── Resultados ───────────────────────────────────────────────────────────────

export async function enterResults(req: AuthRequest, res: Response) {
  const eventId = req.params.id;
  const { team1Score, team2Score, playerStats } = resultsSchema.parse(req.body);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { bookings: { where: { status: 'CONFIRMED' } } },
  });
  if (!event) throw new AppError(404, 'Evento no encontrado');
  if (event.organizerId !== req.user!.id && !req.user!.isAdmin) {
    throw new AppError(403, 'Solo el organizador puede introducir resultados');
  }
  // Solo el admin puede corregir resultados ya registrados
  if (event.resultsEnteredAt && !req.user!.isAdmin) {
    throw new AppError(409, 'Los resultados ya fueron registrados. Contacta con el admin para corregirlos.');
  }

  const isReEntry = !!event.resultsEnteredAt;

  await prisma.event.update({
    where: { id: eventId },
    data: { team1Score, team2Score, status: 'COMPLETED', resultsEnteredAt: new Date() },
  });

  // Calcular resultado por jugador
  for (const stat of playerStats) {
    const booking = event.bookings.find(b => b.userId === stat.userId);
    if (!booking) continue;

    // Si el admin pasa team en el stat, actualizar el booking
    if (stat.team && booking.team !== stat.team) {
      await prisma.booking.update({ where: { id: booking.id }, data: { team: stat.team } });
    }

    const team = stat.team ?? booking.team;
    let result: 'WIN' | 'DRAW' | 'LOSS';
    if (team1Score === team2Score) {
      result = 'DRAW';
    } else if (
      (team === 'TEAM1' && team1Score > team2Score) ||
      (team === 'TEAM2' && team2Score > team1Score)
    ) {
      result = 'WIN';
    } else {
      result = 'LOSS';
    }

    const [user, existingStat] = await Promise.all([
      prisma.user.findUnique({ where: { id: stat.userId }, select: { level: true } }),
      prisma.statistics.findUnique({ where: { userId_eventId: { userId: stat.userId, eventId } }, select: { levelBefore: true, levelAfter: true } }),
    ]);

    // En re-entrada conservamos el levelBefore original para no distorsionar el ELO histórico
    const levelBefore = existingStat?.levelBefore ?? (user?.level ?? 10);

    const opponents = event.bookings.filter(b => b.team !== team && b.team !== 'UNASSIGNED');
    const opponentIds = opponents.map(o => o.userId);
    const opponentUsers = await prisma.user.findMany({ where: { id: { in: opponentIds } }, select: { level: true } });
    const avgOpponentLevel = opponentUsers.length > 0
      ? opponentUsers.reduce((s, u) => s + u.level, 0) / opponentUsers.length
      : levelBefore;

    const levelAfter = calculateLevel({
      currentLevel: levelBefore,
      result,
      avgOpponentLevel,
      attitudeRating: stat.attitudeRating,
      goalsReceived: stat.goalsReceived,
    });

    // En re-entrada: ajustamos el ELO deshaciendo el delta anterior y aplicando el nuevo
    const prevLevelAfter = existingStat?.levelAfter ?? levelBefore;
    const newUserLevel = Math.max(1, Math.min(100, (user?.level ?? 10) - prevLevelAfter + levelAfter));

    await prisma.$transaction([
      prisma.statistics.upsert({
        where: { userId_eventId: { userId: stat.userId, eventId } },
        create: {
          userId: stat.userId, eventId, result,
          goalsReceived: stat.goalsReceived, attitudeRating: stat.attitudeRating,
          mvpNominated: stat.mvpNominated, levelBefore, levelAfter,
        },
        update: {
          result, goalsReceived: stat.goalsReceived,
          attitudeRating: stat.attitudeRating, mvpNominated: stat.mvpNominated,
          levelAfter, // levelBefore no cambia en re-entrada
        },
      }),
      prisma.user.update({
        where: { id: stat.userId },
        data: {
          level: isReEntry ? newUserLevel : levelAfter,
          attitude: stat.attitudeRating,
          gamesPlayed: isReEntry ? undefined : { increment: 1 },
          wins:   isReEntry ? undefined : result === 'WIN'  ? { increment: 1 } : undefined,
          draws:  isReEntry ? undefined : result === 'DRAW' ? { increment: 1 } : undefined,
          losses: isReEntry ? undefined : result === 'LOSS' ? { increment: 1 } : undefined,
          goalsReceived: isReEntry ? undefined : { increment: stat.goalsReceived },
          mvpNominations: isReEntry ? undefined : stat.mvpNominated ? { increment: 1 } : undefined,
          lastActivityAt: new Date(),
        },
      }),
    ]);
  }

  // Determinar MVP ganador (el más nominado que también ganó)
  const mvpNominees = playerStats.filter(p => p.mvpNominated);
  if (mvpNominees.length > 0) {
    const mvpUserId = mvpNominees[0].userId;
    await prisma.statistics.updateMany({
      where: { eventId, userId: mvpUserId, mvpNominated: true },
      data: { mvpWon: true },
    });
    await prisma.user.update({ where: { id: mvpUserId }, data: { mvpWins: { increment: 1 } } });
  }

  res.json({ success: true, team1Score, team2Score });
}

// ─── Cancelar evento ──────────────────────────────────────────────────────────

export async function cancelEvent(req: AuthRequest, res: Response) {
  const eventId = req.params.id;
  const { reason } = req.body;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { bookings: { where: { status: 'CONFIRMED', paymentStatus: 'PAID' } } },
  });
  if (!event) throw new AppError(404, 'Evento no encontrado');
  if (event.organizerId !== req.user!.id && !req.user!.isAdmin) {
    throw new AppError(403, 'Solo el organizador puede cancelar este evento');
  }

  await prisma.event.update({
    where: { id: eventId },
    data: { status: 'CANCELLED', cancellationReason: reason },
  });

  // Reembolsar a todos los jugadores con pago
  for (const booking of event.bookings) {
    await prisma.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
    if (booking.amountPaid) {
      await creditWallet(booking.userId, Number(booking.amountPaid), 'Reembolso por cancelación del evento', booking.id, eventId);
    }
    await sendNotificationToUser(booking.userId, {
      type: 'EVENT_CANCELLED',
      title: 'Evento cancelado',
      body: `El evento "${event.title}" ha sido cancelado. Se ha reembolsado tu pago al monedero.`,
      data: { eventId },
    });
  }

  res.json({ cancelled: true, refundedCount: event.bookings.length });
}

// ─── Valoraciones de jugadores tras el partido ────────────────────────────────

const ratingSchema = z.object({
  ratings: z.array(z.object({
    userId:  z.string(),
    attitude: z.number().int().min(1).max(5),
    isMvp:   z.boolean().default(false),
  })).min(1),
});

export async function rateEvent(req: AuthRequest, res: Response) {
  const eventId = req.params.id;
  const raterId = req.user!.id;
  const { ratings } = ratingSchema.parse(req.body);

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new AppError(404, 'Evento no encontrado');
  if (event.status !== 'COMPLETED') throw new AppError(400, 'Solo se puede valorar un partido ya terminado');

  // El jugador debe haber participado
  const myBooking = await prisma.booking.findUnique({
    where: { eventId_userId: { eventId, userId: raterId } },
  });
  if (!myBooking || myBooking.status !== 'CONFIRMED') {
    throw new AppError(403, 'Solo pueden valorar los jugadores que participaron en el partido');
  }

  // Solo una valoración por jugador por partido
  const existing = await prisma.playerRating.findUnique({
    where: { eventId_raterId: { eventId, raterId } },
  });
  if (existing) throw new AppError(409, 'Ya has valorado este partido');

  // No puede valorarse a sí mismo
  if (ratings.some(r => r.userId === raterId)) {
    throw new AppError(400, 'No puedes valorarte a ti mismo');
  }

  // Solo un MVP
  const mvpVotes = ratings.filter(r => r.isMvp);
  if (mvpVotes.length > 1) throw new AppError(400, 'Solo puedes nominar un MVP');

  await prisma.playerRating.create({
    data: { eventId, raterId, ratings: ratings as any },
  });

  res.status(201).json({ success: true });
}
