import type { Account, AuthSession, OAuthAppRegistration } from '../types/mastodon';

const SESSION_STORAGE_KEY = 'nitx_auth_session_v1';
const PENDING_OAUTH_KEY = 'nitx_pending_oauth_v1';
const APP_CACHE_KEY = 'nitx_oauth_apps_v1';
const OAUTH_SCOPES = 'read write follow';
const PUSH_OAUTH_SCOPE = 'push';

function getAppCacheKey(instanceUrl: string, redirectUri: string, scopes: string): string {
  return `${instanceUrl}|${redirectUri}|${scopes}`;
}

function loadCachedApp(
  instanceUrl: string,
  redirectUri: string,
  scopes: string,
): OAuthAppRegistration | null {
  try {
    const raw = localStorage.getItem(APP_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, OAuthAppRegistration>;
    return map[getAppCacheKey(instanceUrl, redirectUri, scopes)] || null;
  } catch {
    return null;
  }
}

function saveCachedApp(
  instanceUrl: string,
  redirectUri: string,
  scopes: string,
  app: OAuthAppRegistration,
): void {
  try {
    const raw = localStorage.getItem(APP_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, OAuthAppRegistration>) : {};
    map[getAppCacheKey(instanceUrl, redirectUri, scopes)] = app;
    localStorage.setItem(APP_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

function clearCachedApp(instanceUrl: string, redirectUri: string, scopes: string): void {
  try {
    const raw = localStorage.getItem(APP_CACHE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, OAuthAppRegistration>;
    delete map[getAppCacheKey(instanceUrl, redirectUri, scopes)];
    localStorage.setItem(APP_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

export interface PendingOAuthState {
  instanceUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  state: string;
  codeVerifier: string;
  isOob?: boolean;
  scopes?: string;
  vapidPublicKey?: string;
}

export function normalizeInstanceUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Bitte gib eine Server-Domain ein (z. B. gts.example.org oder mastodon.social).');
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error('Ungültige Server-URL. Beispiel: https://gts.example.org');
  }
  if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
    throw new Error('Bitte gib eine gültige Domain oder localhost ein.');
  }
  return `${parsed.protocol}//${parsed.host}`;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function generatePkceChallenge(verifier: string): Promise<string | null> {
  if (!crypto?.subtle) {
    return null;
  }
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function getDefaultRedirectUri(): string {
  return `${window.location.origin}/oauth/callback`;
}

export async function registerOAuthApp(
  instanceUrl: string,
  redirectUri: string,
  scopes = OAUTH_SCOPES,
): Promise<OAuthAppRegistration> {
  const cached = loadCachedApp(instanceUrl, redirectUri, scopes);
  if (cached?.client_id && cached?.client_secret) {
    return cached;
  }

  const response = await fetch(`${instanceUrl}/api/v1/apps`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      client_name: 'nit-x',
      redirect_uris: redirectUri,
      scopes,
      website: window.location.origin,
    }),
  });

  if (!response.ok) {
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      const hint = retryAfter ? ` (Retry-After: ${retryAfter}s)` : '';
      throw new Error(
        `Server-Rate-Limit erreicht (429)${hint}. Bitte warte 1–5 Minuten, bis GoToSocial das Limit-Fenster zurücksetzt, und versuche es dann erneut.`,
      );
    }
    const text = await response.text().catch(() => '');
    throw new Error(
      `App-Registrierung fehlgeschlagen (${response.status}). Prüfe Domain & CORS-Konfiguration des Servers. ${text}`.trim(),
    );
  }

  const data = (await response.json()) as OAuthAppRegistration;
  if (!data.client_id || !data.client_secret) {
    throw new Error('Server hat keine gültige client_id / client_secret zurückgegeben.');
  }
  saveCachedApp(instanceUrl, redirectUri, scopes, data);
  return data;
}

async function getVapidPublicKey(instanceUrl: string): Promise<string | undefined> {
  for (const path of ['/api/v2/instance', '/api/v1/instance']) {
    try {
      const response = await fetch(`${instanceUrl}${path}`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) continue;
      const data = (await response.json()) as {
        configuration?: { vapid?: { public_key?: string } };
      };
      const publicKey = data.configuration?.vapid?.public_key;
      if (publicKey) return publicKey;
    } catch {
      continue;
    }
  }
  return undefined;
}

export async function beginOAuthFlow(
  rawInstanceUrl: string,
  options?: { useOob?: boolean },
): Promise<{ authorizeUrl: string; pending: PendingOAuthState }> {
  const instanceUrl = normalizeInstanceUrl(rawInstanceUrl);
  const isOob = Boolean(options?.useOob);
  const redirectUri = isOob ? 'urn:ietf:wg:oauth:2.0:oob' : getDefaultRedirectUri();

  let vapidPublicKey = await getVapidPublicKey(instanceUrl);
  let scopes = vapidPublicKey
    ? `${OAUTH_SCOPES} ${PUSH_OAUTH_SCOPE}`
    : OAUTH_SCOPES;
  let app = await registerOAuthApp(instanceUrl, redirectUri, scopes);
  const appVapidKey = app.vapid_key;
  if (!vapidPublicKey && appVapidKey) {
    const pushScopes = `${OAUTH_SCOPES} ${PUSH_OAUTH_SCOPE}`;
    const pushApp = await registerOAuthApp(instanceUrl, redirectUri, pushScopes).catch(
      () => null,
    );
    if (pushApp) {
      app = pushApp;
      scopes = pushScopes;
      vapidPublicKey = appVapidKey;
    }
  }
  const state = generateRandomString(24);
  const codeVerifier = generateRandomString(48);
  const codeChallenge = await generatePkceChallenge(codeVerifier);

  const pending: PendingOAuthState = {
    instanceUrl,
    clientId: app.client_id,
    clientSecret: app.client_secret,
    redirectUri,
    state,
    codeVerifier: codeChallenge ? codeVerifier : '',
    isOob,
    scopes,
    vapidPublicKey,
  };

  localStorage.setItem(PENDING_OAUTH_KEY, JSON.stringify(pending));

  const params = new URLSearchParams({
    client_id: app.client_id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes,
    state,
  });

  if (codeChallenge) {
    params.set('code_challenge', codeChallenge);
    params.set('code_challenge_method', 'S256');
  }

  const authorizeUrl = `${instanceUrl}/oauth/authorize?${params.toString()}`;
  return { authorizeUrl, pending };
}

export function getPendingOAuthState(): PendingOAuthState | null {
  try {
    const raw = localStorage.getItem(PENDING_OAUTH_KEY);
    return raw ? (JSON.parse(raw) as PendingOAuthState) : null;
  } catch {
    return null;
  }
}

export function clearPendingOAuthState(): void {
  localStorage.removeItem(PENDING_OAUTH_KEY);
}

export async function exchangeCodeForSession(
  code: string,
  returnedState?: string | null,
): Promise<AuthSession> {
  const pending = getPendingOAuthState();
  if (!pending) {
    throw new Error('Keine laufende OAuth2-Anmeldung gefunden. Bitte starte den Login erneut.');
  }

  if (!pending.isOob && returnedState && returnedState !== pending.state) {
    clearPendingOAuthState();
    throw new Error('OAuth2 State stimmt nicht überein (CSRF-Schutz). Bitte erneut anmelden.');
  }

  // GoToSocial (fosite) and Mastodon (doorkeeper) both accept application/x-www-form-urlencoded
  const scopes = pending.scopes || OAUTH_SCOPES;
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code.trim(),
    client_id: pending.clientId,
    client_secret: pending.clientSecret,
    redirect_uri: pending.redirectUri,
    scope: scopes,
  });

  if (pending.codeVerifier) {
    form.set('code_verifier', pending.codeVerifier);
  }

  const tokenRes = await fetch(`${pending.instanceUrl}/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    if (tokenRes.status === 401 || errText.includes('invalid_client')) {
      clearCachedApp(pending.instanceUrl, pending.redirectUri, scopes);
    }
    if (tokenRes.status === 429) {
      throw new Error(
        'Server-Rate-Limit erreicht (429). Bitte warte 1–5 Minuten und melde dich dann erneut an.',
      );
    }
    throw new Error(`Token-Austausch fehlgeschlagen (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string; scope?: string };
  if (!tokenData.access_token) {
    throw new Error('Server hat kein access_token zurückgegeben.');
  }

  const accountRes = await fetch(`${pending.instanceUrl}/api/v1/accounts/verify_credentials`, {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/json',
    },
  });

  if (!accountRes.ok) {
    throw new Error(`Account-Verifizierung fehlgeschlagen (${accountRes.status}).`);
  }

  const account = (await accountRes.json()) as Account;

  const session: AuthSession = {
    instanceUrl: pending.instanceUrl,
    accessToken: tokenData.access_token,
    clientId: pending.clientId,
    clientSecret: pending.clientSecret,
    account,
    isDemo: false,
    scopes: tokenData.scope || scopes,
    vapidPublicKey: pending.vapidPublicKey,
  };

  saveSession(session);
  clearPendingOAuthState();
  return session;
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

export async function revokeSession(session: AuthSession): Promise<void> {
  clearSession();
  if (session.isDemo) return;
  try {
    const form = new URLSearchParams({
      client_id: session.clientId,
      client_secret: session.clientSecret,
      token: session.accessToken,
    });
    await fetch(`${session.instanceUrl}/oauth/revoke`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
  } catch {
    // Best-effort revoke
  }
}
