import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_ROOT } from '../../api/config';
import {
  fetchNotifications,
  markNotificationRead,
  notificationQueryKey,
  type NotificationItem,
} from '../../api/services/notifications';

type SocketNotification = Omit<NotificationItem, 'is_global' | 'read_at'> & {
  is_global?: boolean;
  read_at?: string | null;
};
type SocketMessage = { type?: string; data?: SocketNotification };

function socketUrl() {
  // Connect directly to the backend. In development API_ROOT points to port
  // 8000; deployments use their configured API origin.
  const backendOrigin =
    API_ROOT ||
    (import.meta.env.DEV ? 'http://localhost:8000' : window.location.origin);
  const url = new URL('/ws/notifications/', backendOrigin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

export function Notifications() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [socketError, setSocketError] = useState(false);
  const [incoming, setIncoming] = useState<NotificationItem[]>([]);
  const {
    data: notifications = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: notificationQueryKey,
    queryFn: async ({ signal }) => {
      const fetched = await fetchNotifications(signal);
      // Keep events that arrive while this request is in flight; REST remains
      // authoritative for existing records and supplies fields omitted by WS.
      const current =
        client.getQueryData<NotificationItem[]>(notificationQueryKey) ?? [];
      const fetchedIds = new Set(fetched.map((item) => item.id));
      return [
        ...fetched,
        ...current.filter((item) => !fetchedIds.has(item.id)),
      ];
    },
    // Always load when this user's layout mounts, regardless of socket state.
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const markRead = useMutation({
    mutationFn: markNotificationRead,
    onMutate: async () => {
      const key = notificationQueryKey;
      await client.cancelQueries({ queryKey: key });
      return { key };
    },
    onSuccess: (updated, _id, context) => {
      if (!context) return;
      client.setQueryData<NotificationItem[]>(context.key, (current = []) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
    },
  });

  useEffect(() => {
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let delay = 1000;
    const connect = () => {
      if (stopped) return;
      try {
        const url = socketUrl();
        socket = new WebSocket(url);
      } catch {
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
        return;
      }
      socket.onopen = () => {
        delay = 1000;
        setSocketError(false);
      };
      socket.onmessage = (event) => {
        void (async () => {
          try {
            const raw =
              event.data instanceof Blob
                ? await event.data.text()
                : event.data instanceof ArrayBuffer
                  ? new TextDecoder().decode(event.data)
                  : String(event.data);
            const message = JSON.parse(raw) as SocketMessage;
            if (message.type === 'connected') return;
            if (message.type !== 'notification' || !message.data?.id) return;
            const incoming = message.data;
            setIncoming((current) =>
              [
                incoming,
                ...current.filter((item) => item.id !== incoming.id),
              ].slice(0, 3),
            );
            window.setTimeout(() => {
              setIncoming((current) =>
                current.filter((item) => item.id !== incoming.id),
              );
            }, 8000);
            client.setQueryData<NotificationItem[]>(
              notificationQueryKey,
              (current = []) => {
                const existing = current.find(
                  (item) => item.id === incoming.id,
                );
                const item: NotificationItem = {
                  ...existing,
                  ...incoming,
                  is_global: incoming.is_global ?? existing?.is_global,
                  read_at: incoming.read_at ?? existing?.read_at ?? null,
                };
                return [item, ...current.filter((row) => row.id !== item.id)];
              },
            );
          } catch {
            /* Ignore malformed events. */
          }
        })();
      };
      socket.onclose = () => {
        if (stopped) return;
        setSocketError(true);
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
      socket.onerror = () => {
        socket?.close();
      };
    };
    connect();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      socket?.close();
    };
  }, [client, refetch]);

  useEffect(() => {
    if (open) void refetch();
  }, [open, refetch]);

  const unread = useMemo(
    () => notifications.filter((item) => item.is_read === false).length,
    [notifications],
  );
  return (
    <div className="relative">
      {incoming.length > 0 && (
        <div
          className="fixed right-4 top-20 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
          aria-live="polite"
          aria-label="New notifications"
        >
          {incoming.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-violet-200 bg-white p-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                  <time className="mt-1 block text-[11px] text-slate-400">
                    {new Date(item.created_at).toLocaleString()}
                  </time>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() =>
                    setIncoming((current) =>
                      current.filter((entry) => entry.id !== item.id),
                    )
                  }
                  className="text-slate-400 hover:text-slate-700"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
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
          </div>
          <div className="max-h-[min(70vh,28rem)] overflow-y-auto">
            {socketError && (
              <p
                role="status"
                className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-700"
              >
                Live updates are temporarily unavailable. The list can still be
                refreshed.
              </p>
            )}
            {isLoading ? (
              <p role="status" className="p-5 text-sm text-slate-500">
                Loading notifications…
              </p>
            ) : isError ? (
              <div className="p-5 text-sm text-rose-600">
                <p role="alert">Couldn’t load notifications from the server.</p>
                <button
                  className="mt-2 font-medium underline"
                  onClick={() => void refetch()}
                >
                  Try again
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                No notifications found for this account.
              </p>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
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
