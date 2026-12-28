// SlaxxSTARTER – gemeinsame Funktionen für Leiste, Startmenü und Manager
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

// Betriebssystem ('linux' | 'macos') – für passende Texte und Befehle
export let OS = 'linux';
let platformPromise = null;
export function platform() {
  if (!platformPromise) {
    platformPromise = invoke('app_info').then(i => {
      OS = i.os === 'macos' ? 'macos' : 'linux';
      document.documentElement.dataset.os = OS;
      return i;
    }).catch(() => ({}));
  }
  return platformPromise;
}
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'de';
  document.documentElement.lang = lang;
  translateDom();
}
export function t(key, vars) {
  const mac = OS === 'macos' ? key + '@mac' : null;
  let s = (mac && ((STR[lang] && STR[lang][mac]) ?? STR.de[mac])) ?? (STR[lang] && STR[lang][key]) ?? STR.de[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
export function translateDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ------------------------------------------------------------ Konfiguration

export const DEFAULT_SETTINGS = {
  side: 'left',       // 'left' | 'right' | 'free' (mit der Maus verschoben)
  posX: null,
  posY: null,
  lockPos: false,
  widthPct: 15,
  theme: 'auto',
  lang: 'de',
  hotkey: 'Ctrl+Alt+Space',
  autostart: false,
  sortByName: false,  // Startmenü: Programme alphabetisch statt eigener Reihenfolge
  viewMode: 'icons',  // Startmenü: 'icons' (große Symbole) | 'list' (Liste mit kleinen Symbolen)
};

export const COLORS = ['#e0457b', '#ff8a3d', '#2fb9c9', '#7c6cf0', '#3d8bff', '#34d399',
  '#facc15', '#f472b6', '#a3e635', '#fb7185', '#94a3b8', '#2dd4bf'];

export const DEFAULT_CATS = [
  { id: 'cat-music', name: 'Music', color: '#e0457b', glyph: 'music', fd: ['Audio', 'AudioVideo', 'Music', 'Midi', 'Mixer', 'Sequencer', 'Player', 'Video'] },
  { id: 'cat-gfx', name: 'GFX', color: '#ff8a3d', glyph: 'gfx', fd: ['Graphics', '2DGraphics', '3DGraphics', 'RasterGraphics', 'VectorGraphics', 'Photography'] },
  { id: 'cat-tools', name: 'Tools', color: '#2fb9c9', glyph: 'tools', fd: ['Utility', 'System', 'Settings', 'Development', 'Office', 'Network', 'FileManager'] },
  { id: 'cat-c64', name: 'C64', color: '#7c6cf0', glyph: 'c64', fd: ['Emulator'] },
];

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function appFromDesktop(d, category = '') {
  return {
    id: uid(), name: d.name, exec: d.exec, icon: d.icon || '', desktop: d.path || '',
    desktopId: d.id || '', terminal: !!d.terminal, comment: d.comment || '', category, customExec: false,
  };
}

export function guessCategory(cfg, fdCats, name = '') {
  if (/vice|c64|x64|commodore|goattracker|\bsid/i.test(name)) {
    const c64 = cfg.categories.find(c => c.glyph === 'c64');
    if (c64) return c64.id;
  }
  const list = fdCats || [];
  for (const c of cfg.categories) if (c.fd && c.fd.some(k => list.includes(k))) return c.id;
  return cfg.categories[0] ? cfg.categories[0].id : '';
}

export async function buildFirstRunConfig() {
  const sys = await platform().then(i => i.lang || '');
  const l = (sys || navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
  return {
    version: 2,
    settings: { ...DEFAULT_SETTINGS, lang: l },
    categories: DEFAULT_CATS.map(c => ({ ...c, fd: [...c.fd] })),
    apps: [],
  };
}

export function normalizeConfig(c) {
  const cfg = c && typeof c === 'object' ? c : {};
  cfg.version = 2;
  cfg.settings = { ...DEFAULT_SETTINGS, ...(cfg.settings || {}) };
  cfg.categories = Array.isArray(cfg.categories) ? cfg.categories.filter(x => x && x.id) : [];
  cfg.apps = Array.isArray(cfg.apps) ? cfg.apps.filter(x => x && x.id) : [];
  const ids = new Set(cfg.categories.map(x => x.id));
  for (const a of cfg.apps) if (!ids.has(a.category)) a.category = cfg.categories[0] ? cfg.categories[0].id : '';
  return cfg;
}

export async function loadConfig() {
  await platform();
  let c = await invoke('get_config');
  if (!c) c = await invoke('init_config', { config: await buildFirstRunConfig() });
  return normalizeConfig(c);
}
export async function saveConfig(cfg) { await invoke('save_config', { config: cfg }); }
export function onConfigChanged(cb) {
  return listen('config-changed', e => { if (!(e.payload && e.payload.from === myLabel)) cb(); });
}

export function catById(cfg, id) { return cfg.categories.find(c => c.id === id); }
export function appById(cfg, id) { return cfg.apps.find(a => a.id === id); }
export function appsIn(cfg, catId) { return cfg.apps.filter(a => a.category === catId); }
export function deleteApp(cfg, id) { cfg.apps = cfg.apps.filter(a => a.id !== id); }
/** Kategorie löschen – ihre Apps wandern in die erste verbleibende Kategorie. */
export function deleteCategory(cfg, id) {
  cfg.categories = cfg.categories.filter(c => c.id !== id);
  const fallback = cfg.categories[0] ? cfg.categories[0].id : '';
  if (fallback) { for (const a of cfg.apps) if (a.category === id) a.category = fallback; }
  else cfg.apps = cfg.apps.filter(a => a.category !== id);
}
export function addCategory(cfg, name, color) {
  const used = new Set(cfg.categories.map(c => c.color));
  const cat = { id: 'cat-' + uid(), name, color: color || COLORS.find(c => !used.has(c)) || COLORS[0] };
  cfg.categories.push(cat);
  return cat;
}
/** App vor/nach eine andere schieben (übernimmt deren Kategorie). */
export function moveApp(cfg, appId, targetId, after) {
  if (appId === targetId) return;
  const from = cfg.apps.findIndex(a => a.id === appId);
  if (from < 0) return;
  const [m] = cfg.apps.splice(from, 1);
  const target = cfg.apps.find(a => a.id === targetId);
  if (!target) { cfg.apps.splice(from, 0, m); return; }
  m.category = target.category;
  cfg.apps.splice(cfg.apps.indexOf(target) + (after ? 1 : 0), 0, m);
}
/** App ans Ende einer Kategorie verschieben. */
export function moveAppToCategory(cfg, appId, catId) {
  const from = cfg.apps.findIndex(a => a.id === appId);
  if (from < 0) return;
  const [m] = cfg.apps.splice(from, 1);
  m.category = catId;
  cfg.apps.push(m);
}

// ------------------------------------------------------------ Kategorie-Symbole

const GLYPHS = {
  music: '<path d="M9 18V6l10-2v12" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6" fill="#fff"/><circle cx="16.5" cy="16" r="2.6" fill="#fff"/>',
  gfx: '<path d="M14.5 4.5l5 5L10 19H5v-5z" fill="#fff"/><path d="M13 6l5 5" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>',
  tools: '<path d="M20 7.5a4.5 4.5 0 0 1-6.2 4.2L7 18.5a1.8 1.8 0 0 1-2.5-2.5l6.8-6.8A4.5 4.5 0 0 1 16.5 3l-2.6 2.6.5 2.5 2.5.5z" fill="#fff"/>',
  c64: '<text x="12" y="16.3" text-anchor="middle" font-family="Montserrat,Ubuntu,sans-serif" font-weight="800" font-size="10.5" fill="#fff">64</text>',
};
export function catBadge(cat, size = 30) {
  const g = GLYPHS[cat.glyph];
  const inner = g || `<text x="12" y="16.5" text-anchor="middle" font-family="Montserrat,Ubuntu,sans-serif" font-weight="800" font-size="12" fill="#fff">${esc((cat.name || '?').slice(0, 1).toUpperCase())}</text>`;
  const s = Math.round(size * 0.66);
  return `<span class="cat-badge" style="--c:${esc(cat.color || '#7c6cf0')};width:${size}px;height:${size}px"><svg viewBox="0 0 24 24" width="${s}" height="${s}">${inner}</svg></span>`;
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

// ------------------------------------------------------------ App-Symbole

export const FALLBACK_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3a78"/><stop offset="1" stop-color="#0a1633"/></linearGradient></defs><rect x="4" y="4" width="56" height="56" rx="14" fill="url(#g)"/><g fill="#cfe0ff"><rect x="16" y="16" width="13" height="13" rx="3"/><rect x="35" y="16" width="13" height="13" rx="3"/><rect x="16" y="35" width="13" height="13" rx="3"/><rect x="35" y="35" width="13" height="13" rx="3"/></g></svg>`);

const iconCache = new Map();
export function iconSrc(name) {
  if (!name) return Promise.resolve(FALLBACK_ICON);
  if (name.startsWith('data:')) return Promise.resolve(name);
  if (!iconCache.has(name)) iconCache.set(name, invoke('get_icon', { name }).then(u => u || FALLBACK_ICON).catch(() => FALLBACK_ICON));
  return iconCache.get(name);
}
export function setIcon(img, name) {
  img.draggable = false;
  img.alt = '';
  img.dataset.iconName = name || '';
  iconSrc(name).then(u => { if (img.dataset.iconName === (name || '')) img.src = u; });
}
export function clearIconCache() { iconCache.clear(); }

export async function launchApp(app) {
  const useDesktop = app.desktop && !app.customExec;
  return invoke('launch_app', { desktop: useDesktop ? app.desktop : null, exec: app.exec || '', terminal: !!app.terminal });
}

// ------------------------------------------------------------ Drag & Drop von außen

export async function appsFromPaths(paths) {
  const out = [];
  const opener = OS === 'macos' ? 'open ' : 'xdg-open ';
  for (const raw of paths || []) {
    if (!raw) continue;
    const p = raw.replace(/\/+$/, '');
    if (p.endsWith('.desktop') || (OS === 'macos' && p.endsWith('.app'))) {
      const d = await invoke('read_desktop_file', { path: p, lang }).catch(() => null);
      if (d) out.push(appFromDesktop(d));
      continue;
    }
    const info = await invoke('path_info', { path: p }).catch(() => null);
    if (!info || !info.exists) continue;
    const q = "'" + p.replace(/'/g, "'\\''") + "'";
    if (info.isDir) out.push(appFromDesktop({ name: info.name, exec: opener + q, icon: 'folder' }));
    else if (info.executable || /\.appimage$/i.test(p)) out.push(appFromDesktop({ name: info.stem.replace(/[-_.]x86_64$/i, ''), exec: q, icon: 'application-x-executable' }));
    else out.push(appFromDesktop({ name: info.name, exec: opener + q, icon: 'text-x-generic' }));
  }
  return out;
}

/** Fügt Apps aus Pfaden in eine Kategorie ein. Gibt die Anzahl neuer Apps zurück. */
export async function addPathsToConfig(cfg, paths, category) {
  const found = await appsFromPaths(paths);
  let n = 0;
  for (const app of found) {
    const existing = cfg.apps.find(a => (app.desktopId && a.desktopId === app.desktopId) || (!app.desktopId && a.exec === app.exec));
    if (existing) { if (existing.category !== category) moveAppToCategory(cfg, existing.id, category); continue; }
    app.category = category;
    cfg.apps.push(app);
    n++;
  }
  return n;
}

// ------------------------------------------------------------ Kontextmenü

let openMenuEl = null;
export function closeMenu() { if (openMenuEl) { openMenuEl.remove(); openMenuEl = null; } }
export function menuIsOpen() { return !!openMenuEl; }

function buildMenu(items, cls = '') {
  const m = document.createElement('div');
  m.className = 'ctx-menu ' + cls;
  for (const it of items) {
    if (!it) continue;
    if (it.sep) { m.appendChild(Object.assign(document.createElement('div'), { className: 'ctx-sep' })); continue; }
    if (it.header) { const h = document.createElement('div'); h.className = 'ctx-header'; h.textContent = it.header; m.appendChild(h); continue; }
    const row = document.createElement('div');
    row.className = 'ctx-item' + (it.disabled ? ' disabled' : '') + (it.danger ? ' danger' : '') + (it.submenu ? ' has-sub' : '');
    const check = document.createElement('span');
    check.className = 'ctx-check';
    check.textContent = it.checked ? '✓' : '';
    if (it.color) check.innerHTML = `<i class="ctx-color" style="background:${esc(it.color)}"></i>`;
    const lbl = document.createElement('span'); lbl.className = 'ctx-label'; lbl.textContent = it.label;
    row.append(check, lbl);
    if (it.submenu) {
      const arrow = document.createElement('span'); arrow.className = 'ctx-arrow'; arrow.textContent = '›'; row.appendChild(arrow);
      const sub = buildMenu(it.submenu, 'ctx-sub');
      row.appendChild(sub);
      row.addEventListener('mouseenter', () => {
        sub.style.display = 'block';
        const r = row.getBoundingClientRect();
        let left = r.width - 4, top = -6;
        if (r.right + sub.offsetWidth > innerWidth - 4) left = -sub.offsetWidth + 4;
        if (r.top + sub.offsetHeight > innerHeight - 4) top = innerHeight - 4 - sub.offsetHeight - r.top;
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

export function showMenu(anchor, items) {
  closeMenu();
  const m = buildMenu(items);
  m.style.visibility = 'hidden';
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(anchor.x, innerWidth - w - 6)) + 'px';
  m.style.top = Math.max(6, Math.min(anchor.y, innerHeight - h - 6)) + 'px';
  m.style.visibility = '';
  openMenuEl = m;
  return m;
}
document.addEventListener('pointerdown', e => { if (openMenuEl && !openMenuEl.contains(e.target)) closeMenu(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenuEl) { e.stopPropagation(); closeMenu(); } }, true);

// ------------------------------------------------------------ Kleinkram

export function toast(msg, ms = 2200) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}
export function debounce(fn, ms) { let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); }; }

document.addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
