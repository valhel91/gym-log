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
let data = { sessions: [], draft: null, drafts: {}, goals: {}, deleted: {}, goalsAt: 0 };
try { const raw = localStorage.getItem(KEY); if (raw) data = clean(JSON.parse(raw)); }
catch { loadFailed = true; }
let tab = 'workout', picked = '', open = null, cur = null, picking = false;

function clean(d) {
  if (!d || !Array.isArray(d.sessions)) throw new Error('Not a gym log backup');
  const session = s => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s.date) || !Array.isArray(s.exercises)) throw new Error('Damaged session');
    return { id: String(s.id || uid()), at: Number(s.at) || 0, date: s.date, name: String(s.name || ''), notes: String(s.notes || ''),
      exercises: s.exercises.map(e => ({ name: String(e.name || ''), ...(e.note != null || e.next ? { note: String(e.note ?? e.next) } : {}), sets: (e.sets || []).map(x => ({ kg: Number(x.kg) || 0, reps: Number(x.reps) || 0, ...(x.done ? { done: true } : {}) })) })) };
  };
  return { seeded: !!d.seeded, goalsAt: Number(d.goalsAt) || 0, deleted: Object.fromEntries(Object.entries(d.deleted || {}).map(([k, v]) => [k, Number(v) || 0])), sessions: d.sessions.map(session), draft: d.draft ? session(d.draft) : null, drafts: Object.fromEntries(Object.values(d.drafts || {}).map(x => [x.id, session(x)])), goals: Object.fromEntries(Object.entries(d.goals || {}).map(([k, v]) => [k, String(v)])) };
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
  return { name, sets: last ? last.sets.map(({ kg, reps }) => ({ kg, reps })) : [0, 0, 0].map(() => ({ kg: 0, reps: m.start })) };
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
  const m = meta(e.name), last = lastTime(e.name), s = e.sets[cur];
  return `<section class="card open"><h2>${esc(e.name)}</h2>
    ${last ? `<p class="muted">${showDate(last.date, { day: 'numeric', month: 'short' })}: ${esc(setsText(e.name, last.sets))}</p>` : ''}
    <textarea class="note" data-f="note" rows="${(e.note ?? data.goals[e.name]) ? 3 : 1}" placeholder="Note for next time" aria-label="Note for next time">${esc(e.note ?? data.goals[e.name] ?? '')}</textarea>
    <div class="chips">${e.sets.map((x, j) => `<button data-act="set" data-j="${j}" ${j === cur ? 'aria-current="true"' : ''} class="${x.done ? 'done' : ''}" aria-label="Set ${j + 1}${x.done ? ', done' : ''}">${x.done ? '✓ ' : ''}${x.kg ? `${Math.abs(x.kg)}×` : ''}${x.reps}</button>`).join('')}<button data-act="add-set" aria-label="Add set">+</button></div>
    <div class="steppers">${m.body ? '' : stepper('kg', Math.abs(s.kg), m.unit)}${stepper('reps', s.reps, m.reps)}</div>
    <button class="big ${s.done ? '' : 'primary'}" data-act="done">${s.done ? `Undo set ${cur + 1}` : `Set ${cur + 1} done`}</button></section>`;
}
function workout() {
  const d = data.draft;
  if (!d) {
    const days = [...new Set([...Object.keys(DAYS), ...sorted().map(s => s.name).filter(Boolean)])];
    return `<h1>Workout</h1><p class="muted">${showDate(today())}</p>${syncLine()}<div class="stack">
      ${days.map(n => { const s = sorted().find(s => same(s.name, n)); return `<button class="day" data-act="start" data-day="${esc(n)}"><b>${esc(n)}</b><span class="muted">${s ? `Last ${showDate(s.date, { day: 'numeric', month: 'short' })}` : 'Not logged yet'}</span></button>`; }).join('')}
      <button data-act="start" data-day="">Other workout</button></div>`;
  }
  focusSet();
  const editing = find(d.id), left = [...new Set([...Object.keys(EXERCISES), ...names()])].filter(n => !meta(n).visit && !d.exercises.some(e => same(e.name, n)));
  return `<div class="row between"><h1>${esc(d.name || 'Workout')}</h1><input class="date" type="date" data-f="date" value="${d.date}" aria-label="Date"></div>${syncLine()}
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
  return `<h1>History</h1><p class="muted">${plural(list.length, 'session')} logged</p>${syncLine()}${syncCard()}
    ${list.map(s => `<details class="card"><summary><b>${esc(s.name || 'Session')}</b><br><span class="muted">${showDate(s.date)}, ${plural(s.exercises.length, 'exercise')}</span></summary>
      <ul>${s.exercises.map(e => `<li><b>${esc(e.name)}</b><br>${esc(setsText(e.name, e.sets))}</li>`).join('')}</ul>
      ${s.notes ? `<p class="muted" style="white-space:pre-wrap">${esc(s.notes)}</p>` : ''}
      <div class="row"><button data-act="edit" data-id="${esc(s.id)}">Edit</button><button class="plain danger" data-act="del" data-id="${esc(s.id)}">Delete</button></div></details>`).join('')}
    <section class="card"><h2>Backup</h2><p class="muted">A file copy of your log, in case you want one.</p>
      <div class="row" style="margin-top:12px"><button data-act="export">Save backup</button><button data-act="import">Restore backup</button></div>
      ${stored(TOKEN) ? '<div class="row" style="margin-top:12px"><button data-act="sync-now">Save online now</button><button class="plain" data-act="disconnect">Turn off online saving</button></div>' : ''}
      <input type="file" id="file" accept=".json,application/json" hidden></section>`;
}

function series(name) {
  const m = meta(name);
  const pts = sorted().reverse().flatMap(s => {
    const sets = s.exercises.filter(e => same(e.name, name)).flatMap(e => e.sets);
    return sets.length ? [{ date: s.date, sets }] : [];
  });
  const [title, unit, value] = m.reps === 'seconds' ? ['Longest hold', 's', x => Math.max(...x.map(s => s.reps))]
    // Assisted reps are easier, so adding them in would make a helped day look like the best one.
    : pts.some(p => p.sets.some(s => s.kg < 0)) && pts.some(p => p.sets.some(s => s.kg === 0)) ? ['Reps without assistance', 'reps', x => x.reduce((n, s) => n + (s.kg === 0 ? s.reps : 0), 0)]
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
// Online saving. The key stays out of `data`, so it never ends up in a backup file.
const API = 'https://api.github.com/repos/valhel91/gym-log-data/contents/data.json';
const TOKEN = 'gym-log:token', PENDING = 'gym-log:pending';
const stored = k => { try { return localStorage.getItem(k); } catch { return null; } };
const store = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* Shown as not saved. */ } };
let syncing = false, rev = 0, savedAt = null, problem = '', keyRefused = false, announce = false, retry, draftTimer;
function syncText() {
  if (!stored(TOKEN)) return 'Online saving is off. Workouts are only on this device.';
  if (problem) return problem;
  if (syncing) return 'Saving online…';
  if (stored(PENDING)) return 'Not saved online yet.';
  return savedAt ? `✓ All workouts saved online, checked ${savedAt}` : 'Checking the online copy…';
}
function syncCard() {
  if (stored(TOKEN) && !keyRefused) return '';
  return `<section class="card"><h2>Turn on online saving</h2><ol class="steps">
    <li><a href="https://github.com/settings/personal-access-tokens/new?name=gym-log&description=Gym+log+app&target_name=valhel91&expires_in=365&contents=write" target="_blank" rel="noopener">Create a key on GitHub</a></li>
    <li>Under Repository access, choose <b>Only select repositories</b>, then <b>gym-log-data</b>.</li>
    <li>Under Permissions, check that <b>Contents</b> is set to <b>Read and write</b>.</li>
    <li>Generate the key, copy it and paste it here.</li></ol>
    <div class="row"><input id="token" type="password" placeholder="github_pat_…" aria-label="GitHub key" autocomplete="off"><button class="primary" data-act="connect">Turn on</button></div></section>`;
}
const syncBad = () => !stored(TOKEN) || !!problem;
const syncLine = () => `<p class="muted ${syncBad() ? 'bad' : ''}" data-sync>${syncText()}</p>`;
const showSync = () => document.querySelectorAll('[data-sync]').forEach(n => { n.textContent = syncText(); n.classList.toggle('bad', syncBad()); });
function changed() { rev++; announce = true; store(PENDING, '1'); sync(); }
// Sets in an unfinished workout go online shortly after the last tap, not on every tap.
function touched() {
  if (!data.draft) return;
  data.draft.at = Date.now(); rev++; store(PENDING, '1'); showSync();
  clearTimeout(draftTimer); draftTimer = setTimeout(sync, 8000);
}
const byKey = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
// Cleaning first puts fields in one fixed order, so equal data always gives equal text.
const payload = d => JSON.stringify({ sessions: clean({ ...d, draft: null }).sessions.sort((a, b) => a.id < b.id ? -1 : 1), deleted: byKey(d.deleted), drafts: byKey(clean({ ...d, sessions: [], draft: null }).drafts), goals: byKey(d.goals), goalsAt: d.goalsAt }, null, 1);
// Per session, the latest change wins, whichever device made it.
function merge(a, b) {
  const deleted = { ...a.deleted }, sessions = new Map();
  for (const [k, t] of Object.entries(b.deleted)) deleted[k] = Math.max(t, deleted[k] || 0);
  for (const s of [...b.sessions, ...a.sessions]) if (!sessions.has(s.id) || s.at >= sessions.get(s.id).at) sessions.set(s.id, s);
  // An unfinished workout is over once its session was saved or it was deleted, on any device.
  const drafts = {};
  for (const x of [...Object.values(b.drafts), ...Object.values(a.drafts), a.draft]) {
    if (!x || deleted[x.id] >= x.at || sessions.get(x.id)?.at >= x.at) continue;
    if (!drafts[x.id] || x.at >= drafts[x.id].at) drafts[x.id] = x;
  }
  const draft = drafts[a.draft?.id] || Object.values(drafts).sort((x, y) => y.at - x.at)[0] || null;
  return { drafts, draft, deleted, sessions: [...sessions.values()].filter(s => !(deleted[s.id] >= s.at)), goalsAt: Math.max(a.goalsAt, b.goalsAt),
    goals: a.goalsAt === b.goalsAt ? { ...b.goals, ...a.goals } : a.goalsAt > b.goalsAt ? a.goals : b.goals };
}
async function github(token, body) {
  const r = await fetch(API, { method: body ? 'PUT' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(20000), body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw Object.assign(new Error('GitHub refused'), { status: r.status });
  return r.json();
}
const encode = t => { let b = ''; for (const c of new TextEncoder().encode(t)) b += String.fromCharCode(c); return btoa(b); };
const decode = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function sync() {
  const token = stored(TOKEN);
  if (!token || syncing || loadFailed) return;
  syncing = true; problem = ''; keyRefused = false; clearTimeout(draftTimer); clearTimeout(retry); showSync();
  let again = false;
  try {
    for (let tries = 0; ; tries++) {
      const file = await github(token);
      // Anything unreadable stops here rather than being overwritten.
      if (file.encoding !== 'base64') throw Object.assign(new Error('Unreadable'), { unreadable: true });
      let remote; try { remote = clean(JSON.parse(decode(file.content))); } catch { throw Object.assign(new Error('Unreadable'), { unreadable: true }); }
      const before = payload(data), at = rev, had = data.draft, view = () => payload({ ...data, drafts: {} }), seen = view();
      Object.assign(data, merge(data, remote));
      const now = payload(data);
      if (now !== before) { if (!save()) throw new Error('Local save failed'); }
      if (data.draft !== had) { open = cur = null; render(); }
      else if (!data.draft && view() !== seen && !app.contains(document.activeElement)) render();
      if (now !== payload(remote)) {
        try { await github(token, { message: `Save workouts ${today()}`, content: encode(now), sha: file.sha }); }
        catch (e) { if (e.status === 409 && tries < 4) continue; throw e; }
      }
      if (rev === at) { if (announce) toast('Saved online.'); announce = false; store(PENDING, null); } else again = true;
      break;
    }
    const d = new Date(); savedAt = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch (e) {
    if ([401, 403, 404].includes(e.status)) { problem = 'Not saved online: GitHub did not accept the key. Add a new one under History.'; keyRefused = true; if (tab === 'history' && !app.contains(document.activeElement)) render(); }
    else if (e.unreadable) problem = 'Not saved online: the online copy could not be read.';
    else { problem = 'Not saved online yet. It will retry by itself.'; retry = setTimeout(sync, 30000); }
    return e.status;
  } finally { syncing = false; showSync(); if (again) sync(); }
}
const actions = {
  connect() {
    const t = document.getElementById('token').value.trim(); if (!t) { toast('Paste the key first.'); return false; }
    store(TOKEN, t); store(PENDING, '1');
    sync().then(status => {
      if ([401, 403, 404].includes(status)) { store(TOKEN, null); problem = ''; render(); toast('That key did not work. Check the repository and Contents permission.'); }
    });
  },
  'sync-now'() { sync(); return false; },
  disconnect() { if (!confirm('Turn off online saving on this device? Your workouts stay here and online.')) return false; store(TOKEN, null); problem = ''; savedAt = null; },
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
    const missed = d.exercises.map(e => [e.name, e.sets.filter(s => !s.done).length]).filter(([, n]) => n);
    if (missed.length && !confirm(`Not marked done, so not saved:\n${missed.map(([n, c]) => `${n}: ${plural(c, 'set')}`).join('\n')}\n\nFinish anyway?`)) return false;
    const before = copy(data);
    // A note stays until it is rewritten or cleared.
    for (const e of d.exercises) if (e.note != null && e.note.trim() !== (data.goals[e.name] || '')) {
      if (e.note.trim()) data.goals[e.name] = e.note.trim(); else delete data.goals[e.name];
      data.goalsAt = Date.now();
    }
    data.sessions = data.sessions.filter(s => s.id !== d.id).concat({ ...d, at: Date.now(), notes: d.notes.trim(), exercises: kept.map(e => ({ name: e.name, sets: e.sets.map(({ kg, reps }) => ({ kg, reps })) })) });
    delete data.drafts[d.id]; data.draft = null;
    if (!save()) { data = before; return false; }
    changed();
    tab = 'history'; toast('Workout saved.');
  },
  discard() { const editing = find(data.draft.id); if (!confirm(editing ? 'Drop your changes to this session?' : 'Discard this session?')) return false;
    // Marked as over, so a copy online or on another device does not bring it back.
    if (editing) editing.at = Date.now(); else data.deleted[data.draft.id] = Date.now();
    delete data.drafts[data.draft.id]; data.draft = null; changed(); announce = false; },
  edit(b) { if (data.draft && data.draft.id !== b.dataset.id) { toast('Finish or discard the current session first.'); return false; } if (!data.draft) { data.draft = copy(find(b.dataset.id)); data.draft.exercises.forEach(e => { e.sets.forEach(s => s.done = true); }); open = 0; cur = null; } tab = 'workout'; },
  del(b) { const s = find(b.dataset.id); if (!confirm(`Delete ${s.name || 'the session'} from ${showDate(s.date)}?`)) return false; data.sessions = data.sessions.filter(x => x !== s); data.deleted[s.id] = Date.now(); changed(); if (data.draft?.id === s.id) data.draft = null; },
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
  if (!['open', 'set', 'pick', 'finish', 'discard', 'del', 'connect', 'disconnect'].includes(act)) touched();
  save(); render();
  if (['start', 'finish', 'edit', 'discard'].includes(act)) scrollTo(0, 0);
  else if (['done', 'open', 'add-ex', 'add-new'].includes(act)) app.querySelector('.open')?.scrollIntoView({ block: 'nearest' });
  // Rendering replaces the pressed button, so keyboard focus is put back.
  app.querySelector(act === 'step' ? `[data-act=step][data-f=${f}][data-d="${d}"]` : `[data-act="${act}"]${act === 'set' ? '[aria-current]' : ''}`)?.focus({ preventScroll: true });
});
document.addEventListener('input', ev => {
  const { f } = ev.target.dataset, v = ev.target.value, d = data.draft;
  if (f === 'pick') { picked = v; render(); return; }
  if (!d || !['date', 'notes', 'note'].includes(f)) return;
  if (f === 'note') d.exercises[open].note = v;
  else if (f === 'notes' || v) d[f] = v;
  touched();
  save();
});
document.addEventListener('focusin', ev => { if (ev.target.matches('.stepper input')) ev.target.select(); });
document.addEventListener('change', async ev => {
  if (ev.target.matches('.stepper input')) {
    const n = num(ev.target.value); if (n !== null) change(ev.target.dataset.f, n);
    ev.target.value = Math.abs(data.draft.exercises[open].sets[cur][ev.target.dataset.f]);
    app.querySelectorAll('.chips [data-act=set]').forEach((b, j) => { const x = data.draft.exercises[open].sets[j]; b.textContent = `${x.done ? '✓ ' : ''}${x.kg ? `${Math.abs(x.kg)}×` : ''}${x.reps}`; });
    touched(); save(); return;
  }
  if (ev.target.id !== 'file' || !ev.target.files[0]) return;
  try {
    const incoming = clean(JSON.parse(await ev.target.files[0].text()));
    if (!confirm(`Restore ${plural(incoming.sessions.length, 'session')}? This replaces everything logged in this browser.`)) return;
    const before = data; data = incoming; data.seeded = true;
    // A restore replaces the online copy too, so it has to count as the newest change.
    const now = Date.now(); data.goalsAt = now;
    data.sessions.forEach(s => { s.at = now; delete data.deleted[s.id]; });
    [...before.sessions, ...Object.values(before.drafts), before.draft].forEach(s => { if (s && !find(s.id)) data.deleted[s.id] = now; });
    data.drafts = {}; if (data.draft) { data.draft.at = now + 1; if (!find(data.draft.id)) delete data.deleted[data.draft.id]; } open = cur = null;
    if (save()) { toast('Backup restored.'); changed(); } else data = before;
    render();
  } catch { toast('That file is not a gym log backup.'); }
  finally { ev.target.value = ''; }
});
// Two open tabs would otherwise overwrite each other's sessions.
addEventListener('storage', ev => { if (ev.key === KEY && ev.newValue) { data = clean(JSON.parse(ev.newValue)); open = cur = null; render(); } });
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
// Phones pause pages in the background, so coming back is the moment to catch up.
addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden || stored(PENDING)) sync(); });
seed().finally(() => sync());
