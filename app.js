'use strict';
const KEY = 'gym-log:v1';
// visit: equipment from a one-off session at another gym, kept in history but never suggested.
// unit: what the weight counts. step: the smallest weight change on that equipment.
const EXERCISES = {
  'Assist Chin': { visit: true, unit: 'kg assist', step: 5, assist: true },
  'Chest Press (Insignia)': { visit: true, unit: 'kg', step: 2.5 },
  'Shoulder Press (Insignia)': { visit: true, unit: 'kg', step: 2.5 },
  'Narrow Row (Insignia)': { visit: true, unit: 'kg', step: 2.5 },
  'Kitsas seljatõmme (masin)': { unit: 'kg per side', step: 1.25 },
  'Negatiivsed lõuatõmbed': { unit: 'kg assist', step: 7, assist: true },
  'Rinnalt surumine (Smith)': { unit: 'kg per side', step: 1.25 },
  'Biitseps (hantlid)': { unit: 'kg per hand', step: 1 },
  'Õlapress (Smith)': { unit: 'kg total', step: 2.5 },
  'Õlapress (Technogym masin)': { unit: 'kg', step: 2.5 },
  'Face pulls (plokk)': { unit: 'kg', step: 2.5 },
  'Triitseps (kaablitel)': { unit: 'kg', step: 2.5 },
  'Rumeenia jõutõmme (RDL)': { unit: 'kg', step: 2.5 },
  'Puusatõsted (Booty Builder)': { unit: 'kg', step: 5 },
  'Abduction (Booty Builder)': { unit: 'kg', step: 5 },
  'Bulgaaria käärkükk': { unit: 'kg', step: 2, reps: 'reps per leg' },
  'Plank': { body: true, reps: 'seconds', repStep: 5, start: 60 },
  'Kätekõverdused': { body: true },
  'Õlatõsted küljele (hantlid)': { unit: 'kg per hand', step: 1 },
  'Hyperextensions': { unit: 'kg', step: 2 },
  'Kickbacks': { unit: 'kg', step: 2.5, reps: 'reps per leg' },
};
const DAYS = {
  'Ülakeha': ['Negatiivsed lõuatõmbed', 'Rinnalt surumine (Smith)', 'Kitsas seljatõmme (masin)', 'Biitseps (hantlid)', 'Õlapress (Smith)', 'Face pulls (plokk)', 'Triitseps (kaablitel)'],
  'Alakeha': ['Rumeenia jõutõmme (RDL)', 'Puusatõsted (Booty Builder)', 'Bulgaaria käärkükk', 'Abduction (Booty Builder)', 'Plank'],
  'Kogu keha': ['Kätekõverdused', 'Negatiivsed lõuatõmbed', 'Õlatõsted küljele (hantlid)', 'Hyperextensions', 'Kickbacks'],
};
const meta = name => ({ unit: 'kg', step: 2.5, reps: 'reps', repStep: 1, start: 10, ...EXERCISES[Object.keys(EXERCISES).find(k => same(k, name))] });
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
let data = { sessions: [], draft: null, goals: {} };
try { const raw = localStorage.getItem(KEY); if (raw) data = clean(JSON.parse(raw)); }
catch { loadFailed = true; }
let tab = 'workout', picked = '', open = null, cur = null, picking = false;

function clean(d) {
  if (!d || !Array.isArray(d.sessions)) throw new Error('Not a gym log backup');
  const session = s => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s.date) || !Array.isArray(s.exercises)) throw new Error('Damaged session');
    return { id: String(s.id || uid()), date: s.date, name: String(s.name || ''), notes: String(s.notes || ''),
      exercises: s.exercises.map(e => ({ name: String(e.name || ''), next: String(e.next || ''), sets: (e.sets || []).map(x => ({ kg: Number(x.kg) || 0, reps: Number(x.reps) || 0, ...(x.done ? { done: true } : {}) })) })) };
  };
  return { seeded: !!d.seeded, sessions: d.sessions.map(session), draft: d.draft ? session(d.draft) : null, goals: Object.fromEntries(Object.entries(d.goals || {}).map(([k, v]) => [k, String(v)])) };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
  catch { toast('Could not save. Browser storage is full or blocked.'); return false; }
}
let toastTimer;
function toast(m) { const t = document.getElementById('toast'); t.textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.textContent = '', 3500); }

