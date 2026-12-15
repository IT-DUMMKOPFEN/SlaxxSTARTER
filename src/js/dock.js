// SlaxxSTARTER – Dock
import {
  invoke, listen, currentWebview, loadConfig, saveConfig, onConfigChanged, setLang, t, applyTheme, setIcon,
  LAUNCHPAD_ICON, launchApp, windowsFor, appKeys, classMatches, catById, appById, showMenu, closeMenu,
  menuIsOpen, addPathsToConfig, appFromDesktop, guessCategory, toggleDock, inDock, esc,
} from './common.js';

const body = document.body;
const dockEl = document.getElementById('dock');
const stackEl = document.getElementById('stack');
const ghost = document.getElementById('ghost');
const THICK = 480;

let cfg = null, S = null;
let wins = [], winSig = '';
let installed = null, installedAt = 0;
let items = [];
let hover = false, mouseAlong = null;
let stackCat = null, stackTimer = null;
let press = null, drag = null, extDrag = null;
let hiddenAuto = false, hideTimer = null, menuLeaveTimer = null;
let lastRegion = '', placedPos = null, runningSig = '';
const cycle = {};

const vertical = () => S.position !== 'bottom';
const save = () => saveConfig(cfg).catch(e => console.error(e));

// ------------------------------------------------------------ Aufbau

function cssNum(name) { return parseFloat(getComputedStyle(body).getPropertyValue(name)) || 0; }

function render() {
  S = cfg.settings;
  body.dataset.pos = S.position;
  const size = Math.max(24, Math.min(128, S.iconSize | 0));
  body.style.setProperty('--size', size + 'px');
  body.style.setProperty('--pad', Math.round(size * 0.13 + 1) + 'px');
  body.style.setProperty('--gap', Math.round(size * 0.16) + 'px');
  body.classList.toggle('labels', !!S.showLabels);
  body.classList.toggle('indicators', !!S.showIndicators);
  dockEl.innerHTML = '';
  items = [];
  for (const ref of cfg.dock) {
    let it = null;
    if (ref.type === 'launchpad') it = { kind: 'launchpad', ref, name: t('dock.launchpad') };
    else if (ref.type === 'app') { const app = appById(cfg, ref.id); if (app) it = { kind: 'app', ref, app, name: app.name }; }
    else if (ref.type === 'cat') { const cat = catById(cfg, ref.id); if (cat) it = { kind: 'cat', ref, cat, name: cat.name }; }
    if (it) addItem(it);
  }
  renderRunning();
  updateRunning();
  applyMagnify();
  requestAnimationFrame(updateRegion);
}

function addItem(it) {
  const el = document.createElement('div');
  el.className = 'item item-' + it.kind;
  it.el = el;
  let ic;
  if (it.kind === 'cat') {
    ic = document.createElement('div');
    ic.className = 'ic stack';
    ic.style.setProperty('--cat', it.cat.color || '#888');
    for (const a of cfg.apps.filter(a => a.category === it.cat.id).slice(0, 4)) {
      const im = document.createElement('img'); setIcon(im, a.icon); ic.appendChild(im);
    }
  } else {
    ic = document.createElement('img');
    ic.className = 'ic';
    ic.draggable = false;
    if (it.kind === 'launchpad') ic.src = LAUNCHPAD_ICON;
    else setIcon(ic, it.kind === 'running' ? it.icon : it.app.icon);
  }
  const dot = document.createElement('i'); dot.className = 'dot';
  const label = document.createElement('span'); label.className = 'label'; label.textContent = it.name;
  el.append(ic, dot, label);
  el.addEventListener('pointerdown', e => onPointerDown(e, it));
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); itemMenu(it); });
  dockEl.appendChild(el);
  items.push(it);
}

// ------------------------------------------------------------ laufende Programme

async function loadInstalled() {
  if (installed && Date.now() - installedAt < 300000) return;
  try { installed = await invoke('list_desktop_apps', { lang: S.lang }); installedAt = Date.now(); } catch { installed = []; }
}

