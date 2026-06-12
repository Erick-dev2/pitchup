import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';
import { debitWallet } from '../services/wallet.service';

export const penaltiesRouter = Router();

penaltiesRouter.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  const penalties = await prisma.penalty.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json(penalties);
});

penaltiesRouter.post('/:id/pay', requireAuth, async (req: AuthRequest, res: Response) => {
  const penalty = await prisma.penalty.findUnique({ where: { id: req.params.id } });
  if (!penalty) throw new AppError(404, 'Penalización no encontrada');
  if (penalty.userId !== req.user!.id) throw new AppError(403, 'No autorizado');
  if (penalty.status === 'PAID') throw new AppError(409, 'Penalización ya pagada');

  await debitWallet(req.user!.id, Number(penalty.amount), penalty.description, undefined, penalty.eventId ?? undefined);
  await prisma.penalty.update({ where: { id: penalty.id }, data: { status: 'PAID', paidAt: new Date() } });

  res.json({ paid: true });
});