const sorted = () => [...data.sessions].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const names = () => [...new Map(sorted().flatMap(s => s.exercises.map(e => [e.name.toLowerCase(), e.name])).reverse()).values()].sort((a, b) => a.localeCompare(b));
// Assistance is stored as negative kg, so less help always sorts as more weight.
function setsText(name, sets) {
  const m = meta(name), groups = [];
  for (const x of sets) { const g = groups.at(-1); g && g.kg === x.kg ? g.reps.push(x.reps) : groups.push({ kg: x.kg, reps: [x.reps] }); }
  return groups.map(g => `${g.kg < 0 ? `${-g.kg} kg assist: ` : g.kg ? `${g.kg} kg: ` : ''}${g.reps.join(', ')}${m.reps === 'seconds' ? ' s' : g.kg ? '' : ' reps'}`).join('; ');
}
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
  if (loadFailed) { app.innerHTML = '<h1>Could not read your log</h1><p>The saved data could not be opened, so nothing has been changed. Check that this browser allows site storage, then reload.</p>'; return; }
  app.innerHTML = { workout, history, progress }[tab]();
  if (tab === 'progress') bindChart();
}

function dayPlan(day) {
  const past = sorted().find(s => same(s.name, day) && !s.exercises.some(e => meta(e.name).visit))?.exercises.map(e => e.name) || [];
  return [...new Set([...past, ...(DAYS[day] || [])])];
}
function planned(name) {
  const m = meta(name), last = lastTime(name);
  return { name, next: '', sets: last ? last.sets.map(({ kg, reps }) => ({ kg, reps })) : [0, 0, 0].map(() => ({ kg: 0, reps: m.start })) };
}
const undone = e => e.sets.findIndex(s => !s.done);
function focusSet() {
  const ex = data.draft.exercises;
  if (open === null || !ex[open]) { open = ex.findIndex(e => undone(e) >= 0); cur = null; }
  if (open >= 0 && (cur === null || !ex[open].sets[cur])) { const u = undone(ex[open]); cur = u < 0 ? ex[open].sets.length - 1 : u; }
}
function stepper(f, value, label) {
  return `<div class="stepper"><span>${label}</span><div><button data-act="step" data-f="${f}" data-d="-1" aria-label="Less, ${label}">−</button>
    <input data-f="${f}" value="${value}" inputmode="${f === 'kg' ? 'decimal' : 'numeric'}" aria-label="${label}" autocomplete="off">
    <button data-act="step" data-f="${f}" data-d="1" aria-label="More, ${label}">+</button></div></div>`;
}
function openCard(e, i) {
  const m = meta(e.name), last = lastTime(e.name), s = e.sets[cur], goal = data.goals[e.name];
  return `<section class="card open"><h2>${esc(e.name)}</h2>
    ${last ? `<p class="muted">${showDate(last.date, { day: 'numeric', month: 'short' })}: ${esc(setsText(e.name, last.sets))}</p>` : ''}
    ${goal ? `<p class="goal">${esc(goal)}</p>` : ''}
    <div class="chips">${e.sets.map((x, j) => `<button data-act="set" data-j="${j}" ${j === cur ? 'aria-current="true"' : ''} class="${x.done ? 'done' : ''}" aria-label="Set ${j + 1}${x.done ? ', done' : ''}">${x.done ? '✓ ' : ''}${x.kg ? `${Math.abs(x.kg)}×` : ''}${x.reps}</button>`).join('')}<button data-act="add-set" aria-label="Add set">+</button></div>
    <div class="steppers">${m.body ? '' : stepper('kg', Math.abs(s.kg), m.unit)}${stepper('reps', s.reps, m.reps)}</div>
    <button class="big ${s.done ? '' : 'primary'}" data-act="done">${s.done ? `Undo set ${cur + 1}` : `Set ${cur + 1} done`}</button>
    ${undone(e) < 0 ? `<label style="margin-top:12px">Note for next time (optional)<input data-f="next" value="${esc(e.next)}" autocomplete="off"></label>` : ''}</section>`;
}
function workout() {
  const d = data.draft;
  if (!d) {
    const days = [...new Set([...Object.keys(DAYS), ...sorted().map(s => s.name).filter(Boolean)])];
    return `<h1>Workout</h1><p class="muted">${showDate(today())}</p><div class="stack">
      ${days.map(n => { const s = sorted().find(s => same(s.name, n)); return `<button class="day" data-act="start" data-day="${esc(n)}"><b>${esc(n)}</b><span class="muted">${s ? `Last ${showDate(s.date, { day: 'numeric', month: 'short' })}` : 'Not logged yet'}</span></button>`; }).join('')}
      <button data-act="start" data-day="">Other workout</button></div>`;
  }
  focusSet();
  const editing = find(d.id), left = [...new Set([...Object.keys(EXERCISES), ...names()])].filter(n => !meta(n).visit && !d.exercises.some(e => same(e.name, n)));
  return `<div class="row between"><h1>${esc(d.name || 'Workout')}</h1><input class="date" type="date" data-f="date" value="${d.date}" aria-label="Date"></div>
    ${d.exercises.map((e, i) => { if (i === open) return openCard(e, i); const n = e.sets.filter(s => s.done).length;
      return `<button class="card ex" data-act="open" data-i="${i}"><b>${esc(e.name)}</b><span class="muted">${n ? `${n === e.sets.length ? '✓ ' : ''}${esc(setsText(e.name, e.sets.filter(s => s.done)))}` : esc(setsText(e.name, e.sets))}</span></button>`; }).join('')}
    <div class="stack">${picking || !d.exercises.length ? `<h2>Add exercise</h2><div class="pick">${left.map(n => `<button data-act="add-ex" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="row"><input id="new-ex" placeholder="Something new" aria-label="New exercise name" autocomplete="off"><button data-act="add-new">Add</button></div>` : '<button data-act="pick">Add exercise</button>'}
    <label>Notes (optional)<textarea data-f="notes" rows="2">${esc(d.notes)}</textarea></label>
    <button class="primary" data-act="finish">${editing ? 'Save changes' : 'Finish workout'}</button>
    <p class="muted">Only sets marked done are saved, so just skip what you don't do.</p>
    <button class="plain danger" data-act="discard">${editing ? 'Cancel editing' : 'Discard workout'}</button></div>`;
}

function history() {
  const list = sorted();
  return `<h1>History</h1><p class="muted">${plural(list.length, 'session')} logged</p>
    ${list.map(s => `<details class="card"><summary><b>${esc(s.name || 'Session')}</b><br><span class="muted">${showDate(s.date)}, ${plural(s.exercises.length, 'exercise')}</span></summary>
      <ul>${s.exercises.map(e => `<li><b>${esc(e.name)}</b><br>${esc(setsText(e.name, e.sets))}</li>`).join('')}</ul>
      ${s.notes ? `<p class="muted" style="white-space:pre-wrap">${esc(s.notes)}</p>` : ''}
      <div class="row"><button data-act="edit" data-id="${esc(s.id)}">Edit</button><button class="plain danger" data-act="del" data-id="${esc(s.id)}">Delete</button></div></details>`).join('')}
    <section class="card"><h2>Backup</h2><p class="muted">Your log is stored only in this browser. Save a backup file now and then, or use one to move to another phone.</p>
      <div class="row" style="margin-top:12px"><button data-act="export">Save backup</button><button data-act="import">Restore backup</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></section>`;
}

function series(name) {
  const m = meta(name);
  const pts = sorted().reverse().flatMap(s => {
    const sets = s.exercises.filter(e => same(e.name, name)).flatMap(e => e.sets);
    return sets.length ? [{ date: s.date, sets }] : [];
  });
  const [title, unit, value] = m.reps === 'seconds' ? ['Longest hold', 's', x => Math.max(...x.map(s => s.reps))]
    : pts.every(p => p.sets.every(s => s.kg <= 0)) ? ['Total reps', 'reps', x => x.reduce((n, s) => n + s.reps, 0)]
    : ['Heaviest set', m.unit, x => Math.max(...x.map(s => s.kg))];
  return { title, unit, pts: pts.map(p => ({ ...p, v: value(p.sets) })) };
}
function progress() {
  const all = names();
  if (!all.length) return '<h1>Progress</h1><p class="muted">Finish a session and your progress for each exercise shows up here.</p>';
  const usual = all.filter(n => !meta(n).visit), visits = all.filter(n => meta(n).visit);
  const options = list => list.map(n => `<option ${same(n, picked) ? 'selected' : ''}>${esc(n)}</option>`).join('');
  if (!all.some(n => same(n, picked))) picked = usual[0] || all[0];
  const { title, unit, pts } = series(picked);
  const best = Math.max(...pts.map(p => p.v)), last = pts.at(-1).v;
  return `<h1>Progress</h1><label style="margin-top:12px">Exercise<select data-f="pick">${options(usual)}${visits.length ? `<optgroup label="Other gym">${options(visits)}</optgroup>` : ''}</select></label>
    <section class="card"><div class="stats"><div><span class="muted">Best</span><b>${best} <small>${unit}</small></b></div><div><span class="muted">Latest</span><b>${last} <small>${unit}</small></b></div></div></section>
    <section class="card"><h2>${title} per session</h2>
      ${pts.length > 1 ? chart(pts, unit) : '<p class="muted" style="margin-top:8px">Log this exercise once more to see a trend.</p>'}</section>
    <section class="card"><table><thead><tr><th>Date</th><th>Sets</th></tr></thead><tbody>${[...pts].reverse().map(p => `<tr><td>${showDate(p.date, { day: 'numeric', month: 'short', year: '2-digit' })}</td><td>${esc(setsText(picked, p.sets))}</td></tr>`).join('')}</tbody></table></section>`;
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

const find = id => data.sessions.find(s => s.id === id);
const copy = o => JSON.parse(JSON.stringify(o));
const actions = {
  start(b) { const day = b.dataset.day; data.draft = { id: uid(), date: today(), name: day, notes: '', exercises: [] }; data.draft.exercises = day ? dayPlan(day).map(planned) : []; open = cur = null; picking = false; },
  open(b) { open = +b.dataset.i; cur = null; },
  set(b) { cur = +b.dataset.j; },
  step(b) {
    const e = data.draft.exercises[open], m = meta(e.name), f = b.dataset.f, by = (f === 'kg' ? m.step : m.repStep) * b.dataset.d;
    change(f, Math.abs(e.sets[cur][f]) + by);
  },
  done() {
    const ex = data.draft.exercises, s = ex[open].sets[cur];
    if (s.done) { delete s.done; return; }
    if (!s.reps) { toast('Set the reps first.'); return false; }
    s.done = true; cur = null;
    if (undone(ex[open]) >= 0) return;
    const next = ex.findIndex((e, i) => i > open && undone(e) >= 0);
    // On the last exercise the card stays open, so its note field is reachable.
    if (next >= 0) open = next;
  },
  'add-set'() { const e = data.draft.exercises[open], l = e.sets.at(-1); e.sets.push({ kg: l.kg, reps: l.reps }); cur = e.sets.length - 1; },
  pick() { picking = true; },
  'add-ex'(b) { addExercise(b.dataset.name); },
  'add-new'() { const n = document.getElementById('new-ex').value.trim(); if (!n) { toast('Type a name first.'); return false; } addExercise(n); },
  finish() {
    const d = data.draft;
    const kept = d.exercises.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length);
    if (!kept.length) { toast('Mark at least one set done first.'); return false; }
    const before = copy(data), isNew = !find(d.id);
    // A note was written for the next time, and that has now happened.
    for (const e of kept) { if (e.next.trim()) data.goals[e.name] = e.next.trim(); else if (isNew) delete data.goals[e.name]; }
    data.sessions = data.sessions.filter(s => s.id !== d.id).concat({ ...d, notes: d.notes.trim(), exercises: kept.map(e => ({ name: e.name, sets: e.sets.map(({ kg, reps }) => ({ kg, reps })) })) });
    data.draft = null;
    if (!save()) { data = before; return false; }
    tab = 'history'; toast('Workout saved.');
  },
  discard() { const editing = find(data.draft.id); if (!confirm(editing ? 'Drop your changes to this session?' : 'Discard this session?')) return false; data.draft = null; },
  edit(b) { if (data.draft && data.draft.id !== b.dataset.id) { toast('Finish or discard the current session first.'); return false; } if (!data.draft) { data.draft = copy(find(b.dataset.id)); data.draft.exercises.forEach(e => { e.next = ''; e.sets.forEach(s => s.done = true); }); open = 0; cur = null; } tab = 'workout'; },
  del(b) { const s = find(b.dataset.id); if (!confirm(`Delete ${s.name || 'the session'} from ${showDate(s.date)}?`)) return false; data.sessions = data.sessions.filter(x => x !== s); if (data.draft?.id === s.id) data.draft = null; },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `gym-log-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); return false; },
  import() { document.getElementById('file').click(); return false; },
};
function change(f, value) {
  const e = data.draft.exercises[open], m = meta(e.name), s = e.sets[cur], old = s[f];
  s[f] = f === 'kg' ? Math.max(0, Math.round(value * 100) / 100) * (m.assist ? -1 : 1) || 0 : Math.max(1, Math.round(value));
  // A new weight usually applies to the rest of the sets too.
  if (f === 'kg') e.sets.forEach((x, j) => { if (j > cur && !x.done && x.kg === old) x.kg = s.kg; });
}
function addExercise(name) {
  const ex = data.draft.exercises, at = ex.findIndex(e => same(e.name, name));
  open = at >= 0 ? at : ex.push(planned(name)) - 1; cur = null; picking = false;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || loadFailed) return;
  if (b.dataset.tab) { tab = b.dataset.tab; render(); scrollTo(0, 0); return; }
  const act = b.dataset.act; if (!act || actions[act](b) === false) return;
  const { f, d } = b.dataset;
  save(); render();
  if (['start', 'finish', 'edit', 'discard'].includes(act)) scrollTo(0, 0);
  else if (['done', 'open', 'add-ex', 'add-new'].includes(act)) app.querySelector('.open')?.scrollIntoView({ block: 'nearest' });
  // Rendering replaces the pressed button, so keyboard focus is put back.
  app.querySelector(act === 'step' ? `[data-act=step][data-f=${f}][data-d="${d}"]` : `[data-act="${act}"]${act === 'set' ? '[aria-current]' : ''}`)?.focus({ preventScroll: true });
});
document.addEventListener('input', ev => {
  const { f } = ev.target.dataset, v = ev.target.value, d = data.draft;
  if (f === 'pick') { picked = v; render(); return; }
  if (!d || !['date', 'notes', 'next'].includes(f)) return;
  if (f === 'next') d.exercises[open].next = v;
  else if (f === 'notes' || v) d[f] = v;
  save();
});
document.addEventListener('focusin', ev => { if (ev.target.matches('.stepper input')) ev.target.select(); });
document.addEventListener('change', async ev => {
  if (ev.target.matches('.stepper input')) {
    const n = num(ev.target.value); if (n !== null) change(ev.target.dataset.f, n);
    ev.target.value = Math.abs(data.draft.exercises[open].sets[cur][ev.target.dataset.f]);
    app.querySelectorAll('.chips [data-act=set]').forEach((b, j) => { const x = data.draft.exercises[open].sets[j]; b.textContent = `${x.done ? '✓ ' : ''}${x.kg ? `${Math.abs(x.kg)}×` : ''}${x.reps}`; });
    save(); return;
  }
  if (ev.target.id !== 'file' || !ev.target.files[0]) return;
  try {
    const incoming = clean(JSON.parse(await ev.target.files[0].text()));
    if (!confirm(`Restore ${plural(incoming.sessions.length, 'session')}? This replaces everything logged in this browser.`)) return;
    const before = data; data = incoming; data.seeded = true; open = cur = null;
    if (save()) toast('Backup restored.'); else data = before;
    render();
  } catch { toast('That file is not a gym log backup.'); }
  finally { ev.target.value = ''; }
});
// Two open tabs would otherwise overwrite each other's sessions.
addEventListener('storage', ev => { if (ev.key === KEY && ev.newValue) { data = clean(JSON.parse(ev.newValue)); render(); } });
// Adds the published history once per browser, keeping anything already logged there.
async function seed() {
  if (loadFailed || data.seeded) return;
  try {
    const r = await fetch('history.json'); if (!r.ok) return;
    const past = clean(await r.json());
    if (data.seeded) return;
    data.sessions.push(...past.sessions.filter(s => !find(s.id)));
    data.goals = { ...past.goals, ...data.goals }; data.seeded = true;
    save(); if (!data.draft) render();
  } catch { /* Offline: tried again on the next open. */ }
}
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
seed();
