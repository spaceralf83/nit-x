import type { AuthSession, Notification } from '../types/mastodon';

const NOTIFICATION_READ_STORAGE_KEY = 'nitx_notification_read_v1';

export function getNotificationReadKey(session: AuthSession | null): string | null {
  if (!session) return null;
  return JSON.stringify([session.instanceUrl, session.account.id]);
}

export function loadLastReadNotificationId(key: string | null): string | null {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(NOTIFICATION_READ_STORAGE_KEY);
    if (!raw) return null;
    const markers = JSON.parse(raw) as Record<string, unknown>;
    const notificationId = markers[key];
    return typeof notificationId === 'string' ? notificationId : null;
  } catch {
    return null;
  }
}

export function saveLastReadNotificationId(key: string, notificationId: string): void {
  try {
    const raw = localStorage.getItem(NOTIFICATION_READ_STORAGE_KEY);
    const markers = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    markers[key] = notificationId;
    localStorage.setItem(NOTIFICATION_READ_STORAGE_KEY, JSON.stringify(markers));
  } catch {
    return;
  }
}

export function countUnreadNotifications(
  notifications: Notification[],
  lastReadNotificationId: string | null,
): number {
  if (!lastReadNotificationId) return notifications.length;
  const lastReadIndex = notifications.findIndex(
    (notification) => notification.id === lastReadNotificationId,
  );
  return lastReadIndex === -1 ? notifications.length : lastReadIndex;
}
