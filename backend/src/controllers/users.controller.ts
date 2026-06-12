import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { sendNotificationToUser } from '../services/notification.service';

const updateProfileSchema = z.object({
  name: z.string().min(2).max(60).optional(),
  dateOfBirth: z.string().optional(),
  position: z.enum(['GOALKEEPER', 'CENTER', 'LATERAL', 'FORWARD']).optional(),
  expoPushToken: z.string().optional(),
});

export async function getMe(req: AuthRequest, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true, email: true, name: true, phone: true, phoneVerified: true,
      dateOfBirth: true, position: true, photoUrl: true,
      level: true, attitude: true, walletBalance: true,
      gamesPlayed: true, wins: true, draws: true, losses: true,
      goalsReceived: true, mvpNominations: true, mvpWins: true, goalsScored: true,
      isOrganizer: true, isAdmin: true, accountStatus: true,
      suspensionUntil: true, noShowCount: true,
      createdAt: true,
    },
  });
  if (!user) throw new AppError(404, 'Usuario no encontrado');
  res.json(user);
}

export async function updateMe(req: AuthRequest, res: Response) {
  const data = updateProfileSchema.parse(req.body);
  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      ...(data.name && { name: data.name }),
      ...(data.dateOfBirth && { dateOfBirth: new Date(data.dateOfBirth) }),
      ...(data.position && { position: data.position }),
      ...(data.expoPushToken !== undefined && { expoPushToken: data.expoPushToken }),
    },
    select: { id: true, name: true, dateOfBirth: true, position: true, expoPushToken: true },
  });
  res.json(updated);
}

export async function getPublicProfile(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, name: true, photoUrl: true, position: true,
      level: true, attitude: true,
      gamesPlayed: true, wins: true, draws: true, losses: true,
      goalsReceived: true, mvpNominations: true, mvpWins: true, goalsScored: true,
      createdAt: true,
    },
  });
  if (!user) throw new AppError(404, 'Usuario no encontrado');

  // Ãšltimos 10 partidos
  const lastStats = await prisma.statistics.findMany({
    where: { userId: id },
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: {
      event: {
        select: {
          id: true, title: true, date: true,
          field: { select: { name: true } },
        },
      },
    },
  });

  res.json({ ...user, recentStats: lastStats });
}

export async function getUserStats(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const isOwn = req.user?.id === id;

  const { month, year, limit } = req.query;

  const whereClause: Record<string, unknown> = { userId: id };
  if (month && year) {
    const start = new Date(Number(year), Number(month) - 1, 1);
    const end = new Date(Number(year), Number(month), 1);
    whereClause.createdAt = { gte: start, lt: end };
  } else if (year) {
    const start = new Date(Number(year), 0, 1);
    const end = new Date(Number(year) + 1, 0, 1);
    whereClause.createdAt = { gte: start, lt: end };
  }

  const stats = await prisma.statistics.findMany({
    where: whereClause,
    orderBy: { createdAt: 'desc' },
    take: limit ? Number(limit) : isOwn ? undefined : 10,
    include: {
      event: {
        select: {
          id: true, title: true, date: true, type: true,
          field: { select: { name: true } },
        },
      },
    },
  });

  res.json(stats);
}

export async function getUserEvents(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const bookings = await prisma.booking.findMany({
    where: { userId: id, status: { in: ['CONFIRMED', 'NO_SHOW'] } },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: {
      event: {
        select: {
          id: true, title: true, date: true, status: true,
          field: { select: { name: true } },
        },
      },
    },
  });
  res.json(bookings);
}

export async function getRanking(req: AuthRequest, res: Response) {
  const { page = '1', limit = '50', search } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const where: Record<string, unknown> = { accountStatus: 'ACTIVE' };
  if (search) {
    where.name = { contains: search as string, mode: 'insensitive' };
  } else {
    where.gamesPlayed = { gt: 0 };
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { level: 'desc' },
      skip,
      take: Number(limit),
      select: {
        id: true, name: true, photoUrl: true, position: true,
        level: true, attitude: true, gamesPlayed: true,
        wins: true, draws: true, losses: true, mvpWins: true,
      },
    }),
    prisma.user.count({ where }),
  ]);

  res.json({ users, total, page: Number(page), limit: Number(limit) });
}

