// SlaxxSTARTER – Hilfeseite
export const HELP = {
  de: `
<h1>Hilfe</h1>
<p class="sub">So funktioniert SlaxxSTARTER – die Startleiste im Stil von Windows 95, im macOS-Look.</p>

<h2>▭ Die Leiste</h2>
<p>Die Leiste ist etwa 15 % so breit wie der Bildschirm (einstellbar unter <i>Einstellungen</i>).</p>
<ul>
  <li><b>Verschieben:</b> Leiste einfach mit der Maus greifen (auch am Knopf) und an jede beliebige Stelle ziehen. Sie rastet an den Rändern ein – auch <b>ganz unten an der Bildschirmkante</b>, auf Höhe eines anderen Docks. <kbd>Umschalt</kbd> gedrückt halten = ohne Einrasten.</li>
  <li>Die Position wird gespeichert. Feste Plätze „unten links“ / „unten rechts“ und „Position sperren“ gibt es unter <i>Einstellungen</i>.</li>
  <li>Das Startmenü klappt über der Leiste auf – oder darunter, wenn die Leiste oben sitzt.</li>
</ul>
<ul>
  <li><b>SlaxxSTARTER</b> (links) öffnet das Startmenü. Rechtsklick darauf öffnet die Einstellungen.</li>
  <li><b>＋</b> (rechts) öffnet den App-Manager.</li>
</ul>

<h2>☰ Das Startmenü</h2>
<ul>
  <li>Links stehen die Kategorien – anfangs <b>Music</b>, <b>GFX</b>, <b>Tools</b> und <b>C64</b>. Mit der Maus darüberfahren zeigt rechts die Programme der Kategorie.</li>
  <li>Klick auf ein Programm startet es.</li>
  <li><b>Einfach lostippen</b> sucht in allen Kategorien. <kbd>Enter</kbd> startet den ersten Treffer.</li>
  <li><kbd>↑</kbd> <kbd>↓</kbd> wechseln die Kategorie, <kbd>←</kbd> <kbd>→</kbd> wählen ein Programm, <kbd>Esc</kbd> schließt.</li>
  <li>Rechtsklick auf ein Programm: verschieben in eine andere Kategorie oder entfernen.</li>
  <li>Unten im Menü: <b>A→Z</b> sortiert die Programme automatisch nach Namen (deine eigene Reihenfolge bleibt gespeichert), daneben wechselst du zwischen <b>Symbolen</b> und <b>Liste</b> mit kleinen Symbolen. Beides gibt es auch unter <i>Einstellungen → Startmenü</i>.</li>
  <li>Tastenkürzel: <kbd>Strg</kbd>+<kbd>Alt</kbd>+<kbd>Leertaste</kbd> (änderbar).</li>
</ul>

<h2>＋ Apps verwalten</h2>
<ul>
  <li>Links eine <b>Kategorie</b> anklicken, dann rechts <b>„Aus Mint-Menü hinzufügen…“</b> – alle installierten Programme stehen zum Anhaken bereit.</li>
  <li><b>Hineinziehen:</b> Programme aus dem Mint-Menü, <code>.desktop</code>-Dateien, AppImages oder Skripte aus Nemo einfach in den Manager ziehen – auf eine Kategorie links oder in die Liste rechts. Das klappt auch direkt im Startmenü.</li>
  <li><b>Eigene App…</b> für Programme mit eigenem Befehl (z. B. <code>x64sc -autostart spiel.d64</code>).</li>
  <li><b>Umpositionieren:</b> Zeile am Griff <b>⋮⋮</b> greifen und nach oben/unten ziehen. Auf eine Kategorie links ziehen verschiebt die App dorthin. Alternativ die Auswahlliste in der Zeile nutzen.</li>
  <li><b>Ändern:</b> ✎ oder Doppelklick – Name, Befehl, Symbol, Kategorie, „im Terminal starten“. ▶ startet zum Testen.</li>
  <li><b>Löschen:</b> 🗑. Das Programm selbst bleibt installiert.</li>
</ul>

<h2>◉ Kategorien</h2>
<ul>
  <li>Neue Kategorie: <b>＋ Neue Kategorie</b> unter der Kategorienliste.</li>
  <li>Umbenennen und Farbe: ✎ oder Doppelklick auf die Kategorie.</li>
  <li>Reihenfolge: am Griff ⋮⋮ ziehen.</li>
  <li>Löschen: 🗑 – die Apps darin wandern in die erste verbleibende Kategorie.</li>
</ul>

<h2>⚙ Einstellungen</h2>
<ul>
  <li>Position (unten links / unten rechts / frei), Position sperren, Breite der Leiste</li>
  <li>Sprache, Tag-/Nachtmodus, Autostart, Tastenkürzel</li>
  <li><b>App-Liste exportieren/importieren:</b> nur Kategorien und Apps, z. B. um sie vom Mac auf Linux Mint zu übertragen. Beim Import werden Pfade in den Ordner <code>~/IT-Dummkopfen</code> automatisch angepasst – aus dem <code>.app</code> auf dem Mac wird das AppImage unter Linux und umgekehrt. Apps, die auf diesem Rechner noch fehlen, werden gemeldet.</li>
  <li>Sicherung als Datei und Zurücksetzen</li>
</ul>

<h2>🛠 Probleme lösen</h2>
<ul>
  <li><b>Symbol fehlt:</b> <i>Einstellungen → Symbole neu einlesen</i> oder in der App ein eigenes Bild wählen.</li>
  <li><b>Leiste an falscher Stelle:</b> SlaxxSTARTER richtet sich nach dem Hauptbildschirm. Nach einem Wechsel von Auflösung oder Monitor einmal die Position in den Einstellungen umschalten.</li>
  <li><b>Leiste auf einer Cinnamon-Leiste:</b> Cinnamon fängt dort alle Mausklicks ab. SlaxxSTARTER erkennt das und fragt die Maus dann selbst ab – Klicken und Ziehen funktionieren trotzdem. Ein Rechtsklick öffnet dort allerdings das Menü der Cinnamon-Leiste.</li>
  <li><b>Startet ein Programm nicht?</b> Im Manager mit ▶ testen und den Befehl prüfen.</li>
  <li>Die Einstellungen liegen in <code>~/.config/slaxxstarter/config.json</code>.</li>
</ul>
`,
  en: `
<h1>Help</h1>
<p class="sub">How SlaxxSTARTER works – a Windows-95-style start bar with a macOS look.</p>

<h2>▭ The bar</h2>
<p>The bar is about 15 % of the screen width (see <i>Settings</i>).</p>
<ul>
  <li><b>Move it:</b> grab the bar with the mouse (even on a button) and drag it anywhere. It snaps to the edges – including the <b>very bottom of the screen</b>, level with another dock. Hold <kbd>Shift</kbd> to move without snapping.</li>
  <li>The position is saved. Fixed spots “bottom left” / “bottom right” and “Lock position” are in <i>Settings</i>.</li>
  <li>The start menu opens above the bar – or below it when the bar sits at the top.</li>
</ul>
<ul>
  <li><b>SlaxxSTARTER</b> (left) opens the start menu. Right-click it for settings.</li>
  <li><b>＋</b> (right) opens the app manager.</li>
</ul>

<h2>☰ The start menu</h2>
<ul>
  <li>Categories are on the left – initially <b>Music</b>, <b>GFX</b>, <b>Tools</b> and <b>C64</b>. Hover one to see its programs on the right.</li>
  <li>Click a program to launch it.</li>
  <li><b>Just type</b> to search all categories. <kbd>Enter</kbd> launches the first result.</li>
  <li><kbd>↑</kbd> <kbd>↓</kbd> switch category, <kbd>←</kbd> <kbd>→</kbd> pick a program, <kbd>Esc</kbd> closes.</li>
  <li>Right-click a program to move it to another category or remove it.</li>
  <li>At the bottom of the menu: <b>A→Z</b> sorts the programs by name automatically (your own order is kept), next to it you switch between <b>icons</b> and a <b>list</b> with small icons. Both are also under <i>Settings → Start menu</i>.</li>
  <li>Shortcut: <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd> (configurable).</li>
</ul>

<h2>＋ Managing apps</h2>
<ul>
  <li>Click a <b>category</b> on the left, then <b>“Add from Mint menu…”</b> – all installed programs are listed to tick.</li>
  <li><b>Drag in:</b> drop programs from the Mint menu, <code>.desktop</code> files, AppImages or scripts from Nemo into the manager – onto a category on the left or into the list. This also works directly in the start menu.</li>
  <li><b>Custom app…</b> for programs with your own command (e.g. <code>x64sc -autostart game.d64</code>).</li>
  <li><b>Reorder:</b> grab a row by its <b>⋮⋮</b> handle and drag it. Dropping onto a category on the left moves the app there. Or use the drop-down in the row.</li>
  <li><b>Edit:</b> ✎ or double-click – name, command, icon, category, “run in terminal”. ▶ launches it for testing.</li>
  <li><b>Delete:</b> 🗑. The program itself stays installed.</li>
</ul>

<h2>◉ Categories</h2>
<ul>
  <li>New category: <b>＋ New category</b> below the list.</li>
  <li>Rename and recolour: ✎ or double-click.</li>
  <li>Order: drag by the ⋮⋮ handle.</li>
  <li>Delete: 🗑 – its apps move to the first remaining category.</li>
</ul>

<h2>⚙ Settings</h2>
<ul>
  <li>Bar position (bottom left / bottom right / free), lock position, width</li>
  <li>Language, day/night theme, autostart, shortcut</li>
  <li><b>Export/import app list:</b> only categories and apps, e.g. to move them from the Mac to Linux Mint. On import, paths into the <code>~/IT-Dummkopfen</code> folder are adapted automatically – the <code>.app</code> on the Mac becomes the AppImage on Linux and vice versa. Apps still missing on this computer are reported.</li>
  <li>Backup to a file and reset</li>
</ul>

<h2>🛠 Troubleshooting</h2>
<ul>
  <li><b>Missing icon:</b> <i>Settings → Reload icons</i>, or choose your own picture.</li>
  <li><b>Bar in the wrong place:</b> SlaxxSTARTER uses the primary monitor. After changing resolution or monitor, toggle the position once in Settings.</li>
  <li><b>Bar on top of a Cinnamon panel:</b> Cinnamon catches all mouse clicks there. SlaxxSTARTER detects this and reads the mouse itself – clicking and dragging still work. A right-click there opens the Cinnamon panel menu, though.</li>
  <li><b>A program does not start?</b> Test it with ▶ in the manager and check the command.</li>
  <li>Settings live in <code>~/.config/slaxxstarter/config.json</code>.</li>
</ul>
`,
};
