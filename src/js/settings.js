// SlaxxSTARTER – Einstellungen
import {
  invoke, listen, loadConfig, saveConfig, onConfigChanged, setLang, t, esc, applyTheme, setIcon, translateDom,
  catById, inDock, toggleDock, deleteApp, deleteCategory, addCategory, toast, debounce, normalizeConfig,
  buildFirstRunConfig, clearIconCache, getLang,
} from './common.js';
import { appEditor, importDialog, confirmDialog, categoryDialog, pickFile } from './dialogs.js';
import { HELP } from './help.js';

const main = document.getElementById('main');
let cfg = null;
let page = 'dock';
let info = {};
let appFilter = { q: '', cat: '__all' };

const save = () => saveConfig(cfg).catch(e => { console.error(e); toast(String(e)); });
const saveSoon = debounce(save, 250);

function setPage(p) {
  page = p || 'dock';
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  render();
  main.scrollTop = 0;
}

function render() {
  const fn = { dock: pageDock, apps: pageApps, categories: pageCategories, general: pageGeneral, help: pageHelp, info: pageInfo }[page] || pageDock;
  fn();
}

const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span></span></label>`;
const setRow = (title, desc, control) => `<div class="set"><div class="lbl"><b>${esc(title)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</div>${control}</div>`;

// ------------------------------------------------------------ Dock

function pageDock() {
  const S = cfg.settings;
  main.innerHTML = `
    <h1>${esc(t('nav.dock'))}</h1><p class="sub">${esc(t('set.dockSub'))}</p>
    <div class="card"><h2>${esc(t('set.position'))}</h2>
      <div class="set"><div class="posgrid">
        ${['left', 'bottom', 'right'].map(p => `<button class="posbtn${S.position === p ? ' sel' : ''}" data-p="${p}"><small>${esc(t('pos.' + p))}</small><i></i></button>`).join('')}
      </div></div>
    </div>
    <div class="card"><h2>${esc(t('set.look'))}</h2>
      ${setRow(t('set.iconSize'), t('set.iconSizeDesc'), `<input type="range" id="size" min="32" max="96" step="2" value="${S.iconSize}"><span class="val" id="sizeV">${S.iconSize} px</span>`)}
      ${setRow(t('set.magnify'), t('set.magnifyDesc'), sw('mag', S.magnify))}
      ${setRow(t('set.magnifyScale'), '', `<input type="range" id="scale" min="1.2" max="2.4" step="0.05" value="${S.magnifyScale}"${S.magnify ? '' : ' disabled'}><span class="val" id="scaleV">${Math.round(S.magnifyScale * 100)} %</span>`)}
      ${setRow(t('set.labels'), t('set.labelsDesc'), sw('labels', S.showLabels))}
    </div>
    <div class="card"><h2>${esc(t('set.behaviour'))}</h2>
      ${setRow(t('set.autohide'), t('set.autohideDesc'), sw('autohide', S.autohide))}
      ${setRow(t('set.showRunning'), t('set.showRunningDesc'), sw('running', S.showRunning))}
      ${setRow(t('set.indicators'), t('set.indicatorsDesc'), sw('ind', S.showIndicators))}
      ${setRow(t('set.bounce'), t('set.bounceDesc'), sw('bounce', S.bounce))}
    </div>`;
  main.querySelectorAll('.posbtn').forEach(b => b.onclick = () => { S.position = b.dataset.p; save(); pageDock(); });
  const size = main.querySelector('#size');
  size.oninput = () => { S.iconSize = +size.value; main.querySelector('#sizeV').textContent = S.iconSize + ' px'; saveSoon(); };
  const scale = main.querySelector('#scale');
  scale.oninput = () => { S.magnifyScale = +scale.value; main.querySelector('#scaleV').textContent = Math.round(S.magnifyScale * 100) + ' %'; saveSoon(); };
  const bind = (id, key, after) => { const el = main.querySelector('#' + id); el.onchange = () => { S[key] = el.checked; save(); after && after(); }; };
  bind('mag', 'magnify', () => { scale.disabled = !S.magnify; });
  bind('labels', 'showLabels');
  bind('autohide', 'autohide');
  bind('running', 'showRunning');
  bind('ind', 'showIndicators');
  bind('bounce', 'bounce');
}

// ------------------------------------------------------------ Apps

function catSelect(selected, extra = '') {
  return `<select class="input" ${extra}><option value="">${esc(t('cat.none'))}</option>${cfg.categories.map(c => `<option value="${esc(c.id)}"${c.id === selected ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
}

function pageApps(focusId) {
  main.innerHTML = `
    <h1>${esc(t('nav.apps'))}</h1><p class="sub">${esc(t('set.appsSub'))}</p>
    <div class="toolbar">
      <input class="input grow" id="q" placeholder="${esc(t('set.searchApps'))}" value="${esc(appFilter.q)}">
      <select class="input" id="fc"><option value="__all">${esc(t('set.allCats'))}</option><option value="">${esc(t('cat.none'))}</option>${cfg.categories.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
      <button class="btn" id="sortAz">${esc(t('set.sortAz'))}</button>
      <button class="btn" id="imp">${esc(t('lp.importApps'))}</button>
      <button class="btn primary" id="new">${esc(t('lp.newApp'))}</button>
    </div>
    <div class="list" id="list"></div>
    <p class="hint" style="margin-top:12px">${esc(t('set.appsHint'))}</p>`;
  const fc = main.querySelector('#fc');
  fc.value = appFilter.cat;
  const list = main.querySelector('#list');
  const draw = () => {
    const q = appFilter.q.toLowerCase();
    const rows = cfg.apps.filter(a => (appFilter.cat === '__all' || (a.category || '') === appFilter.cat) &&
      (!q || a.name.toLowerCase().includes(q) || (a.exec || '').toLowerCase().includes(q)));
    list.innerHTML = rows.length ? '' : `<div class="empty-list">${esc(t('set.noApps'))}</div>`;
    for (const a of rows) {
      const row = document.createElement('div');
      row.className = 'lrow';
      row.dataset.id = a.id;
      row.innerHTML = `<span class="handle" title="${esc(t('set.dragSort'))}">⋮⋮</span><img><div class="txt"><b>${esc(a.name)}</b><span>${esc(a.exec)}</span></div>
        ${catSelect(a.category, 'data-r="cat"')}
        <span class="dockcol">${esc(t('set.dock'))} ${sw('d-' + a.id, inDock(cfg, 'app', a.id))}</span>
        <button class="iconbtn" data-r="edit" title="${esc(t('dock.edit'))}">✎</button>
        <button class="iconbtn del" data-r="del" title="${esc(t('btn.delete'))}">🗑</button>`;
      setIcon(row.querySelector('img'), a.icon);
      row.querySelector('[data-r=cat]').onchange = e => { a.category = e.target.value; save(); };
      row.querySelector('#d-' + CSS.escape(a.id)).onchange = e => { toggleDock(cfg, 'app', a.id, e.target.checked); save(); };
      row.querySelector('[data-r=edit]').onclick = () => edit(a);
      row.querySelector('[data-r=del]').onclick = async () => {
        if (!await confirmDialog(t('app.confirmDelete', { name: a.name }), t('btn.delete'))) return;
        deleteApp(cfg, a.id); save(); draw();
      };
      row.addEventListener('dblclick', e => { if (!e.target.closest('select, .switch, button')) edit(a); });
      list.appendChild(row);
    }
    makeSortable(list, (fromId, toId, after) => {
      const from = cfg.apps.findIndex(x => x.id === fromId);
      const [m] = cfg.apps.splice(from, 1);
      const to = cfg.apps.findIndex(x => x.id === toId) + (after ? 1 : 0);
      cfg.apps.splice(to, 0, m);
      save(); draw();
    });
  };
  const edit = async a => { const r = await appEditor(cfg, a); if (r) { await save(); draw(); } };
  draw();
  main.querySelector('#q').oninput = e => { appFilter.q = e.target.value; draw(); };
  fc.onchange = () => { appFilter.cat = fc.value; draw(); };
  main.querySelector('#sortAz').onclick = () => {
    cfg.apps.sort((x, y) => x.name.localeCompare(y.name, getLang()));
    save(); draw(); toast(t('set.sorted'));
  };
  main.querySelector('#imp').onclick = async () => {
    const n = await importDialog(cfg, { category: appFilter.cat === '__all' ? '__auto' : appFilter.cat });
    if (n) { await save(); draw(); toast(t('imp.done', { n })); }
  };
  main.querySelector('#new').onclick = async () => {
    const r = await appEditor(cfg, null, { category: appFilter.cat === '__all' ? '' : appFilter.cat });
    if (r) { await save(); draw(); }
  };
  if (focusId) {
    const a = cfg.apps.find(x => x.id === focusId);
    if (a) { const row = list.querySelector(`[data-id="${CSS.escape(a.id)}"]`); if (row) row.scrollIntoView({ block: 'center' }); edit(a); }
  }
}

/** Zeilen per Griff (⋮⋮) verschieben. */
function makeSortable(list, onDrop) {
  list.querySelectorAll('.handle').forEach(h => {
    h.addEventListener('pointerdown', e => {
      e.preventDefault();
      const row = h.closest('.lrow');
      row.classList.add('dragging');
      h.setPointerCapture(e.pointerId);
      let target = null, after = false;
      const move = ev => {
        list.querySelectorAll('.drop-above, .drop-below').forEach(n => n.classList.remove('drop-above', 'drop-below'));
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const r = el && el.closest('.lrow');
        target = null;
        if (r && r !== row && list.contains(r)) {
          const b = r.getBoundingClientRect();
          after = ev.clientY > b.top + b.height / 2;
          r.classList.add(after ? 'drop-below' : 'drop-above');
          target = r;
        }
        const lb = list.getBoundingClientRect();
        if (ev.clientY < lb.top + 30) main.scrollTop -= 12;
        if (ev.clientY > innerHeight - 30) main.scrollTop += 12;
      };
      const up = () => {
        h.removeEventListener('pointermove', move);
        h.removeEventListener('pointerup', up);
        row.classList.remove('dragging');
        list.querySelectorAll('.drop-above, .drop-below').forEach(n => n.classList.remove('drop-above', 'drop-below'));
        if (target) onDrop(row.dataset.id, target.dataset.id, after);
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up);
    });
  });
}

// ------------------------------------------------------------ Kategorien

function pageCategories() {
  main.innerHTML = `
    <h1>${esc(t('nav.categories'))}</h1><p class="sub">${esc(t('set.catsSub'))}</p>
    <div class="toolbar"><span class="grow"></span><button class="btn primary" id="newc">${esc(t('lp.newCategory'))}</button></div>
    <div class="list" id="clist"></div>
    <p class="hint" style="margin-top:12px">${esc(t('set.catsHint'))}</p>`;
  const list = main.querySelector('#clist');
  const draw = () => {
    list.innerHTML = cfg.categories.length ? '' : `<div class="empty-list">${esc(t('set.noCats'))}</div>`;
    for (const c of cfg.categories) {
      const n = cfg.apps.filter(a => a.category === c.id).length;
      const row = document.createElement('div');
      row.className = 'lrow';
      row.dataset.id = c.id;
      row.innerHTML = `<span class="handle" title="${esc(t('set.dragSort'))}">⋮⋮</span>
        <span class="cdot" style="background:${esc(c.color || '#888')}" title="${esc(t('cat.color'))}"></span>
        <input class="input cname" value="${esc(c.name)}">
        <span class="cnt">${esc(t('set.appCount', { n }))}</span>
        <span class="dockcol">${esc(t('set.dock'))} ${sw('cd-' + c.id, inDock(cfg, 'cat', c.id))}</span>
        <button class="iconbtn del" data-r="del" title="${esc(t('btn.delete'))}">🗑</button>`;
      const name = row.querySelector('.cname');
      name.onchange = () => { const v = name.value.trim(); if (v) { c.name = v; save(); } else name.value = c.name; };
      name.onkeydown = e => { if (e.key === 'Enter') name.blur(); };
      row.querySelector('.cdot').onclick = async () => {
        const r = await categoryDialog(c);
        if (r) { c.name = r.name; c.color = r.color; save(); draw(); }
      };
      row.querySelector('#cd-' + CSS.escape(c.id)).onchange = e => { toggleDock(cfg, 'cat', c.id, e.target.checked); save(); };
      row.querySelector('[data-r=del]').onclick = async () => {
        if (!await confirmDialog(t('cat.confirmDelete', { name: c.name }), t('btn.delete'))) return;
        deleteCategory(cfg, c.id); save(); draw();
      };
      list.appendChild(row);
    }
    makeSortable(list, (fromId, toId, after) => {
      const from = cfg.categories.findIndex(x => x.id === fromId);
      const [m] = cfg.categories.splice(from, 1);
      const to = cfg.categories.findIndex(x => x.id === toId) + (after ? 1 : 0);
      cfg.categories.splice(to, 0, m);
      save(); draw();
    });
  };
  draw();
  main.querySelector('#newc').onclick = async () => {
    const r = await categoryDialog(null);
    if (!r) return;
    const c = addCategory(cfg, r.name);
    c.color = r.color;
    save(); draw();
  };
}

// ------------------------------------------------------------ Allgemein

function keyName(e) {
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^F\d{1,2}$/.test(c)) return c;
  const map = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete', Backquote: 'Backquote', Minus: 'Minus', Equal: 'Equal', Comma: 'Comma', Period: 'Period', Slash: 'Slash' };
  return map[c] || null;
}

async function pageGeneral() {
  const S = cfg.settings;
  const autostart = await invoke('get_autostart').catch(() => false);
  const warn = [];
  if (info.wmctrl === false) warn.push(t('set.warnWmctrl'));
  if ((info.session || '').toLowerCase() === 'wayland') warn.push(t('set.warnWayland'));
  main.innerHTML = `
    <h1>${esc(t('nav.general'))}</h1><p class="sub">${esc(t('set.generalSub'))}</p>
    ${warn.map(w => `<div class="warn">${w}</div>`).join('')}
    <div class="card"><h2>${esc(t('set.appearance'))}</h2>
      ${setRow(t('set.language'), '', `<select class="input" id="lang"><option value="de">Deutsch</option><option value="en">English</option></select>`)}
      ${setRow(t('set.theme'), t('set.themeDesc'), `<select class="input" id="theme">
        <option value="auto">${esc(t('theme.auto'))}</option><option value="system">${esc(t('theme.system'))}</option>
        <option value="light">${esc(t('theme.light'))}</option><option value="dark">${esc(t('theme.dark'))}</option></select>`)}
    </div>
    <div class="card"><h2>${esc(t('set.startup'))}</h2>
      ${setRow(t('set.autostart'), t('set.autostartDesc'), sw('auto', autostart))}
      ${setRow(t('set.hotkey'), t('set.hotkeyDesc'), `<button class="input keycap" id="hk">${esc(S.hotkey || t('set.hotkeyNone'))}</button><button class="btn small" id="hkReset">${esc(t('set.reset'))}</button>`)}
    </div>
    <div class="card"><h2>${esc(t('set.data'))}</h2>
      ${setRow(t('set.rescanIcons'), t('set.rescanIconsDesc'), `<button class="btn" id="rescan">${esc(t('set.rescan'))}</button>`)}
      ${setRow(t('set.backup'), t('set.backupDesc'), `<button class="btn" id="exp">${esc(t('set.export'))}</button><button class="btn" id="impc">${esc(t('set.importCfg'))}</button>`)}
      ${setRow(t('set.resetAll'), t('set.resetAllDesc'), `<button class="btn danger" id="resetAll">${esc(t('set.resetBtn'))}</button>`)}
    </div>`;
  const $ = s => main.querySelector(s);
  $('#lang').value = S.lang;
  $('#theme').value = S.theme;
  $('#lang').onchange = e => { S.lang = e.target.value; setLang(S.lang); save(); pageGeneral(); };
  $('#theme').onchange = e => { S.theme = e.target.value; applyTheme(S); save(); };
  $('#auto').onchange = async e => {
    try { await invoke('set_autostart', { enable: e.target.checked }); S.autostart = e.target.checked; save(); toast(e.target.checked ? t('set.autostartOn') : t('set.autostartOff')); }
    catch (err) { toast(String(err)); e.target.checked = !e.target.checked; }
  };
  const hk = $('#hk');
  let rec = false;
  hk.onclick = () => { rec = true; hk.classList.add('rec'); hk.textContent = t('set.hotkeyPress'); };
  hk.onblur = () => { if (rec) { rec = false; hk.classList.remove('rec'); hk.textContent = S.hotkey || t('set.hotkeyNone'); } };
  hk.onkeydown = e => {
    if (!rec) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { hk.blur(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') { S.hotkey = ''; rec = false; hk.classList.remove('rec'); hk.textContent = t('set.hotkeyNone'); save(); return; }
    const k = keyName(e);
    if (!k) return;
    const mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');
    if (!mods.length && !/^F\d+$/.test(k)) { hk.textContent = t('set.hotkeyNeedMod'); return; }
    S.hotkey = [...mods, k].join('+');
    rec = false; hk.classList.remove('rec'); hk.textContent = S.hotkey;
    save(); toast(t('set.hotkeySaved', { key: S.hotkey }));
  };
  $('#hkReset').onclick = () => { S.hotkey = 'Ctrl+Alt+Space'; hk.textContent = S.hotkey; save(); };
  $('#rescan').onclick = async () => { await invoke('refresh_icons'); clearIconCache(); toast(t('set.rescanned')); };
  $('#exp').onclick = async () => {
    const ok = await invoke('save_file_dialog', { name: 'slaxxstarter-backup.json', content: JSON.stringify(cfg, null, 2) }).catch(e => { toast(String(e)); return false; });
    if (ok) toast(t('set.exported'));
  };
  $('#impc').onclick = async () => {
    const f = await pickFile('json');
    if (!f) return;
    try {
      const data = JSON.parse(await invoke('read_text_file', { path: f }));
      if (!data || !Array.isArray(data.apps)) throw new Error(t('set.badBackup'));
      if (!await confirmDialog(t('set.confirmImport'), t('set.importCfg'), false)) return;
      cfg = normalizeConfig(data);
      await save(); setLang(cfg.settings.lang); applyTheme(cfg.settings); pageGeneral(); toast(t('set.imported'));
    } catch (err) { toast(String(err.message || err)); }
  };
  $('#resetAll').onclick = async () => {
    if (!await confirmDialog(t('set.confirmReset'), t('set.resetBtn'))) return;
    const fresh = await buildFirstRunConfig();
    fresh.settings.lang = S.lang;
    cfg = normalizeConfig(fresh);
    await save(); pageGeneral(); toast(t('set.resetDone'));
  };
}

// ------------------------------------------------------------ Hilfe & Info

function pageHelp() {
  main.innerHTML = `<div class="help">${HELP[getLang()] || HELP.de}</div>`;
  main.querySelectorAll('.help-toc a').forEach(a => a.onclick = e => {
    e.preventDefault();
    const el = main.querySelector(a.getAttribute('href'));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function pageInfo() {
  main.innerHTML = `<div class="info">
    <img src="img/logo.png" alt="">
    <h1><b>Slaxx</b>STARTER</h1>
    <p class="sub">${esc(t('info.tagline'))}</p>
    <div class="card">
      <div class="kv"><span>${esc(t('info.version'))}</span><span>${esc(info.version || '')}</span></div>
      <div class="kv"><span>${esc(t('info.author'))}</span><span>IT-Dummkopfen</span></div>
      <div class="kv"><span>GitHub</span><span><a id="gh">github.com/IT-DUMMKOPFEN/SlaxxSTARTER</a></span></div>
      <div class="kv"><span>${esc(t('info.license'))}</span><span>MIT</span></div>
      <div class="kv"><span>${esc(t('info.tech'))}</span><span>Tauri 2 · Rust · WebKitGTK</span></div>
      <div class="kv"><span>${esc(t('info.config'))}</span><span>${esc(info.configPath || '')}</span></div>
      <div class="kv"><span>${esc(t('info.session'))}</span><span>${esc((info.desktop || '?') + ' · ' + (info.session || '?'))}</span></div>
      <div class="kv"><span>${esc(t('info.counts'))}</span><span>${esc(t('info.countsVal', { a: cfg.apps.length, c: cfg.categories.length, d: cfg.dock.length - 1 }))}</span></div>
    </div>
    <p class="hint">${esc(t('info.family'))}</p>
  </div>`;
  main.querySelector('#gh').onclick = () => invoke('open_url', { url: 'https://github.com/IT-DUMMKOPFEN/SlaxxSTARTER' });
}

// ------------------------------------------------------------ Start

document.querySelectorAll('#nav button').forEach(b => b.onclick = () => setPage(b.dataset.page));
document.getElementById('openLp').onclick = () => invoke('toggle_launchpad', { category: null });

listen('settings-open', e => {
  const p = e.payload || {};
  if (p.appId) { setPage('apps'); pageApps(p.appId); }
  else if (p.page) setPage(p.page);
});

async function reload() {
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  applyTheme(cfg.settings);
  translateDom();
  if (!document.activeElement || document.activeElement === document.body) render();
}

(async () => {
  info = await invoke('app_info').catch(() => ({}));
  document.getElementById('ver').textContent = 'v' + (info.version || '');
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  applyTheme(cfg.settings);
  setPage('dock');
  onConfigChanged(reload);
  setInterval(() => applyTheme(cfg.settings), 60000);
})().catch(e => console.error(e));