export async function getEloHistory(req: AuthRequest, res: Response) {
  const { id } = req.params;

  const stats = await prisma.statistics.findMany({
    where: { userId: id },
    orderBy: { createdAt: 'asc' },
    select: {
      levelAfter: true,
      createdAt: true,
      event: { select: { date: true } },
    },
  });

  const history = stats.map(s => ({
    level: s.levelAfter,
    date: (s.event?.date ?? s.createdAt).toISOString(),
  }));

  res.json(history);
}


export async function uploadPhoto(req: AuthRequest, res: Response) {
  const { photo } = req.body;
  if (!photo || typeof photo !== 'string' || !photo.startsWith('data:image')) {
    throw new AppError(400, 'Foto inválida');
  }
  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: { photoUrl: photo },
    select: { id: true, photoUrl: true },
  });
  res.json(updated);
}

export async function searchUsers(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const { q } = req.query;
  if (!q || typeof q !== 'string' || q.trim().length < 2) return res.json([]);

  const term = q.trim();
  const users = await prisma.user.findMany({
    where: {
      accountStatus: 'ACTIVE',
      id: { not: userId },
      OR: [
        { name: { contains: term, mode: 'insensitive' } },
        { id: { startsWith: term.toLowerCase() } },
      ],
    },
    take: 20,
    select: { id: true, name: true, photoUrl: true, position: true, level: true },
  });
  res.json(users);
}

export async function getFriends(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const friendships = await prisma.friend.findMany({
    where: { status: 'ACCEPTED', OR: [{ userId }, { friendId: userId }] },
    include: {
      user:   { select: { id: true, name: true, photoUrl: true, position: true, level: true } },
      friend: { select: { id: true, name: true, photoUrl: true, position: true, level: true } },
    },
  });
  const friends = friendships.map(f => f.userId === userId ? f.friend : f.user);
  res.json(friends);
}

export async function getPendingRequests(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const requests = await prisma.friend.findMany({
    where: { friendId: userId, status: 'PENDING' },
    include: {
      user: { select: { id: true, name: true, photoUrl: true, position: true, level: true } },
    },
  });
  res.json(requests.map(r => ({ requestId: r.id, ...r.user })));
}

export async function sendFriendRequest(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const targetId = req.params.id;
  if (userId === targetId) throw new AppError(400, 'No puedes enviarte una solicitud a ti mismo');
  const target = await prisma.user.findUnique({ where: { id: targetId } });
  if (!target) throw new AppError(404, 'Usuario no encontrado');
  const existing = await prisma.friend.findFirst({
    where: { OR: [{ userId, friendId: targetId }, { userId: targetId, friendId: userId }] },
  });
  if (existing) {
    if (existing.status === 'ACCEPTED') throw new AppError(409, 'Ya sois amigos');
    throw new AppError(409, 'Ya existe una solicitud pendiente');
  }
  await prisma.friend.create({ data: { userId, friendId: targetId } });
  const sender = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  await sendNotificationToUser(targetId, {
    type: 'FRIEND_REQUEST',
    title: 'Nueva solicitud de amistad',
    body: `${sender?.name ?? 'Alguien'} quiere ser tu amigo en PitchUp`,
    data: { fromUserId: userId },
  });
  res.status(201).json({ message: 'Solicitud enviada' });
}

export async function respondFriendRequest(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const requestId = req.params.id;
  const { accept } = req.body;
  const request = await prisma.friend.findUnique({ where: { id: requestId } });
  if (!request) throw new AppError(404, 'Solicitud no encontrada');
  if (request.friendId !== userId) throw new AppError(403, 'No tienes permiso');
  if (request.status !== 'PENDING') throw new AppError(400, 'Esta solicitud ya fue procesada');
  await prisma.friend.update({
    where: { id: requestId },
    data: { status: accept ? 'ACCEPTED' : 'REJECTED' },
  });
  if (accept) {
    const responder = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    await sendNotificationToUser(request.userId, {
      type: 'FRIEND_REQUEST',
      title: 'Solicitud aceptada',
      body: `${responder?.name ?? 'Alguien'} aceptó tu solicitud de amistad`,
      data: { fromUserId: userId },
    });
  }
  res.json({ message: accept ? 'Solicitud aceptada' : 'Solicitud rechazada' });
}

export async function removeFriend(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const targetId = req.params.id;
  const friendship = await prisma.friend.findFirst({
    where: {
      status: 'ACCEPTED',
      OR: [{ userId, friendId: targetId }, { userId: targetId, friendId: userId }],
    },
  });
  if (!friendship) throw new AppError(404, 'Amistad no encontrada');
  await prisma.friend.delete({ where: { id: friendship.id } });
  res.json({ message: 'Amigo eliminado' });
}