function runningGroups() {
  if (!S.showRunning) return [];
  const pinned = items.filter(i => i.kind === 'app').map(i => appKeys(i.app));
  const groups = new Map();
  for (const w of wins) {
    if (pinned.some(k => classMatches(k, w.class))) continue;
    const key = w.class.toLowerCase();
    if (!groups.has(key)) groups.set(key, { cls: w.class, wins: [] });
    groups.get(key).wins.push(w);
  }
  const out = [];
  for (const g of groups.values()) {
    const app = cfg.apps.find(a => classMatches(appKeys(a), g.cls));
    let desk = null;
    if (!app && installed) desk = installed.find(d => classMatches(appKeys({ wmClass: d.wmClass, desktopId: d.id, exec: d.exec }), g.cls));
    const inst = g.cls.split('.')[0];
    out.push({
      kind: 'running', cls: g.cls, wins: g.wins, app, desk,
      name: (app && app.name) || (desk && desk.name) || g.wins[0].title || inst,
      icon: (app && app.icon) || (desk && desk.icon) || inst.toLowerCase(),
    });
  }
  return out;
}

const sigOf = groups => groups.map(g => g.cls + ':' + ((g.app && g.app.id) || (g.desk && g.desk.id) || '')).join('|');

function renderRunning() {
  items.filter(i => i.kind === 'running' || i.kind === 'sep').forEach(i => i.el.remove());
  items = items.filter(i => i.kind !== 'running' && i.kind !== 'sep');
  const groups = runningGroups();
  runningSig = sigOf(groups);
  if (!groups.length) return;
  const sep = document.createElement('div');
  sep.className = 'sep';
  dockEl.appendChild(sep);
  items.push({ kind: 'sep', el: sep });
  for (const g of groups) addItem(g);
}

function updateRunning() {
  for (const it of items) {
    if (it.kind === 'app') {
      it.wins = windowsFor(it.app, wins);
      const run = it.wins.length > 0;
      it.el.classList.toggle('running', run);
    } else if (it.kind === 'running') {
      it.el.classList.add('running');
    }
  }
}

async function pollWindows() {
  let w;
  try { w = await invoke('list_windows'); } catch { return; }
  const sig = w.map(x => x.id + x.class).join(',');
  if (sig === winSig) return;
  winSig = sig;
  wins = w;
  if (drag || press || extDrag) return;
  let groups = runningGroups();
  if (groups.some(g => !g.app && !g.desk)) { await loadInstalled(); groups = runningGroups(); }
  if (sigOf(groups) !== runningSig) { renderRunning(); applyMagnify(); }
  updateRunning();
  updateRegion();
}

// ------------------------------------------------------------ Lupe

function applyMagnify() {
  const M = (S.magnify && hover && !drag && !press && !stackCat && !menuIsOpen()) ? S.magnifyScale : 1;
  body.classList.toggle('magnifying', M > 1);
  const size = S.iconSize, gap = cssNum('--gap'), sepW = 14;
  let total = 0;
  const centers = [];
  for (const it of items) { const w = it.kind === 'sep' ? sepW : size + gap; centers.push(total + w / 2); total += w; }
  const offset = total / 2;
  const winCenter = vertical() ? innerHeight / 2 : innerWidth / 2;
  const m = mouseAlong == null ? null : mouseAlong - winCenter;
  const R = size * 2.4;
  let hovered = null, best = Infinity;
  items.forEach((it, i) => {
    if (it.kind === 'sep') return;
    const c = centers[i] - offset;
    let s = 1;
    if (M > 1 && m !== null) { const d = Math.abs(m - c); if (d < R) s = 1 + (M - 1) * Math.cos(d / R * Math.PI / 2); }
    it.el.style.setProperty('--s', s.toFixed(3));
    if (hover && m !== null) { const d = Math.abs(m - c); if (d < best) { best = d; hovered = it; } }
  });
  const limit = (size + gap) / 2 * (M > 1 ? 1.25 : 1) + 2;
  for (const it of items) it.el.classList.toggle('hovered', hover && it === hovered && best < limit);
}

// ------------------------------------------------------------ Eingabebereich (Rest des Fensters lässt Klicks durch)

