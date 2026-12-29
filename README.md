# Flip 7 Score

Ein schlanker, mobil-optimierter Punktehelfer für das Kartenspiel **Flip 7** (bis zu **18 Spieler**).  
Komplett in reinem HTML, CSS und JavaScript — ohne Build-Prozess, ohne Backend, ohne Cookies.

## Funktionen

- **Bis zu 18 Spieler:** Schnell anlegen, umbenennen, sortieren oder auch während der Partie ergänzen.
- **Direkteingabe & optionaler Karten-Rechner:**
  - Schnelle Zahleneingabe (`Enter` springt direkt zum nächsten Spieler) + **`Verzockt (0)`-Button**.
  - **Karten-Rechner** pro Spieler nach offizieller Flip-7-Wertung: Zahlenkarten `0–12`, `×2` (verdoppelt nur die Zahlenkarten), Bonuskarten `+2` bis `+10` und automatischer **Flip 7 Bonus (`+15`)** bei 7 verschiedenen Zahlenkarten.
- **Geber-Anzeige:** Markiert den aktuellen Kartengeber und wandert nach jeder Runde automatisch weiter.
- **Zielpunktzahl & Spielende:** Standardmäßig `200` Punkte (frei anpassbar). Erkennt automatisch Gewinner sowie Gleichstände an der Spitze (Hinweis auf Zusatzrunde).
- **Korrekturen jederzeit möglich:** Im Tab **Verlauf** lässt sich jede einzelne Runde pro Spieler antippen und direkt oder per Karten-Rechner ändern. Zudem lässt sich die letzte Runde komplett rückgängig machen.
- **100 % lokal (`localStorage`):** Der Spielstand bleibt lokal im Browser erhalten (z. B. bei App-Wechsel auf Android/iPhone), wird niemals an einen Server gesendet und lässt sich jederzeit zurücksetzen.
- **Installierbare Web-App (PWA), Offline-fähig & Display wach halten:** Kann auf Android (Chrome/Edge → *App installieren*) und iPhone/iPad (Safari → *Teilen → Zum Home-Bildschirm*) als App installiert werden, funktioniert dank Service Worker komplett offline und bietet in den Optionen einen Schalter, um das Display am Spieltisch wach zu halten.

## Deployment (z. B. `https://flip7.schepp-it.de`)

Es ist kein Build-Schritt notwendig. Alle statischen Dateien im Repository-Wurzelverzeichnis können direkt auf einen beliebigen Webserver (Nginx, Apache, Caddy, GitHub Pages, Cloudflare Pages etc., mit HTTPS für PWA-Funktionen) kopiert werden:

- `index.html`
- `styles.css`
- `app.js`
- `sw.js`
- `icon.svg`
- `manifest.webmanifest`
- `icons/` (`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`)

Zum lokalen Testen genügt z. B.:

```bash
python3 -m http.server 8080
```
