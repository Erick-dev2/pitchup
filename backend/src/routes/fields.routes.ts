import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { getFields, getFieldById, createField, updateField } from '../controllers/fields.controller';
import { AuthRequest } from '../middleware/auth';
import { Response, NextFunction } from 'express';

export const fieldsRouter = Router();

function requireAdminOrOrganizer(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) { res.status(401).json({ error: 'No autenticado' }); return; }
  if (req.user.isAdmin || req.user.isOrganizer) { next(); return; }
  res.status(403).json({ error: 'Solo administradores u organizadores' });
}

fieldsRouter.get('/', getFields);
fieldsRouter.get('/:id', getFieldById);
fieldsRouter.post('/', requireAuth, requireAdminOrOrganizer as any, createField);
fieldsRouter.put('/:id', requireAdmin, updateField);