function zoneRect() {
  const r = dockEl.getBoundingClientRect();
  let x = r.left - 2, y = r.top - 2, w = r.width + 4, h = r.height + 4;
  if (S.position === 'bottom') h = innerHeight - y;
  else if (S.position === 'left') { w += x; x = 0; }
  else w = innerWidth - x;
  if (hover && S.magnify) {
    const extra = S.iconSize * (S.magnifyScale - 1) + 8;
    if (S.position === 'bottom') { y -= extra; h += extra; }
    else if (S.position === 'left') w += extra;
    else { x -= extra; w += extra; }
  }
  return [x, y, w, h];
}
function edgeStrip() {
  if (S.position === 'left') return [0, 0, 3, innerHeight];
  if (S.position === 'right') return [innerWidth - 3, 0, 3, innerHeight];
  return [0, innerHeight - 3, innerWidth, 3];
}
function updateRegion() {
  if (!S) return;
  let rects;
  if (press || drag || extDrag || stackCat || menuIsOpen()) rects = [[0, 0, innerWidth, innerHeight]];
  else if (hiddenAuto) rects = [edgeStrip()];
  else rects = [zoneRect()];
  const key = rects.map(r => r.map(v => Math.round(v)).join(',')).join(';');
  if (key === lastRegion) return;
  lastRegion = key;
  invoke('set_input_rects', { rects }).catch(() => {});
}
function inZone(x, y) {
  const [rx, ry, rw, rh] = zoneRect();
  return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
}
function atEdge(x, y) {
  if (S.position === 'left') return x <= 4;
  if (S.position === 'right') return x >= innerWidth - 4;
  return y >= innerHeight - 4;
}

// ------------------------------------------------------------ automatisch ausblenden

function scheduleAutohide() {
  if (!S.autohide) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!hover && !drag && !press && !stackCat && !menuIsOpen() && !extDrag) {
      hiddenAuto = true;
      body.classList.add('autohidden');
      updateRegion();
    }
  }, 900);
}
function reveal() {
  clearTimeout(hideTimer);
  if (!hiddenAuto) return;
  hiddenAuto = false;
  body.classList.remove('autohidden');
  updateRegion();
}

// ------------------------------------------------------------ Maus

let lastXY = null, frozenXY = null;
document.addEventListener('mousemove', e => {
  // künstliche Mausbewegungen an gleicher Stelle (nach Öffnen des Launchpads) ignorieren
  if (frozenXY && e.clientX === frozenXY[0] && e.clientY === frozenXY[1]) return;
  frozenXY = null;
  lastXY = [e.clientX, e.clientY];
  clearTimeout(stackTimer);
  clearTimeout(menuLeaveTimer);
  if (press || drag) return;
  if (hiddenAuto) { if (atEdge(e.clientX, e.clientY)) reveal(); return; }
  if (stackCat || menuIsOpen()) return;
  const inside = inZone(e.clientX, e.clientY);
  if (inside) {
    hover = true;
    mouseAlong = vertical() ? e.clientY : e.clientX;
    clearTimeout(hideTimer);
  } else if (hover) {
    hover = false;
    mouseAlong = null;
    scheduleAutohide();
  }
  applyMagnify();
  updateRegion();
});

document.documentElement.addEventListener('mouseleave', () => {
  if (press || drag) return;
  hover = false;
  mouseAlong = null;
  applyMagnify();
  updateRegion();
  scheduleAutohide();
  if (stackCat) stackTimer = setTimeout(closeStack, 1400);
  if (menuIsOpen()) menuLeaveTimer = setTimeout(() => { closeMenu(); updateRegion(); scheduleAutohide(); }, 1400);
});

document.addEventListener('pointerdown', e => {
  if (stackCat && !stackEl.contains(e.target) && !e.target.closest('.item') && !e.target.closest('.ctx-menu')) closeStack();
});

window.addEventListener('resize', () => { applyMagnify(); lastRegion = ''; updateRegion(); });

function onPointerDown(e, it) {
  if (e.button === 2) return;
  e.preventDefault();
  closeMenu();
  if (stackCat && !(it.kind === 'cat' && it.cat.id === stackCat)) closeStack();
  if (e.button === 1) {
    if (it.kind === 'app') { launchApp(it.app).catch(console.error); bounce(it); }
    return;
  }
  if (e.button !== 0) return;
  press = { it, x: e.clientX, y: e.clientY, id: e.pointerId };
  it.el.classList.add('pressed');
  try { it.el.setPointerCapture(e.pointerId); } catch { /* egal */ }
  updateRegion();
}

