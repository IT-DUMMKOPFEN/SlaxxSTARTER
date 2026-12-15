// SlaxxSTARTER – Dialoge für Launchpad und Einstellungen
import { invoke, t, esc, setIcon, uid, appFromDesktop, guessCategory, inDock, toggleDock, getLang, COLORS } from './common.js';

let modalCount = 0;
export function modalOpen() { return modalCount > 0; }

export async function pickFile(kind) {
  window.__pickerBusy = true;
  try { return await invoke('pick_file', { kind }); }
  catch { return null; }
  finally { setTimeout(() => { window.__pickerBusy = false; }, 400); }
}

export function openModal(html, { wide = false, onKey } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog">${html}</div>`;
  document.body.appendChild(back);
  modalCount++;
  const modal = back.firstElementChild;
  let closed = false;
  const keyHandler = e => {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); modal.dispatchEvent(new CustomEvent('cancel')); }
    else if (onKey) onKey(e);
  };
  document.addEventListener('keydown', keyHandler, true);
  function close() {
    if (closed) return;
    closed = true;
    modalCount--;
    document.removeEventListener('keydown', keyHandler, true);
    back.remove();
  }
  back.addEventListener('pointerdown', e => {
    if (e.target === back) { close(); modal.dispatchEvent(new CustomEvent('cancel')); }
  });
  back.addEventListener('click', e => e.stopPropagation());
  setTimeout(() => { const f = modal.querySelector('[autofocus]'); if (f) { f.focus(); if (f.select) f.select(); } }, 30);
  return { modal, close };
}

export function confirmDialog(message, okLabel, danger = true) {
  return new Promise(resolve => {
    const { modal, close } = openModal(`
      <h2>${esc(t('dlg.confirmTitle'))}</h2>
      <div class="body"><p style="margin:4px 0 6px;line-height:1.45">${esc(message)}</p></div>
      <div class="foot"><button class="btn" data-a="no">${esc(t('btn.cancel'))}</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-a="yes" autofocus>${esc(okLabel || t('btn.ok'))}</button></div>`,
    { onKey: e => { if (e.key === 'Enter') { e.preventDefault(); close(); resolve(true); } } });
    modal.addEventListener('cancel', () => resolve(false));
    modal.querySelector('[data-a=no]').onclick = () => { close(); resolve(false); };
    modal.querySelector('[data-a=yes]').onclick = () => { close(); resolve(true); };
  });
}

export function promptDialog(title, value = '', placeholder = '') {
  return new Promise(resolve => {
    const { modal, close } = openModal(`
      <h2>${esc(title)}</h2>
      <div class="body"><input class="input" id="pv" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus></div>
      <div class="foot"><button class="btn" data-a="no">${esc(t('btn.cancel'))}</button>
      <button class="btn primary" data-a="yes">${esc(t('btn.ok'))}</button></div>`);
    const inp = modal.querySelector('#pv');
    const ok = () => { const v = inp.value.trim(); close(); resolve(v || null); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    modal.addEventListener('cancel', () => resolve(null));
    modal.querySelector('[data-a=no]').onclick = () => { close(); resolve(null); };
    modal.querySelector('[data-a=yes]').onclick = ok;
  });
}

/** Kategorie anlegen/bearbeiten: Name + Farbe. */
export function categoryDialog(cat) {
  return new Promise(resolve => {
    let color = (cat && cat.color) || COLORS[Math.floor(Math.random() * COLORS.length)];
    const { modal, close } = openModal(`
      <h2>${esc(cat ? t('cat.editTitle') : t('cat.newTitle'))}</h2>
      <div class="body">
        <div class="field"><label>${esc(t('cat.name'))}</label><input class="input" id="cn" value="${esc(cat ? cat.name : '')}" placeholder="${esc(t('cat.namePh'))}" autofocus></div>
        <div class="field"><label>${esc(t('cat.color'))}</label><div class="color-row" id="cc"></div></div>
      </div>
      <div class="foot"><button class="btn" data-a="no">${esc(t('btn.cancel'))}</button><button class="btn primary" data-a="yes">${esc(t('btn.save'))}</button></div>`);
    const cc = modal.querySelector('#cc');
    const drawColors = () => {
      cc.innerHTML = COLORS.map(c => `<span class="color-dot${c === color ? ' sel' : ''}" data-c="${c}" style="background:${c}"></span>`).join('') +
        `<input type="color" value="${esc(color)}" title="${esc(t('cat.ownColor'))}" style="width:30px;height:26px;border:0;background:none;padding:0">`;
      cc.querySelectorAll('.color-dot').forEach(d => d.onclick = () => { color = d.dataset.c; drawColors(); });
      cc.querySelector('input').oninput = e => { color = e.target.value; cc.querySelectorAll('.color-dot').forEach(d => d.classList.remove('sel')); };
    };
    drawColors();
    const inp = modal.querySelector('#cn');
    const ok = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } close(); resolve({ name: v, color }); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    modal.addEventListener('cancel', () => resolve(null));
    modal.querySelector('[data-a=no]').onclick = () => { close(); resolve(null); };
    modal.querySelector('[data-a=yes]').onclick = ok;
  });
}

