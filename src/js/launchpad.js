// SlaxxSTARTER – Launchpad
import {
  invoke, listen, currentWindow, currentWebview, loadConfig, saveConfig, onConfigChanged, setLang, t, esc,
  applyTheme, setIcon, launchApp, catById, appById, inDock, toggleDock, deleteApp, deleteCategory, addCategory,
  showMenu, closeMenu, menuIsOpen, addPathsToConfig, toast,
} from './common.js';
import { appEditor, importDialog, confirmDialog, categoryDialog, modalOpen } from './dialogs.js';

const body = document.body;
const grid = document.getElementById('grid');
const tabs = document.getElementById('tabs');
const search = document.getElementById('search');
const hint = document.getElementById('hint');
const ghost = document.getElementById('lpghost');

let cfg = null;
let current = '__all';
let editMode = false;
let shownAt = 0;
let press = null, drag = null;
let visibleList = [];

const save = () => saveConfig(cfg).catch(e => console.error(e));

// ------------------------------------------------------------ Anzeige

function hasUncategorized() { return cfg.apps.some(a => !a.category); }

function renderTabs() {
  tabs.innerHTML = '';
  const mk = (id, name, color, count) => {
    const b = document.createElement('div');
    b.className = 'tab' + (current === id && !search.value ? ' active' : '');
    b.dataset.cat = id;
    b.innerHTML = (color ? `<i style="background:${esc(color)}"></i>` : '') + `<span>${esc(name)}</span>` + (count != null ? `<span class="cnt">${count}</span>` : '');
    b.addEventListener('click', () => { if (drag) return; current = id; search.value = ''; render(); });
    b.addEventListener('dblclick', () => { if (catById(cfg, id)) editCategory(id); });
    b.addEventListener('contextmenu', e => { e.preventDefault(); tabMenu(id, e); });
    tabs.appendChild(b);
  };
  mk('__all', t('lp.all'), null, cfg.apps.length);
  for (const c of cfg.categories) mk(c.id, c.name, c.color || '#888', cfg.apps.filter(a => a.category === c.id).length);
  if (hasUncategorized()) mk('__none', t('cat.none'), '#777', cfg.apps.filter(a => !a.category).length);
  const add = document.createElement('div');
  add.className = 'tab add';
  add.title = t('lp.newCategory');
  add.textContent = '+';
  add.addEventListener('click', newCategory);
  tabs.appendChild(add);
}

function tileEl(app) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  tile.dataset.id = app.id;
  tile.innerHTML = `<div class="ic"><img><span class="del" title="${esc(t('btn.delete'))}">✕</span></div><div class="nm">${esc(app.name)}</div>`;
  setIcon(tile.querySelector('img'), app.icon);
  tile.title = app.comment ? `${app.name} – ${app.comment}` : app.name;
  tile.addEventListener('pointerdown', e => onTileDown(e, app, tile));
  tile.addEventListener('contextmenu', e => { e.preventDefault(); tileMenu(app, e); });
  tile.querySelector('.del').addEventListener('pointerdown', e => e.stopPropagation());
  tile.querySelector('.del').addEventListener('click', e => { e.stopPropagation(); removeApp(app); });
  return tile;
}

function addTile(category) {
  const tile = document.createElement('div');
  tile.className = 'tile add-tile';
  tile.innerHTML = `<div class="ic">+</div><div class="nm">${esc(t('lp.addApp'))}</div>`;
  tile.addEventListener('click', e => { e.stopPropagation(); addMenu(e, category); });
  return tile;
}

function tilesFor(list, category) {
  const wrap = document.createElement('div');
  wrap.className = 'tiles';
  for (const a of list) wrap.appendChild(tileEl(a));
  if (editMode && category !== undefined) wrap.appendChild(addTile(category));
  return wrap;
}

function dockSpace() {
  const S = cfg.settings;
  const lp = document.getElementById('lp');
  const room = (S.autohide ? 0 : (S.iconSize || 52) + 26) + 'px';
  lp.style.paddingBottom = S.position === 'bottom' ? room : '0';
  lp.style.paddingLeft = S.position === 'left' ? room : '0';
  lp.style.paddingRight = S.position === 'right' ? room : '0';
}