window.addEventListener('pointermove', e => {
  if (!press) return;
  if (!drag) {
    const movable = ['app', 'cat', 'launchpad'].includes(press.it.kind);
    if (!movable || Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
    startDrag(press.it);
  }
  moveDrag(e);
});

function endPress(e, cancelled) {
  if (!press) return;
  const it = press.it;
  it.el.classList.remove('pressed');
  try { it.el.releasePointerCapture(press.id); } catch { /* egal */ }
  press = null;
  hover = inZone(e.clientX, e.clientY);
  if (drag) endDrag(e, cancelled);
  else if (!cancelled) activate(it);
  if (stackCat || menuIsOpen()) hover = false;
  applyMagnify();
  updateRegion();
}
window.addEventListener('pointerup', e => endPress(e, false));
window.addEventListener('pointercancel', e => endPress(e, true));

// ------------------------------------------------------------ Klicken

async function activate(it) {
  if (it.kind === 'launchpad') {
    hover = false;
    mouseAlong = null;
    applyMagnify();
    return invoke('toggle_launchpad', { category: null });
  }
  if (it.kind === 'cat') return toggleStack(it);
  const ws = it.wins || [];
  if (ws.length) {
    const key = it.kind === 'app' ? it.app.id : it.cls;
    const idx = (cycle[key] || 0) % ws.length;
    cycle[key] = idx + 1;
    return invoke('activate_window', { id: ws[idx].id }).catch(console.error);
  }
  if (it.kind === 'app') {
    try { await launchApp(it.app); bounce(it); } catch (err) { console.error(err); }
  }
}

function bounce(it) {
  if (!S.bounce || !it.el) return;
  it.el.classList.remove('bounce');
  void it.el.offsetWidth;
  it.el.classList.add('bounce');
  setTimeout(() => it.el && it.el.classList.remove('bounce'), 2300);
}

// ------------------------------------------------------------ Ziehen im Dock (umsortieren / herausziehen = entfernen)

function startDrag(it) {
  drag = { it, remove: false, removable: it.kind !== 'launchpad' };
  closeStack();
  body.classList.add('dragging');
  hover = false;
  applyMagnify();
  ghost.querySelectorAll('.ic').forEach(n => n.remove());
  ghost.querySelector('img').style.display = 'none';
  const clone = it.el.querySelector('.ic').cloneNode(true);
  clone.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;transform:none;left:0;top:0;';
  ghost.prepend(clone);
  ghost.hidden = false;
  it.el.classList.add('placeholder');
  updateRegion();
}

function moveDrag(e) {
  const gs = S.iconSize * 1.08;
  ghost.style.transform = `translate(${e.clientX - gs / 2}px, ${e.clientY - gs / 2}px)`;
  const r = dockEl.getBoundingClientRect();
  let away;
  if (S.position === 'bottom') away = r.top - e.clientY;
  else if (S.position === 'left') away = e.clientX - r.right;
  else away = r.left - e.clientX;
  const remove = drag.removable && away > S.iconSize * 1.2;
  if (remove !== drag.remove) {
    drag.remove = remove;
    ghost.classList.toggle('remove', remove);
    drag.it.el.classList.toggle('collapsed', remove);
  }
  if (!remove) moveBefore(drag.it.el, targetFor(vertical() ? e.clientY : e.clientX, drag.it.el));
}

function pinnedItems() { return items.filter(i => i.ref); }

/** Element, vor das eingefügt werden soll (oder der Trenner/null für ans Ende). */
function targetFor(along, skipEl) {
  for (const p of pinnedItems()) {
    if (p.el === skipEl) continue;
    const pr = p.el.getBoundingClientRect();
    const mid = vertical() ? pr.top + pr.height / 2 : pr.left + pr.width / 2;
    if (along < mid) return p.el;
  }
  const sep = items.find(i => i.kind === 'sep');
  return sep ? sep.el : null;
}
function moveBefore(el, ref) {
  if (ref === el || el.nextElementSibling === ref) return;
  if (ref === null && !el.nextElementSibling) return;
  dockEl.insertBefore(el, ref);
}

function endDrag(e, cancelled) {
  const it = drag.it;
  ghost.hidden = true;
  ghost.classList.remove('remove');
  body.classList.remove('dragging');
  if (!cancelled) {
    if (drag.remove) {
      poofAt(e.clientX, e.clientY);
      cfg.dock = cfg.dock.filter(r => r !== it.ref);
    } else {
      cfg.dock = [...dockEl.children].map(el => items.find(i => i.el === el)).filter(i => i && i.ref).map(i => i.ref);
    }
    save();
  }
  drag = null;
  render();
}

function poofAt(x, y) {
  const p = document.createElement('div');
  p.className = 'poof';
  p.style.left = x + 'px';
  p.style.top = y + 'px';
  for (let i = 0; i < 7; i++) {
    const c = document.createElement('i');
    const s = 14 + Math.random() * 22;
    const a = (i / 7) * Math.PI * 2;
    c.style.cssText = `width:${s}px;height:${s}px;left:${-s / 2}px;top:${-s / 2}px;--dx:${Math.cos(a) * 18}px;--dy:${Math.sin(a) * 18}px;animation-delay:${Math.random() * 60}ms`;
    p.appendChild(c);
  }
  document.body.appendChild(p);
  setTimeout(() => p.remove(), 700);
}

function removeRef(ref) {
  const it = items.find(i => i.ref === ref);
  if (it) { const r = it.el.getBoundingClientRect(); poofAt(r.left + r.width / 2, r.top + r.height / 2); }
  cfg.dock = cfg.dock.filter(r => r !== ref);
  save();
  render();
}

// ------------------------------------------------------------ Dateien/Apps von außen hineinziehen

function showGap(x, y) {
  if (!extDrag.gap) {
    extDrag.gap = document.createElement('div');
    extDrag.gap.className = 'item gap';
  }
  const ref = targetFor(vertical() ? y : x, extDrag.gap);
  moveBefore(extDrag.gap, ref);
  if (!extDrag.gap.parentNode) dockEl.insertBefore(extDrag.gap, ref);
  const pinned = pinnedItems();
  const idx = pinned.findIndex(p => p.el === ref);
  extDrag.index = idx < 0 ? pinned.length : idx;
}
function hideGap() { if (extDrag && extDrag.gap) extDrag.gap.remove(); }

async function handleDrop(paths, index) {
  const ids = await addPathsToConfig(cfg, paths);
  let i = Math.min(index, cfg.dock.length);
  for (const id of ids) {
    if (inDock(cfg, 'app', id)) continue;
    cfg.dock.splice(i++, 0, { type: 'app', id });
  }
  await save();
  render();
}

if (currentWebview) {
  currentWebview.onDragDropEvent(ev => {
    const p = ev.payload;
    if (p.type === 'enter' || p.type === 'over') {
      if (!extDrag) { extDrag = { gap: null, index: cfg.dock.length }; reveal(); closeStack(); closeMenu(); }
      const dpr = window.devicePixelRatio || 1;
      if (p.position) showGap(p.position.x / dpr, p.position.y / dpr);
      updateRegion();
    } else if (p.type === 'drop') {
      const index = extDrag ? extDrag.index : cfg.dock.length;
      hideGap();
      extDrag = null;
      handleDrop(p.paths || [], index);
    } else {
      hideGap();
      extDrag = null;
      updateRegion();
      scheduleAutohide();
    }
  }).catch(() => {});
}

// ------------------------------------------------------------ Kategorie-Stapel

function toggleStack(it) {
  if (stackCat === it.cat.id) return closeStack();
  openStack(it);
}

function openStack(it) {
  closeMenu();
  stackCat = it.cat.id;
  body.classList.add('stack-open');
  hover = false;
  applyMagnify();
  const apps = cfg.apps.filter(a => a.category === it.cat.id);
  const n = apps.length;
  const cols = n <= 4 ? Math.max(n, 1) : n <= 9 ? 3 : n <= 16 ? 4 : 5;
  stackEl.innerHTML = `<div class="st-head"><i style="background:${esc(it.cat.color || '#888')}"></i><span>${esc(it.cat.name)}</span></div>
    <div class="st-grid" style="grid-template-columns:repeat(${cols}, 92px)"></div>
    <div class="st-foot"><button type="button">${esc(t('dock.openInLaunchpad'))}</button></div>`;
  const grid = stackEl.querySelector('.st-grid');
  if (!n) grid.innerHTML = `<div class="st-empty">${esc(t('dock.stackEmpty'))}</div>`;
  for (const app of apps) {
    const tile = document.createElement('div');
    tile.className = 'st-tile';
    const im = document.createElement('img'); setIcon(im, app.icon);
    const sp = document.createElement('span'); sp.textContent = app.name;
    tile.append(im, sp);
    tile.addEventListener('click', () => {
      closeStack();
      const ws = windowsFor(app, wins);
      if (ws.length) invoke('activate_window', { id: ws[0].id });
      else { launchApp(app).catch(console.error); const di = items.find(i => i.kind === 'cat' && i.cat.id === app.category); if (di) bounce(di); }
    });
    tile.addEventListener('contextmenu', e => {
      e.preventDefault(); e.stopPropagation();
      const pinned = inDock(cfg, 'app', app.id);
      showMenu({ x: e.clientX, y: e.clientY }, [
        { header: app.name },
        { label: t('dock.open'), action: () => { closeStack(); launchApp(app); } },
        { label: pinned ? t('dock.removeFromDock') : t('dock.addToDock'), action: () => { toggleDock(cfg, 'app', app.id); save(); closeStack(); render(); } },
        { label: t('dock.edit'), action: () => { closeStack(); invoke('open_settings', { page: 'apps', appId: app.id }); } },
      ], () => updateRegion());
    });
    grid.appendChild(tile);
  }
  stackEl.querySelector('.st-foot button').addEventListener('click', () => {
    closeStack();
    invoke('toggle_launchpad', { category: it.cat.id });
  });
  stackEl.hidden = false;
  const r = it.el.getBoundingClientRect(), dr = dockEl.getBoundingClientRect();
  const w = stackEl.offsetWidth, h = stackEl.offsetHeight;
  let left, top;
  if (S.position === 'bottom') {
    left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8));
    top = Math.max(8, dr.top - h - 14);
  } else {
    top = Math.max(8, Math.min(r.top + r.height / 2 - h / 2, innerHeight - h - 8));
    left = S.position === 'left' ? dr.right + 14 : dr.left - w - 14;
  }
  stackEl.style.left = left + 'px';
  stackEl.style.top = top + 'px';
  updateRegion();
}

