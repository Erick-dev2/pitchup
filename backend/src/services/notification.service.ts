import { NotificationType } from '@prisma/client';
import { prisma } from '../utils/prisma';

interface NotificationPayload {
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function sendNotificationToUser(userId: string, payload: NotificationPayload) {
  // Guardar en base de datos
  await prisma.notification.create({
    data: { userId, ...payload, data: (payload.data ?? {}) as object },
  });

  // Enviar push notification via Expo
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { expoPushToken: true } });
  if (!user?.expoPushToken) return;

  // ── Expo Push (activo siempre, no requiere credenciales especiales) ──────────
  try {
    const { Expo } = await import('expo-server-sdk');
    const expo = new Expo();
    if (!Expo.isExpoPushToken(user.expoPushToken)) return;

    await expo.sendPushNotificationsAsync([{
      to: user.expoPushToken,
      title: payload.title,
      body: payload.body,
      data: payload.data,
      sound: 'default',
    }]);
  } catch (err) {
    console.error('[Push Notification Error]', err);
  }
}

export async function sendNotificationToMany(userIds: string[], payload: NotificationPayload) {
  await Promise.all(userIds.map(id => sendNotificationToUser(id, payload)));
}