function render() {
  dockSpace();
  if (current !== '__all' && current !== '__none' && !catById(cfg, current)) current = '__all';
  if (current === '__none' && !hasUncategorized()) current = '__all';
  body.classList.toggle('edit', editMode);
  renderTabs();
  grid.innerHTML = '';
  const q = search.value.trim().toLowerCase();
  visibleList = [];
  if (q) {
    const list = cfg.apps.filter(a => a.name.toLowerCase().includes(q) || (a.comment || '').toLowerCase().includes(q) || (a.exec || '').toLowerCase().includes(q));
    visibleList = list;
    if (!list.length) grid.innerHTML = `<div class="empty">${esc(t('lp.noResults', { q: search.value }))}</div>`;
    else { const s = document.createElement('div'); s.className = 'section'; s.appendChild(tilesFor(list)); grid.appendChild(s); }
  } else if (current === '__all') {
    const groups = cfg.categories.map(c => ({ c, list: cfg.apps.filter(a => a.category === c.id) }));
    if (hasUncategorized()) groups.push({ c: { id: '', name: t('cat.none'), color: '#777' }, list: cfg.apps.filter(a => !a.category) });
    for (const g of groups) {
      if (!g.list.length && !editMode) continue;
      const s = document.createElement('div');
      s.className = 'section';
      s.dataset.cat = g.c.id;
      s.innerHTML = `<h3><i style="background:${esc(g.c.color || '#888')}"></i>${esc(g.c.name)}</h3>`;
      s.appendChild(tilesFor(g.list, g.c.id));
      grid.appendChild(s);
      visibleList.push(...g.list);
    }
    if (!cfg.apps.length) grid.innerHTML = `<div class="empty">${t('lp.emptyAll')}</div>`;
  } else {
    const catId = current === '__none' ? '' : current;
    const list = cfg.apps.filter(a => (a.category || '') === catId);
    visibleList = list;
    const s = document.createElement('div');
    s.className = 'section';
    s.dataset.cat = catId;
    if (!list.length && !editMode) s.innerHTML = `<div class="empty">${esc(t('lp.emptyCat'))}</div>`;
    s.appendChild(tilesFor(list, catId));
    grid.appendChild(s);
  }
  hint.textContent = editMode ? t('lp.hintEdit') : t('lp.hint');
}

// ------------------------------------------------------------ Öffnen / Schließen

function hideLp() {
  closeMenu();
  body.classList.remove('show');
  setEdit(false);
  invoke('hide_launchpad');
}

function setEdit(on) {
  if (editMode === on) return;
  editMode = on;
  render();
}

listen('launchpad-open', e => {
  shownAt = Date.now();
  const cat = e.payload && e.payload.category;
  if (cat) current = cat === '__none' ? '__none' : cat;
  search.value = '';
  editMode = false;
  render();
  requestAnimationFrame(() => body.classList.add('show'));
  setTimeout(() => search.focus(), 60);
});

currentWindow.onFocusChanged(({ payload: focused }) => {
  if (focused) return;
  setTimeout(() => {
    if (Date.now() - shownAt < 500) return;
    if (modalOpen() || window.__pickerBusy || drag) return;
    currentWindow.isVisible().then(v => { if (v) hideLp(); });
  }, 120);
});

document.getElementById('lp').addEventListener('click', e => {
  if (e.target.closest('.tile, .tab, #top, .ctx-menu')) return;
  if (editMode) setEdit(false);
  else hideLp();
});

document.getElementById('btnClose').onclick = e => { e.stopPropagation(); hideLp(); };
document.getElementById('btnEdit').onclick = e => { e.stopPropagation(); setEdit(!editMode); };
document.getElementById('btnSettings').onclick = e => { e.stopPropagation(); invoke('open_settings', { page: null, appId: null }); };
document.getElementById('btnAdd').onclick = e => { e.stopPropagation(); addMenu(e, current.startsWith('__') ? (current === '__none' ? '' : undefined) : current); };

search.addEventListener('input', render);
search.addEventListener('keydown', e => {
  if (e.key === 'Enter' && visibleList[0]) { e.preventDefault(); openApp(visibleList[0]); }
});

