import { Router } from 'express';
import { Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';
import { creditWallet } from '../services/wallet.service';
import { AppError } from '../middleware/errorHandler';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

export const walletRouter = Router();

walletRouter.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { walletBalance: true },
  });
  res.json(user);
});

walletRouter.get('/transactions', requireAuth, async (req: AuthRequest, res: Response) => {
  const { page = '1', limit = '30' } = req.query;
  const txs = await prisma.walletTransaction.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    skip: (Number(page) - 1) * Number(limit),
    take: Number(limit),
  });
  res.json(txs);
});

walletRouter.post('/topup', requireAuth, async (req: AuthRequest, res: Response) => {
  const { amount } = z.object({ amount: z.number().positive().max(200) }).parse(req.body);

  if (process.env.USE_MOCK_STRIPE === 'true') {
    await creditWallet(req.user!.id, amount, `Recarga de monedero (mock) · €${amount}`);
    res.json({ success: true, mock: true, amount });
    return;
  }

  const { createWalletTopupCheckoutSession } = await import('../services/payment.service');
  const { checkoutUrl, sessionId } = await createWalletTopupCheckoutSession(amount, req.user!.id);
  res.json({ checkoutUrl, sessionId });
});

walletRouter.post('/request-refund', requireAuth, async (req: AuthRequest, res: Response) => {
  const { amount } = z.object({ amount: z.number().positive() }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { walletBalance: true } });
  if (!user || Number(user.walletBalance) < amount) throw new AppError(400, 'Saldo insuficiente');

  // Aquí se procesaría el reembolso real a través de Stripe
  // En mock: simplemente debitamos el wallet
  await prisma.$transaction([
    prisma.walletTransaction.create({
      data: {
        userId: req.user!.id,
        amount: -amount,
        type: 'REFUND',
        description: `Solicitud de reembolso a cuenta bancaria - €${amount}`,
      },
    }),
    prisma.user.update({
      where: { id: req.user!.id },
      data: { walletBalance: { decrement: amount } },
    }),
  ]);

  res.json({ success: true, message: 'Reembolso solicitado. Tardará 1-10 días hábiles en llegar a tu cuenta.' });
});
