import { useState, type FormEvent } from 'react';
import {
  Download,
  Palette,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { FediverseClient } from '../api/client';
import {
  addTrendInstance,
  getTrendInstanceHost,
  MAX_TREND_INSTANCES,
} from '../utils/trendInstances';
import { PushNotificationSettings } from './PushNotificationSettings';

export type ThemeMode = 'dark' | 'dim' | 'light';

interface SettingsViewProps {
  client: FediverseClient;
  vapidPublicKey?: string;
  scopes?: string;
  onReauthenticate: () => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  trendInstances: string[];
  onTrendInstancesChange: (instances: string[]) => void;
  canInstall: boolean;
  isInstalled: boolean;
  onPromptInstall: () => Promise<boolean>;
  onShowToast: (message: string) => void;
}

export function SettingsView({
  client,
  vapidPublicKey,
  scopes,
  onReauthenticate,
  theme,
  onThemeChange,
  trendInstances,
  onTrendInstancesChange,
  canInstall,
  isInstalled,
  onPromptInstall,
  onShowToast,
}: SettingsViewProps) {
  const [instanceInput, setInstanceInput] = useState('');
  const [instanceError, setInstanceError] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const limitReached = trendInstances.length >= MAX_TREND_INSTANCES;

  function handleAddInstance(event: FormEvent) {
    event.preventDefault();
    try {
      const next = addTrendInstance(trendInstances, instanceInput);
      onTrendInstancesChange(next);
      setInstanceInput('');
      setInstanceError(null);
    } catch (error) {
      setInstanceError(
        error instanceof Error ? error.message : 'Instanz konnte nicht hinzugefügt werden.',
      );
    }
  }

  async function handleInstall() {
    setInstalling(true);
    try {
      const installed = await onPromptInstall();
      if (installed) onShowToast('nit-x wurde installiert');
    } catch (error) {
      onShowToast(
        error instanceof Error ? error.message : 'Die Installation konnte nicht gestartet werden.',
      );
    } finally {
      setInstalling(false);
    }
  }

  return (
    <section aria-label="Einstellungen">
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <h1 className="header-title">Einstellungen</h1>
          </div>
        </div>
      </header>

      <div className="settings-content">
        <section className="settings-section" aria-labelledby="settings-appearance">
          <h2 id="settings-appearance" className="settings-section-title">
            Darstellung
          </h2>
          <div className="settings-row">
            <span className="settings-row-icon" aria-hidden="true">
              <Palette size={20} />
            </span>
            <div className="settings-row-copy">
              <strong>Farbschema</strong>
              <span>Wähle das Erscheinungsbild von nit-x.</span>
            </div>
            <div className="theme-switcher" role="group" aria-label="Farbschema">
              {(['dark', 'dim', 'light'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`theme-chip ${theme === mode ? 'active' : ''}`}
                  aria-pressed={theme === mode}
                  onClick={() => onThemeChange(mode)}
                >
                  {mode === 'dark' ? 'Schwarz' : mode === 'dim' ? 'Dim' : 'Hell'}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="settings-trending">
          <h2 id="settings-trending" className="settings-section-title">
            Trending
          </h2>
          <div className="settings-section-intro">
            <span className="settings-row-icon" aria-hidden="true">
              <TrendingUp size={20} />
            </span>
            <div className="settings-row-copy">
              <strong>Trending-Instanzen</strong>
              <span>
                Verwalte bis zu vier öffentliche Mastodon-Instanzen für die gemeinsame
                Trending-Timeline.
              </span>
            </div>
          </div>

          <div className="settings-instance-list">
            {trendInstances.length === 0 ? (
              <p className="settings-muted">Noch keine Instanzen hinzugefügt.</p>
            ) : (
              trendInstances.map((instance) => (
                <div className="settings-instance-row" key={instance}>
                  <span>{getTrendInstanceHost(instance)}</span>
                  <button
                    type="button"
                    className="icon-btn settings-remove-instance"
                    onClick={() =>
                      onTrendInstancesChange(
                        trendInstances.filter((item) => item !== instance),
                      )
                    }
                    aria-label={`${getTrendInstanceHost(instance)} entfernen`}
                    title="Instanz entfernen"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))
            )}
          </div>

          <form className="settings-instance-form" onSubmit={handleAddInstance}>
            <input
              type="text"
              value={instanceInput}
              onChange={(event) => {
                setInstanceInput(event.target.value);
                setInstanceError(null);
              }}
              placeholder="z. B. mastodon.social"
              aria-label="Weitere Mastodon-Instanz"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={limitReached}
            />
            <button
              type="submit"
              className="btn-solid"
              disabled={limitReached || !instanceInput.trim()}
            >
              <Plus size={16} />
              Hinzufügen
            </button>
          </form>
          <div className="settings-instance-help">
            {trendInstances.length}/{MAX_TREND_INSTANCES} Instanzen
            {limitReached ? ' · Limit erreicht' : ''}
          </div>
          {instanceError && (
            <div className="alert-box alert-error settings-instance-error" role="alert">
              {instanceError}
            </div>
          )}
        </section>

        <section className="settings-section" aria-labelledby="settings-app">
          <h2 id="settings-app" className="settings-section-title">
            App & Benachrichtigungen
          </h2>
          <div className="settings-row">
            <span className="settings-row-icon" aria-hidden="true">
              <Download size={20} />
            </span>
            <div className="settings-row-copy">
              <strong>App installieren</strong>
              <span>
                {isInstalled
                  ? 'nit-x ist als App installiert.'
                  : canInstall
                    ? 'Installiere nit-x für den direkten Zugriff und Offline-Funktionen.'
                    : 'Nutze im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“.'}
              </span>
            </div>
            {isInstalled ? (
              <span className="settings-status">Installiert</span>
            ) : canInstall ? (
              <button
                type="button"
                className="btn-solid"
                disabled={installing}
                onClick={() => void handleInstall()}
              >
                {installing ? <span className="spinner" /> : 'Installieren'}
              </button>
            ) : null}
          </div>

          <PushNotificationSettings
            client={client}
            vapidPublicKey={vapidPublicKey}
            scopes={scopes}
            onReauthenticate={onReauthenticate}
          />
        </section>
      </div>
    </section>
  );
}
