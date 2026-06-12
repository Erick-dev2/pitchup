import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler';
import { prisma } from '../utils/prisma';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    isOrganizer: boolean;
    isAdmin: boolean;
  };
}

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new AppError(401, 'Token de autenticación requerido');
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as {
      userId: string;
      isOrganizer: boolean;
      isAdmin: boolean;
    };
    req.user = { id: payload.userId, isOrganizer: payload.isOrganizer, isAdmin: payload.isAdmin };
    next();
  } catch {
    throw new AppError(401, 'Token inválido o expirado');
  }
}

export function requireOrganizer(req: AuthRequest, _res: Response, next: NextFunction): void {
  requireAuth(req, _res, () => {
    if (!req.user?.isOrganizer && !req.user?.isAdmin) {
      throw new AppError(403, 'Acceso restringido a organizadores');
    }
    next();
  });
}

export function requireAdmin(req: AuthRequest, _res: Response, next: NextFunction): void {
  requireAuth(req, _res, () => {
    if (!req.user?.isAdmin) {
      throw new AppError(403, 'Acceso restringido a administradores');
    }
    next();
  });
}

export async function checkAccountStatus(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  if (!req.user) { next(); return; }
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { accountStatus: true, suspensionUntil: true } });
  if (!user) { throw new AppError(401, 'Usuario no encontrado'); }

  if (user.accountStatus === 'SUSPENDED_PERM') {
    throw new AppError(403, 'Tu cuenta está suspendida permanentemente');
  }
  if (user.accountStatus === 'SUSPENDED_TEMP') {
    const now = new Date();
    if (user.suspensionUntil && user.suspensionUntil > now) {
      throw new AppError(403, `Tu cuenta está suspendida hasta ${user.suspensionUntil.toLocaleDateString('es-ES')}`);
    }
    // Suspensión expirada — reactivar
    await prisma.user.update({ where: { id: req.user.id }, data: { accountStatus: 'ACTIVE', suspensionUntil: null } });
  }
  next();
}
