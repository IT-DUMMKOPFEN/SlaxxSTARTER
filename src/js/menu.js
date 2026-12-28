// SlaxxSTARTER – Startmenü
import {
  invoke, listen, currentWindow, currentWebview, loadConfig, saveConfig, onConfigChanged, setLang, t, esc,
  applyTheme, setIcon, launchApp, catById, appsIn, catBadge, deleteApp, moveAppToCategory, showMenu, closeMenu,
  menuIsOpen, addPathsToConfig, toast,
} from './common.js';
import { confirmDialog, modalOpen } from './dialogs.js';

const body = document.body;
const catsEl = document.getElementById('cats');
const appsEl = document.getElementById('apps');
const search = document.getElementById('search');

let cfg = null;
let current = null;
let shownAt = 0;
let hoverTimer = null;
let visible = [];
let kbIndex = -1;

const save = () => saveConfig(cfg).catch(console.error);

function renderCats() {
  catsEl.innerHTML = '';
  for (const c of cfg.categories) {
    const row = document.createElement('div');
    row.className = 'cat' + (c.id === current && !search.value ? ' sel' : '');
    row.dataset.cat = c.id;
    row.innerHTML = `${catBadge(c, 30)}<span class="nm">${esc(c.name)}</span><span class="cnt">${appsIn(cfg, c.id).length}</span><span class="arr">›</span>`;
    row.addEventListener('mouseenter', () => {
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => select(c.id), search.value ? 0 : 90);
    });
    row.addEventListener('click', () => select(c.id));
    row.addEventListener('contextmenu', e => {
      e.preventDefault();
      showMenu({ x: e.clientX, y: e.clientY }, [
        { header: c.name },
        { label: t('menu.addApps'), action: () => invoke('open_manager', { page: 'apps', category: c.id }) },
        { label: t('menu.editCats'), action: () => invoke('open_manager', { page: 'apps', category: c.id }) },
      ]);
    });
    catsEl.appendChild(row);
  }
}

function select(id) {
  if (current === id && !search.value) return;
  search.value = '';
  current = id;
  render();
}

function tile(app, showCat) {
  const el = document.createElement('div');
  el.className = 'tile';
  el.title = app.comment ? `${app.name} – ${app.comment}` : app.name;
  el.innerHTML = `<img><span class="nm">${esc(app.name)}</span>` + (showCat
    ? `<span class="sub">${esc((catById(cfg, app.category) || {}).name || '')}</span>`
    : `<span class="desc">${esc(app.comment || '')}</span>`);
  setIcon(el.querySelector('img'), app.icon);
  el.addEventListener('click', () => open(app, el));
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    showMenu({ x: e.clientX, y: e.clientY }, [
      { header: app.name },
      { label: t('menu.open'), action: () => open(app, el) },
      { label: t('menu.edit'), action: () => invoke('open_manager', { page: 'apps', category: app.category }) },
      { label: t('menu.moveTo'), submenu: cfg.categories.map(c => ({ label: c.name, color: c.color, checked: c.id === app.category, action: () => { moveAppToCategory(cfg, app.id, c.id); save(); render(); } })) },
      { sep: true },
      { label: t('menu.remove'), danger: true, action: async () => {
        if (!await confirmDialog(t('app.confirmDelete', { name: app.name }), t('btn.delete'))) return;
        deleteApp(cfg, app.id); save(); render();
      } },
    ]);
  });
  return el;
}

const VIEW_ICONS = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>';
const VIEW_LIST = '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="3" height="3" rx=".5"/><rect x="4" y="11" width="3" height="3" rx=".5"/><rect x="4" y="17" width="3" height="3" rx=".5"/><path d="M10 6.5h10M10 12.5h10M10 18.5h10"/></svg>';

/** Apps in Anzeige-Reihenfolge: eigene Reihenfolge oder alphabetisch. */
function ordered(list) {
  if (!cfg.settings.sortByName) return list;
  const loc = cfg.settings.lang === 'en' ? 'en' : 'de';
  return [...list].sort((a, b) => a.name.localeCompare(b.name, loc, { numeric: true, sensitivity: 'base' }));
}

