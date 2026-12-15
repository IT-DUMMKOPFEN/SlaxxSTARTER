<p align="center">
  <img src="src-tauri/icons/icon.png" width="140" alt="SlaxxSTARTER Logo">
</p>

<h1 align="center">SlaxxSTARTER</h1>
<p align="center"><b>Kompakte Startleiste mit Startmenü für Linux Mint – Aufbau wie die Windows-95-Taskleiste, Look wie macOS</b><br>
<i>Compact start bar with start menu for Linux Mint – Windows 95 layout, macOS look</i></p>

<p align="center">
  <img src="docs/screenshot-menu.png" width="560" alt="Startleiste mit geöffnetem Startmenü">
</p>

---

## Deutsch

SlaxxSTARTER ist eine kleine Leiste (ca. 15 % der Bildschirmbreite) – fest **unten links oder unten rechts** oder **mit der Maus frei verschiebbar** (rastet an den Rändern ein, auch ganz unten an der Bildschirmkante). Teil der Slaxx-Familie.

- **SlaxxSTARTER-Knopf** (links in der Leiste) öffnet das **Startmenü** mit den Kategorien **Music**, **GFX**, **Tools** und **C64** – Maus auf eine Kategorie, rechts erscheinen ihre Programme, Klick startet.
- **＋** (rechts in der Leiste) öffnet den **App-Manager**:
  - Apps **hinzufügen** – aus dem Mint-Menü zum Anhaken, als eigene App mit eigenem Befehl, oder einfach Programme aus dem Mint-Menü / Nemo **hineinziehen** (auch direkt auf eine Kategorie)
  - Apps **löschen**, **ändern** (Name, Befehl, Symbol, Kategorie) und mit ▶ testen
  - Apps **umpositionieren** – am Griff ⋮⋮ ziehen, auf eine andere Kategorie ziehen oder per Auswahlliste verschieben
  - Kategorien anlegen, umbenennen, einfärben, sortieren, löschen
- Suche im Startmenü (einfach lostippen), Tastenkürzel <kbd>Strg</kbd>+<kbd>Alt</kbd>+<kbd>Leertaste</kbd>
- Einstellungen: Position (unten links/rechts/frei), Position sperren, Breite, Sprache (DE/EN), Tag-/Nachtmodus, Autostart, Sicherung
- Hintergrund und Icon im Stil der Slaxx-Icons (Marineblau, Sterne, Mondsichel)

<p align="center">
  <img src="docs/screenshot-manager.png" width="760" alt="App-Manager">
</p>

### Installation

Unter [Releases](https://github.com/IT-DUMMKOPFEN/SlaxxSTARTER/releases):

- **`.deb`** (empfohlen): herunterladen und doppelklicken, oder `sudo apt install ./SlaxxSTARTER_*_amd64.deb`
- **`.AppImage`**: herunterladen, ausführbar machen, starten

Danach **SlaxxSTARTER** im Mint-Menü starten und unter *Einstellungen* „Mit dem System starten“ einschalten.
Läuft SlaxxSTARTER schon, öffnet ein erneuter Start den App-Manager.

**Voraussetzungen:** Linux Mint 21/22 mit Cinnamon (X11).

### Selbst bauen

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev
npm install
npm run dev      # ausprobieren
npm run build    # .deb + AppImage in src-tauri/target/release/bundle/
```

Jeder Push auf `main` baut per GitHub Actions `.deb` und AppImage und legt sie im Release `v<Version>` ab. Für eine neue Version die Versionsnummer in `src-tauri/tauri.conf.json` und `src-tauri/Cargo.toml` erhöhen.

---

## English

SlaxxSTARTER is a small bar (about 15 % of the screen width) at the **bottom left or bottom right** – or anywhere you drag it with the mouse (snaps to edges, including the very bottom). The **SlaxxSTARTER** button opens the start menu with the categories **Music**, **GFX**, **Tools** and **C64**; the **＋** button opens the app manager to add (Mint menu import, custom apps, drag & drop), delete, edit and reorder apps and categories. Search, global shortcut (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd>), day/night theme, German/English, autostart, backup.

Install the `.deb` or `.AppImage` from [Releases](https://github.com/IT-DUMMKOPFEN/SlaxxSTARTER/releases). Requires Linux Mint 21/22 with Cinnamon on X11.

---

<p align="center">© 2026 IT-Dummkopfen · MIT-Lizenz · gebaut mit Tauri 2</p>
