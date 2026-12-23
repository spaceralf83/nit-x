import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, Play, Server } from 'lucide-react';
import { beginOAuthFlow, exchangeCodeForSession } from '../api/oauth';
import type { AuthSession } from '../types/mastodon';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  onAuthenticated: (session: AuthSession) => void;
  onStartDemo: () => void;
  initialError?: string | null;
  isExchangingCallback?: boolean;
}

const EXAMPLE_INSTANCES = ['mastodon.social', 'chaos.social', 'hessen.social'];

export function LoginView({
  onAuthenticated,
  onStartDemo,
  initialError,
  isExchangingCallback = false,
}: LoginViewProps) {
  const [instanceInput, setInstanceInput] = useState('');
  const [useOob, setUseOob] = useState(false);
  const [oobCode, setOobCode] = useState('');
  const [awaitingOobCode, setAwaitingOobCode] = useState(false);
  const [oobAuthorizeUrl, setOobAuthorizeUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);

  async function handleStartOAuth(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { authorizeUrl } = await beginOAuthFlow(instanceInput, { useOob });
      if (useOob) {
        setOobAuthorizeUrl(authorizeUrl);
        setAwaitingOobCode(true);
        window.open(authorizeUrl, '_blank', 'noopener,noreferrer');
      } else {
        window.location.assign(authorizeUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung konnte nicht gestartet werden.');
    } finally {
      setLoading(false);
    }
  }

  async function handleOobSubmit(e: FormEvent) {
    e.preventDefault();
    if (!oobCode.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const session = await exchangeCodeForSession(oobCode.trim());
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code konnte nicht eingelöst werden.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-hero" aria-label="nit-x Branding">
        <BrandLogo size={160} className="login-hero-logo" />
        <p className="login-hero-tagline">
          „Des is halt nit X“ — Dein schnelles, chronologisches Frontend für{' '}
          <strong>GoToSocial</strong> &amp; <strong>Mastodon</strong>.
        </p>
      </section>

      <section className="login-panel">
        <h1 className="login-title">Mit deinem Server verbinden</h1>
        <p className="login-subtitle">
          Melde dich sicher per OAuth2 (PKCE) an deiner Mastodon- oder GoToSocial-Instanz an.
        </p>

        {isExchangingCallback ? (
          <div className="alert-box alert-info" role="status">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="spinner" />
              <span>OAuth2-Token wird ausgetauscht und Account verifiziert…</span>
            </div>
          </div>
        ) : (
          <>
            {(error || initialError) && (
              <div className="alert-box alert-error" role="alert" style={{ marginBottom: 16 }}>
                {error || initialError}
              </div>
            )}

            {!awaitingOobCode ? (
              <form className="login-form" onSubmit={handleStartOAuth}>
                <div>
                  <label className="field-label" htmlFor="instance-url-input">
                    Server-Domain (GoToSocial / Mastodon)
                  </label>
                  <input
                    id="instance-url-input"
                    type="text"
                    className="text-input"
                    placeholder="z. B. gts.example.org oder mastodon.social"
                    value={instanceInput}
                    onChange={(e) => setInstanceInput(e.target.value)}
                    autoFocus
                    required
                  />
                </div>

                <div className="instance-chips" aria-label="Beispiel-Instanzen">
                  {EXAMPLE_INSTANCES.map((domain) => (
                    <button
                      key={domain}
                      type="button"
                      className="instance-chip"
                      onClick={() => setInstanceInput(domain)}
                    >
                      {domain}
                    </button>
                  ))}
                </div>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={useOob}
                    onChange={(e) => setUseOob(e.target.checked)}
                  />
                  <span>Manueller OAuth2-Code (OOB) statt Redirect-Callback</span>
                </label>

                <button
                  id="oauth-login-submit"
                  type="submit"
                  className="login-submit-btn"
                  disabled={loading || !instanceInput.trim()}
                >
                  {loading ? (
                    <span className="spinner" />
                  ) : (
                    <>
                      <Server size={18} />
                      <span>Mit OAuth2 anmelden</span>
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form className="login-form" onSubmit={handleOobSubmit}>
                <div className="alert-box alert-info">
                  Bestätige den Zugriff im geöffneten Tab und füge den angezeigten
                  Autorisierungscode hier ein.{' '}
                  {oobAuthorizeUrl && (
                    <a href={oobAuthorizeUrl} target="_blank" rel="noopener noreferrer">
                      Link erneut öffnen
                    </a>
                  )}
                </div>

                <div>
                  <label className="field-label" htmlFor="oob-code-input">
                    OAuth2 Autorisierungscode
                  </label>
                  <input
                    id="oob-code-input"
                    type="text"
                    className="text-input"
                    placeholder="Code hier einfügen…"
                    value={oobCode}
                    onChange={(e) => setOobCode(e.target.value)}
                    autoFocus
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="login-submit-btn"
                  disabled={loading || !oobCode.trim()}
                >
                  {loading ? (
                    <span className="spinner" />
                  ) : (
                    <>
                      <KeyRound size={18} />
                      <span>Code bestätigen &amp; anmelden</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="login-demo-btn"
                  onClick={() => {
                    setAwaitingOobCode(false);
                    setOobCode('');
                    setError(null);
                  }}
                >
                  Zurück zur Server-Auswahl
                </button>
              </form>
            )}

            <div className="login-divider">oder</div>

            <button
              id="demo-mode-btn"
              type="button"
              className="login-demo-btn"
              onClick={onStartDemo}
            >
              <Play size={16} />
              <span>Demo-Modus ohne Server testen</span>
            </button>
          </>
        )}
      </section>
    </main>
  );
}
