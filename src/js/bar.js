// SlaxxSTARTER – Startleiste (mit der Maus verschiebbar)
import { invoke, listen, loadConfig, saveConfig, onConfigChanged, setLang, t } from './common.js';

const bar = document.getElementById('bar');
const start = document.getElementById('start');
const plus = document.getElementById('plus');
let cfg = null;
let placed = '';
let drag = null;
let suppressClick = false;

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

// ------------------------------------------------------------ Greifen & Verschieben

bar.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !cfg || cfg.settings.lockPos) return;
  e.preventDefault();
  drag = { cx: e.clientX, cy: e.clientY, id: e.pointerId, active: false, pending: false, snap: true };
  drag.started = invoke('bar_drag_start').catch(() => {});
});

window.addEventListener('pointermove', e => {
  const d = drag;
  if (!d) return;
  if (!d.active) {
    if (Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 6) return;
    d.active = true;
    document.body.classList.add('dragging');
    try { bar.setPointerCapture(d.id); } catch { /* egal */ }
    invoke('hide_menu');
  }
  d.snap = !e.shiftKey;
  if (d.pending) return;
  d.pending = true;
  requestAnimationFrame(async () => {
    await d.started;
    try { await invoke('bar_drag_move', { snap: d.snap, finish: false }); } catch { /* egal */ }
    d.pending = false;
  });
});

async function endDrag() {
  const d = drag;
  drag = null;
  if (!d || !d.active) return;
  document.body.classList.remove('dragging');
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 250);
  try { bar.releasePointerCapture(d.id); } catch { /* egal */ }
  await d.started;
  let res;
  try { res = await invoke('bar_drag_move', { snap: d.snap, finish: true }); } catch { return; }
  const S = cfg.settings;
  S.side = 'free';
  S.posX = res.x;
  S.posY = res.y;
  placed = [S.side, S.widthPct, S.posX, S.posY].join(':');
  saveConfig(cfg).catch(console.error);
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// Ein Klick nach dem Ziehen soll keinen Knopf auslösen
document.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);

// ------------------------------------------------------------ Knöpfe

start.addEventListener('click', () => invoke('toggle_menu'));
start.addEventListener('contextmenu', e => { e.preventDefault(); invoke('open_manager', { page: 'settings', category: null }); });
plus.addEventListener('click', () => invoke('open_manager', { page: 'apps', category: null }));

listen('menu-visibility', e => start.classList.toggle('open', !!(e.payload && e.payload.open)));
window.addEventListener('resize', () => document.body.classList.toggle('narrow', innerWidth < 240));

reload().then(() => onConfigChanged(reload)).catch(console.error);
