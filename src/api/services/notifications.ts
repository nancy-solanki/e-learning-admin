import { api } from '../axios';
import { ENDPOINTS } from '../endpoints';

export type NotificationItem = {
  id: string;
  notification_id: string;
  title: string;
  message: string;
  actor_id: string | null;
  is_global?: boolean;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
};

export async function fetchNotifications(signal?: AbortSignal) {
  const { data } = await api.get<NotificationItem[]>(
    ENDPOINTS.USER.NOTIFICATIONS,
    { signal },
  );
  return Array.isArray(data) ? data : [];
}

export async function markNotificationRead(id: string) {
  await api.post(ENDPOINTS.USER.NOTIFICATION_READ(id));
}