function closeStack() {
  if (!stackCat) return;
  stackCat = null;
  body.classList.remove('stack-open');
  stackEl.hidden = true;
  updateRegion();
  scheduleAutohide();
}

// ------------------------------------------------------------ Kontextmenüs

function setSetting(k, v) {
  cfg.settings[k] = v;
  save();
  if (k === 'position') place();
  if (k === 'autohide') { if (v) scheduleAutohide(); else reveal(); }
  render();
}

function dockSubmenu() {
  return [
    { label: t('dock.position'), submenu: ['left', 'bottom', 'right'].map(p => ({ label: t('pos.' + p), radio: true, radioOn: S.position === p, action: () => setSetting('position', p) })) },
    { label: t('dock.magnify'), checked: S.magnify, action: () => setSetting('magnify', !S.magnify) },
    { label: t('dock.autohide'), checked: S.autohide, action: () => setSetting('autohide', !S.autohide) },
    { label: t('dock.showRunning'), checked: S.showRunning, action: () => setSetting('showRunning', !S.showRunning) },
    { sep: true },
    { label: t('dock.dockSettings'), action: () => invoke('open_settings', { page: 'dock', appId: null }) },
  ];
}
function commonTail() {
  return [
    { sep: true },
    { label: t('dock.dockMenu'), submenu: dockSubmenu() },
    { label: t('dock.launchpad'), action: () => invoke('toggle_launchpad', { category: null }) },
    { label: t('dock.settingsAll'), action: () => invoke('open_settings', { page: null, appId: null }) },
    { label: t('dock.quit'), action: () => invoke('quit_app') },
  ];
}
function windowItems(ws) {
  return ws.slice(0, 8).map(w => ({ label: w.title || w.class, action: () => invoke('activate_window', { id: w.id }) }));
}

