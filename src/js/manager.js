// SlaxxSTARTER – App-Manager und Einstellungen
import {
  invoke, listen, currentWebview, loadConfig, saveConfig, onConfigChanged, setLang, t, esc, applyTheme, setIcon,
  translateDom, catById, appsIn, catBadge, deleteApp, deleteCategory, addCategory, moveApp, moveAppToCategory,
  addPathsToConfig, toast, debounce, normalizeConfig, buildFirstRunConfig, clearIconCache, getLang, launchApp, OS,
} from './common.js';
import { appEditor, importDialog, confirmDialog, categoryDialog, pickFile } from './dialogs.js';
import { HELP } from './help.js';

const main = document.getElementById('main');
let cfg = null;
let page = 'apps';
let selCat = null;
let info = {};

const save = () => saveConfig(cfg).catch(e => { console.error(e); toast(String(e)); });
const saveSoon = debounce(save, 250);

function setPage(p) {
  page = p || 'apps';
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  render();
  main.scrollTop = 0;
}
function render() {
  ({ apps: pageApps, settings: pageSettings, help: pageHelp, info: pageInfo }[page] || pageApps)();
}

// ------------------------------------------------------------ Ziehen von Zeilen (Griff ⋮⋮)

/**
 * Zieht eine Zeile am Griff. onTarget(row, ev) liefert Ziel-Info; onDrop(target) führt aus.
 */
function dragRow(e, row, findTarget, onDrop) {
  e.preventDefault();
  const h = e.currentTarget;
  h.setPointerCapture(e.pointerId);
  row.classList.add('dragging');
  let target = null;
  const clear = () => document.querySelectorAll('.drop-above, .drop-below, .drop-into').forEach(n => n.classList.remove('drop-above', 'drop-below', 'drop-into'));
  const move = ev => {
    clear();
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    target = el ? findTarget(el, ev) : null;
    if (target) target.el.classList.add(target.into ? 'drop-into' : target.after ? 'drop-below' : 'drop-above');
    if (ev.clientY < 60) main.scrollTop -= 12;
    if (ev.clientY > innerHeight - 40) main.scrollTop += 12;
  };
  const up = () => {
    h.removeEventListener('pointermove', move);
    h.removeEventListener('pointerup', up);
    h.removeEventListener('pointercancel', up);
    row.classList.remove('dragging');
    clear();
    if (target) onDrop(target);
  };
  h.addEventListener('pointermove', move);
  h.addEventListener('pointerup', up);
  h.addEventListener('pointercancel', up);
}
const beforeAfter = (el, ev) => { const b = el.getBoundingClientRect(); return ev.clientY > b.top + b.height / 2; };

// ------------------------------------------------------------ Apps & Kategorien

