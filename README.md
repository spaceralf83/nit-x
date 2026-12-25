# nit-x

Ein Mastodon- / GoToSocial-Client in React + TypeScript, der sich an die Optik von X anlehnt — *„des is halt nit X“*, wie die Hessen sagen.

## MVP-Features

- **OAuth2-Authentifizierung (PKCE / S256)** für **GoToSocial** und **Mastodon**:
  - Automatische App-Registrierung (`/api/v1/apps`), Redirect-Flow (`/oauth/authorize` → `/oauth/callback`) und `application/x-www-form-urlencoded` Token-Austausch (`/oauth/token` – kompatibel mit GoToSocials `fosite` und Mastodons `doorkeeper`).
  - Optionaler manueller OOB-Code-Flow (`urn:ietf:wg:oauth:2.0:oob`) für lokale Tests.
  - Integrierter **Demo-Modus** zum sofortigen Ausprobieren ohne Server.
- **Home-Timeline** mit Inline-Composer, Boost-Anzeige, Content-Warning-Toggle, Medien-Grid und Paginierung.
- **Trending-Timeline** mit aggregierten Hashtag-Trends aus bis zu vier selbst verwalteten Mastodon-Instanzen und klickbarer Top-5-Karte in der Desktop-Spalte.
- **Zentrale Einstellungen** für Farbschema, Trending-Instanzen, PWA-Installation und Push-Benachrichtigungen.
- **Notifications-Timeline** mit Tabs (*Alle* & *Erwähnungen*) für Likes, Boosts, Follows und Mentions.
- **Native Push-Benachrichtigungen** für installierte PWAs über Web Push, inklusive Direktöffnung der Mitteilungen.
- **Suche & Follow/Unfollow**: Live-Suche nach lokalen und Remote-Accounts (`@user@server`, `resolve=true`) sowie Beiträgen mit direktem Folgen/Entfolgen.
- **Interaktionen**: Posts und Replies verfassen (inkl. Sichtbarkeit & CW), Beiträge liken (Favourite), boosten (Reblog), löschen sowie Thread- und Profilansicht.
- **Lokale Beitragsübersetzung** mit Bergamot WASM, bei Bedarf nachladbaren Sprachmodellen und Offline-Nutzung nach dem ersten Laden.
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

Tests ausführen:

```bash
npm test
```

## Lokale Beitragsübersetzung

Unter unterstützten fremdsprachigen Beiträgen erscheint **„Beitrag übersetzen“**. Als Zielsprache dient die Sprache des HTML-Dokuments, derzeit Deutsch. Die Ausgangssprache kommt aus dem Mastodon-Feld `language`; fehlt sie, wird sie nur bei eindeutigen Sprachhinweisen konservativ geschätzt. Bei unsicherer Erkennung oder fehlendem Sprachmodell bleibt der Button ausgeblendet.

- Die Übersetzung läuft mit **Bergamot Translator 0.4.9** vollständig lokal im Browser. Der Beitragstext wird nicht an einen Übersetzungsdienst gesendet.
- Die mitgelieferte offizielle Registry enthält **20 direkte Sprachpaare**. Weitere unterstützte Paare werden über Englisch als Zwischensprache übersetzt.
- Bei der ersten Nutzung werden die etwa 5 MB große WASM-Engine, die Registry und die benötigten Modelldateien geladen. Dafür ist Internet nötig; Modelle können je nach Sprachpaar weitere mehrere Megabyte umfassen.
- Engine und Registry liegen danach im Cache API, Modelle werden mit ihren SHA-256-Angaben geladen und ebenfalls gecacht. Bereits geladene Sprachpaare können anschließend offline übersetzt werden.
- HTML wird vor und nach der Übersetzung mit DOMPurify sanitisiert. Links, Formatierungen und Custom Emoji bleiben dabei erhalten, soweit das Modell sie unverändert durchreicht.
- Der Webserver sollte `.wasm` als `application/wasm` ausliefern. Bei einer selbst gesetzten Content Security Policy müssen eigene Worker, WebAssembly und die in `public/bergamot/registry.json` genannten Modell-Hosts freigegeben werden.

