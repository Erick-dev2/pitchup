import cron from 'node-cron';
import { prisma } from '../utils/prisma';
import { creditWallet } from '../services/wallet.service';
import { sendNotificationToMany } from '../services/notification.service';
import { applyInactivityPenalty } from '../services/level.service';

export function startCronJobs() {
  // Cada 5 minutos: verificar eventos que deben confirmarse o cancelarse
  cron.schedule('*/5 * * * *', async () => {
    await checkEventConfirmations();
  });

  // Cada día a medianoche: penalización por inactividad
  cron.schedule('0 0 * * *', async () => {
    await applyInactivityPenalties();
  });

  // Cada día a las 00:05: resetear contador de no-shows del mes (el 1 de cada mes)
  cron.schedule('5 0 1 * *', async () => {
    await prisma.user.updateMany({ data: { noShowThisMonth: 0 } });
    console.log('[Cron] Contador mensual de no-shows reseteado');
  });

  console.log('[Cron] Jobs iniciados');
}

async function checkEventConfirmations() {
  const now = new Date();
  const in60min = new Date(now.getTime() + 60 * 60 * 1000);
  const in65min = new Date(now.getTime() + 65 * 60 * 1000);

  // Eventos que empiezan en ~60 min y aún están OPEN
  const upcomingEvents = await prisma.event.findMany({
    where: {
      status: 'OPEN',
      startTime: { gte: in60min, lte: in65min },
    },
    include: {
      bookings: {
        where: { status: 'CONFIRMED' },
        include: { user: { select: { id: true } } },
      },
    },
  });

  for (const event of upcomingEvents) {
    const confirmedCount = event.bookings.length;

    if (confirmedCount >= event.minPlayers) {
      // Confirmar evento
      await prisma.event.update({ where: { id: event.id }, data: { status: 'CONFIRMED', confirmationSentAt: now } });
      const userIds = event.bookings.map(b => b.userId);
      await sendNotificationToMany(userIds, {
        type: 'EVENT_CONFIRMED',
        title: '¡Partido confirmado!',
        body: `El partido "${event.title}" está confirmado. ¡Nos vemos en el campo!`,
        data: { eventId: event.id },
      });
    } else {
      // Cancelar por falta de jugadores
      await prisma.event.update({
        where: { id: event.id },
        data: { status: 'CANCELLED', cancellationReason: 'Número mínimo de jugadores no alcanzado' },
      });

      const paidBookings = event.bookings.filter(b => b.paymentStatus === 'PAID' && b.amountPaid);
      for (const booking of paidBookings) {
        await creditWallet(
          booking.userId,
          Number(booking.amountPaid),
          'Reembolso: evento cancelado por falta de jugadores',
          booking.id,
          event.id,
        );
      }

      const userIds = event.bookings.map(b => b.userId);
      await sendNotificationToMany(userIds, {
        type: 'EVENT_CANCELLED',
        title: 'Partido cancelado',
        body: `El partido "${event.title}" fue cancelado por no completar el mínimo de jugadores. Se ha reembolsado tu pago.`,
        data: { eventId: event.id },
      });
    }
  }
}

async function applyInactivityPenalties() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 15);

  const inactiveUsers = await prisma.user.findMany({
    where: {
      accountStatus: 'ACTIVE',
      gamesPlayed: { gt: 0 },
      lastActivityAt: { lt: cutoff },
    },
    select: { id: true, level: true, lastActivityAt: true },
  });

  for (const user of inactiveUsers) {
    const days = Math.floor((Date.now() - (user.lastActivityAt?.getTime() ?? 0)) / (1000 * 60 * 60 * 24));
    const newLevel = applyInactivityPenalty(user.level, days);
    if (newLevel !== user.level) {
      await prisma.user.update({ where: { id: user.id }, data: { level: newLevel } });
    }
  }

  if (inactiveUsers.length > 0) {
    console.log(`[Cron] Penalización por inactividad aplicada a ${inactiveUsers.length} usuarios`);
  }
}
