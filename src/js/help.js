// SlaxxSTARTER – Hilfeseite
export const HELP = {
  de: `
<h1>Hilfe</h1>
<p class="sub">So funktioniert SlaxxSTARTER – Dock und Launchpad im macOS-Stil für Linux Mint.</p>
<div class="help-toc">
  <a href="#h-dock">Dock</a><a href="#h-lp">Launchpad</a><a href="#h-add">Apps hinzufügen</a><a href="#h-edit">Ändern</a>
  <a href="#h-del">Entfernen &amp; Löschen</a><a href="#h-move">Umsortieren</a><a href="#h-cat">Kategorien</a>
  <a href="#h-run">Laufende Apps</a><a href="#h-keys">Tastatur</a><a href="#h-start">Autostart</a><a href="#h-fix">Probleme lösen</a>
</div>

<h2 id="h-dock">▭ Das Dock</h2>
<p>Das Dock sitzt am Bildschirmrand (unten, links oder rechts) und enthält deine Lieblings-Apps, Kategorie-Stapel und ganz vorne das <b>Launchpad</b>-Symbol.</p>
<ul>
  <li><b>Klick</b> auf eine App startet sie. Läuft sie schon, holt der Klick ihr Fenster nach vorn – bei mehreren Fenstern wird bei jedem Klick weitergeschaltet.</li>
  <li><b>Mittlere Maustaste</b> startet immer eine neue Instanz.</li>
  <li><b>Rechtsklick</b> öffnet das Menü: Fensterliste, aus dem Dock entfernen, bearbeiten, Dock-Position, Lupe, automatisch ausblenden …</li>
  <li>Die <b>Lupe</b> vergrößert die Symbole unter der Maus. Stärke und Größe stellst du unter <i>Einstellungen → Dock</i> ein.</li>
  <li>Ein <b>Kategorie-Stapel</b> zeigt beim Klick alle Apps dieser Kategorie in einem kleinen Fenster über dem Dock.</li>
</ul>

<h2 id="h-lp">▦ Das Launchpad</h2>
<p>Das Launchpad zeigt alle deine Apps bildschirmfüllend, nach Kategorien geordnet. Öffnen über das Launchpad-Symbol im Dock, über das Tray-Symbol oder mit <kbd>Strg</kbd>+<kbd>Alt</kbd>+<kbd>Leertaste</kbd>.</p>
<ul>
  <li>Oben wählst du per <b>Reiter</b> eine Kategorie oder „Alle“.</li>
  <li><b>Einfach lostippen</b> – die Suche startet sofort. <kbd>Enter</kbd> startet den ersten Treffer.</li>
  <li><kbd>Esc</kbd>, ein Klick ins Leere oder ✕ schließt das Launchpad.</li>
</ul>

<h2 id="h-add">＋ Apps hinzufügen</h2>
<ul>
  <li><b>Hineinziehen:</b> Ziehe ein Programm aus dem Mint-Menü, eine <code>.desktop</code>-Datei, ein AppImage, ein Skript oder einen Ordner aus dem Dateimanager (Nemo) direkt <b>ins Dock</b> – an die Stelle, wo es hin soll. Das klappt genauso im Launchpad.</li>
  <li><b>Aus dem Mint-Menü importieren:</b> Launchpad → <b>＋</b> → „Aus dem Mint-Menü importieren…“ zeigt alle installierten Programme zum Anhaken.</li>
  <li><b>Eigene App anlegen:</b> Name, Befehl und Symbol selbst festlegen – ideal für AppImages, Skripte oder Befehle mit Parametern.</li>
  <li>Läuft gerade ein Programm, das nicht angeheftet ist: Rechtsklick → <b>Im Dock behalten</b>.</li>
</ul>
<div class="tip">Beim allerersten Start übernimmt SlaxxSTARTER alle Programme aus dem Mint-Menü und sortiert sie in passende Kategorien. Du kannst danach alles frei umbauen.</div>

<h2 id="h-edit">✎ Apps ändern</h2>
<ul>
  <li>Im Dock: Rechtsklick → <b>Bearbeiten…</b></li>
  <li>Im Launchpad: Rechtsklick → <b>Bearbeiten…</b> oder lange auf ein Symbol drücken (Bearbeitungsmodus, die Symbole wackeln) und dann klicken.</li>
  <li>In den Einstellungen unter <b>Apps</b>: ✎ oder Doppelklick auf eine Zeile.</li>
</ul>
<p>Du kannst Name, Befehl, Symbol (Name aus dem Icon-Theme oder eigenes PNG/SVG), Kategorie, „Im Dock anzeigen“ und „Im Terminal starten“ ändern.</p>

<h2 id="h-del">✕ Entfernen &amp; Löschen</h2>
<ul>
  <li><b>Aus dem Dock ziehen:</b> Ziehe ein Symbol einfach nach oben aus dem Dock heraus (bzw. zur Bildschirmmitte, wenn das Dock seitlich sitzt). Sobald ein ✕ am Symbol erscheint, loslassen – <i>puff</i>, weg. Die App bleibt im Launchpad erhalten.</li>
  <li><b>Ganz löschen:</b> Im Launchpad im Bearbeitungsmodus auf ✕ klicken, per Rechtsklick → Löschen, oder in den Einstellungen 🗑. Das Programm selbst wird dabei <b>nicht</b> deinstalliert.</li>
</ul>

<h2 id="h-move">⇄ Umsortieren</h2>
<ul>
  <li><b>Dock:</b> Symbol greifen und an die neue Stelle ziehen. Auch das Launchpad-Symbol lässt sich verschieben.</li>
  <li><b>Launchpad:</b> Symbol auf ein anderes ziehen – der lila Strich zeigt, wo es landet. Auf einen <b>Reiter</b> ziehen verschiebt die App in diese Kategorie.</li>
  <li><b>Einstellungen:</b> Zeilen am Griff ⋮⋮ ziehen oder „A–Z sortieren“.</li>
</ul>

<h2 id="h-cat">◉ Kategorien</h2>
<ul>
  <li>Neue Kategorie: im Launchpad auf den <b>+</b>-Reiter oder unter <i>Einstellungen → Kategorien</i>.</li>
  <li>Umbenennen und Farbe ändern: Doppelklick oder Rechtsklick auf den Reiter, oder in den Einstellungen direkt in den Namen tippen.</li>
  <li><b>Als Stapel ins Dock:</b> Rechtsklick auf den Reiter → „Als Stapel im Dock“, oder Schalter „Dock“ in den Einstellungen.</li>
  <li>Wird eine Kategorie gelöscht, bleiben ihre Apps erhalten und landen in „Ohne Kategorie“.</li>
</ul>

<h2 id="h-run">● Laufende Apps</h2>
<p>Ein Punkt unter einem Symbol zeigt, dass die App läuft. Geöffnete Programme, die nicht im Dock angeheftet sind, erscheinen rechts hinter einem Trenner (abschaltbar). Dafür nutzt SlaxxSTARTER das kleine Hilfsprogramm <code>wmctrl</code>.</p>

<h2 id="h-keys">⌨ Tastatur</h2>
<ul>
  <li><kbd>Strg</kbd>+<kbd>Alt</kbd>+<kbd>Leertaste</kbd> – Launchpad öffnen/schließen (änderbar unter <i>Allgemein</i>)</li>
  <li>Im Launchpad: tippen = suchen, <kbd>Enter</kbd> = ersten Treffer starten, <kbd>Esc</kbd> = Suche leeren / Bearbeiten beenden / schließen</li>
</ul>

<h2 id="h-start">⏻ Autostart</h2>
<p>Unter <i>Allgemein → Mit dem System starten</i> legt SlaxxSTARTER einen Eintrag in <code>~/.config/autostart</code> an. Ein Klick auf SlaxxSTARTER im Mint-Menü, während er schon läuft, öffnet die Einstellungen.</p>

<h2 id="h-fix">🛠 Probleme lösen</h2>
<ul>
  <li><b>Dock überdeckt die Mint-Leiste:</b> SlaxxSTARTER setzt sich automatisch über die Cinnamon-Leiste. Wer es macOS-artiger mag: Rechtsklick auf die Mint-Leiste → <i>Leiste verschieben</i> → nach oben.</li>
  <li><b>Maximierte Fenster liegen unter dem Dock:</b> „Automatisch ausblenden“ einschalten.</li>
  <li><b>Kein Punkt unter laufenden Apps:</b> <code>sudo apt install wmctrl</code>. Bei manchen Programmen passt der Fenstername nicht zur App – dann hilft „Im Dock behalten“ über das laufende Symbol.</li>
  <li><b>Dock-Hintergrund schwarz statt durchsichtig:</b> In Cinnamon muss der Compositor aktiv sein (Standard). Prüfe <i>Systemeinstellungen → Effekte</i>.</li>
  <li><b>Symbol fehlt:</b> <i>Allgemein → Symbole neu einlesen</i>, oder in der App ein eigenes Bild wählen.</li>
  <li><b>Alles kaputt?</b> Die Einstellungen liegen in <code>~/.config/slaxxstarter/config.json</code>. Unter <i>Allgemein</i> kannst du sichern, wiederherstellen und zurücksetzen.</li>
</ul>
`,
  en: `
<h1>Help</h1>
<p class="sub">How SlaxxSTARTER works – a macOS-style Dock and Launchpad for Linux Mint.</p>
<div class="help-toc">
  <a href="#h-dock">Dock</a><a href="#h-lp">Launchpad</a><a href="#h-add">Adding apps</a><a href="#h-edit">Editing</a>
  <a href="#h-del">Removing &amp; deleting</a><a href="#h-move">Reordering</a><a href="#h-cat">Categories</a>
  <a href="#h-run">Running apps</a><a href="#h-keys">Keyboard</a><a href="#h-start">Autostart</a><a href="#h-fix">Troubleshooting</a>
</div>

<h2 id="h-dock">▭ The Dock</h2>
<p>The Dock sits at the screen edge (bottom, left or right) and holds your favourite apps, category stacks and – at the front – the <b>Launchpad</b> icon.</p>
<ul>
  <li><b>Click</b> an app to launch it. If it is already running, the click brings its window to the front – with several windows each click cycles to the next.</li>
  <li><b>Middle click</b> always starts a new instance.</li>
  <li><b>Right click</b> opens the menu: window list, remove from Dock, edit, Dock position, magnification, auto-hide …</li>
  <li><b>Magnification</b> enlarges the icons under the mouse. Set strength and size in <i>Settings → Dock</i>.</li>
  <li>A <b>category stack</b> shows all apps of that category in a small window above the Dock when clicked.</li>
</ul>

<h2 id="h-lp">▦ The Launchpad</h2>
<p>The Launchpad shows all your apps full-screen, grouped by category. Open it with the Launchpad icon in the Dock, the tray icon or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd>.</p>
<ul>
  <li>Pick a category or “All” with the <b>tabs</b> at the top.</li>
  <li><b>Just start typing</b> to search. <kbd>Enter</kbd> launches the first result.</li>
  <li><kbd>Esc</kbd>, a click on empty space or ✕ closes the Launchpad.</li>
</ul>

<h2 id="h-add">＋ Adding apps</h2>
<ul>
  <li><b>Drag in:</b> drag a program from the Mint menu, a <code>.desktop</code> file, an AppImage, a script or a folder from the file manager (Nemo) straight <b>into the Dock</b> – right where you want it. The Launchpad accepts drops too.</li>
  <li><b>Import from the Mint menu:</b> Launchpad → <b>＋</b> → “Import from Mint menu…” lists all installed programs to tick.</li>
  <li><b>Create a custom app:</b> set name, command and icon yourself – great for AppImages, scripts or commands with options.</li>
  <li>For a running program that is not pinned: right click → <b>Keep in Dock</b>.</li>
</ul>
<div class="tip">On the very first start SlaxxSTARTER imports every program from the Mint menu and sorts them into matching categories. Rearrange everything as you like afterwards.</div>

<h2 id="h-edit">✎ Editing apps</h2>
<ul>
  <li>In the Dock: right click → <b>Edit…</b></li>
  <li>In the Launchpad: right click → <b>Edit…</b>, or long-press an icon (edit mode, icons wiggle) and click it.</li>
  <li>In Settings under <b>Apps</b>: ✎ or double-click a row.</li>
</ul>
<p>You can change name, command, icon (theme icon name or your own PNG/SVG), category, “Show in Dock” and “Run in terminal”.</p>

<h2 id="h-del">✕ Removing &amp; deleting</h2>
<ul>
  <li><b>Drag out of the Dock:</b> pull an icon up and out of the Dock (towards the screen centre if the Dock is on the side). When a ✕ appears on the icon, let go – <i>poof</i>, gone. The app stays in the Launchpad.</li>
  <li><b>Delete completely:</b> click ✕ in Launchpad edit mode, right click → Delete, or 🗑 in Settings. The program itself is <b>not</b> uninstalled.</li>
</ul>

<h2 id="h-move">⇄ Reordering</h2>
<ul>
  <li><b>Dock:</b> grab an icon and drag it to its new place. The Launchpad icon can be moved too.</li>
  <li><b>Launchpad:</b> drag an icon onto another – the purple bar shows where it lands. Dropping onto a <b>tab</b> moves the app into that category.</li>
  <li><b>Settings:</b> drag rows by the ⋮⋮ handle, or use “Sort A–Z”.</li>
</ul>

<h2 id="h-cat">◉ Categories</h2>
<ul>
  <li>New category: the <b>+</b> tab in the Launchpad or <i>Settings → Categories</i>.</li>
  <li>Rename and recolour: double- or right-click the tab, or type straight into the name in Settings.</li>
  <li><b>As a stack in the Dock:</b> right-click the tab → “Show as stack in Dock”, or the “Dock” switch in Settings.</li>
  <li>When a category is deleted its apps are kept and moved to “Uncategorized”.</li>
</ul>

<h2 id="h-run">● Running apps</h2>
<p>A dot under an icon means the app is running. Open programs that are not pinned show up after a separator (can be switched off). SlaxxSTARTER uses the small helper <code>wmctrl</code> for this.</p>

<h2 id="h-keys">⌨ Keyboard</h2>
<ul>
  <li><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd> – open/close the Launchpad (change it under <i>General</i>)</li>
  <li>In the Launchpad: type = search, <kbd>Enter</kbd> = launch first result, <kbd>Esc</kbd> = clear search / leave edit mode / close</li>
</ul>

<h2 id="h-start">⏻ Autostart</h2>
<p><i>General → Start with the system</i> creates an entry in <code>~/.config/autostart</code>. Clicking SlaxxSTARTER in the Mint menu while it is already running opens the settings.</p>

<h2 id="h-fix">🛠 Troubleshooting</h2>
<ul>
  <li><b>The Dock covers the Mint panel:</b> SlaxxSTARTER places itself above the Cinnamon panel automatically. For a more macOS-like feel: right-click the Mint panel → <i>Move panel</i> → top.</li>
  <li><b>Maximised windows go under the Dock:</b> turn on “Automatically hide”.</li>
  <li><b>No dot under running apps:</b> <code>sudo apt install wmctrl</code>. With some programs the window name does not match the app – use “Keep in Dock” on the running icon instead.</li>
  <li><b>Black instead of transparent Dock background:</b> Cinnamon's compositor must be on (default). Check <i>System Settings → Effects</i>.</li>
  <li><b>Missing icon:</b> <i>General → Reload icons</i>, or choose your own picture for the app.</li>
  <li><b>Everything broken?</b> Settings live in <code>~/.config/slaxxstarter/config.json</code>. <i>General</i> lets you back up, restore and reset.</li>
</ul>
`,
};
