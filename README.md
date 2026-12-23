# nit-x

Ein Mastodon- / GoToSocial-Client in React + TypeScript, der sich an die Optik von X anlehnt — *„des is halt nit X“*, wie die Hessen sagen.

## MVP-Features

- **OAuth2-Authentifizierung (PKCE / S256)** für **GoToSocial** und **Mastodon**:
  - Automatische App-Registrierung (`/api/v1/apps`), Redirect-Flow (`/oauth/authorize` → `/oauth/callback`) und `application/x-www-form-urlencoded` Token-Austausch (`/oauth/token` – kompatibel mit GoToSocials `fosite` und Mastodons `doorkeeper`).
  - Optionaler manueller OOB-Code-Flow (`urn:ietf:wg:oauth:2.0:oob`) für lokale Tests.
  - Integrierter **Demo-Modus** zum sofortigen Ausprobieren ohne Server.
- **Home-Timeline** mit Inline-Composer, Boost-Anzeige, Content-Warning-Toggle, Medien-Grid und Paginierung.
- **Notifications-Timeline** mit Tabs (*Alle* & *Erwähnungen*) für Likes, Boosts, Follows und Mentions.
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

## Hinweis für GoToSocial

Stelle sicher, dass deine GoToSocial-Instanz per HTTPS (oder lokal mit erlaubter Redirect-URI) erreichbar ist. Falls deine lokale Test-Instanz keinen Redirect auf `http://localhost:5173/oauth/callback` zulässt, aktiviere auf dem Login-Screen einfach die Option **„Manueller OAuth2-Code (OOB)“**.
