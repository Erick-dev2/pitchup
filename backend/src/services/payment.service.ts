import Stripe from 'stripe';
import { AppError } from '../middleware/errorHandler';

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new AppError(500, 'STRIPE_SECRET_KEY no configurada');
  return new Stripe(key, { apiVersion: '2024-04-10' as any });
}

// ─── Booking: Checkout Session ────────────────────────────────────────────────

export async function createBookingCheckoutSession(
  amount: number,
  userId: string,
  eventId: string,
  eventTitle: string,
  bookingId: string,
  walletCredit?: number,
  appRedirectUrl?: string,
): Promise<{ checkoutUrl: string; sessionId: string }> {
  const stripe = getStripe();
  const apiUrl = process.env.API_URL ?? 'http://localhost:3001';

  const creditNote = walletCredit && walletCredit > 0
    ? ` (€${walletCredit.toFixed(2)} de créditos ya descontados)`
    : '';
  const desc = `Plaza en la pachanga${creditNote}. Sin reembolso a tarjeta — si se cancela el evento el importe vuelve a tu monedero PitchUp.`;

  const appRedirectParam = appRedirectUrl ? `&appRedirect=${encodeURIComponent(appRedirectUrl)}` : '';

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items: [{
      price_data: {
        currency: 'eur',
        product_data: { name: `PitchUp · ${eventTitle}`, description: desc },
        unit_amount: Math.round(amount * 100),
      },
      quantity: 1,
    }],
    mode: 'payment',
    success_url: `${apiUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&event=${encodeURIComponent(eventTitle)}${appRedirectParam}`,
    cancel_url:  `${apiUrl}/payment/cancel?event=${encodeURIComponent(eventTitle)}`,
    metadata: { userId, eventId, bookingId, type: 'booking', walletDeduction: String(walletCredit ?? 0) },
  });

  return { checkoutUrl: session.url!, sessionId: session.id };
}

// ─── Wallet topup: Checkout Session ──────────────────────────────────────────

export async function createWalletTopupCheckoutSession(
  amount: number,
  userId: string,
): Promise<{ checkoutUrl: string; sessionId: string }> {
  const stripe = getStripe();
  const apiUrl = process.env.API_URL ?? 'http://localhost:3001';

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items: [{
      price_data: {
        currency: 'eur',
        product_data: {
          name: `PitchUp · Recarga de monedero €${amount.toFixed(2)}`,
          description: 'Créditos para pagar pachangas en PitchUp.',
        },
        unit_amount: Math.round(amount * 100),
      },
      quantity: 1,
    }],
    mode: 'payment',
    success_url: `${apiUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&event=${encodeURIComponent(`Recarga €${amount}`)}`,
    cancel_url:  `${apiUrl}/payment/cancel`,
    metadata: { userId, amount: String(amount), type: 'wallet_topup' },
  });

  return { checkoutUrl: session.url!, sessionId: session.id };
}

// ─── Obtener sesión de Stripe (para confirmar pago en success page) ──────────

export async function retrieveCheckoutSession(sessionId: string) {
  const stripe = getStripe();
  return stripe.checkout.sessions.retrieve(sessionId);
}

// ─── Verificar firma del webhook ──────────────────────────────────────────────

export function constructWebhookEvent(payload: Buffer, signature: string): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new AppError(500, 'STRIPE_WEBHOOK_SECRET no configurado');
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(payload, signature, secret);
}
