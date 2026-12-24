# nit-x

Ein Mastodon- / GoToSocial-Client in React + TypeScript, der sich an die Optik von X anlehnt — *„des is halt nit X“*, wie die Hessen sagen.

## MVP-Features

- **OAuth2-Authentifizierung (PKCE / S256)** für **GoToSocial** und **Mastodon**:
  - Automatische App-Registrierung (`/api/v1/apps`), Redirect-Flow (`/oauth/authorize` → `/oauth/callback`) und `application/x-www-form-urlencoded` Token-Austausch (`/oauth/token` – kompatibel mit GoToSocials `fosite` und Mastodons `doorkeeper`).
  - Optionaler manueller OOB-Code-Flow (`urn:ietf:wg:oauth:2.0:oob`) für lokale Tests.
  - Integrierter **Demo-Modus** zum sofortigen Ausprobieren ohne Server.
- **Home-Timeline** mit Inline-Composer, Boost-Anzeige, Content-Warning-Toggle, Medien-Grid und Paginierung.
- **Notifications-Timeline** mit Tabs (*Alle* & *Erwähnungen*) für Likes, Boosts, Follows und Mentions.
- **Native Push-Benachrichtigungen** für installierte PWAs über Web Push, inklusive Direktöffnung der Mitteilungen.
- **Suche & Follow/Unfollow**: Live-Suche nach lokalen und Remote-Accounts (`@user@server`, `resolve=true`) sowie Beiträgen mit direktem Folgen/Entfolgen.
- **Interaktionen**: Posts und Replies verfassen (inkl. Sichtbarkeit & CW), Beiträge liken (Favourite), boosten (Reblog), löschen sowie Thread- und Profilansicht.
- **X-inspiriertes Design**: 3-Spalten-Desktop-Layout, responsive Tablet/Mobile-Navigation, Farbschemata (*Schwarz*, *Dim*, *Hell*).

## Lokal starten

```bash
npm install
npm run dev
```

Für einen Produktions-Build:

```bash
npm run build
npm run preview
```

## Push-Benachrichtigungen

Push-Benachrichtigungen werden in der Mitteilungsansicht aktiviert und benötigen HTTPS, einen Browser mit Web-Push-Unterstützung sowie einen Server mit VAPID-Schlüssel und `/api/v1/push/subscription`. Der OAuth-Login fragt den zusätzlichen Scope `push` nur an, wenn der Server einen VAPID-Schlüssel publiziert.

Nach einem Update auf eine Version mit Push-Unterstützung ist eine einmalige erneute Anmeldung nötig, damit bestehende Zugriffstoken den neuen Scope erhalten. Der Demo-Modus unterstützt keine echten Push-Nachrichten.

## Hinweis für GoToSocial

Stelle sicher, dass deine GoToSocial-Instanz per HTTPS (oder lokal mit erlaubter Redirect-URI) erreichbar ist. Falls deine lokale Test-Instanz keinen Redirect auf `http://localhost:5173/oauth/callback` zulässt, aktiviere auf dem Login-Screen einfach die Option **„Manueller OAuth2-Code (OOB)“**.

## Deployment (Caddy & Nginx)

Da **nit-x** eine reine statische Single-Page-Application (SPA) ohne eigenes Backend ist, wird keine eigene `systemd`-Unit benötigt. Nach `npm run build` reicht es, den Inhalt des Ordners `dist/` über einen Webserver (z. B. Caddy oder Nginx) per **HTTPS** auszuliefern.

> **Wichtig:**
> - **HTTPS** ist Voraussetzung für die PWA-Installation und den Service Worker.
> - Ein **SPA-Fallback auf `/index.html`** ist erforderlich, damit der OAuth2-Redirect auf `/oauth/callback` korrekt verarbeitet wird.

### 1. Build erstellen und auf den Server kopieren

```bash
npm install
npm run build
sudo mkdir -p /var/www/nit-x
sudo cp -r dist/* /var/www/nit-x/
```

### 2a. Betrieb mit Caddy

```caddy
nit-x.deine-domain.de {
    root * /var/www/nit-x
    encode gzip zstd
    header /sw.js Cache-Control "no-cache"
    header /manifest.webmanifest Cache-Control "no-cache"
    try_files {path} /index.html
    file_server
}
```

Caddy kümmert sich automatisch um das TLS-Zertifikat (Let's Encrypt).

### 2b. Betrieb mit Nginx

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name nit-x.deine-domain.de;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name nit-x.deine-domain.de;

    # TLS-Zertifikate (z. B. via Certbot / Let's Encrypt)
    ssl_certificate     /etc/letsencrypt/live/nit-x.deine-domain.de/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/nit-x.deine-domain.de/privkey.pem;

    root /var/www/nit-x;
    index index.html;

    # SPA-Fallback (wichtig für /oauth/callback)
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Service Worker und Manifest nicht aggressiv cachen
    location = /sw.js {
        add_header Cache-Control "no-cache";
    }

    location = /manifest.webmanifest {
        add_header Cache-Control "no-cache";
    }
}
```

