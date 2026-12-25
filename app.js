'use strict';
const KEY = 'gym-log:v1';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
// Local date: toISOString would shift late-evening sessions to another day.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const showDate = (d, o = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d + 'T12:00').toLocaleDateString('en-GB', o);
// Phone keyboards in many locales only offer a decimal comma.
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let loadFailed = false;
let data = { sessions: [], draft: null };
try { const raw = localStorage.getItem(KEY); if (raw) data = clean(JSON.parse(raw)); }
catch { loadFailed = true; }
let tab = 'workout', picked = '';

function clean(d) {
  if (!d || !Array.isArray(d.sessions)) throw new Error('Not a gym log backup');
  const session = s => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s.date) || !Array.isArray(s.exercises)) throw new Error('Damaged session');
    return { id: String(s.id || uid()), date: s.date, name: String(s.name || ''), notes: String(s.notes || ''),
      exercises: s.exercises.map(e => ({ name: String(e.name || ''), sets: (e.sets || []).map(x => ({ kg: x.kg ?? '', reps: x.reps ?? '' })) })) };
  };
  return { sessions: d.sessions.map(session), draft: d.draft ? session(d.draft) : null };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
  catch { toast('Could not save. Browser storage is full or blocked.'); return false; }
}
let toastTimer;
function toast(m) { const t = document.getElementById('toast'); t.textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.textContent = '', 3500); }

const sorted = () => [...data.sessions].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const names = () => [...new Map(sorted().flatMap(s => s.exercises.map(e => [e.name.toLowerCase(), e.name])).reverse()).values()].sort((a, b) => a.localeCompare(b));
const setText = s => s.kg === null || s.kg === '' ? plural(s.reps, 'rep') : `${s.kg} kg × ${s.reps}`;
function lastTime(name) {
  if (!name.trim()) return null;
  for (const s of sorted()) {
    if (s.id === data.draft?.id || (data.draft && s.date > data.draft.date)) continue;
    const e = s.exercises.find(e => same(e.name, name));
    if (e) return { date: s.date, sets: e.sets };
  }
  return null;
}

