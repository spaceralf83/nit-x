import { useCallback, useEffect, useState } from 'react';
import { MastodonApiError, type FediverseClient } from '../api/client';
import type { WebPushSubscriptionInput } from '../types/mastodon';

export type PushNotificationStatus =
  | 'loading'
  | 'disabled'
  | 'enabled'
  | 'unsupported'
  | 'reauthentication'
  | 'denied'
  | 'error';

interface UsePushNotificationsOptions {
  client: FediverseClient | null;
  vapidPublicKey?: string;
  scopes?: string;
}

interface ConnectionState {
  client: FediverseClient | null;
  status: PushNotificationStatus;
  error: string | null;
}

function encodeKey(key: ArrayBuffer): string {
  const bytes = new Uint8Array(key);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function decodeVapidKey(key: string): ArrayBuffer {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function serializeSubscription(subscription: PushSubscription): WebPushSubscriptionInput {
  const p256dh = subscription.getKey('p256dh');
  const auth = subscription.getKey('auth');
  if (!p256dh || !auth) {
    throw new Error('Der Browser hat keine gültigen Push-Schlüssel bereitgestellt.');
  }
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: encodeKey(p256dh),
      auth: encodeKey(auth),
    },
  };
}

function normalizeError(error: unknown): { status: PushNotificationStatus; message: string } {
  if (error instanceof MastodonApiError) {
    if (error.status === 401 || error.status === 403) {
      return {
        status: 'reauthentication',
        message: 'Der Zugriffstoken erlaubt keine Push-Nachrichten. Bitte melde dich erneut an.',
      };
    }
    if (error.status === 404 || error.status === 405 || error.status === 501) {
      return {
        status: 'unsupported',
        message: 'Dieser Server unterstützt keine Web-Push-Nachrichten.',
      };
    }
  }
  if (error instanceof Error && error.name === 'NotAllowedError') {
    return {
      status: 'denied',
      message: 'Benachrichtigungen sind im Browser blockiert. Bitte erlaube sie in den Website-Einstellungen.',
    };
  }
  return {
    status: 'error',
    message:
      error instanceof Error
        ? error.message
        : 'Push-Benachrichtigungen konnten nicht aktualisiert werden.',
  };
}

export function usePushNotifications({
  client,
  vapidPublicKey,
  scopes,
}: UsePushNotificationsOptions) {
  const browserSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  const hasPushScope = Boolean(scopes?.split(/\s+/).includes('push'));
  const requirementStatus: PushNotificationStatus | null = !browserSupported ||
    !client ||
    client.isDemo ||
    !vapidPublicKey
    ? 'unsupported'
    : !hasPushScope
      ? 'reauthentication'
      : Notification.permission === 'denied'
        ? 'denied'
        : null;
  const [connection, setConnection] = useState<ConnectionState>({
    client: null,
    status: 'loading',
    error: null,
  });

  useEffect(() => {
    const activeClient = client;
    if (!activeClient || requirementStatus) return;
    let cancelled = false;

    async function refreshSubscription(activeClient: FediverseClient) {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (cancelled) return;
        if (!registration) {
          setConnection({ client, status: 'disabled', error: null });
          return;
        }
        const browserSubscription = await registration.pushManager.getSubscription();
        if (cancelled) return;
        if (!browserSubscription) {
          setConnection({ client, status: 'disabled', error: null });
          return;
        }
        const serverSubscription = await activeClient.getPushSubscription();
        if (cancelled) return;
        setConnection({
          client,
          status:
            serverSubscription?.endpoint === browserSubscription.endpoint
              ? 'enabled'
              : 'disabled',
          error: null,
        });
      } catch (error) {
        if (cancelled) return;
        const normalized = normalizeError(error);
        setConnection({ client, status: normalized.status, error: normalized.message });
      }
    }

    void refreshSubscription(activeClient);
    return () => {
      cancelled = true;
    };
  }, [client, requirementStatus]);

  const enable = useCallback(async () => {
    if (!client || !browserSupported || !vapidPublicKey || !hasPushScope) return;
    setConnection({ client, status: 'loading', error: null });
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setConnection({
          client,
          status: permission === 'denied' ? 'denied' : 'disabled',
          error:
            permission === 'denied'
              ? 'Benachrichtigungen sind im Browser blockiert. Bitte erlaube sie in den Website-Einstellungen.'
              : null,
        });
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(vapidPublicKey),
        });
      }
      await client.subscribeToPush(serializeSubscription(subscription));
      setConnection({ client, status: 'enabled', error: null });
    } catch (error) {
      const normalized = normalizeError(error);
      setConnection({ client, status: normalized.status, error: normalized.message });
    }
  }, [client, browserSupported, vapidPublicKey, hasPushScope]);

  const disable = useCallback(async () => {
    if (!client) return;
    setConnection({ client, status: 'loading', error: null });
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      await client.unsubscribeFromPush();
      await subscription?.unsubscribe();
      setConnection({ client, status: 'disabled', error: null });
    } catch (error) {
      const normalized = normalizeError(error);
      setConnection({ client, status: normalized.status, error: normalized.message });
    }
  }, [client]);

  const status = requirementStatus ??
    (connection.client === client ? connection.status : 'loading');
  const error = !requirementStatus && connection.client === client ? connection.error : null;

  return {
    status,
    error,
    loading: status === 'loading',
    enable,
    disable,
  };
}
