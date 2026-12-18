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
  el.innerHTML = `<img><span class="nm">${esc(app.name)}</span>` + (showCat ? `<span class="sub">${esc((catById(cfg, app.category) || {}).name || '')}</span>` : '');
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

function render() {
  if (!catById(cfg, current)) current = cfg.categories[0] ? cfg.categories[0].id : null;
  renderCats();
  appsEl.innerHTML = '';
  kbIndex = -1;
  const q = search.value.trim().toLowerCase();
  if (q) {
    visible = cfg.apps.filter(a => a.name.toLowerCase().includes(q) || (a.comment || '').toLowerCase().includes(q));
    appsEl.innerHTML = `<h3>${esc(t('menu.results'))}</h3>`;
    if (!visible.length) { appsEl.innerHTML += `<div class="empty">${esc(t('menu.noResults', { q: search.value }))}</div>`; return; }
    const g = document.createElement('div'); g.className = 'grid';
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
  visible = appsIn(cfg, c.id);
  appsEl.innerHTML = `<h3>${catBadge(c, 18)}${esc(c.name)}</h3>`;
  if (!visible.length) {
    appsEl.innerHTML += `<div class="empty">${esc(t('menu.empty', { cat: c.name }))}<br><button class="btn primary" id="go">＋ ${esc(t('menu.addApps'))}</button></div>`;
    appsEl.querySelector('#go').onclick = () => invoke('open_manager', { page: 'apps', category: c.id });
    return;
  }
  const g = document.createElement('div'); g.className = 'grid';
  visible.forEach(a => g.appendChild(tile(a, false)));
  appsEl.appendChild(g);
}

async function open(app, el) {
  if (el) el.classList.add('launching');
  try { await launchApp(app); } catch (e) { console.error(e); toast(t('menu.launchFailed') + ' ' + String(e).slice(0, 120), 4500); return; }
  setTimeout(hide, 160);
}

function hide() {
  closeMenu();
  body.classList.remove('show');
  invoke('hide_menu');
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
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const tiles = appsEl.querySelectorAll('.tile');
    if (!tiles.length) return;
    e.preventDefault();
    kbIndex = Math.max(0, Math.min(tiles.length - 1, kbIndex + (e.key === 'ArrowRight' ? 1 : -1)));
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
  if (!(e.payload && e.payload.open)) { body.classList.remove('show'); return; }
  shownAt = Date.now();
  body.classList.add('nohover');
  search.value = '';
  render();
  requestAnimationFrame(() => body.classList.add('show'));
  setTimeout(() => search.focus(), 60);
});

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