function catOptions(cfg, selected, withAuto = false) {
  let h = withAuto ? `<option value="__auto">${esc(t('imp.autoCat'))}</option>` : '';
  h += `<option value="">${esc(t('cat.none'))}</option>`;
  for (const c of cfg.categories) h += `<option value="${esc(c.id)}"${c.id === selected ? ' selected' : ''}>${esc(c.name)}</option>`;
  return h;
}

/**
 * App anlegen oder bearbeiten. Ändert cfg direkt.
 * Ergebnis: 'saved' | 'deleted' | null
 */
export function appEditor(cfg, app, opts = {}) {
  const isNew = !app;
  const a = app ? { ...app } : { id: uid(), name: '', exec: '', icon: 'application-x-executable', desktop: '', desktopId: '', wmClass: '', terminal: false, comment: '', category: opts.category || '', customExec: true };
  const pinned = isNew ? !!opts.dock : inDock(cfg, 'app', a.id);
  return new Promise(resolve => {
    const { modal, close } = openModal(`
      <h2>${esc(isNew ? t('app.newTitle') : t('app.editTitle'))}</h2>
      <div class="body">
        <div class="row" style="align-items:flex-start;gap:16px">
          <img class="icon-preview" id="ip" title="${esc(t('app.pickIcon'))}" style="cursor:pointer">
          <div class="grow">
            <div class="field" style="margin-top:0"><label>${esc(t('app.name'))}</label><input class="input" id="an" value="${esc(a.name)}" autofocus></div>
          </div>
        </div>
        <div class="field"><label>${esc(t('app.exec'))}</label>
          <div class="row"><input class="input grow" id="ae" value="${esc(a.exec)}" placeholder="${esc(t('app.execPh'))}"><button class="btn" id="pe">${esc(t('app.browse'))}</button></div>
          ${a.desktop ? `<span class="hint">${esc(t('app.linked', { file: a.desktopId || a.desktop }))}</span>` : ''}
        </div>
        <div class="field"><label>${esc(t('app.icon'))}</label>
          <div class="row"><input class="input grow" id="ai" value="${esc(a.icon)}" placeholder="${esc(t('app.iconPh'))}"><button class="btn" id="pi">${esc(t('app.pickIcon'))}</button></div>
          <span class="hint">${esc(t('app.iconHint'))}</span>
        </div>
        <div class="field"><label>${esc(t('app.category'))}</label><select class="input" id="ac">${catOptions(cfg, a.category)}</select></div>
        <div class="row" style="gap:22px;margin:12px 0 4px">
          <label class="check"><input type="checkbox" id="ad"${pinned ? ' checked' : ''}> ${esc(t('app.inDock'))}</label>
          <label class="check"><input type="checkbox" id="at"${a.terminal ? ' checked' : ''}> ${esc(t('app.terminal'))}</label>
        </div>
      </div>
      <div class="foot">
        ${isNew ? '' : `<button class="btn danger" data-a="del">${esc(t('btn.delete'))}</button>`}
        <span class="spacer"></span>
        <button class="btn" data-a="no">${esc(t('btn.cancel'))}</button>
        <button class="btn primary" data-a="yes">${esc(t('btn.save'))}</button>
      </div>`);
    const $ = s => modal.querySelector(s);
    const ip = $('#ip');
    setIcon(ip, a.icon);
    let it;
    $('#ai').addEventListener('input', () => { clearTimeout(it); it = setTimeout(() => setIcon(ip, $('#ai').value.trim()), 250); });
    const pickIcon = async () => { const f = await pickFile('icon'); if (f) { $('#ai').value = f; setIcon(ip, f); } };
    ip.onclick = pickIcon;
    $('#pi').onclick = pickIcon;
    $('#pe').onclick = async () => {
      const f = await pickFile('program');
      if (!f) return;
      if (f.endsWith('.desktop')) {
        const d = await invoke('read_desktop_file', { path: f, lang: getLang() });
        if (d) {
          const n = appFromDesktop(d);
          Object.assign(a, { desktop: n.desktop, desktopId: n.desktopId, wmClass: n.wmClass, customExec: false });
          $('#an').value = $('#an').value || n.name; $('#ae').value = n.exec; $('#ai').value = n.icon; setIcon(ip, n.icon);
          $('#at').checked = n.terminal;
          return;
        }
      }
      $('#ae').value = "'" + f.replace(/'/g, "'\\''") + "'";
      if (!$('#an').value) $('#an').value = f.split('/').pop().replace(/\.(appimage|sh|run)$/i, '');
    };
    const origExec = a.exec;
    const ok = () => {
      const name = $('#an').value.trim();
      const exec = $('#ae').value.trim();
      if (!name) { $('#an').focus(); return; }
      if (!exec) { $('#ae').focus(); return; }
      a.name = name;
      if (exec !== origExec) a.customExec = true;
      a.exec = exec;
      a.icon = $('#ai').value.trim();
      a.category = $('#ac').value;
      a.terminal = $('#at').checked;
      if (isNew) cfg.apps.push(a);
      else { const i = cfg.apps.findIndex(x => x.id === a.id); if (i >= 0) cfg.apps[i] = a; }
      toggleDock(cfg, 'app', a.id, $('#ad').checked);
      close();
      resolve('saved');
    };
    modal.querySelectorAll('input.input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }));
    modal.addEventListener('cancel', () => resolve(null));
    $('[data-a=no]').onclick = () => { close(); resolve(null); };
    $('[data-a=yes]').onclick = ok;
    const del = $('[data-a=del]');
    if (del) del.onclick = async () => {
      close();
      if (await confirmDialog(t('app.confirmDelete', { name: a.name }), t('btn.delete'))) {
        cfg.apps = cfg.apps.filter(x => x.id !== a.id);
        cfg.dock = cfg.dock.filter(r => !(r.type === 'app' && r.id === a.id));
        resolve('deleted');
      } else resolve(null);
    };
  });
}

/** Apps aus dem Mint-Menü übernehmen. Ändert cfg, gibt Anzahl zurück (0 = nichts). */
export function importDialog(cfg, opts = {}) {
  return new Promise(async resolve => {
    const { modal, close } = openModal(`
      <h2>${esc(t('imp.title'))}</h2>
      <div class="body">
        <p class="hint" style="margin:0 0 10px">${esc(t('imp.hint'))}</p>
        <div class="row" style="margin-bottom:10px">
          <input class="input grow" id="is" placeholder="${esc(t('imp.search'))}" autofocus>
          <button class="btn small" id="ia">${esc(t('imp.all'))}</button>
          <button class="btn small" id="in">${esc(t('imp.none'))}</button>
        </div>
        <div class="import-list" id="il"><div class="hint" style="padding:20px;text-align:center">${esc(t('imp.loading'))}</div></div>
        <div class="row" style="margin-top:12px;gap:14px;flex-wrap:wrap">
          <label class="hint">${esc(t('imp.target'))}</label>
          <select class="input" id="ic" style="width:auto;min-width:200px">${catOptions(cfg, '', true)}</select>
          <label class="check"><input type="checkbox" id="idk"> ${esc(t('imp.toDock'))}</label>
        </div>
      </div>
      <div class="foot"><span class="hint" id="icount"></span><span class="spacer"></span>
        <button class="btn" data-a="no">${esc(t('btn.cancel'))}</button>
        <button class="btn primary" data-a="yes">${esc(t('imp.add'))}</button></div>`, { wide: true });
    const $ = s => modal.querySelector(s);
    if (opts.category) $('#ic').value = opts.category;
    modal.addEventListener('cancel', () => resolve(0));
    $('[data-a=no]').onclick = () => { close(); resolve(0); };
    let list = [];
    try { list = await invoke('list_desktop_apps', { lang: getLang() }); } catch { list = []; }
    const have = new Set(cfg.apps.map(a => a.desktopId).filter(Boolean));
    list = list.filter(d => !have.has(d.id));
    const sel = new Set();
    const count = () => { $('#icount').textContent = t('imp.selected', { n: sel.size }); };
    const draw = () => {
      const q = $('#is').value.trim().toLowerCase();
      const shown = list.filter(d => !q || d.name.toLowerCase().includes(q) || (d.comment || '').toLowerCase().includes(q) || d.id.toLowerCase().includes(q));
      const il = $('#il');
      if (!list.length) { il.innerHTML = `<div class="hint" style="padding:20px;text-align:center">${esc(t('imp.allThere'))}</div>`; return shown; }
      il.innerHTML = '';
      for (const d of shown.slice(0, 600)) {
        const row = document.createElement('label');
        row.className = 'import-row';
        row.innerHTML = `<input type="checkbox"${sel.has(d.id) ? ' checked' : ''}><img><div class="txt"><span class="nm">${esc(d.name)}</span><span class="cm">${esc(d.comment || d.id)}</span></div>`;
        setIcon(row.querySelector('img'), d.icon);
        row.querySelector('input').onchange = e => { if (e.target.checked) sel.add(d.id); else sel.delete(d.id); count(); };
        il.appendChild(row);
      }
      return shown;
    };
    let shown = draw();
    count();
    $('#is').addEventListener('input', () => { shown = draw(); });
    $('#ia').onclick = () => { shown.forEach(d => sel.add(d.id)); draw(); count(); };
    $('#in').onclick = () => { sel.clear(); draw(); count(); };
    $('[data-a=yes]').onclick = () => {
      const target = $('#ic').value;
      const toDock = $('#idk').checked;
      let n = 0;
      for (const d of list) {
        if (!sel.has(d.id)) continue;
        const cat = target === '__auto' ? guessCategory(cfg, d.categories) : target;
        const app = appFromDesktop(d, cat);
        cfg.apps.push(app);
        if (toDock) cfg.dock.push({ type: 'app', id: app.id });
        n++;
      }
      close();
      resolve(n);
    };
  });
}
