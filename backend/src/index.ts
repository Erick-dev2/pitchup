import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

dotenv.config();

import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './routes/auth.routes';
import { usersRouter } from './routes/users.routes';
import { fieldsRouter } from './routes/fields.routes';
import { eventsRouter } from './routes/events.routes';
import { walletRouter } from './routes/wallet.routes';
import { notificationsRouter } from './routes/notifications.routes';
import { penaltiesRouter } from './routes/penalties.routes';
import { suspensionsRouter } from './routes/suspensions.routes';
import { conductRouter } from './routes/conduct.routes';
import { paymentsRouter } from './routes/payments.routes';
import { statsRouter } from './routes/stats.routes';
import { startCronJobs } from './jobs/eventJobs';

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());

// Stripe webhook necesita body raw — debe ir ANTES de json()
app.use('/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rutas
app.use('/auth', authRouter);
app.use('/users', usersRouter);
app.use('/fields', fieldsRouter);
app.use('/events', eventsRouter);
app.use('/wallet', walletRouter);
app.use('/notifications', notificationsRouter);
app.use('/penalties', penaltiesRouter);
app.use('/suspensions', suspensionsRouter);
app.use('/conduct', conductRouter);
app.use('/stats', statsRouter);
// Pagos: montado en / para cubrir GET /payment/success|cancel y POST /payments/webhook|mock-success
app.use('/', paymentsRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', env: process.env.NODE_ENV });
});

app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(Number(PORT), '0.0.0.0', () => {
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  const localIp = (Object.values(nets).flat() as any[]).find((n: any) => n.family === 'IPv4' && !n.internal)?.address ?? '0.0.0.0';
  console.log(`🚀 PitchUp API corriendo en:`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Red:     http://${localIp}:${PORT}  ← usa esta en el móvil`);
  console.log(`   USE_MOCK_AUTH=${process.env.USE_MOCK_AUTH}`);
  console.log(`   USE_MOCK_SMS=${process.env.USE_MOCK_SMS}`);
  console.log(`   USE_MOCK_STRIPE=${process.env.USE_MOCK_STRIPE}`);
  startCronJobs();
});

export default app;