document.addEventListener('keydown', e => {
  if (modalOpen()) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (menuIsOpen()) closeMenu();
    else if (editMode) setEdit(false);
    else if (search.value) { search.value = ''; render(); }
    else hideLp();
    return;
  }
  if (document.activeElement !== search && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) search.focus();
});

// ------------------------------------------------------------ Aktionen

async function openApp(app) {
  try { await launchApp(app); } catch (err) { toast(t('lp.launchFailed')); console.error(err); return; }
  hideLp();
}

async function editApp(app) {
  const r = await appEditor(cfg, app);
  if (r) { await save(); render(); }
}

async function removeApp(app) {
  if (!await confirmDialog(t('app.confirmDelete', { name: app.name }), t('btn.delete'))) return;
  deleteApp(cfg, app.id);
  await save();
  render();
}

async function newCategory() {
  const r = await categoryDialog(null);
  if (!r) return;
  const c = addCategory(cfg, r.name);
  c.color = r.color;
  current = c.id;
  await save();
  render();
}

async function editCategory(id) {
  const c = catById(cfg, id);
  if (!c) return;
  const r = await categoryDialog(c);
  if (!r) return;
  c.name = r.name; c.color = r.color;
  await save();
  render();
}

function moveCategory(id, dir) {
  const i = cfg.categories.findIndex(c => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= cfg.categories.length) return;
  [cfg.categories[i], cfg.categories[j]] = [cfg.categories[j], cfg.categories[i]];
  save(); render();
}

function addMenu(e, category) {
  showMenu({ x: e.clientX - 100, y: e.clientY + 14 }, [
    { label: t('lp.importApps'), action: async () => { const n = await importDialog(cfg, { category }); if (n) { await save(); render(); toast(t('imp.done', { n })); } } },
    { label: t('lp.newApp'), action: async () => { const r = await appEditor(cfg, null, { category: category || '' }); if (r) { await save(); render(); } } },
    { sep: true },
    { label: t('lp.newCategory'), action: newCategory },
  ]);
}

function tileMenu(app, e) {
  const pinned = inDock(cfg, 'app', app.id);
  showMenu({ x: e.clientX, y: e.clientY }, [
    { header: app.name },
    { label: t('dock.open'), action: () => openApp(app) },
    { label: t('dock.edit'), action: () => editApp(app) },
    { label: pinned ? t('dock.removeFromDock') : t('dock.addToDock'), action: () => { toggleDock(cfg, 'app', app.id); save(); } },
    {
      label: t('lp.moveTo'), submenu: [
        ...cfg.categories.map(c => ({ label: c.name, color: c.color, checked: app.category === c.id, action: () => { app.category = c.id; save(); render(); } })),
        { sep: true },
        { label: t('cat.none'), checked: !app.category, action: () => { app.category = ''; save(); render(); } },
      ],
    },
    { sep: true },
    { label: t('btn.delete'), danger: true, action: () => removeApp(app) },
  ]);
}

function tabMenu(id, e) {
  const c = catById(cfg, id);
  if (!c) {
    showMenu({ x: e.clientX, y: e.clientY }, [{ label: t('lp.newCategory'), action: newCategory }]);
    return;
  }
  const idx = cfg.categories.indexOf(c);
  showMenu({ x: e.clientX, y: e.clientY }, [
    { header: c.name },
    { label: t('cat.edit'), action: () => editCategory(id) },
    { label: t('cat.inDock'), checked: inDock(cfg, 'cat', id), action: () => { toggleDock(cfg, 'cat', id); save(); } },
    { label: t('cat.moveLeft'), disabled: idx <= 0, action: () => moveCategory(id, -1) },
    { label: t('cat.moveRight'), disabled: idx >= cfg.categories.length - 1, action: () => moveCategory(id, 1) },
    { sep: true },
    { label: t('cat.delete'), danger: true, action: async () => {
      if (!await confirmDialog(t('cat.confirmDelete', { name: c.name }), t('btn.delete'))) return;
      deleteCategory(cfg, id); save(); render();
    } },
  ]);
}

// ------------------------------------------------------------ Klicken, lange drücken, ziehen

