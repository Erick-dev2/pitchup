import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';

export const statsRouter = Router();

const playerSelect = {
  id: true, name: true, photoUrl: true, position: true,
  level: true, attitude: true, gamesPlayed: true,
  wins: true, draws: true, losses: true, mvpWins: true, mvpNominations: true,
  goalsScored: true,
};

// ── ELO ranking (default) ─────────────────────────────────────────────────────
statsRouter.get('/rankings', requireAuth, async (req: AuthRequest, res: Response) => {
  const { search, limit = '50', page = '1' } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const where: Record<string, unknown> = { accountStatus: 'ACTIVE' };
  if (search) {
    where.name = { contains: search as string, mode: 'insensitive' };
  } else {
    where.gamesPlayed = { gt: 0 };
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy: { level: 'desc' }, skip, take: Number(limit), select: playerSelect }),
    prisma.user.count({ where }),
  ]);

  res.json({ users, total, page: Number(page) });
});

// ── MVP nominations ranking ───────────────────────────────────────────────────
statsRouter.get('/rankings/mvp', requireAuth, async (req: AuthRequest, res: Response) => {
  const { search, limit = '50', page = '1' } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const where: Record<string, unknown> = { accountStatus: 'ACTIVE' };
  if (search) {
    where.name = { contains: search as string, mode: 'insensitive' };
  } else {
    where.mvpNominations = { gt: 0 };
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy: { mvpNominations: 'desc' }, skip, take: Number(limit), select: playerSelect }),
    prisma.user.count({ where }),
  ]);

  res.json({ users, total, page: Number(page) });
});

// ── Friends ranking ───────────────────────────────────────────────────────────
statsRouter.get('/rankings/friends', requireAuth, async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  const friendships = await prisma.friend.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ userId }, { friendId: userId }],
    },
    select: { userId: true, friendId: true },
  });

  const friendIds = friendships.map(f => (f.userId === userId ? f.friendId : f.userId));
  friendIds.push(userId);

  const users = await prisma.user.findMany({
    where: { id: { in: friendIds }, accountStatus: 'ACTIVE' },
    orderBy: { level: 'desc' },
    select: playerSelect,
  });

  res.json({ users, total: users.length, page: 1 });
});