function newGrid() {
  const g = document.createElement('div');
  g.className = 'grid' + (cfg.settings.viewMode === 'list' ? ' list' : '');
  return g;
}

function updateFooter() {
  const sortBtn = document.getElementById('mSort');
  const viewBtn = document.getElementById('mView');
  sortBtn.classList.toggle('on', !!cfg.settings.sortByName);
  const list = cfg.settings.viewMode === 'list';
  viewBtn.innerHTML = list ? VIEW_ICONS : VIEW_LIST;
  viewBtn.title = list ? t('menu.viewIcons') : t('menu.viewList');
}

function render() {
  updateFooter();
  if (!catById(cfg, current)) current = cfg.categories[0] ? cfg.categories[0].id : null;
  renderCats();
  appsEl.innerHTML = '';
  kbIndex = -1;
  const q = search.value.trim().toLowerCase();
  if (q) {
    visible = ordered(cfg.apps.filter(a => a.name.toLowerCase().includes(q) || (a.comment || '').toLowerCase().includes(q)));
    appsEl.innerHTML = `<h3>${esc(t('menu.results'))}</h3>`;
    if (!visible.length) { appsEl.innerHTML += `<div class="empty">${esc(t('menu.noResults', { q: search.value }))}</div>`; return; }
    const g = newGrid();
    visible.forEach(a => g.appendChild(tile(a, true)));
    appsEl.appendChild(g);
    return;
  }
  const c = catById(cfg, current);
  if (!c) {
    visible = [];
    appsEl.innerHTML = `<div class="empty">${esc(t('menu.noCats'))}<br><button class="btn primary" id="go">${esc(t('menu.manage'))}</button></div>`;
    appsEl.querySelector('#go').onclick = () => invoke('open_manager', { page: 'apps', category: null });
    return;
  }
  visible = ordered(appsIn(cfg, c.id));
  appsEl.innerHTML = `<h3>${catBadge(c, 18)}${esc(c.name)}</h3>`;
  if (!visible.length) {
    appsEl.innerHTML += `<div class="empty">${esc(t('menu.empty', { cat: c.name }))}<br><button class="btn primary" id="go">＋ ${esc(t('menu.addApps'))}</button></div>`;
    appsEl.querySelector('#go').onclick = () => invoke('open_manager', { page: 'apps', category: c.id });
    return;
  }
  const g = newGrid();
  visible.forEach(a => g.appendChild(tile(a, false)));
  appsEl.appendChild(g);
}

async function open(app, el) {
  if (el) el.classList.add('launching');
  try { await launchApp(app); } catch (e) { console.error(e); toast(t('menu.launchFailed') + ' ' + String(e).slice(0, 120), 4500); return; }
  setTimeout(hide, 120);
}

/** Ansicht in den Ausgangszustand bringen (ohne Hervorhebungen, ohne Suche). */
function resetView() {
  closeMenu();
  body.classList.add('nohover');
  document.querySelectorAll('.tile.kb, .tile.launching').forEach(n => n.classList.remove('kb', 'launching'));
  kbIndex = -1;
  if (search.value) { search.value = ''; if (cfg) render(); }
}

function hide() {
  // erst sauber zeichnen, dann ausblenden: macOS zeigt beim nächsten Öffnen
  // kurz das zuletzt gezeichnete Bild – das soll schon das richtige sein
  resetView();
  body.classList.remove('show');
  requestAnimationFrame(() => requestAnimationFrame(() => invoke('hide_menu')));
}

// ------------------------------------------------------------ Tastatur, Fokus