function onTileDown(e, app, tile) {
  if (e.button !== 0) return;
  e.preventDefault();
  closeMenu();
  press = { app, tile, x: e.clientX, y: e.clientY, id: e.pointerId, long: false };
  press.timer = setTimeout(() => { if (press && !drag) { press.long = true; setEdit(true); } }, 600);
  try { tile.setPointerCapture(e.pointerId); } catch { /* egal */ }
}

window.addEventListener('pointermove', e => {
  if (!press) return;
  if (!drag) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
    clearTimeout(press.timer);
    drag = { app: press.app, tile: press.tile, target: null, tab: null };
    ghost.querySelector('img').src = press.tile.querySelector('img').src;
    ghost.hidden = false;
    // nach Neuaufbau (Bearbeitungsmodus) das aktuelle Element suchen
    const live = grid.querySelector(`.tile[data-id="${CSS.escape(press.app.id)}"]`);
    if (live) { drag.tile = live; live.classList.add('dragging'); }
  }
  ghost.style.transform = `translate(${e.clientX - 40}px, ${e.clientY - 40}px)`;
  clearDropMarks();
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const tab = el && el.closest('.tab');
  const tile = el && el.closest('.tile:not(.add-tile)');
  drag.target = null; drag.tab = null;
  if (tab && tab.dataset.cat && tab.dataset.cat !== '__all') { tab.classList.add('drop-target'); drag.tab = tab.dataset.cat; }
  else if (tile && tile.dataset.id !== drag.app.id) {
    const r = tile.getBoundingClientRect();
    const after = e.clientX > r.left + r.width / 2;
    tile.classList.add(after ? 'drop-after' : 'drop-before');
    drag.target = { id: tile.dataset.id, after };
  }
});

function clearDropMarks() {
  document.querySelectorAll('.drop-before, .drop-after, .drop-target').forEach(n => n.classList.remove('drop-before', 'drop-after', 'drop-target'));
}

window.addEventListener('pointerup', async e => {
  if (!press) return;
  clearTimeout(press.timer);
  const p = press;
  press = null;
  try { p.tile.releasePointerCapture(p.id); } catch { /* egal */ }
  if (drag) {
    const d = drag;
    drag = null;
    ghost.hidden = true;
    clearDropMarks();
    let changed = false;
    if (d.tab) {
      d.app.category = d.tab === '__none' ? '' : d.tab;
      changed = true;
      toast(t('lp.moved', { name: d.app.name, cat: d.tab === '__none' ? t('cat.none') : (catById(cfg, d.tab) || {}).name }));
    } else if (d.target) {
      const target = appById(cfg, d.target.id);
      const from = cfg.apps.indexOf(d.app);
      if (target && from >= 0) {
        cfg.apps.splice(from, 1);
        let to = cfg.apps.indexOf(target) + (d.target.after ? 1 : 0);
        cfg.apps.splice(to, 0, d.app);
        if (current === '__all' && !search.value) d.app.category = target.category || '';
        changed = true;
      }
    }
    if (changed) await save();
    render();
    return;
  }
  if (p.long) return;
  if (editMode) editApp(p.app);
  else openApp(p.app);
});

window.addEventListener('pointercancel', () => {
  if (press) clearTimeout(press.timer);
  press = null;
  if (drag) { drag = null; ghost.hidden = true; clearDropMarks(); render(); }
});

// ------------------------------------------------------------ Dateien hineinziehen

if (currentWebview) {
  currentWebview.onDragDropEvent(async ev => {
    const p = ev.payload;
    if (p.type === 'enter' || p.type === 'over') body.classList.add('dropping');
    else if (p.type === 'drop') {
      body.classList.remove('dropping');
      const cat = current.startsWith('__') ? (current === '__none' ? '' : undefined) : current;
      const before = cfg.apps.length;
      await addPathsToConfig(cfg, p.paths || [], cat);
      const n = cfg.apps.length - before;
      if (n) { await save(); render(); toast(t('imp.done', { n })); }
    } else body.classList.remove('dropping');
  }).catch(() => {});
}

// ------------------------------------------------------------ Start

async function reload() {
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  applyTheme(cfg.settings);
  render();
}

reload().then(() => {
  onConfigChanged(reload);
  setInterval(() => applyTheme(cfg.settings), 60000);
}).catch(e => console.error(e));
