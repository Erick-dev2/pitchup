import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';
import { debitWallet } from '../services/wallet.service';

export const suspensionsRouter = Router();

suspensionsRouter.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const suspension = await prisma.suspension.findFirst({
    where: { userId: req.user!.id, isActive: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(suspension);
});

suspensionsRouter.post('/:id/reactivate', requireAuth, async (req: AuthRequest, res: Response) => {
  const suspension = await prisma.suspension.findUnique({ where: { id: req.params.id } });
  if (!suspension) throw new AppError(404, 'Suspensión no encontrada');
  if (suspension.userId !== req.user!.id) throw new AppError(403, 'No autorizado');
  if (!suspension.isActive) throw new AppError(409, 'Esta suspensión ya no está activa');
  if (suspension.type === 'PERM') throw new AppError(400, 'La suspensión permanente no puede ser reactivada de esta forma');

  const fee = Number(suspension.reactivationFee ?? 0);
  if (fee > 0) {
    await debitWallet(req.user!.id, fee, 'Pago de penalización para reactivar cuenta', undefined, undefined);
  }

  await prisma.$transaction([
    prisma.suspension.update({ where: { id: suspension.id }, data: { isActive: false, liftedAt: new Date() } }),
    prisma.user.update({ where: { id: req.user!.id }, data: { accountStatus: 'ACTIVE', suspensionUntil: null } }),
  ]);

  res.json({ reactivated: true });
});
