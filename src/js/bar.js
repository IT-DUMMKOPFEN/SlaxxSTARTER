// SlaxxSTARTER – Startleiste
import { invoke, listen, loadConfig, onConfigChanged, setLang } from './common.js';

const start = document.getElementById('start');
const plus = document.getElementById('plus');
let placed = '';

function place(S) {
  const key = S.side + ':' + S.widthPct;
  if (key === placed) return;
  placed = key;
  invoke('place_bar', { side: S.side, widthPct: Number(S.widthPct) || 15 }).catch(console.error);
}

async function reload() {
  const cfg = await loadConfig();
  setLang(cfg.settings.lang);
  place(cfg.settings);
}

start.addEventListener('click', () => invoke('toggle_menu'));
start.addEventListener('contextmenu', e => { e.preventDefault(); invoke('open_manager', { page: 'settings', category: null }); });
plus.addEventListener('click', () => invoke('open_manager', { page: 'apps', category: null }));

listen('menu-visibility', e => start.classList.toggle('open', !!(e.payload && e.payload.open)));
window.addEventListener('resize', () => document.body.classList.toggle('narrow', innerWidth < 240));

reload().then(() => onConfigChanged(reload)).catch(console.error);
