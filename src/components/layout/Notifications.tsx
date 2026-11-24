import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_ROOT } from '../../api/config';
import {
  fetchNotifications,
  markNotificationRead,
  type NotificationItem,
} from '../../api/services/notifications';

const notificationKey = ['notifications'] as const;
type SocketMessage = { type?: string; data?: NotificationItem };

function socketUrl() {
  const base = new URL(API_ROOT || '/', window.location.origin);
  base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  base.pathname = '/ws/notifications/';
  base.search = '';
  base.hash = '';
  return base.toString();
}

export function Notifications({ userId }: { userId: string }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const {
    data: notifications = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: [...notificationKey, userId],
    queryFn: ({ signal }) => fetchNotifications(signal),
    enabled: Boolean(userId),
  });
  const markRead = useMutation({
    mutationFn: markNotificationRead,
    onMutate: async (id) => {
      const key = [...notificationKey, userId];
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<NotificationItem[]>(key);
      client.setQueryData<NotificationItem[]>(key, (current = []) =>
        current.map((item) =>
          item.id === id
            ? { ...item, is_read: true, read_at: new Date().toISOString() }
            : item,
        ),
      );
      return { previous, key };
    },
    onError: (_error, _id, context) => {
      if (context) client.setQueryData(context.key, context.previous);
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: [...notificationKey, userId] }),
  });

  useEffect(() => {
    if (!userId) return;
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let delay = 1000;
    let hadConnection = false;
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(socketUrl());
      socket.onopen = () => {
        hadConnection = true;
        delay = 1000;
        setReconnecting(false);
        if (hadConnection) void refetch();
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as SocketMessage;
          if (message.type !== 'notification' || !message.data?.id) return;
          const item = message.data;
          client.setQueryData<NotificationItem[]>(
            [...notificationKey, userId],
            (current = []) => [
              item,
              ...current.filter((existing) => existing.id !== item.id),
            ],
          );
        } catch {
          /* Ignore malformed events. */
        }
      };
      socket.onclose = () => {
        if (stopped) return;
        setReconnecting(true);
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      socket?.close();
    };
  }, [client, userId, refetch]);

  const unread = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications],
  );
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Open notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-50"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
          />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-800">
              Notifications
            </h2>
            {reconnecting && (
              <span role="status" className="text-xs text-amber-600">
                Reconnecting…
              </span>
            )}
          </div>
          <div className="max-h-[min(70vh,28rem)] overflow-y-auto">
            {isLoading ? (
              <p role="status" className="p-5 text-sm text-slate-500">
                Loading notifications…
              </p>
            ) : isError ? (
              <div className="p-5 text-sm text-rose-600">
                <p role="alert">Couldn’t load notifications.</p>
                <button
                  className="mt-2 font-medium underline"
                  onClick={() => void refetch()}
                >
                  Try again
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                You’re all caught up.
              </p>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.is_read) markRead.mutate(item.id);
                  }}
                  className={`block w-full border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-slate-50 ${!item.is_read ? 'bg-violet-50/60' : ''}`}
                >
                  <span className="flex items-start gap-2">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.is_read ? 'bg-transparent' : 'bg-violet-500'}`}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-800">
                        {item.title}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">
                        {item.message}
                      </span>
                      <time className="mt-1 block text-[11px] text-slate-400">
                        {new Date(item.created_at).toLocaleString()}
                      </time>
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
