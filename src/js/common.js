// SlaxxSTARTER – gemeinsame Funktionen für Dock, Launchpad und Einstellungen
import { STR } from './i18n.js';

export const T = window.__TAURI__;
export const invoke = T.core.invoke;
export const listen = T.event.listen;
export const currentWindow = T.window.getCurrentWindow();
export const currentWebview = T.webview ? T.webview.getCurrentWebview() : null;
export const myLabel = currentWindow.label;

// ------------------------------------------------------------ Sprache

let lang = 'de';
export function getLang() { return lang; }
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'de';
  document.documentElement.lang = lang;
  translateDom();
}
export function t(key, vars) {
  let s = (STR[lang] && STR[lang][key]) ?? STR.de[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
export function translateDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ------------------------------------------------------------ Konfiguration

export const DEFAULT_SETTINGS = {
  position: 'bottom',
  iconSize: 52,
  magnify: true,
  magnifyScale: 1.7,
  autohide: false,
  showRunning: true,
  showIndicators: true,
  bounce: true,
  showLabels: true,
  theme: 'auto',
  lang: 'de',
  hotkey: 'Ctrl+Alt+Space',
  autostart: false,
};

export const COLORS = ['#ff8a3d', '#e0457b', '#9b5cf6', '#3dc8ff', '#34d399', '#facc15',
  '#f472b6', '#60a5fa', '#a3e635', '#fb7185', '#94a3b8', '#2dd4bf'];

// Standard-Kategorien nach freedesktop-Hauptkategorien (Namen frei änderbar)
const DEFAULT_CATS = [
  { key: 'internet', fd: ['Network', 'WebBrowser', 'Email', 'Chat', 'InstantMessaging'], color: '#3dc8ff' },
  { key: 'office', fd: ['Office', 'WordProcessor', 'Spreadsheet', 'Presentation'], color: '#60a5fa' },
  { key: 'graphics', fd: ['Graphics', '2DGraphics', '3DGraphics', 'Photography'], color: '#e0457b' },
  { key: 'multimedia', fd: ['AudioVideo', 'Audio', 'Video', 'Player', 'Recorder'], color: '#f472b6' },
  { key: 'development', fd: ['Development', 'IDE', 'TextEditor'], color: '#9b5cf6' },
  { key: 'games', fd: ['Game'], color: '#34d399' },
  { key: 'education', fd: ['Education', 'Science'], color: '#facc15' },
  { key: 'accessories', fd: ['Utility', 'Accessibility'], color: '#ff8a3d' },
  { key: 'system', fd: ['System', 'Settings', 'Monitor', 'PackageManager'], color: '#94a3b8' },
  { key: 'other', fd: [], color: '#2dd4bf' },
];

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function appFromDesktop(d, category = '') {
  return {
    id: uid(), name: d.name, exec: d.exec, icon: d.icon || '', desktop: d.path || '',
    desktopId: d.id || '', wmClass: d.wmClass || '', terminal: !!d.terminal,
    comment: d.comment || '', category, customExec: false,
  };
}

export function guessCategory(cfg, fdCats) {
  const list = fdCats || [];
  for (const c of cfg.categories) {
    if (c.fd && c.fd.some(k => list.includes(k))) return c.id;
  }
  const other = cfg.categories.find(c => c.fd && c.fd.length === 0);
  return other ? other.id : '';
}

const PIN_CANDIDATES = ['nemo', 'firefox', 'firefox_firefox', 'org.mozilla.firefox', 'thunderbird',
  'org.gnome.Terminal', 'xed', 'org.x.editor', 'mintinstall', 'cinnamon-settings'];

export async function buildFirstRunConfig() {
  const sys = await invoke('app_info').then(i => i.lang || '').catch(() => '');
  const l = (sys || navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
  const prevLang = lang; lang = l;
  let installed = [];
  try { installed = await invoke('list_desktop_apps', { lang: l }); } catch (e) { console.error(e); }
  const cfg = {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, lang: l },
    categories: DEFAULT_CATS.map(c => ({ id: 'cat-' + c.key, name: t('cat.' + c.key), color: c.color, fd: c.fd })),
    apps: [],
    dock: [{ type: 'launchpad' }],
  };
  lang = prevLang;
  for (const d of installed) cfg.apps.push(appFromDesktop(d, guessCategory(cfg, d.categories)));
  // leere Kategorien weglassen
  cfg.categories = cfg.categories.filter(c => cfg.apps.some(a => a.category === c.id));
  for (const cand of PIN_CANDIDATES) {
    const a = cfg.apps.find(x => x.desktopId === cand + '.desktop');
    if (a && !cfg.dock.some(r => r.id === a.id)) cfg.dock.push({ type: 'app', id: a.id });
  }
  const acc = cfg.categories.find(c => c.id === 'cat-accessories');
  if (acc) cfg.dock.push({ type: 'cat', id: acc.id });
  return cfg;
}

export function normalizeConfig(c) {
  const cfg = c && typeof c === 'object' ? c : {};
  cfg.version = 1;
  cfg.settings = { ...DEFAULT_SETTINGS, ...(cfg.settings || {}) };
  cfg.categories = Array.isArray(cfg.categories) ? cfg.categories.filter(x => x && x.id) : [];
  cfg.apps = Array.isArray(cfg.apps) ? cfg.apps.filter(x => x && x.id) : [];
  cfg.dock = Array.isArray(cfg.dock) ? cfg.dock : [];
  const catIds = new Set(cfg.categories.map(x => x.id));
  for (const a of cfg.apps) if (a.category && !catIds.has(a.category)) a.category = '';
  const appIds = new Set(cfg.apps.map(x => x.id));
  const seen = new Set();
  cfg.dock = cfg.dock.filter(r => {
    if (!r || !r.type) return false;
    const key = r.type + ':' + (r.id || '');
    if (seen.has(key)) return false;
    seen.add(key);
    if (r.type === 'launchpad') return true;
    if (r.type === 'app') return appIds.has(r.id);
    if (r.type === 'cat') return catIds.has(r.id);
    return false;
  });
  if (!cfg.dock.some(r => r.type === 'launchpad')) cfg.dock.unshift({ type: 'launchpad' });
  return cfg;
}

export async function loadConfig() {
  let c = await invoke('get_config');
  if (!c) c = await invoke('init_config', { config: await buildFirstRunConfig() });
  return normalizeConfig(c);
}

export async function saveConfig(cfg) {
  await invoke('save_config', { config: cfg });
}

export function onConfigChanged(cb) {
  return listen('config-changed', e => {
    if (e.payload && e.payload.from === myLabel) return;
    cb();
  });
}

export function catById(cfg, id) { return cfg.categories.find(c => c.id === id); }
export function appById(cfg, id) { return cfg.apps.find(a => a.id === id); }
export function inDock(cfg, type, id) { return cfg.dock.some(r => r.type === type && r.id === id); }
export function toggleDock(cfg, type, id, on) {
  const has = inDock(cfg, type, id);
  if (on === undefined) on = !has;
  if (on && !has) cfg.dock.push({ type, id });
  if (!on && has) cfg.dock = cfg.dock.filter(r => !(r.type === type && r.id === id));
}
export function deleteApp(cfg, id) {
  cfg.apps = cfg.apps.filter(a => a.id !== id);
  cfg.dock = cfg.dock.filter(r => !(r.type === 'app' && r.id === id));
}
export function deleteCategory(cfg, id) {
  cfg.categories = cfg.categories.filter(c => c.id !== id);
  for (const a of cfg.apps) if (a.category === id) a.category = '';
  cfg.dock = cfg.dock.filter(r => !(r.type === 'cat' && r.id === id));
}
export function addCategory(cfg, name) {
  const used = new Set(cfg.categories.map(c => c.color));
  const color = COLORS.find(c => !used.has(c)) || COLORS[cfg.categories.length % COLORS.length];
  const cat = { id: 'cat-' + uid(), name, color };
  cfg.categories.push(cat);
  return cat;
}

// ------------------------------------------------------------ Design

export function applyTheme(settings) {
  const mode = settings?.theme || 'auto';
  let dark;
  if (mode === 'dark') dark = true;
  else if (mode === 'light') dark = false;
  else if (mode === 'system') dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  else { const h = new Date().getHours(); dark = h < 7 || h >= 19; }
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

// ------------------------------------------------------------ Symbole

export const FALLBACK_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b5d6b"/><stop offset="1" stop-color="#2c2d36"/></linearGradient></defs><rect x="4" y="4" width="56" height="56" rx="14" fill="url(#g)"/><g fill="#fff" opacity=".85"><rect x="16" y="16" width="13" height="13" rx="3"/><rect x="35" y="16" width="13" height="13" rx="3"/><rect x="16" y="35" width="13" height="13" rx="3"/><rect x="35" y="35" width="13" height="13" rx="3"/></g></svg>`);

export const LAUNCHPAD_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262836"/><stop offset="1" stop-color="#0e0f16"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="14" fill="url(#b)"/><g>` +
  ['#ff8a3d', '#e0457b', '#9b5cf6', '#3dc8ff', '#34d399', '#facc15', '#f472b6', '#60a5fa', '#fb7185']
    .map((c, i) => `<rect x="${13 + (i % 3) * 14}" y="${13 + Math.floor(i / 3) * 14}" width="10" height="10" rx="3" fill="${c}"/>`).join('') +
  `</g></svg>`);

const iconCache = new Map();
export function iconSrc(name) {
  if (!name) return Promise.resolve(FALLBACK_ICON);
  if (name.startsWith('data:')) return Promise.resolve(name);
  if (!iconCache.has(name)) {
    iconCache.set(name, invoke('get_icon', { name }).then(u => u || FALLBACK_ICON).catch(() => FALLBACK_ICON));
  }
  return iconCache.get(name);
}
export function setIcon(img, name) {
  img.draggable = false;
  img.alt = '';
  const p = iconSrc(name);
  img.dataset.iconName = name || '';
  p.then(u => { if (img.dataset.iconName === (name || '')) img.src = u; });
}
export function clearIconCache() { iconCache.clear(); }

// ------------------------------------------------------------ Starten & laufende Fenster

export async function launchApp(app) {
  const useDesktop = app.desktop && !app.customExec;
  return invoke('launch_app', { desktop: useDesktop ? app.desktop : null, exec: app.exec || '', terminal: !!app.terminal });
}

const SKIP_EXEC = new Set(['sh', 'bash', 'env', 'python', 'python3', 'java', 'mono', 'wine', 'pkexec', 'sudo', 'gksudo', 'xdg-open', 'gio', 'nohup']);

export function appKeys(app) {
  const keys = new Set();
  const add = s => { if (s) keys.add(String(s).toLowerCase()); };
  add(app.wmClass);
  if (app.desktopId) add(app.desktopId.replace(/\.desktop$/, ''));
  const toks = String(app.exec || '').replace(/["']/g, '').split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < toks.length && (toks[i] === 'env' || /^[A-Z_][A-Z0-9_]*=/.test(toks[i]))) i++;
  if (toks[i] === 'flatpak' && toks[i + 1] === 'run') {
    const id = toks.slice(i + 2).find(x => !x.startsWith('-'));
    add(id);
    if (id) add(id.split('.').pop());
  } else if (toks[i]) {
    const base = toks[i].split('/').pop();
    if (!SKIP_EXEC.has(base)) { add(base); add(base.replace(/\.appimage$/i, '').split(/[-_]/)[0]); }
  }
  return keys;
}

export function classMatches(keys, cls) {
  const c = String(cls || '').toLowerCase();
  if (keys.has(c)) return true;
  for (let i = c.indexOf('.'); i >= 0; i = c.indexOf('.', i + 1)) {
    if (keys.has(c.slice(0, i)) || keys.has(c.slice(i + 1))) return true;
  }
  return false;
}

export function windowsFor(app, wins) {
  const keys = appKeys(app);
  if (!keys.size) return [];
  return wins.filter(w => classMatches(keys, w.class));
}

// Pfade (Drag & Drop) in App-Einträge umwandeln
export async function appsFromPaths(paths) {
  const out = [];
  for (const p of paths || []) {
    if (!p) continue;
    if (p.endsWith('.desktop')) {
      const d = await invoke('read_desktop_file', { path: p, lang }).catch(() => null);
      if (d) out.push({ app: appFromDesktop(d), fd: d.categories || [] });
      continue;
    }
    const info = await invoke('path_info', { path: p }).catch(() => null);
    if (!info || !info.exists) continue;
    const q = "'" + p.replace(/'/g, "'\\''") + "'";
    if (info.isDir) {
      out.push({ app: { ...appFromDesktop({ name: info.name, exec: 'xdg-open ' + q, icon: 'folder' }) }, fd: [] });
    } else if (info.executable || /\.appimage$/i.test(p)) {
      out.push({ app: appFromDesktop({ name: info.stem.replace(/[-_.]x86_64$/i, ''), exec: q, icon: 'application-x-executable' }), fd: [] });
    } else {
      out.push({ app: appFromDesktop({ name: info.name, exec: 'xdg-open ' + q, icon: 'text-x-generic' }), fd: [] });
    }
  }
  return out;
}

/** Fügt Apps aus Pfaden in die Konfiguration ein. Gibt die App-IDs zurück (vorhandene werden wiederverwendet). */
export async function addPathsToConfig(cfg, paths, category) {
  const found = await appsFromPaths(paths);
  const ids = [];
  for (const { app, fd } of found) {
    const existing = cfg.apps.find(a => (app.desktopId && a.desktopId === app.desktopId) || (!app.desktopId && a.exec === app.exec));
    if (existing) { ids.push(existing.id); continue; }
    app.category = category !== undefined && category !== null ? category : guessCategory(cfg, fd);
    cfg.apps.push(app);
    ids.push(app.id);
  }
  return ids;
}

// ------------------------------------------------------------ Kontextmenü

let openMenuEl = null;
let menuCloseCb = null;
export function closeMenu() {
  if (openMenuEl) { openMenuEl.remove(); openMenuEl = null; }
  const cb = menuCloseCb; menuCloseCb = null;
  if (cb) cb();
}
export function menuIsOpen() { return !!openMenuEl; }

function buildMenu(items, cls = '') {
  const m = document.createElement('div');
  m.className = 'ctx-menu ' + cls;
  for (const it of items) {
    if (!it) continue;
    if (it.sep) { m.appendChild(Object.assign(document.createElement('div'), { className: 'ctx-sep' })); continue; }
    if (it.header) {
      const h = document.createElement('div'); h.className = 'ctx-header'; h.textContent = it.header; m.appendChild(h); continue;
    }
    const row = document.createElement('div');
    row.className = 'ctx-item' + (it.disabled ? ' disabled' : '') + (it.danger ? ' danger' : '') + (it.submenu ? ' has-sub' : '');
    const check = document.createElement('span'); check.className = 'ctx-check';
    check.textContent = it.checked ? '✓' : (it.radio ? (it.radioOn ? '●' : '') : '');
    if (it.color) { check.innerHTML = `<i class="ctx-color" style="background:${esc(it.color)}"></i>`; }
    const lbl = document.createElement('span'); lbl.className = 'ctx-label'; lbl.textContent = it.label;
    row.append(check, lbl);
    if (it.submenu) {
      const arrow = document.createElement('span'); arrow.className = 'ctx-arrow'; arrow.textContent = '›'; row.appendChild(arrow);
      const sub = buildMenu(it.submenu, 'ctx-sub');
      row.appendChild(sub);
      row.addEventListener('mouseenter', () => {
        sub.style.display = 'block';
        const r = row.getBoundingClientRect();
        const sw = sub.offsetWidth, sh = sub.offsetHeight;
        let left = r.width - 4, top = -6;
        if (r.right + sw > innerWidth - 4) left = -sw + 4;
        if (r.top + sh > innerHeight - 4) top = innerHeight - 4 - sh - r.top;
        sub.style.left = left + 'px'; sub.style.top = top + 'px';
      });
      row.addEventListener('mouseleave', () => { sub.style.display = 'none'; });
    } else if (!it.disabled) {
      row.addEventListener('click', ev => { ev.stopPropagation(); closeMenu(); it.action && it.action(); });
    }
    m.appendChild(row);
  }
  return m;
}

/** Zeigt ein Kontextmenü. anchor: {x,y} oder {rect, side:'top'|'right'|'left'} */
export function showMenu(anchor, items, onClose) {
  closeMenu();
  const m = buildMenu(items);
  m.style.visibility = 'hidden';
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight;
  let x, y;
  if (anchor.rect) {
    const r = anchor.rect;
    if (anchor.side === 'right') { x = r.right + 10; y = r.top + r.height / 2 - h / 2; }
    else if (anchor.side === 'left') { x = r.left - w - 10; y = r.top + r.height / 2 - h / 2; }
    else { x = r.left + r.width / 2 - w / 2; y = r.top - h - 12; }
  } else { x = anchor.x; y = anchor.y; }
  x = Math.max(6, Math.min(x, innerWidth - w - 6));
  y = Math.max(6, Math.min(y, innerHeight - h - 6));
  m.style.left = x + 'px'; m.style.top = y + 'px';
  m.style.visibility = '';
  openMenuEl = m;
  menuCloseCb = onClose || null;
  return m;
}

document.addEventListener('pointerdown', e => {
  if (openMenuEl && !openMenuEl.contains(e.target)) closeMenu();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenuEl) { e.stopPropagation(); closeMenu(); } }, true);

// ------------------------------------------------------------ kleine Meldung

export function toast(msg, ms = 2200) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function debounce(fn, ms) {
  let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); };
}

// Rechtsklick-Standardmenü des WebViews unterdrücken
document.addEventListener('contextmenu', e => {
  if (!e.target.closest('input, textarea')) e.preventDefault();
});