function keepInDock(it) {
  if (it.app) toggleDock(cfg, 'app', it.app.id, true);
  else if (it.desk) {
    const app = appFromDesktop(it.desk, guessCategory(cfg, it.desk.categories));
    cfg.apps.push(app);
    cfg.dock.push({ type: 'app', id: app.id });
  }
  save();
  render();
}

function itemMenu(it) {
  if (drag || press) return;
  closeStack();
  const list = [];
  if (it.kind === 'app') {
    const ws = it.wins || [];
    list.push({ header: it.app.name });
    if (ws.length) {
      list.push(...windowItems(ws), { sep: true });
      list.push({ label: t('dock.newWindow'), action: () => { launchApp(it.app); } });
    } else {
      list.push({ label: t('dock.open'), action: () => activate(it) });
    }
    list.push({ label: t('dock.removeFromDock'), action: () => removeRef(it.ref) });
    list.push({ label: t('dock.edit'), action: () => invoke('open_settings', { page: 'apps', appId: it.app.id }) });
    list.push({ label: t('dock.showInLaunchpad'), action: () => invoke('toggle_launchpad', { category: it.app.category || '__none' }) });
  } else if (it.kind === 'cat') {
    list.push({ header: it.cat.name },
      { label: t('dock.openStack'), action: () => openStack(it) },
      { label: t('dock.openInLaunchpad'), action: () => invoke('toggle_launchpad', { category: it.cat.id }) },
      { label: t('dock.removeFromDock'), action: () => removeRef(it.ref) },
      { label: t('dock.editCategory'), action: () => invoke('open_settings', { page: 'categories', appId: null }) });
  } else if (it.kind === 'launchpad') {
    list.push({ header: t('dock.launchpad') }, { label: t('dock.open'), action: () => activate(it) });
  } else if (it.kind === 'running') {
    list.push({ header: it.name }, ...windowItems(it.wins));
    if (it.app || it.desk) list.push({ sep: true }, { label: t('dock.keepInDock'), action: () => keepInDock(it) });
  }
  list.push(...commonTail());
  openMenu({ rect: it.el.querySelector('.ic').getBoundingClientRect(), side: S.position === 'bottom' ? 'top' : S.position === 'left' ? 'right' : 'left' }, list);
}

