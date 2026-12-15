<p align="center">
  <img src="src-tauri/icons/icon.png" width="128" alt="SlaxxSTARTER Logo">
</p>

<h1 align="center">SlaxxSTARTER</h1>
<p align="center"><b>App-Starter mit Dock und Launchpad im macOS-Stil für Linux Mint</b><br>
<i>App launcher with a macOS-style Dock and Launchpad for Linux Mint</i></p>

<p align="center">
  <img src="docs/screenshot-dock.png" width="720" alt="Dock mit Kategorie-Stapel">
</p>

---

## Deutsch

SlaxxSTARTER gibt Linux Mint ein Dock und ein Launchpad, die an macOS erinnern – mit eigenen Kategorien, die du frei benennen kannst. Teil der Slaxx-Familie (SlaxxCUT, SlaxxPAINT, SlaxxREC …).

### Funktionen

- **Dock** unten, links oder rechts – mit **Lupen-Effekt**, App-Namen beim Überfahren und Hüpfen beim Starten
- **Kategorien als Stapel** im Dock: Klick zeigt alle Apps der Kategorie in einem kleinen Fenster
- **Launchpad** bildschirmfüllend, nach Kategorien geordnet, mit Sofortsuche (einfach lostippen)
- **Apps hinzufügen**
  - einfach **ins Dock oder Launchpad ziehen** (aus dem Mint-Menü, `.desktop`-Dateien, AppImages, Skripte, Ordner aus Nemo)
  - **aus dem Mint-Menü importieren** (Liste zum Anhaken)
  - **eigene Apps** mit eigenem Befehl und Symbol anlegen
- **Ändern**: Name, Befehl, Symbol, Kategorie, „im Terminal starten“
- **Löschen**: Symbol **aus dem Dock herausziehen** → *puff*, weg (bleibt im Launchpad); im Launchpad über ✕ ganz löschen
- **Umpositionieren** per Ziehen im Dock, im Launchpad (auch auf einen Kategorie-Reiter) und in den Einstellungen
- **Eigene Kategorien** mit eigenen Namen und Farben, umbenennen, sortieren, löschen
- **Laufende Apps**: Punkt unter dem Symbol, Klick holt das Fenster nach vorn, nicht angeheftete Apps erscheinen hinter einem Trenner
- **Automatisch ausblenden**, **Tastenkürzel** für das Launchpad (Standard <kbd>Strg</kbd>+<kbd>Alt</kbd>+<kbd>Leertaste</kbd>), **Autostart**, Tray-Symbol
- **Tag-/Nachtmodus** (automatisch nach Tageszeit, wie das System, hell, dunkel), **Deutsch/Englisch**, ausführliche **Hilfe-** und **Infoseite**
- Sicherung/Wiederherstellung der Einrichtung als JSON

<p align="center">
  <img src="docs/screenshot-launchpad.png" width="720" alt="Launchpad">
</p>

### Installation

Unter [Releases](https://github.com/IT-DUMMKOPFEN/SlaxxSTARTER/releases) liegen fertige Pakete:

- **`.deb`** (empfohlen): herunterladen und doppelklicken, oder
  ```bash
  sudo apt install ./SlaxxSTARTER_*_amd64.deb
  ```
- **`.AppImage`**: herunterladen, ausführbar machen (`chmod +x SlaxxSTARTER_*.AppImage`) und starten.

Danach im Mint-Menü **SlaxxSTARTER** starten. Beim ersten Start werden alle Programme aus dem Mint-Menü übernommen und in Kategorien sortiert. Unter *Einstellungen → Allgemein* „Mit dem System starten“ einschalten.

**Voraussetzungen:** Linux Mint 21/22 mit Cinnamon (X11, Standard). Für die Anzeige laufender Apps wird `wmctrl` genutzt (das `.deb` installiert es mit).

### Tipps

- Die Cinnamon-Leiste bleibt sichtbar; das Dock setzt sich darüber. Für echtes macOS-Gefühl die Mint-Leiste nach oben verschieben (Rechtsklick auf die Leiste → *Leiste verschieben*).
- Maximierte Fenster liegen unter dem Dock? → „Automatisch ausblenden“ einschalten.
- Einstellungen liegen in `~/.config/slaxxstarter/config.json`.

### Selbst bauen

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev
# Rust (rustup) und Node.js 20+ installieren
npm install
npm run dev      # zum Ausprobieren
npm run build    # erzeugt .deb und AppImage in src-tauri/target/release/bundle/
```

Jeder Push auf `main` baut per GitHub Actions `.deb` und AppImage und legt sie im Release `v<Version>` ab. Für eine neue Version die Versionsnummer in `src-tauri/tauri.conf.json` und `src-tauri/Cargo.toml` erhöhen.

---

## English

SlaxxSTARTER gives Linux Mint a macOS-style Dock and Launchpad – with your own, freely named categories.

**Features:** Dock (bottom/left/right) with magnification, category stacks, full-screen Launchpad with instant search, drag apps **into** the Dock/Launchpad to add them and **out of** the Dock to remove them, import from the Mint menu, custom apps, edit/delete/reorder everywhere, custom categories with colours, running-app indicators and window switching, auto-hide, global Launchpad shortcut (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd>), autostart, tray icon, day/night theme, German/English UI, help and about pages, JSON backup.

**Install:** grab the `.deb` (recommended) or the `.AppImage` from [Releases](https://github.com/IT-DUMMKOPFEN/SlaxxSTARTER/releases). Requires Linux Mint 21/22 with Cinnamon on X11; `wmctrl` is used for running-app detection.

**Build:** see *Selbst bauen* above (`npm install && npm run build`).

---

<p align="center">© 2026 IT-Dummkopfen · MIT-Lizenz · gebaut mit Tauri 2</p>