function render() {
  document.querySelectorAll('nav button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.getElementById('exercise-names').innerHTML = names().map(n => `<option value="${esc(n)}">`).join('');
  if (loadFailed) { app.innerHTML = '<h1>Could not read your log</h1><p>The saved data could not be opened, so nothing has been changed. Check that this browser allows site storage, then reload.</p>'; return; }
  app.innerHTML = { workout, history, progress }[tab]();
  if (tab === 'progress') bindChart();
}

function workout() {
  const d = data.draft;
  if (!d) {
    const recent = [], seen = new Set();
    for (const s of sorted()) { const k = s.name.toLowerCase() || s.exercises.map(e => e.name.toLowerCase()).join(); if (!seen.has(k)) { seen.add(k); recent.push(s); } }
    return `<h1>Workout</h1><p class="muted">${showDate(today())}</p>
      <div class="stack"><button class="primary" data-act="start">Start empty session</button></div>
      ${recent.length ? `<div class="stack"><h2>Repeat a session</h2>${recent.slice(0, 5).map(s => `<button data-act="repeat" data-id="${esc(s.id)}">${esc(s.name || s.exercises.map(e => e.name).join(', '))}</button>`).join('')}</div>` : ''}`;
  }
  const editing = data.sessions.some(s => s.id === d.id);
  return `<h1>${editing ? 'Edit session' : 'Current session'}</h1>
    <div class="row" style="margin-top:12px"><label style="flex:1">Name<input data-f="name" value="${esc(d.name)}" placeholder="Leg day"></label>
    <label style="flex:1">Date<input type="date" data-f="date" value="${d.date}"></label></div>
    ${d.exercises.map((e, i) => { const last = lastTime(e.name); return `<section class="card">
      <div class="row"><input data-f="ex" data-i="${i}" value="${esc(e.name)}" list="exercise-names" placeholder="Exercise name" aria-label="Exercise name" autocomplete="off">
      <button class="plain" data-act="rm-ex" data-i="${i}" aria-label="Remove exercise">✕</button></div>
      <p class="muted" data-last="${i}" style="margin-top:8px">${lastLine(last)}</p>
      <div class="set head"><span>Set</span><span>kg</span><span>Reps</span><span></span></div>
      ${e.sets.map((s, j) => `<div class="set"><span class="n">${j + 1}</span>
        ${['kg', 'reps'].map(f => `<input data-f="${f}" data-i="${i}" data-j="${j}" value="${esc(s[f])}" placeholder="${esc(last?.sets[j]?.[f] ?? '')}" inputmode="${f === 'kg' ? 'decimal' : 'numeric'}" aria-label="Set ${j + 1} ${f}" autocomplete="off">`).join('')}
        <button class="plain" data-act="rm-set" data-i="${i}" data-j="${j}" aria-label="Remove set ${j + 1}">✕</button></div>`).join('')}
      <button class="add" data-act="add-set" data-i="${i}">Add set</button></section>`; }).join('')}
    <div class="stack"><button data-act="add-ex">Add exercise</button>
    <label>Notes<textarea data-f="notes" rows="2">${esc(d.notes)}</textarea></label>
    <button class="primary" data-act="finish">${editing ? 'Save changes' : 'Finish session'}</button>
    <button class="plain danger" data-act="discard">${editing ? 'Cancel editing' : 'Discard session'}</button></div>`;
}
const lastLine = l => l ? `Last time, ${showDate(l.date, { day: 'numeric', month: 'short' })}: ${esc(l.sets.map(setText).join(', '))}` : '';

function history() {
  const list = sorted();
  return `<h1>History</h1><p class="muted">${plural(list.length, 'session')} logged</p>
    ${list.map(s => `<details class="card"><summary><b>${esc(s.name || 'Session')}</b><br><span class="muted">${showDate(s.date)}, ${plural(s.exercises.length, 'exercise')}</span></summary>
      <ul>${s.exercises.map(e => `<li><b>${esc(e.name)}</b><br>${esc(e.sets.map(setText).join(', '))}</li>`).join('')}</ul>
      ${s.notes ? `<p class="muted" style="white-space:pre-wrap">${esc(s.notes)}</p>` : ''}
      <div class="row"><button data-act="edit" data-id="${esc(s.id)}">Edit</button><button class="plain danger" data-act="del" data-id="${esc(s.id)}">Delete</button></div></details>`).join('')}
    <section class="card"><h2>Backup</h2><p class="muted">Your log is stored only in this browser. Save a backup file now and then, or use one to move to another phone.</p>
      <div class="row" style="margin-top:12px"><button data-act="export">Save backup</button><button data-act="import">Restore backup</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></section>`;
}

function series(name) {
  const pts = sorted().reverse().flatMap(s => {
    const sets = s.exercises.filter(e => same(e.name, name)).flatMap(e => e.sets);
    return sets.length ? [{ date: s.date, kg: Math.max(...sets.map(x => x.kg || 0)), reps: Math.max(...sets.map(x => x.reps)), sets }] : [];
  });
  const f = pts.some(p => p.kg > 0) ? 'kg' : 'reps';
  return { f, pts: pts.map(p => ({ ...p, v: p[f] })) };
}
function progress() {
  const all = names();
  if (!all.length) return '<h1>Progress</h1><p class="muted">Finish a session and your progress for each exercise shows up here.</p>';
  if (!all.some(n => same(n, picked))) picked = sorted()[0].exercises[0].name;
  const { f, pts } = series(picked), unit = f === 'kg' ? 'kg' : 'reps';
  const best = Math.max(...pts.map(p => p.v)), last = pts.at(-1).v;
  return `<h1>Progress</h1><label style="margin-top:12px">Exercise<select data-f="pick">${all.map(n => `<option ${same(n, picked) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <section class="card"><div class="stats"><div><span class="muted">Best</span><b>${best} ${unit}</b></div><div><span class="muted">Latest</span><b>${last} ${unit}</b></div></div></section>
    <section class="card"><h2>${f === 'kg' ? 'Heaviest set' : 'Most reps in a set'} per session</h2>
      ${pts.length > 1 ? chart(pts, unit) : '<p class="muted" style="margin-top:8px">Log this exercise once more to see a trend.</p>'}</section>
    <section class="card"><table><thead><tr><th>Date</th><th>Sets</th></tr></thead><tbody>${[...pts].reverse().map(p => `<tr><td>${showDate(p.date, { day: 'numeric', month: 'short', year: '2-digit' })}</td><td>${esc(p.sets.map(setText).join(', '))}</td></tr>`).join('')}</tbody></table></section>`;
}
let geo;
function chart(pts, unit) {
  const W = 320, H = 200, L = 40, R = 16, T = 36, B = 28;
  let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => (hi - lo) / s <= 4) || 1000;
  lo = Math.max(0, Math.floor(lo / step) * step); hi = Math.ceil(hi / step) * step; if (hi === lo) hi += step;
  const t = p => Date.parse(p.date), t0 = t(pts[0]), t1 = t(pts.at(-1));
  const x = (p, i) => L + (t1 > t0 ? (t(p) - t0) / (t1 - t0) : i / (pts.length - 1)) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  geo = { W, pts: pts.map((p, i) => ({ x: x(p, i), y: y(p.v), text: `${showDate(p.date, { day: 'numeric', month: 'short' })}: ${p.v} ${unit}` })) };
  let grid = ''; for (let v = lo; v <= hi; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const g = geo.pts, short = { day: 'numeric', month: 'short' };
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend in ${unit}. All values are in the table below.">${grid}
    <line id="cross" y1="${T}" y2="${H - B}" stroke="var(--muted)" visibility="hidden"/>
    <polyline points="${g.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="var(--series)" stroke-width="2" stroke-linejoin="round"/>
    ${g.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--series)" stroke="var(--card)" stroke-width="2"/>`).join('')}
    <text x="${L}" y="${H - 6}">${showDate(pts[0].date, short)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${showDate(pts.at(-1).date, short)}</text></svg><div class="tip" hidden></div></div>`;
}
function bindChart() {
  const box = app.querySelector('.chart'); if (!box) return;
  const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), cross = box.querySelector('#cross');
  const show = ev => {
    const r = svg.getBoundingClientRect(), k = r.width / geo.W, px = (ev.clientX - r.left) / k;
    const p = geo.pts.reduce((a, b) => Math.abs(b.x - px) < Math.abs(a.x - px) ? b : a);
    tip.hidden = false; tip.textContent = p.text;
    const half = tip.offsetWidth / 2; tip.style.left = Math.min(r.width - half, Math.max(half, p.x * k)) + 'px';
    cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x); cross.setAttribute('visibility', 'visible');
  };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); } });
}

const blank = () => ({ name: '', sets: [{ kg: '', reps: '' }] });
const find = id => data.sessions.find(s => s.id === id);
const copy = o => JSON.parse(JSON.stringify(o));
const actions = {
  start() { data.draft = { id: uid(), date: today(), name: '', notes: '', exercises: [blank()] }; },
  repeat(b) { const s = find(b.dataset.id); data.draft = { id: uid(), date: today(), name: s.name, notes: '', exercises: s.exercises.map(e => ({ name: e.name, sets: e.sets.map(() => ({ kg: '', reps: '' })) })) }; },
  'add-ex'() { data.draft.exercises.push(blank()); },
  'rm-ex'(b) { const e = data.draft.exercises[b.dataset.i]; if (e.sets.some(s => s.kg !== '' || s.reps !== '') && !confirm(`Remove ${e.name || 'this exercise'} and its sets?`)) return false; data.draft.exercises.splice(b.dataset.i, 1); },
  'add-set'(b) { const s = data.draft.exercises[b.dataset.i].sets; s.push({ kg: s.at(-1)?.kg ?? '', reps: '' }); },
  'rm-set'(b) { data.draft.exercises[b.dataset.i].sets.splice(b.dataset.j, 1); },
  finish() {
    const d = data.draft, exercises = [];
    for (const e of d.exercises) {
      const filled = e.sets.filter(s => String(s.kg ?? '').trim() || String(s.reps ?? '').trim());
      if (!filled.length) continue;
      if (!e.name.trim()) { toast('Give every exercise a name first.'); return false; }
      const sets = filled.map(s => ({ kg: String(s.kg ?? '').trim() ? num(s.kg) : null, reps: num(s.reps), bad: String(s.kg ?? '').trim() && num(s.kg) === null }));
      if (sets.some(s => s.bad || !s.reps)) { toast(`Check the kg and reps for ${e.name.trim()}.`); return false; }
      exercises.push({ name: e.name.trim(), sets: sets.map(({ kg, reps }) => ({ kg, reps })) });
    }
    if (!exercises.length) { toast('Log at least one set first.'); return false; }
    const before = copy(data);
    data.sessions = data.sessions.filter(s => s.id !== d.id).concat({ ...d, name: d.name.trim(), notes: d.notes.trim(), exercises });
    data.draft = null;
    if (!save()) { data = before; return false; }
    tab = 'history'; toast('Session saved.');
  },
  discard() { const editing = find(data.draft.id); if (!confirm(editing ? 'Drop your changes to this session?' : 'Discard this session?')) return false; data.draft = null; },
  edit(b) { if (data.draft && data.draft.id !== b.dataset.id) { toast('Finish or discard the current session first.'); return false; } data.draft ??= copy(find(b.dataset.id)); tab = 'workout'; },
  del(b) { const s = find(b.dataset.id); if (!confirm(`Delete ${s.name || 'the session'} from ${showDate(s.date)}?`)) return false; data.sessions = data.sessions.filter(x => x !== s); if (data.draft?.id === s.id) data.draft = null; },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `gym-log-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); return false; },
  import() { document.getElementById('file').click(); return false; },
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || loadFailed) return;
  if (b.dataset.tab) { tab = b.dataset.tab; render(); scrollTo(0, 0); return; }
  const act = b.dataset.act; if (!act || actions[act](b) === false) return;
  save(); render();
  if (['start', 'repeat', 'finish', 'edit', 'discard'].includes(act)) scrollTo(0, 0);
  if (act === 'add-ex') [...app.querySelectorAll('[data-f=ex]')].at(-1).focus();
  if (act === 'add-set') [...app.querySelectorAll(`[data-f=reps][data-i="${b.dataset.i}"]`)].at(-1).focus();
});
document.addEventListener('input', ev => {
  const { f, i, j } = ev.target.dataset, v = ev.target.value, d = data.draft;
  if (f === 'pick') { picked = v; render(); return; }
  if (!f || !d) return;
  if (f === 'kg' || f === 'reps') d.exercises[i].sets[j][f] = v;
  else if (f === 'ex') {
    d.exercises[i].name = v; const last = lastTime(v);
    app.querySelector(`[data-last="${i}"]`).innerHTML = lastLine(last);
    app.querySelectorAll(`[data-i="${i}"][data-j]`).forEach(n => { if (n.dataset.f) n.placeholder = last?.sets[n.dataset.j]?.[n.dataset.f] ?? ''; });
  } else if (f === 'date') { if (v) d.date = v; }
  else d[f] = v;
  save();
});
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'file' || !ev.target.files[0]) return;
  try {
    const incoming = clean(JSON.parse(await ev.target.files[0].text()));
    if (!confirm(`Restore ${plural(incoming.sessions.length, 'session')}? This replaces everything logged in this browser.`)) return;
    const before = data; data = incoming;
    if (save()) toast('Backup restored.'); else data = before;
    render();
  } catch { toast('That file is not a gym log backup.'); }
  finally { ev.target.value = ''; }
});
// Two open tabs would otherwise overwrite each other's sessions.
addEventListener('storage', ev => { if (ev.key === KEY && ev.newValue) { data = clean(JSON.parse(ev.newValue)); render(); } });
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