function openMenu(anchor, list) {
  hover = false;
  applyMagnify();
  body.classList.add('menu-open');
  showMenu(anchor, list, () => {
    body.classList.remove('menu-open');
    requestAnimationFrame(() => { updateRegion(); scheduleAutohide(); });
  });
  updateRegion();
}

dockEl.addEventListener('contextmenu', e => {
  if (e.target.closest('.item')) return;
  e.preventDefault();
  openMenu({ x: e.clientX, y: e.clientY - 10 }, [{ header: 'SlaxxSTARTER' }, ...commonTail().slice(1)]);
});

// ------------------------------------------------------------ Start

function place() {
  if (placedPos === S.position) return;
  placedPos = S.position;
  invoke('place_dock', { position: S.position, thickness: THICK }).catch(console.error);
}

async function reload() {
  cfg = await loadConfig();
  S = cfg.settings;
  setLang(S.lang);
  applyTheme(S);
  place();
  render();
  if (S.autohide) scheduleAutohide(); else reveal();
}

async function init() {
  await reload();
  setInterval(() => applyTheme(cfg.settings), 60000);
  pollWindows();
  setInterval(pollWindows, 1500);
  onConfigChanged(reload);
  listen('launchpad-open', () => {
    frozenXY = lastXY;
    hover = false;
    mouseAlong = null;
    closeStack();
    closeMenu();
    applyMagnify();
    updateRegion();
  });
}

init().catch(e => console.error('Dock-Start fehlgeschlagen', e));
