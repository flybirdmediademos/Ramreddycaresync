import { getDb } from '../db/schema.js';
import { newId } from './crypto.js';
import { broadcastEvent } from './sse.js';

export function writeAuditLog(params: {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    params.actorUserId ?? null,
    params.actorRole ?? null,
    params.action,
    params.entityType,
    params.entityId ?? null,
    JSON.stringify(params.details ?? {}),
    params.ipAddress ?? null
  );
}

export function createNotification(params: {
  userId: string;
  category: string;
  title: string;
  message: string;
  actionUrl?: string | null;
  channel?: 'in_app' | 'web_push' | 'email' | 'sms' | 'whatsapp';
}): { id: string; deliveryMode: string } {
  const db = getDb();
  const id = newId();
  const channel = params.channel ?? 'in_app';

  let deliveryMode: 'live_in_app' | 'demo_adapter' | 'live_provider' = 'live_in_app';
  if (channel === 'email') {
    deliveryMode = process.env.RESEND_API_KEY ? 'live_provider' : 'demo_adapter';
  } else if (channel === 'sms' || channel === 'whatsapp') {
    deliveryMode = process.env.TWILIO_ACCOUNT_SID ? 'live_provider' : 'demo_adapter';
  } else if (channel === 'web_push') {
    deliveryMode = process.env.VAPID_PUBLIC_KEY ? 'live_provider' : 'demo_adapter';
  }

  db.prepare(
    `INSERT INTO notifications (id, user_id, category, title, message, channel, delivery_mode, is_read, action_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    params.userId,
    params.category,
    params.title,
    params.message,
    channel,
    deliveryMode,
    params.actionUrl ?? null
  );

  broadcastEvent('notification_created', {
    id,
    userId: params.userId,
    category: params.category,
    title: params.title,
  });

  return { id, deliveryMode };
}