Engine, Registry und Lizenzhinweise liegen unter `public/bergamot/`. Das Löschen von Website-Daten im Browser entfernt auch die zwischengespeicherten Sprachdateien.

## Trending

Die Trending-Timeline ruft `/api/v1/trends` direkt bei den konfigurierten Mastodon-Instanzen auf. Drei große Instanzen sind voreingestellt; unter **Einstellungen → Trending** lassen sich insgesamt bis zu vier Instanzen hinzufügen oder entfernen. Die Auswahl wird lokal im Browser gespeichert.

Hashtags werden ohne Berücksichtigung der Groß-/Kleinschreibung zusammengeführt und nach der summierten Zahl der gemeldeten Beiträge aus den jeweiligen Trend-Zeiträumen sortiert. Eine einzelne Instanz kann ausfallen, ohne die Ergebnisse der anderen zu blockieren. Da sich Instanzen und ihre Nutzergruppen überschneiden, sind die Summen keine eindeutige Fediverse-weite Reichweite. Für die direkten Browser-Abfragen muss die jeweilige Instanz den öffentlichen Endpoint per CORS freigeben.

In der Desktop-Ansicht zeigt die Karte unter den Serverinformationen die fünf nutzungsstärksten Hashtags. Ein Klick auf einen Trend öffnet die Beitragssuche für dieses Hashtag.

## Push-Benachrichtigungen

Push-Benachrichtigungen werden unter **Einstellungen → App & Benachrichtigungen** aktiviert und benötigen HTTPS, einen Browser mit Web-Push-Unterstützung sowie einen Server mit VAPID-Schlüssel und `/api/v1/push/subscription`. Der OAuth-Login fragt den zusätzlichen Scope `push` nur an, wenn der Server einen VAPID-Schlüssel publiziert.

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

## Lizenzen und Drittkomponenten

nit-x steht unter der [MIT-Lizenz](LICENSE). Eingebundene Drittkomponenten bleiben unter ihren eigenen Lizenzen. Die für den Produktions-Build relevanten Hinweise stehen in [THIRD_PARTY_NOTICES.md](public/THIRD_PARTY_NOTICES.md); die vollständigen Lizenztexte liegen in [`public/licenses/`](public/licenses/).

Vite kopiert beide beim Build unverändert nach `dist/`. Bei einem Deployment entsprechend der obigen Anleitung bleiben die Hinweise deshalb unter `/THIRD_PARTY_NOTICES.md` und die Lizenztexte unter `/licenses/` abrufbar. Das HTML verweist zusätzlich über `rel="license"` auf die Notice.

Die Notice deckt aktuell folgende ausgelieferte Komponenten ab:

- React, React DOM und Scheduler (MIT),
- DOMPurify (für die Distribution wird die Alternative Apache-2.0 der dualen Lizenz Apache-2.0/MPL-2.0 gewählt) sowie die darin gebündelte Regenerator Runtime (MIT),
- Lucide React (ISC, einschließlich der darin genannten Feather-Icons unter MIT),
- das Vite-Modulepreload-Polyfill (MIT),
- vite-plugin-pwa und die verwendeten Workbox-Module (MIT),
- Bergamot Translator 0.4.9 (MPL 2.0) sowie die bei Bedarf geladenen Bergamot-Modelle (CC BY-SA 4.0),
- Inter (SIL OFL 1.1), derzeit extern über Google Fonts eingebunden.

Bei Aktualisierungen von Abhängigkeiten müssen die Versionen in der Notice und die beigelegten Lizenztexte anhand von `package-lock.json` und den installierten Paketen überprüft werden; bei Bergamot zusätzlich anhand von `public/bergamot/NOTICE.txt`. Reine Build-Abhängigkeiten sind gesondert in der Notice erwähnt; bei ihrer separaten Weitergabe gelten ihre eigenen Lizenz- und Attribution-Pflichten. Wird Inter später selbst gehostet, muss die SIL OFL 1.1 einschließlich Copyright-Hinweis mit der Schrift verteilt werden.

