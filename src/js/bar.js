// SlaxxSTARTER – Startleiste (mit der Maus verschiebbar)
//
// Normalerweise kommen Mausereignisse direkt vom WebView. Liegt die Leiste aber auf einer
// Cinnamon-Leiste (z. B. ganz unten auf Höhe eines Docks), fängt Cinnamon dort alle Klicks ab.
// Dann fragt der Rust-Teil die Maus selbst ab und schickt „ext-pointer“-Ereignisse.
import { invoke, listen, loadConfig, saveConfig, onConfigChanged, setLang, t } from './common.js';

const bar = document.getElementById('bar');
const start = document.getElementById('start');
const plus = document.getElementById('plus');
let cfg = null;
let placed = '';
let press = null;          // aktueller Druck (echt oder abgefragt)
let suppressClick = false;
let lastReal = 0, lastExt = 0;
let extHover = null;

function place(S) {
  const key = [S.side, S.widthPct, S.posX, S.posY].join(':');
  if (key === placed) return;
  placed = key;
  const free = S.side === 'free' && Number.isFinite(S.posX) && Number.isFinite(S.posY);
  invoke('place_bar', {
    side: S.side, widthPct: Number(S.widthPct) || 15,
    posX: free ? Math.round(S.posX) : null, posY: free ? Math.round(S.posY) : null,
  }).catch(console.error);
}

async function reload() {
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  bar.title = cfg.settings.lockPos ? '' : t('bar.dragTip');
  bar.classList.toggle('locked', !!cfg.settings.lockPos);
  place(cfg.settings);
}

// ------------------------------------------------------------ Druck / Ziehen (gemeinsam)

function beginPress(x, y, btn, ext, cx, cy) {
  press = { x, y, btn, ext, active: false, pending: false, snap: true, started: null };
  if (btn) btn.classList.add('press');
  if (!cfg || !cfg.settings.lockPos) press.started = invoke('bar_drag_start', { force: !ext, cx: ext ? null : cx, cy: ext ? null : cy }).catch(() => {});
  else if (ext) invoke('bar_drag_cancel');
}

function movePress(x, y) {
  const d = press;
  if (!d || !d.started || d.active) return;
  if (Math.hypot(x - d.x, y - d.y) < 6) return;
  d.active = true;
  if (d.btn) d.btn.classList.remove('press');
  document.body.classList.add('dragging');
  invoke('hide_menu');
  // ab hier führt der Rust-Teil die Leiste der Maus nach und meldet „bar-drag-end“
  d.started.then(() => invoke('bar_drag_activate')).catch(() => {});
}

/** Gibt true zurück, wenn gezogen wurde (dann keinen Klick auslösen). */
function endPress() {
  const d = press;
  press = null;
  if (!d) return false;
  if (d.btn) d.btn.classList.remove('press');
  if (!d.active) {
    if (d.started) d.started.then(() => invoke('bar_drag_cancel')).catch(() => {});
    return false;
  }
  return true;
}

listen('bar-drag-end', e => {
  document.body.classList.remove('dragging');
  const p = e.payload || {};
  if (!cfg || !Number.isFinite(p.x)) return;
  const S = cfg.settings;
  S.side = 'free';
  S.posX = p.x;
  S.posY = p.y;
  placed = [S.side, S.widthPct, S.posX, S.posY].join(':');
  saveConfig(cfg).catch(console.error);
});

// ------------------------------------------------------------ echte Mausereignisse

bar.addEventListener('pointerdown', e => {
  if (e.button !== 0 || Date.now() - lastExt < 500) return;
  lastReal = Date.now();
  e.preventDefault();
  beginPress(e.clientX, e.clientY, e.target.closest('button'), false, e.clientX, e.clientY);
  press.pointerId = e.pointerId;
});
let following = false;
window.addEventListener('pointermove', e => {
  if (!press || press.ext) return;
  lastReal = Date.now();
  movePress(e.clientX, e.clientY);
  // macOS: Leiste der Maus nachführen (unter Linux erledigt das der Rust-Teil allein)
  if (press.active && !following) {
    following = true;
    const snap = !e.shiftKey;
    requestAnimationFrame(() => {
      invoke('bar_drag_follow', { snap }).catch(() => {}).finally(() => { following = false; });
    });
  }
});
function realUp(e) {
  if (!press || press.ext) return;
  lastReal = Date.now();
  const d = press;
  if (endPress()) {
    // macOS: Ziehen abschließen (Linux: meldet die Maus-Abfrage selbst)
    d.started.then(() => invoke('bar_drag_finish', { snap: !(e && e.shiftKey) })).catch(() => {}); suppressClick = true; setTimeout(() => { suppressClick = false; }, 250); }
}
window.addEventListener('pointerup', realUp);
window.addEventListener('pointercancel', realUp);
document.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);

// ------------------------------------------------------------ abgefragte Mausereignisse (auf Cinnamon-Leisten)

function setExtHover(el) {
  if (extHover === el) return;
  if (extHover) extHover.classList.remove('hover');
  extHover = el;
  if (el) el.classList.add('hover');
}

listen('ext-pointer', async ev => {
  const p = ev.payload || {};
  if (Date.now() - lastReal < 500) return;
  const el = p.type === 'leave' ? null : document.elementFromPoint(p.x, p.y);
  const btn = el ? el.closest('button') : null;
  if (p.type === 'leave') { setExtHover(null); return; }
  if (p.type === 'move') {
    if (press && press.ext) movePress(p.rx, p.ry);
    else setExtHover(btn);
    return;
  }
  if (p.type === 'down') {
    lastExt = Date.now();
    beginPress(p.rx, p.ry, btn, true);
    return;
  }
  if (p.type === 'up' && press && press.ext) {
    lastExt = Date.now();
    const target = press.btn;
    const dragged = endPress();
    if (!dragged && target && target === btn) target.click();
  }
});

// ------------------------------------------------------------ Knöpfe

start.addEventListener('click', () => invoke('toggle_menu'));
start.addEventListener('contextmenu', e => { e.preventDefault(); invoke('open_manager', { page: 'settings', category: null }); });
plus.addEventListener('click', () => invoke('open_manager', { page: 'apps', category: null }));

listen('menu-visibility', e => start.classList.toggle('open', !!(e.payload && e.payload.open)));
window.addEventListener('resize', () => document.body.classList.toggle('narrow', innerWidth < 240));

reload().then(() => onConfigChanged(reload)).catch(console.error);
