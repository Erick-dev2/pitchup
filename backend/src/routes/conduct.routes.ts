import { Router, Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireOrganizer, requireAdmin, AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';
import { sendNotificationToUser } from '../services/notification.service';

export const conductRouter = Router();

const reportSchema = z.object({
  reportedUserId: z.string(),
  eventId: z.string(),
  severity: z.enum(['MINOR', 'SEVERE', 'VERY_SEVERE']),
  description: z.string().min(10),
});

conductRouter.post('/report', requireOrganizer, async (req: AuthRequest, res: Response) => {
  const data = reportSchema.parse(req.body);
  const report = await prisma.conductReport.create({
    data: { ...data, reporterId: req.user!.id },
  });
  res.status(201).json(report);
});

conductRouter.get('/reports', requireAdmin, async (_req, res: Response) => {
  const reports = await prisma.conductReport.findMany({
    where: { status: { not: 'RESOLVED' } },
    orderBy: { createdAt: 'desc' },
    include: {
      reportedUser: { select: { id: true, name: true, email: true } },
      reporter: { select: { id: true, name: true } },
      event: { select: { id: true, title: true, date: true } },
    },
  });
  res.json(reports);
});

conductRouter.put('/reports/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  const { decision, suspend, suspendDays, permanent } = req.body;

  const report = await prisma.conductReport.findUnique({ where: { id: req.params.id } });
  if (!report) throw new AppError(404, 'Informe no encontrado');

  await prisma.conductReport.update({
    where: { id: req.params.id },
    data: { status: 'RESOLVED', committeeDecision: decision, resolvedAt: new Date() },
  });

  if (suspend) {
    const endsAt = permanent ? null : new Date(Date.now() + suspendDays * 24 * 60 * 60 * 1000);
    await prisma.$transaction([
      prisma.suspension.create({
        data: {
          userId: report.reportedUserId,
          reason: decision,
          type: permanent ? 'PERM' : 'TEMP',
          startsAt: new Date(),
          endsAt,
          reactivationFee: suspendDays <= 7 ? 5 : 10,
          isActive: true,
        },
      }),
      prisma.user.update({
        where: { id: report.reportedUserId },
        data: {
          accountStatus: permanent ? 'SUSPENDED_PERM' : 'SUSPENDED_TEMP',
          suspensionUntil: endsAt,
          warningsCount: { increment: 1 },
        },
      }),
    ]);

    await sendNotificationToUser(report.reportedUserId, {
      type: 'SUSPENSION_APPLIED',
      title: 'Cuenta suspendida',
      body: permanent
        ? 'Tu cuenta ha sido suspendida permanentemente.'
        : `Tu cuenta ha sido suspendida por ${suspendDays} días.`,
      data: { reason: decision },
    });
  }

  res.json({ resolved: true });
});