function pageApps() {
  if (!catById(cfg, selCat)) selCat = cfg.categories[0] ? cfg.categories[0].id : null;
  const cat = catById(cfg, selCat);
  main.innerHTML = `
    <h1>${esc(t('mgr.title'))}</h1><p class="sub">${esc(t('mgr.sub'))}</p>
    <div class="mgr">
      <div class="card cats">
        <div class="card-head"><h2>${esc(t('mgr.categories'))}</h2></div>
        <div id="clist"></div>
        <div class="cat-add"><button class="btn" id="newCat">＋ ${esc(t('mgr.newCat'))}</button></div>
      </div>
      <div class="card apps">
        <div class="card-head"><h2 id="ahead"></h2></div>
        <div class="toolbar">
          <button class="btn primary" id="imp">＋ ${esc(t('mgr.import'))}</button>
          <button class="btn" id="newApp">${esc(t('mgr.newApp'))}</button>
          <span style="flex:1"></span>
          <button class="btn" id="sortAz">${esc(t('mgr.sortAz'))}</button>
        </div>
        <div id="alist"></div>
        <div class="dropzone" id="dz">${esc(t('mgr.dropHint'))}</div>
      </div>
    </div>`;
  const clist = main.querySelector('#clist');
  const alist = main.querySelector('#alist');
  main.querySelector('#ahead').innerHTML = cat ? `${catBadge(cat, 26)}<span>${esc(cat.name)}</span>` : esc(t('mgr.noCat'));

  // Kategorien
  for (const c of cfg.categories) {
    const r = document.createElement('div');
    r.className = 'crow' + (c.id === selCat ? ' sel' : '');
    r.dataset.cat = c.id;
    r.innerHTML = `<span class="handle" title="${esc(t('mgr.dragSort'))}">⋮⋮</span>${catBadge(c, 28)}<span class="nm">${esc(c.name)}</span><span class="cnt">${appsIn(cfg, c.id).length}</span>
      <button class="ibtn" data-r="edit" title="${esc(t('mgr.editCat'))}">✎</button><button class="ibtn del" data-r="del" title="${esc(t('btn.delete'))}">🗑</button>`;
    r.addEventListener('click', e => { if (e.target.closest('button, .handle')) return; selCat = c.id; pageApps(); });
    r.addEventListener('dblclick', () => editCat(c));
    r.querySelector('[data-r=edit]').onclick = () => editCat(c);
    r.querySelector('[data-r=del]').onclick = async () => {
      const n = appsIn(cfg, c.id).length;
      const other = cfg.categories.find(x => x.id !== c.id);
      const msg = n && other ? t('mgr.confirmDelCatMove', { name: c.name, n, other: other.name }) : n ? t('mgr.confirmDelCatApps', { name: c.name, n }) : t('mgr.confirmDelCat', { name: c.name });
      if (!await confirmDialog(msg, t('btn.delete'))) return;
      deleteCategory(cfg, c.id); save(); pageApps();
    };
    r.querySelector('.handle').addEventListener('pointerdown', e => dragRow(e, r,
      (el, ev) => { const x = el.closest('.crow'); return x && x !== r ? { el: x, id: x.dataset.cat, after: beforeAfter(x, ev) } : null; },
      tg => {
        const from = cfg.categories.findIndex(x => x.id === c.id);
        const [m] = cfg.categories.splice(from, 1);
        cfg.categories.splice(cfg.categories.findIndex(x => x.id === tg.id) + (tg.after ? 1 : 0), 0, m);
        save(); pageApps();
      }));
    clist.appendChild(r);
  }

  // Apps der gewählten Kategorie
  const apps = cat ? appsIn(cfg, cat.id) : [];
  if (!apps.length) alist.innerHTML = `<div class="empty-list">${esc(cat ? t('mgr.emptyCat', { cat: cat.name }) : t('mgr.noCat'))}</div>`;
  for (const a of apps) {
    const r = document.createElement('div');
    r.className = 'arow';
    r.dataset.id = a.id;
    r.innerHTML = `<span class="handle" title="${esc(t('mgr.dragSortApp'))}">⋮⋮</span><img><div class="txt"><b>${esc(a.name)}</b><span>${esc(a.exec)}</span></div>
      <select class="input" title="${esc(t('mgr.moveTo'))}">${cfg.categories.map(c => `<option value="${esc(c.id)}"${c.id === a.category ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <button class="ibtn" data-r="run" title="${esc(t('mgr.test'))}">▶</button>
      <button class="ibtn" data-r="edit" title="${esc(t('mgr.edit'))}">✎</button>
      <button class="ibtn del" data-r="del" title="${esc(t('btn.delete'))}">🗑</button>`;
    setIcon(r.querySelector('img'), a.icon);
    r.querySelector('select').onchange = e => { moveAppToCategory(cfg, a.id, e.target.value); save(); pageApps(); toast(t('mgr.moved', { name: a.name, cat: catById(cfg, e.target.value).name })); };
    r.querySelector('[data-r=run]').onclick = () => launchApp(a).catch(err => toast(String(err)));
    r.querySelector('[data-r=edit]').onclick = () => editApp(a);
    r.querySelector('[data-r=del]').onclick = async () => {
      if (!await confirmDialog(t('app.confirmDelete', { name: a.name }), t('btn.delete'))) return;
      deleteApp(cfg, a.id); save(); pageApps();
    };
    r.addEventListener('dblclick', e => { if (!e.target.closest('select, button, .handle')) editApp(a); });
    r.querySelector('.handle').addEventListener('pointerdown', e => dragRow(e, r,
      (el, ev) => {
        const cr = el.closest('.crow');
        if (cr) return cr.dataset.cat === a.category ? null : { el: cr, cat: cr.dataset.cat, into: true };
        const x = el.closest('.arow');
        return x && x !== r ? { el: x, id: x.dataset.id, after: beforeAfter(x, ev) } : null;
      },
      tg => {
        if (tg.cat) { moveAppToCategory(cfg, a.id, tg.cat); toast(t('mgr.moved', { name: a.name, cat: catById(cfg, tg.cat).name })); }
        else moveApp(cfg, a.id, tg.id, tg.after);
        save(); pageApps();
      }));
    alist.appendChild(r);
  }

  main.querySelector('#newCat').onclick = async () => {
    const r = await categoryDialog(null);
    if (!r) return;
    selCat = addCategory(cfg, r.name, r.color).id;
    save(); pageApps();
  };
  main.querySelector('#imp').onclick = async () => {
    if (!cat) return;
    const n = await importDialog(cfg, { category: cat.id });
    if (n) { await save(); pageApps(); toast(t('imp.done', { n })); }
  };
  main.querySelector('#newApp').onclick = async () => {
    if (!cat) return;
    if (await appEditor(cfg, null, { category: cat.id })) { await save(); pageApps(); }
  };
  main.querySelector('#sortAz').onclick = () => {
    if (!cat) return;
    const sorted = appsIn(cfg, cat.id).sort((x, y) => x.name.localeCompare(y.name, getLang()));
    cfg.apps = cfg.apps.filter(a => a.category !== cat.id).concat(sorted);
    save(); pageApps(); toast(t('mgr.sorted'));
  };
}

async function editApp(a) {
  if (await appEditor(cfg, a)) { await save(); pageApps(); }
}
async function editCat(c) {
  const r = await categoryDialog(c);
  if (!r) return;
  c.name = r.name; c.color = r.color;
  save(); pageApps();
}

// Programme aus Nemo/Mint-Menü hineinziehen
if (currentWebview) {
  currentWebview.onDragDropEvent(async ev => {
    if (page !== 'apps') return;
    const p = ev.payload;
    const dz = document.getElementById('dz');
    const dpr = window.devicePixelRatio || 1;
    document.querySelectorAll('.drop-into').forEach(n => n.classList.remove('drop-into'));
    let target = selCat, row = null;
    if (p.position) {
      const el = document.elementFromPoint(p.position.x / dpr, p.position.y / dpr);
      row = el && el.closest('.crow');
      if (row) target = row.dataset.cat;
    }
    if (p.type === 'enter' || p.type === 'over') {
      if (dz) dz.classList.add('active');
      if (row) row.classList.add('drop-into');
    } else if (p.type === 'drop') {
      if (dz) dz.classList.remove('active');
      if (!target) return;
      const n = await addPathsToConfig(cfg, p.paths || [], target);
      selCat = target;
      await save();
      pageApps();
      toast(t('mgr.added', { n, cat: catById(cfg, target).name }));
    } else if (dz) dz.classList.remove('active');
  }).catch(() => {});
}

// ------------------------------------------------------------ Einstellungen

const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span></span></label>`;
const setRow = (title, desc, control) => `<div class="set"><div class="lbl"><b>${esc(title)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</div>${control}</div>`;

function keyName(e) {
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^F\d{1,2}$/.test(c)) return c;
  return { Space: 'Space', Enter: 'Enter', Tab: 'Tab', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', Insert: 'Insert', Delete: 'Delete' }[c] || null;
}

async function pageSettings() {
  const S = cfg.settings;
  const autostart = await invoke('get_autostart').catch(() => false);
  const wayland = (info.session || '').toLowerCase() === 'wayland';
  main.innerHTML = `
    <h1>${esc(t('nav.settings'))}</h1><p class="sub">${esc(t('set.sub'))}</p>
    ${wayland ? `<div class="scard" style="padding:12px 18px">${esc(t('set.warnWayland'))}</div>` : ''}
    <div class="scard"><h2>${esc(t('set.bar'))}</h2>
      <div class="set"><div class="lbl"><b>${esc(t('set.side'))}</b><span>${esc(t('set.sideDesc'))}</span></div>
        <div class="sidegrid">${['left', 'right', 'free'].map(s => `<button class="sidebtn${S.side === s ? ' sel' : ''}" data-s="${s}"><small>${esc(t('side.' + s))}</small><i></i></button>`).join('')}</div></div>
      <p class="hint" style="margin:-4px 0 10px">${esc(t('set.freeHint'))}</p>
      ${setRow(t('set.lock'), t('set.lockDesc'), sw('lock', S.lockPos))}
      ${setRow(t('set.width'), t('set.widthDesc'), `<input type="range" id="w" min="10" max="35" step="1" value="${S.widthPct}"><span class="val" id="wv">${S.widthPct} %</span>`)}
    </div>
    <div class="scard"><h2>${esc(t('set.look'))}</h2>
      ${setRow(t('set.language'), '', `<select class="input" id="lang"><option value="de">Deutsch</option><option value="en">English</option></select>`)}
      ${setRow(t('set.theme'), t('set.themeDesc'), `<select class="input" id="theme"><option value="auto">${esc(t('theme.auto'))}</option><option value="system">${esc(t('theme.system'))}</option><option value="light">${esc(t('theme.light'))}</option><option value="dark">${esc(t('theme.dark'))}</option></select>`)}
    </div>
    <div class="scard"><h2>${esc(t('set.menu'))}</h2>
      ${setRow(t('set.sort'), t('set.sortDesc'), sw('sortName', S.sortByName))}
      ${setRow(t('set.view'), t('set.viewDesc'), `<select class="input" id="viewMode"><option value="icons">${esc(t('view.icons'))}</option><option value="list">${esc(t('view.list'))}</option></select>`)}
    </div>
    <div class="scard"><h2>${esc(t('set.startup'))}</h2>
      ${setRow(t('set.autostart'), t('set.autostartDesc'), sw('auto', autostart))}
      ${setRow(t('set.hotkey'), t('set.hotkeyDesc'), `<button class="input keycap" id="hk">${esc(S.hotkey || t('set.hotkeyNone'))}</button><button class="btn small" id="hkReset">${esc(t('set.reset'))}</button>`)}
    </div>
    <div class="scard"><h2>${esc(t('set.data'))}</h2>
      ${setRow(t('set.rescanIcons'), t('set.rescanIconsDesc'), `<button class="btn" id="rescan">${esc(t('set.rescan'))}</button>`)}
      ${setRow(t('set.list'), t('set.listDesc'), `<button class="btn" id="lexp">${esc(t('set.export'))}</button><button class="btn" id="limp">${esc(t('set.importCfg'))}</button>`)}
      ${setRow(t('set.backup'), t('set.backupDesc'), `<button class="btn" id="exp">${esc(t('set.export'))}</button><button class="btn" id="impc">${esc(t('set.importCfg'))}</button>`)}
      ${setRow(t('set.resetAll'), t('set.resetAllDesc'), `<button class="btn danger" id="resetAll">${esc(t('set.resetBtn'))}</button>`)}
    </div>`;
  const $ = s => main.querySelector(s);
  main.querySelectorAll('.sidebtn').forEach(b => b.onclick = async () => {
    S.side = b.dataset.s;
    if (S.side === 'free') {
      const g = await invoke('bar_geom').catch(() => null);
      if (g) { S.posX = g.x; S.posY = g.y; }
    }
    save(); pageSettings();
  });
  $('#lock').onchange = e => { S.lockPos = e.target.checked; save(); };
  $('#sortName').onchange = e => { S.sortByName = e.target.checked; save(); };
  $('#viewMode').value = S.viewMode === 'list' ? 'list' : 'icons';
  $('#viewMode').onchange = e => { S.viewMode = e.target.value; save(); };
  $('#w').oninput = e => { S.widthPct = +e.target.value; $('#wv').textContent = S.widthPct + ' %'; saveSoon(); };
  $('#lang').value = S.lang;
  $('#theme').value = S.theme;
  $('#lang').onchange = e => { S.lang = e.target.value; setLang(S.lang); save(); pageSettings(); };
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
  // App-Liste (Kategorien + Apps, ohne Einstellungen) – für einen anderen Rechner oder ein anderes System
  $('#lexp').onclick = async () => {
    const list = { type: 'slaxxstarter-list', version: 1, os: OS, exported: new Date().toISOString(), categories: cfg.categories, apps: cfg.apps };
    const ok = await invoke('save_file_dialog', { name: 'slaxxstarter-apps.json', content: JSON.stringify(list, null, 2) }).catch(e => { toast(String(e)); return false; });
    if (ok) toast(t('set.listExported', { n: cfg.apps.length }));
  };
  $('#limp').onclick = async () => {
    const f = await pickFile('json');
    if (!f) return;
    try {
      const data = JSON.parse(await invoke('read_text_file', { path: f }));
      // eigene Listen und komplette Sicherungen (ab 0.2) werden beide angenommen
      const ok = data && Array.isArray(data.apps) && Array.isArray(data.categories) && (data.type === 'slaxxstarter-list' || data.version === 2);
      if (!ok) throw new Error(t('set.badList'));
      if (!await confirmDialog(t('set.confirmList', { n: data.apps.length }), t('set.importCfg'), false)) return;
      const res = await invoke('relocate_apps', { apps: data.apps });
      cfg = normalizeConfig({ ...cfg, categories: data.categories, apps: res.apps });
      await save(); pageSettings();
      let msg = t('set.listImported', { n: res.apps.length });
      if (res.fixed) msg += ' ' + t('set.listFixed', { n: res.fixed });
      if (res.missing.length) msg += ' ' + t('set.listMissing', { names: res.missing.slice(0, 5).join(', ') + (res.missing.length > 5 ? ' …' : '') });
      toast(msg, res.missing.length ? 9000 : 5000);
    } catch (err) { toast(String(err.message || err)); }
  };
  $('#impc').onclick = async () => {
    const f = await pickFile('json');
    if (!f) return;
    try {
      const data = JSON.parse(await invoke('read_text_file', { path: f }));
      if (!data || data.version !== 2 || !Array.isArray(data.apps)) throw new Error(t('set.badBackup'));
      if (!await confirmDialog(t('set.confirmImport'), t('set.importCfg'), false)) return;
      cfg = normalizeConfig(data);
      await save(); setLang(cfg.settings.lang); applyTheme(cfg.settings); pageSettings(); toast(t('set.imported'));
    } catch (err) { toast(String(err.message || err)); }
  };
  $('#resetAll').onclick = async () => {
    if (!await confirmDialog(t('set.confirmReset'), t('set.resetBtn'))) return;
    const fresh = await buildFirstRunConfig();
    fresh.settings.lang = S.lang;
    cfg = normalizeConfig(fresh);
    await save(); pageSettings(); toast(t('set.resetDone'));
  };
}

// ------------------------------------------------------------ Hilfe & Info

function pageHelp() {
  let h = HELP[getLang()] || HELP.de;
  if (OS === 'macos') {
    // Hilfe an macOS anpassen
    h = h.replace(/<li><b>(Leiste auf einer Cinnamon-Leiste|Bar on top of a Cinnamon panel):.*?<\/li>/s, '')
      .replace(/Programme aus dem Mint-Menü, <code>\.desktop<\/code>-Dateien, AppImages oder Skripte aus Nemo/g, 'Apps aus dem Finder oder dem Programme-Ordner, Skripte oder Ordner')
      .replace(/programs from the Mint menu, <code>\.desktop<\/code> files, AppImages or scripts from Nemo/g, 'apps from the Finder or the Applications folder, scripts or folders')
      .replace(/„Aus Mint-Menü hinzufügen…“/g, '„Aus Programme-Ordner hinzufügen…“').replace(/“Add from Mint menu…”/g, '“Add from Applications…”')
      .replace(/alle installierten Programme stehen zum Anhaken bereit/g, 'alle Programme aus „Programme“ stehen zum Anhaken bereit')
      .replace(/all installed programs are listed to tick/g, 'all apps from “Applications” are listed to tick')
      .replace(/Strg<\/kbd>\+<kbd>Alt/g, 'ctrl</kbd>+<kbd>option').replace(/Ctrl<\/kbd>\+<kbd>Alt/g, 'control</kbd>+<kbd>option')
      .replace(/Leertaste/g, 'Leertaste').replace(/<code>~\/\.config\/slaxxstarter\/config\.json<\/code>/g, '<code>~/.config/slaxxstarter/config.json</code>');
  }
  main.innerHTML = `<div class="help">${h}</div>`;
}

function pageInfo() {
  main.innerHTML = `<div class="info">
    <img src="img/logo.png" alt="">
    <div class="brandline">Slaxx<b>STARTER</b></div>
    <p class="sub">${esc(t('info.tagline'))}</p>
    <div class="scard">
      <div class="kv"><span>${esc(t('info.version'))}</span><span>${esc(info.version || '')}</span></div>
      <div class="kv"><span>${esc(t('info.author'))}</span><span>IT-Dummkopfen</span></div>
      <div class="kv"><span>GitHub</span><span><a id="gh">github.com/IT-DUMMKOPFEN/SlaxxSTARTER</a></span></div>
      <div class="kv"><span>${esc(t('info.license'))}</span><span>MIT</span></div>
      <div class="kv"><span>${esc(t('info.tech'))}</span><span>Tauri 2 · Rust · ${OS === 'macos' ? 'WebKit (macOS)' : 'WebKitGTK'}</span></div>
      <div class="kv"><span>${esc(t('info.config'))}</span><span>${esc(info.configPath || '')}</span></div>
      <div class="kv"><span>${esc(t('info.counts'))}</span><span>${esc(t('info.countsVal', { a: cfg.apps.length, c: cfg.categories.length }))}</span></div>
    </div>
    <p class="hint">${esc(t('info.family'))}</p>
  </div>`;
  main.querySelector('#gh').onclick = () => invoke('open_url', { url: 'https://github.com/IT-DUMMKOPFEN/SlaxxSTARTER' });
}

// ------------------------------------------------------------ Start

document.querySelectorAll('#nav button').forEach(b => b.onclick = () => setPage(b.dataset.page));
document.getElementById('openMenu').onclick = () => invoke('toggle_menu');

listen('manager-open', e => {
  const p = e.payload || {};
  if (p.category) selCat = p.category;
  setPage(p.page || page);
});

async function reload() {
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  applyTheme(cfg.settings);
  translateDom();
  if (!document.querySelector('.modal-back') && (!document.activeElement || document.activeElement === document.body)) render();
}

(async () => {
  info = await invoke('app_info').catch(() => ({}));
  document.getElementById('ver').textContent = 'v' + (info.version || '');
  cfg = await loadConfig();
  setLang(cfg.settings.lang);
  applyTheme(cfg.settings);
  setPage('apps');
  onConfigChanged(reload);
  setInterval(() => applyTheme(cfg.settings), 60000);
})().catch(console.error);
