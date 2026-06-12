import { Router, Request, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { creditWallet, debitWallet } from '../services/wallet.service';
import { prisma } from '../utils/prisma';
import { constructWebhookEvent, retrieveCheckoutSession } from '../services/payment.service';
import { sendNotificationToUser } from '../services/notification.service';

export const paymentsRouter = Router();

// ─── Páginas de redirect de Stripe Checkout ──────────────────────────────────

const pageHtml = (icon: string, title: string, body: string, color: string, extraScript = '') => `
<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PitchUp · ${title}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#0a0a0a;color:#fff;font-family:-apple-system,sans-serif;
       display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
  .card{background:#1a1a1a;border-radius:20px;padding:40px 32px;max-width:400px;width:100%;text-align:center}
  .icon{font-size:64px;margin-bottom:24px}
  h1{font-size:22px;font-weight:800;color:${color};margin-bottom:12px}
  p{color:#888;font-size:15px;line-height:1.5;margin-bottom:28px}
  .btn{display:inline-block;background:${color};color:#fff;font-weight:700;font-size:15px;
       padding:14px 32px;border-radius:12px;text-decoration:none;cursor:pointer;border:none}
</style></head><body>
<div class="card">
  <div class="icon">${icon}</div>
  <h1>${title}</h1>
  <p>${body}</p>
  <button class="btn" onclick="window.close()">Volver a la app</button>
</div>
${extraScript}
</body></html>`;

// ─── Éxito — confirma la reserva en BD y redirige a la app ───────────────────

paymentsRouter.get('/payment/success', async (req: Request, res: Response) => {
  const sessionId  = req.query.session_id as string | undefined;
  const eventTitle = (req.query.event as string) ?? 'tu partido';
  const appRedirect = req.query.appRedirect as string | undefined;

  // Confirmar reserva directamente desde la sesión de Stripe (no depende del webhook)
  if (sessionId && process.env.USE_MOCK_STRIPE !== 'true') {
    try {
      const session = await retrieveCheckoutSession(sessionId);
      if (session.payment_status === 'paid') {
        const { bookingId, userId, eventId, walletDeduction } = (session.metadata ?? {}) as Record<string, string>;
        if (bookingId) {
          // updateMany es idempotente: no falla si ya estaba CONFIRMED por el webhook
          const updated = await prisma.booking.updateMany({
            where: { id: bookingId, status: 'WAITING' },
            data: { paymentStatus: 'PAID', status: 'CONFIRMED' },
          });
          if (updated.count > 0) {
            const wd = Number(walletDeduction ?? 0);
            if (wd > 0 && userId) {
              const ev = await prisma.event.findUnique({ where: { id: eventId }, select: { title: true } });
              await debitWallet(userId, wd, `Créditos usados en reserva · ${ev?.title ?? ''}`, bookingId, eventId);
            }
          }
        }
      }
    } catch (e) {
      console.error('[payment/success] error confirmando sesión:', e);
      // No bloquear la respuesta — el webhook lo reintentará
    }
  }

  res.send(pageHtml(
    '✅',
    '¡Pago completado!',
    `Tu plaza en <strong>${decodeURIComponent(eventTitle)}</strong> está confirmada.<br><br>Pulsa <strong>Listo</strong> (esquina superior) para volver a PitchUp.`,
    '#4CAF50',
  ));
});

paymentsRouter.get('/payment/cancel', (_req: Request, res: Response) => {
  res.send(pageHtml(
    '❌',
    'Pago cancelado',
    'No se ha realizado ningún cargo. Cierra esta ventana y vuelve a intentarlo desde PitchUp.',
    '#E91E63',
  ));
});

// ─── Webhook de Stripe (backup — la confirmación principal es en /payment/success) ──

paymentsRouter.post('/payments/webhook', async (req: Request, res: Response) => {
  if (process.env.USE_MOCK_STRIPE === 'true') {
    res.json({ received: true });
    return;
  }

  const sig = req.headers['stripe-signature'] as string;
  if (!sig) { res.status(400).send('Missing stripe-signature'); return; }

  let event;
  try {
    event = constructWebhookEvent(req.body as Buffer, sig);
  } catch (err: any) {
    res.status(400).send(`Webhook Error: ${err.message}`);
    return;
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as any;
    const { type, userId, bookingId, eventId, amount } = session.metadata ?? {};

    if (type === 'booking' && bookingId) {
      // Idempotente: solo actúa si no confirmó ya /payment/success
      const updated = await prisma.booking.updateMany({
        where: { id: bookingId, status: 'WAITING' },
        data: { paymentStatus: 'PAID', status: 'CONFIRMED' },
      });

      const ev = await prisma.event.findUnique({ where: { id: eventId }, select: { title: true } });

      if (updated.count > 0) {
        const walletDeduction = Number(session.metadata?.walletDeduction ?? 0);
        if (walletDeduction > 0) {
          await debitWallet(userId, walletDeduction, `Créditos usados en reserva · ${ev?.title ?? ''}`, bookingId, eventId);
        }
      }

      await sendNotificationToUser(userId, {
        type: 'BOOKING_CONFIRMED',
        title: '¡Reserva confirmada! ⚽',
        body: `Tu pago para "${ev?.title}" ha sido procesado.`,
        data: { eventId },
      });
    }

    if (type === 'wallet_topup' && userId && amount) {
      const euros = Number(amount);
      await creditWallet(userId, euros, `Recarga via Stripe · €${euros.toFixed(2)}`);
    }
  }

  // Sesión expirada sin pago → cancelar booking pendiente
  if (event.type === 'checkout.session.expired') {
    const session = event.data.object as any;
    const { type: sesType, bookingId } = session.metadata ?? {};
    if (sesType === 'booking' && bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: { stripePaymentIntentId: true, status: true },
      });
      if (booking && booking.status === 'WAITING' && booking.stripePaymentIntentId === session.id) {
        await prisma.booking.update({ where: { id: bookingId }, data: { status: 'CANCELLED' } });
      }
    }
  }

  res.json({ received: true });
});

// ─── Simular pago exitoso (solo USE_MOCK_STRIPE=true) ────────────────────────

paymentsRouter.post('/payments/mock-success', requireAuth, async (req: AuthRequest, res: Response) => {
  if (process.env.USE_MOCK_STRIPE !== 'true') {
    res.status(404).json({ error: 'Ruta no disponible' });
    return;
  }
  const { type, bookingId, eventId, userId, amount } = req.body;

  if (type === 'wallet_topup' && amount) {
    await creditWallet(req.user!.id, Number(amount), `Recarga via Stripe (mock) · €${Number(amount).toFixed(2)}`);
  } else if (bookingId) {
    await prisma.booking.updateMany({
      where: { id: bookingId, status: 'WAITING' },
      data: { paymentStatus: 'PAID', status: 'CONFIRMED' },
    });
  }

  res.json({ success: true });
});
