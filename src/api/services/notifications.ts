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

export const notificationQueryKey = ['notifications'] as const;

type PaginatedNotifications = {
  results?: NotificationItem[];
  count?: number;
  next?: string | null;
  previous?: string | null;
};

export async function fetchNotifications(signal?: AbortSignal) {
  const { data } = await api.get<NotificationItem[] | PaginatedNotifications>(
    ENDPOINTS.USER.NOTIFICATIONS,
    { signal },
  );
  if (Array.isArray(data)) return data;
  return Array.isArray(data.results) ? data.results : [];
}

export async function markNotificationRead(id: string) {
  const { data } = await api.post<NotificationItem>(
    ENDPOINTS.USER.NOTIFICATION_READ(id),
  );
  return data;
}
