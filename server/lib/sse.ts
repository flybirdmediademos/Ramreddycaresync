import type { Response } from 'express';

export interface RealtimeEvent {
  type:
    | 'slot_updated'
    | 'appointment_created'
    | 'appointment_updated'
    | 'queue_updated'
    | 'prescription_created'
    | 'notification_created';
  payload: Record<string, unknown>;
  timestamp: string;
}

const clients = new Set<Response>();

export function addSseClient(res: Response): void {
  clients.add(res);
  res.on('close', () => {
    clients.delete(res);
  });
}

export function broadcastEvent(
  type: RealtimeEvent['type'],
  payload: Record<string, unknown>
): void {
  const event: RealtimeEvent = {
    type,
    payload,
    timestamp: new Date().toISOString(),
  };
  const data = `event: ${type}\ndata: ${JSON.stringify(event)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch {
      clients.delete(client);
    }
  }
}
