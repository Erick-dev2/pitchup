import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';

const fieldSchema = z.object({
  name: z.string().min(2).max(100),
  address: z.string().min(5),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  surfaceType: z.enum(['GRASS', 'ARTIFICIAL_GRASS', 'FUTSAL', 'CONCRETE']).optional(),
  photoUrl: z.string().url().optional(),
});

export async function getFields(_req: Request, res: Response) {
  const fields = await prisma.field.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
  res.json(fields);
}

export async function getFieldById(req: Request, res: Response) {
  const field = await prisma.field.findUnique({ where: { id: req.params.id } });
  if (!field) throw new AppError(404, 'Campo no encontrado');
  res.json(field);
}

export async function createField(req: AuthRequest, res: Response) {
  const data = fieldSchema.parse(req.body);
  const field = await prisma.field.create({ data });
  res.status(201).json(field);
}

export async function updateField(req: AuthRequest, res: Response) {
  const data = fieldSchema.partial().parse(req.body);
  const field = await prisma.field.update({ where: { id: req.params.id }, data });
  res.json(field);
}