search.addEventListener('input', render);
document.addEventListener('mousemove', () => body.classList.remove('nohover'));
document.addEventListener('keydown', e => {
  if (modalOpen()) return;
  if (e.key === 'Escape') { e.preventDefault(); if (menuIsOpen()) closeMenu(); else if (search.value) { search.value = ''; render(); } else hide(); return; }
  if (e.key === 'Enter') { e.preventDefault(); const a = visible[kbIndex >= 0 ? kbIndex : 0]; if (a) open(a, appsEl.querySelectorAll('.tile')[Math.max(0, kbIndex)]); return; }
  if (!search.value && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    const i = cfg.categories.findIndex(c => c.id === current);
    const n = cfg.categories[(i + (e.key === 'ArrowDown' ? 1 : -1) + cfg.categories.length) % cfg.categories.length];
    if (n) { current = n.id; render(); }
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || (search.value && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))) {
    const tiles = appsEl.querySelectorAll('.tile');
    if (!tiles.length) return;
    e.preventDefault();
    const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    kbIndex = Math.max(0, Math.min(tiles.length - 1, kbIndex + (fwd ? 1 : -1)));
    tiles[kbIndex].scrollIntoView({ block: 'nearest' });
    tiles.forEach((tl, i) => tl.classList.toggle('kb', i === kbIndex));
    return;
  }
  if (document.activeElement !== search && e.key.length === 1 && !e.ctrlKey && !e.altKey) search.focus();
});

currentWindow.onFocusChanged(({ payload: focused }) => {
  if (focused) return;
  setTimeout(() => {
    if (Date.now() - shownAt < 500 || modalOpen() || window.__pickerBusy) return;
    currentWindow.isVisible().then(v => { if (v) hide(); });
  }, 120);
});

listen('menu-visibility', e => {
  if (!(e.payload && e.payload.open)) {
    // schon beim Schließen für das nächste Öffnen vorbereiten: so zeigt das
    // Fenster beim Einblenden sofort den richtigen Inhalt (kein Blinken)
    body.classList.remove('show');
    if (search.value) { search.value = ''; if (cfg) render(); }
    return;
  }
  shownAt = Date.now();
  body.classList.add('nohover', 'show');
  if (search.value) { search.value = ''; render(); }
  setTimeout(() => search.focus(), 60);
});

document.getElementById('mSort').onclick = () => {
  cfg.settings.sortByName = !cfg.settings.sortByName;
  save(); render();
  toast(cfg.settings.sortByName ? t('menu.sortOn') : t('menu.sortOff'), 1600);
};
document.getElementById('mView').onclick = () => {
  cfg.settings.viewMode = cfg.settings.viewMode === 'list' ? 'icons' : 'list';
  save(); render();
};
document.getElementById('mManage').onclick = () => invoke('open_manager', { page: 'apps', category: current });
document.getElementById('mSettings').onclick = () => invoke('open_manager', { page: 'settings', category: null });
document.getElementById('mHelp').onclick = () => invoke('open_manager', { page: 'help', category: null });

// ------------------------------------------------------------ Programme hineinziehen

if (currentWebview) {
  currentWebview.onDragDropEvent(async ev => {
    const p = ev.payload;
    const dpr = window.devicePixelRatio || 1;
    document.querySelectorAll('.drop').forEach(n => n.classList.remove('drop'));
    let target = current;
    if (p.position) {
      const el = document.elementFromPoint(p.position.x / dpr, p.position.y / dpr);
      const row = el && el.closest('.cat');
      if (row) target = row.dataset.cat;
      if (p.type !== 'drop' && p.type !== 'leave') (row || appsEl).classList.add('drop');
    }
    if (p.type === 'drop' && target) {
      document.querySelectorAll('.drop').forEach(n => n.classList.remove('drop'));
      const n = await addPathsToConfig(cfg, p.paths || [], target);
      current = target;
      await save();
      render();
      toast(t('mgr.added', { n, cat: (catById(cfg, target) || {}).name || '' }));
    }
  }).catch(() => {});
}

async function reload() {
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  applyTheme(cfg.settings);
  render();
}

reload().then(() => {
  onConfigChanged(reload);
  setInterval(() => applyTheme(cfg.settings), 60000);
}).catch(console.error);
