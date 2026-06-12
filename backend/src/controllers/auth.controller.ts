import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { AppError } from '../middleware/errorHandler';
import { v4 as uuidv4 } from 'uuid';

// ─── Schemas de validación ────────────────────────────────────────────────────

const googleAuthSchema = z.object({
  // accessToken: flujo real de Expo OAuth (expo-auth-session)
  accessToken: z.string().optional(),
  // idToken: flujo mock (base64 JSON) o futuro Firebase
  idToken: z.string().optional(),
}).refine(d => d.accessToken || d.idToken, {
  message: 'Se requiere accessToken o idToken',
});

const devLoginSchema = z.object({
  email: z.string().min(3).regex(/.+@.+/, 'Debe contener @'),
  name: z.string().optional(),
});

const sendCodeSchema = z.object({
  phone: z.string().min(9).max(15),
});

const verifyCodeSchema = z.object({
  phone: z.string().min(9).max(15),
  code: z.string().length(6),
});

const completeProfileSchema = z.object({
  name: z.string().min(2).max(60),
  dateOfBirth: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  position: z.enum(['GOALKEEPER', 'CENTER', 'LATERAL', 'FORWARD']),
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildTokens(user: { id: string; isOrganizer: boolean; isAdmin: boolean }) {
  const payload = { userId: user.id, isOrganizer: user.isOrganizer, isAdmin: user.isAdmin };
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
}

async function saveRefreshToken(userId: string, token: string) {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  await prisma.refreshToken.create({ data: { userId, token, expiresAt } });
}

// ─── Controllers ──────────────────────────────────────────────────────────────

export async function googleAuth(req: Request, res: Response) {
  const { accessToken, idToken } = googleAuthSchema.parse(req.body);

  let googleId: string;
  let email: string;
  let name: string;
  let photoUrl: string | undefined;

  if (accessToken) {
    // ── Flujo real: expo-auth-session → accessToken → Google userinfo ──────────
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!r.ok) throw new AppError(401, 'Token de Google inválido o expirado');
    const info = await r.json() as { sub: string; email: string; name?: string; picture?: string };
    googleId = info.sub;
    email    = info.email;
    name     = info.name ?? email.split('@')[0];
    photoUrl = info.picture;
  } else {
    // ── Modo mock/dev: idToken como JSON base64 ────────────────────────────────
    try {
      const payload = JSON.parse(Buffer.from(idToken!, 'base64').toString('utf8'));
      googleId = payload.sub || payload.googleId;
      email    = payload.email;
      name     = payload.name || email;
      photoUrl = payload.picture;
    } catch {
      throw new AppError(400, 'Token de Google inválido');
    }
  }

  let user = await prisma.user.findFirst({
    where: { OR: [{ googleId }, { email }] },
  });
  const isNew = !user;

  if (!user) {
    user = await prisma.user.create({
      data: { googleId, email, name, photoUrl },
    });
  } else if (user.googleId !== googleId) {
    // Vincular cuenta existente (creada por devLogin) con el googleId real
    user = await prisma.user.update({
      where: { id: user.id },
      data: { googleId, photoUrl: photoUrl ?? user.photoUrl },
    });
  }

  const tokens = buildTokens(user);
  await saveRefreshToken(user.id, tokens.refreshToken);

  res.status(isNew ? 201 : 200).json({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    isNewUser: isNew,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      photoUrl: user.photoUrl,
      position: user.position,
      level: user.level,
      phoneVerified: user.phoneVerified,
      isOrganizer: user.isOrganizer,
      isAdmin: user.isAdmin,
    },
  });
}

// Solo activo cuando USE_MOCK_AUTH=true
export async function devLogin(req: Request, res: Response) {
  if (process.env.USE_MOCK_AUTH !== 'true') {
    throw new AppError(404, 'Ruta no disponible en producción');
  }

  const { email, name } = devLoginSchema.parse(req.body);

  let user = await prisma.user.findUnique({ where: { email } });
  const isNew = !user;

  if (!user) {
    user = await prisma.user.create({
      data: { email, name: name || email.split('@')[0], googleId: `mock_${uuidv4()}` },
    });
  }

  const tokens = buildTokens(user);
  await saveRefreshToken(user.id, tokens.refreshToken);

  res.status(isNew ? 201 : 200).json({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    isNewUser: isNew,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      photoUrl: user.photoUrl,
      position: user.position,
      level: user.level,
      phoneVerified: user.phoneVerified,
      isOrganizer: user.isOrganizer,
      isAdmin: user.isAdmin,
    },
  });
}

export async function refresh(req: Request, res: Response) {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new AppError(400, 'Refresh token requerido');

  const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
  if (!stored || stored.expiresAt < new Date()) {
    throw new AppError(401, 'Refresh token inválido o expirado');
  }

  let payload: { userId: string; isOrganizer: boolean; isAdmin: boolean };
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(401, 'Refresh token inválido');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) throw new AppError(401, 'Usuario no encontrado');

  await prisma.refreshToken.delete({ where: { token: refreshToken } });

  const tokens = buildTokens(user);
  await saveRefreshToken(user.id, tokens.refreshToken);

  res.json(tokens);
}

export async function completeProfile(req: Request & { user?: { id: string } }, res: Response) {
  const userId = req.user!.id;
  const { name, dateOfBirth, position } = completeProfileSchema.parse(req.body);

  const user = await prisma.user.update({
    where: { id: userId },
    data: { name, dateOfBirth: new Date(dateOfBirth), position },
  });

  res.json({ id: user.id, name: user.name, dateOfBirth: user.dateOfBirth, position: user.position });
}

export async function sendSmsCode(req: Request & { user?: { id: string } }, res: Response) {
  const userId = req.user!.id;
  const { phone } = sendCodeSchema.parse(req.body);

  // Generar código de 6 dígitos
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutos

  await prisma.smsVerification.create({ data: { userId, phone, code, expiresAt } });

  if (process.env.USE_MOCK_SMS === 'true') {
    // En modo mock el código siempre es "123456"
    console.log(`[MOCK SMS] → ${phone} código: ${code}`);
    res.json({ message: 'Código enviado (mock). Usa el código mostrado en consola o "123456".', mock: true, code });
    return;
  }

  // ── Twilio real (descomentar al configurar) ──────────────────────────────────
  // const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  // await twilio.messages.create({
  //   body: `Tu código PitchUp es: ${code}. Válido 10 minutos.`,
  //   from: process.env.TWILIO_PHONE_NUMBER,
  //   to: phone,
  // });

  res.json({ message: 'Código enviado por SMS' });
}

export async function verifySmsCode(req: Request & { user?: { id: string } }, res: Response) {
  const userId = req.user!.id;
  const { phone, code } = verifyCodeSchema.parse(req.body);

  const mockCode = process.env.USE_MOCK_SMS === 'true' ? '123456' : null;
  if (mockCode && code === mockCode) {
    await prisma.user.update({ where: { id: userId }, data: { phone, phoneVerified: true } });
    res.json({ verified: true });
    return;
  }

  const verification = await prisma.smsVerification.findFirst({
    where: { userId, phone, code, verified: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  if (!verification) throw new AppError(400, 'Código inválido o expirado');

  await prisma.$transaction([
    prisma.smsVerification.update({ where: { id: verification.id }, data: { verified: true } }),
    prisma.user.update({ where: { id: userId }, data: { phone, phoneVerified: true } }),
  ]);

  res.json({ verified: true });
}
