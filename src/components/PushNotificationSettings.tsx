import { Bell, BellRing } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import {
  usePushNotifications,
  type PushNotificationStatus,
} from '../hooks/usePushNotifications';

interface PushNotificationSettingsProps {
  client: FediverseClient;
  vapidPublicKey?: string;
  scopes?: string;
  onReauthenticate: () => void;
}

function getStatusText(status: PushNotificationStatus): string {
  switch (status) {
    case 'loading':
      return 'Push-Status wird geprüft…';
    case 'enabled':
      return 'Aktiv – auch bei geschlossener installierter PWA.';
    case 'disabled':
      return 'Neue Mitteilungen zusätzlich als Systembenachrichtigung erhalten.';
    case 'unsupported':
      return 'Dein Browser oder Server unterstützt keine Web-Push-Nachrichten.';
    case 'reauthentication':
      return 'Für Push-Nachrichten ist eine erneute Anmeldung mit Push-Zugriff nötig.';
    case 'denied':
      return 'Benachrichtigungen sind blockiert. Bitte erlaube sie in den Website-Einstellungen.';
    case 'error':
      return 'Der Push-Status konnte nicht geprüft werden.';
  }
}

export function PushNotificationSettings({
  client,
  vapidPublicKey,
  scopes,
  onReauthenticate,
}: PushNotificationSettingsProps) {
  const { status, error, loading, enable, disable } = usePushNotifications({
    client,
    vapidPublicKey,
    scopes,
  });

  const enabled = status === 'enabled';
  const needsReauthentication = status === 'reauthentication';
  const unavailable = status === 'unsupported' || status === 'denied';

  return (
    <section
      className={`push-settings settings-row ${enabled ? 'active' : ''}`}
      aria-label="Benachrichtigungen aktivieren"
    >
      <div className="push-settings-icon settings-row-icon" aria-hidden="true">
        {enabled ? <BellRing size={20} /> : <Bell size={20} />}
      </div>
      <div className="push-settings-copy settings-row-copy">
        <strong>Benachrichtigungen aktivieren</strong>
        <span className={error ? 'push-settings-error' : ''} role={error ? 'alert' : 'status'}>
          {client.isDemo
            ? 'Push-Benachrichtigungen sind im Demo-Modus nicht verfügbar.'
            : error || getStatusText(status)}
        </span>
      </div>
      {!unavailable && (
        <button
          type="button"
          className={enabled ? 'btn-outline' : 'btn-solid'}
          disabled={loading}
          onClick={() => {
            if (needsReauthentication) {
              onReauthenticate();
            } else if (enabled) {
              void disable();
            } else {
              void enable();
            }
          }}
        >
          {loading ? (
            <span className="spinner" />
          ) : needsReauthentication ? (
            'Erneut anmelden'
          ) : enabled ? (
            'Deaktivieren'
          ) : (
            'Aktivieren'
          )}
        </button>
      )}
    </section>
  );
}
