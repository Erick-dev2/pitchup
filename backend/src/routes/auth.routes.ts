import { Router } from 'express';
import {
  googleAuth,
  devLogin,
  refresh,
  completeProfile,
  sendSmsCode,
  verifySmsCode,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';

export const authRouter = Router();

// Login con Google (en producción usa Firebase)
authRouter.post('/google', googleAuth);

// Solo disponible con USE_MOCK_AUTH=true
authRouter.post('/dev-login', devLogin);

// Renovar tokens
authRouter.post('/refresh', refresh);

// Completar perfil (nuevo usuario)
authRouter.put('/complete-profile', requireAuth, completeProfile);

// Verificación de teléfono por SMS
authRouter.post('/phone/send-code', requireAuth, sendSmsCode);
authRouter.post('/phone/verify', requireAuth, verifySmsCode);
