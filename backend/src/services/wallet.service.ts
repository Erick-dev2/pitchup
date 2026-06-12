import { TransactionType } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';

export async function creditWallet(
  userId: string,
  amount: number,
  description: string,
  bookingId?: string,
  eventId?: string,
) {
  await prisma.$transaction([
    prisma.walletTransaction.create({
      data: {
        userId,
        amount,
        type: getType(amount),
        description,
        relatedBookingId: bookingId,
        relatedEventId: eventId,
      },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { walletBalance: { increment: amount } },
    }),
  ]);
}

export async function debitWallet(
  userId: string,
  amount: number,
  description: string,
  bookingId?: string,
  eventId?: string,
) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { walletBalance: true } });
  if (!user || Number(user.walletBalance) < amount) {
    throw new AppError(402, 'Saldo insuficiente en el monedero');
  }

  await prisma.$transaction([
    prisma.walletTransaction.create({
      data: {
        userId,
        amount: -amount,
        type: 'PAYMENT',
        description,
        relatedBookingId: bookingId,
        relatedEventId: eventId,
      },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { walletBalance: { decrement: amount } },
    }),
  ]);
}

export async function applyPenalty(
  userId: string,
  amount: number,
  description: string,
  penaltyType: 'NO_SHOW' | 'LATE_ARRIVAL' | 'CONDUCT' | 'FRIEND_NO_SHOW' | 'FRAUD',
  eventId?: string,
) {
  const penalty = await prisma.penalty.create({
    data: { userId, type: penaltyType, amount, description, eventId, status: 'PENDING' },
  });

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { walletBalance: true } });
  if (user && Number(user.walletBalance) >= amount) {
    await prisma.$transaction([
      prisma.walletTransaction.create({
        data: { userId, amount: -amount, type: 'PENALTY', description, relatedEventId: eventId },
      }),
      prisma.user.update({ where: { id: userId }, data: { walletBalance: { decrement: amount } } }),
      prisma.penalty.update({ where: { id: penalty.id }, data: { status: 'PAID' } }),
    ]);
  }

  return penalty;
}

function getType(amount: number): TransactionType {
  if (amount > 0) return 'REFUND';
  return 'PAYMENT';
}
