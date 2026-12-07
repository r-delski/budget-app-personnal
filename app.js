/* Budget Ko — a simple budget and debt payoff planner, cutoff by cutoff.
   All data is stored only on this device (localStorage). */
'use strict';

const KEY = 'budget-app-v1';
const view = document.getElementById('view');

/* ---------- helpers ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const parse = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const addMonths = (y, m, k) => { const t = y * 12 + (m - 1) + k; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
const cutoffOf = (y, m, type) => ymd(y, m, type === '15' ? 15 : Math.min(30, daysIn(y, m)));
const todayStr = () => { const t = new Date(); return ymd(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const round2 = n => Math.round(n * 100) / 100;
const peso = n => '₱' + num(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const toDate = s => { const { y, m, d } = parse(s); return new Date(y, m - 1, d); };
const fmtDate = (s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => s ? toDate(s).toLocaleDateString('en-US', opts) : '—';
const monthLabel = s => fmtDate(s, { month: 'long', year: 'numeric' });
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ICON = {
  edit: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  down: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/></svg>',
  up: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M4 21h16"/></svg>',
  wallet: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15v13H5a2 2 0 0 1-2-2V5"/><path d="M16 13h.01"/></svg>',
  flag: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22V4s2-1 5-1 5 2 8 2 3-1 3-1v11s-1 1-3 1-5-2-8-2-5 1-5 1"/></svg>',
};

/* ---------- state ---------- */
function defaultState() {
  return { version: 1, perCutoff: 0, thirteenth: { amount: 0, date: '' }, thirteenthItems: [], debts: [], expenses: [], paid: {} };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.version === 1) return Object.assign(defaultState(), s);
  } catch (e) { /* storage unavailable */ }
  return defaultState();
}
let state = load();
let tab = 'home';
let showPast = false;

function save(opts = {}) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { alert('Could not save on this device. Try exporting a backup.'); }
  render({ animate: opts.animate === true });
}

/* ---------- schedule ---------- */
const debtTotal = d => round2(num(d.hulog) * num(d.count));

function debtPayments(d) {
  const out = [];
  const from13 = d.from13th && state.thirteenth.date ? 1 : 0;
  if (from13) out.push({ date: state.thirteenth.date, key: `${d.id}|13th`, amount: num(d.hulog) });
  if (d.firstDate) {
    const f = parse(d.firstDate);
    for (let i = 0; i < num(d.count) - from13; i++) {
      const { y, m } = addMonths(f.y, f.m, i);
      const date = cutoffOf(y, m, d.cutoff);
      out.push({ date, key: `${d.id}|${date}`, amount: num(d.hulog) });
    }
  }
  return out;
}

function buildCutoffs() {
  const map = new Map();
  const payments = [];
  state.debts.forEach(d => debtPayments(d).forEach(p => payments.push({ ...p, name: d.name, debtId: d.id })));

  const dates = payments.map(p => p.date).concat([todayStr()]);
  if (state.thirteenth.date) dates.push(state.thirteenth.date);
  dates.sort();
  const s = parse(dates[0]);
  const e = parse(dates[dates.length - 1]);
  const months = Math.max(2, (e.y * 12 + e.m) - (s.y * 12 + s.m));

  for (let i = 0; i <= months; i++) {
    const { y, m } = addMonths(s.y, s.m, i);
    for (const type of ['15', '30']) {
      const date = cutoffOf(y, m, type);
      map.set(date, {
        date, type, income: num(state.perCutoff), is13: false, debts: [], items: [],
        expenses: state.expenses.filter(x => x.when === 'both' || x.when === type).map(x => ({ name: x.name, amount: num(x.amount) })),
      });
    }
  }
  if (state.thirteenth.date) {
    const date = state.thirteenth.date;
    let c = map.get(date);
    if (!c) { c = { date, type: '13th', income: 0, debts: [], items: [], expenses: [] }; map.set(date, c); }
    c.is13 = true;
    c.income += num(state.thirteenth.amount);
    c.items = state.thirteenthItems.map(x => ({ name: x.name, amount: num(x.amount) }));
  }
  payments.forEach(p => {
    if (!map.has(p.date)) map.set(p.date, { date: p.date, type: '—', income: 0, debts: [], items: [], expenses: [] });
    map.get(p.date).debts.push(p);
  });

  const list = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  const grand = state.debts.reduce((a, d) => a + debtTotal(d), 0);
  let cum = 0;
  list.forEach(c => {
    c.debtSum = round2(c.debts.reduce((a, p) => a + p.amount, 0));
    c.expSum = round2(c.expenses.reduce((a, x) => a + x.amount, 0) + c.items.reduce((a, x) => a + x.amount, 0));
    c.out = round2(c.debtSum + c.expSum);
    c.left = round2(c.income - c.out);
    cum += c.debtSum;
    c.debtAfter = round2(grand - cum);
  });
  return { list, payments, grand: round2(grand) };
}

function summary() {
  const sched = buildCutoffs();
  const paidAmt = round2(sched.payments.filter(p => state.paid[p.key]).reduce((a, p) => a + p.amount, 0));
  const lastPay = sched.payments.reduce((a, p) => (p.date > a ? p.date : a), '');
  return { ...sched, paidAmt, remaining: round2(sched.grand - paidAmt), lastPay };
}

/* ---------- components ---------- */
const money = (n, id, cls = '') => `<span class="amount ${cls}" data-count="${round2(n)}" data-id="${id}">${peso(n)}</span>`;

function cutoffCard(c, opts = {}) {
  const typeLabel = c.is13 ? '13th Month' : c.type === '15' ? '15th cutoff' : c.type === '30' ? 'End of month' : c.type;
  const tag = opts.next ? '<span class="badge next">Next up</span>' : `<span class="badge ${c.is13 ? 'gold' : ''}">${esc(typeLabel)}</span>`;
  const d = toDate(c.date);
  const debts = c.debts.map(p => {
    const done = !!state.paid[p.key];
    return `<li class="${done ? 'done' : ''}">
      <label class="check"><input type="checkbox" data-pay="${esc(p.key)}" ${done ? 'checked' : ''}>
        <span class="box">${ICON.check}</span><span class="name"><span class="strike">${esc(p.name)}</span></span></label>
      <span class="amount">${peso(p.amount)}</span></li>`;
  }).join('');
  const others = c.items.concat(c.expenses).map(x =>
    `<li><span class="name">${esc(x.name)}</span><span class="amount">${peso(x.amount)}</span></li>`).join('');
  return `<div class="card ${opts.next ? 'highlight' : ''} ${opts.past ? 'past' : ''}">
    <div class="card-head">
      <div class="date-pill">
        <div class="date-box"><b>${d.getDate()}</b><span>${d.toLocaleDateString('en-US', { month: 'short' })}</span></div>
        <div><h3>${d.toLocaleDateString('en-US', { weekday: 'long' })}</h3><div class="muted">Income ${peso(c.income)}</div></div>
      </div>${tag}
    </div>
    ${c.debts.length ? `<div class="section-label">Debts</div><ul class="list">${debts}</ul>` : ''}
    ${others ? `<div class="section-label">${c.is13 ? 'Budget & expenses' : 'Expenses'}</div><ul class="list">${others}</ul>` : ''}
    <div class="totals">
      <div class="row between muted"><span>Total out</span><span class="amount">${peso(c.out)}</span></div>
      <div class="row between"><strong>Left over</strong><span class="left amount ${c.left < 0 ? 'bad' : 'good'}">${peso(c.left)}</span></div>
      <div class="row between muted"><span>Debt balance after (plan)</span><span class="amount">${peso(c.debtAfter)}</span></div>
    </div>
  </div>`;
}

function emptyState(art, title, text, btn) {
  return `<div class="card empty"><div class="art">${art}</div><h3>${title}</h3><p class="muted">${text}</p>${btn || ''}</div>`;
}

/* ---------- pages ---------- */
function renderHome() {
  const s = summary();
  if (!state.debts.length && !state.perCutoff) {
    return `<div class="page-title">Welcome 👋</div>` + emptyState('💸', 'Nothing here yet',
      'Start in <b>Settings</b> by adding your salary per cutoff, then add your <b>Debts</b>. Have a backup file? Use <b>Settings → Import</b>.',
      '<button class="btn" data-go="settings">Get started</button>');
  }
  const pct = s.grand ? Math.min(100, (s.paidAmt / s.grand) * 100) : 0;
  const C = 2 * Math.PI * 46;
  const t = todayStr();
  const next = s.list.find(c => c.date >= t);
  return `
    <div class="hero">
      <div class="hero-row">
        <div>
          <div class="label">Remaining debt</div>
          <div class="big">${money(s.remaining, 'remaining')}</div>
          <span class="chip">${ICON.flag} Debt-free by ${s.lastPay ? fmtDate(s.lastPay) : '—'}</span>
        </div>
        <div class="ring">
          <svg viewBox="0 0 108 108"><circle class="track" cx="54" cy="54" r="46" fill="none" stroke-width="10"/>
          <circle class="bar" cx="54" cy="54" r="46" fill="none" stroke-width="10" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-ring="${(C * (1 - pct / 100)).toFixed(1)}"/></svg>
          <div class="pct"><div>${pct.toFixed(0)}%<small>paid</small></div></div>
        </div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><div class="ico good">✅</div><div><div class="label">Paid so far</div><div class="value good">${money(s.paidAmt, 'paid')}</div></div></div>
      <div class="stat"><div class="ico brand">${ICON.wallet}</div><div><div class="label">Total debt</div><div class="value">${money(s.grand, 'grand')}</div></div></div>
    </div>
    <h2>Next cutoff</h2>
    ${next ? cutoffCard(next, { next: true }) : emptyState('🎉', 'No upcoming cutoffs', 'You are all caught up.')}
    <p class="muted">Tick a debt once you have paid it and your remaining balance updates.</p>`;
}

function renderCutoffs() {
  const s = summary();
  const t = todayStr();
  const nextDate = (s.list.find(c => c.date >= t) || {}).date;
  let html = `<div class="page-title">Cutoffs</div>
    <label class="check muted" style="margin-bottom:6px"><input type="checkbox" id="showPast" ${showPast ? 'checked' : ''}><span class="box">${ICON.check}</span>Show past cutoffs</label>`;
  let month = '';
  s.list.forEach(c => {
    const past = c.date < t;
    if (past && !showPast) return;
    const ml = monthLabel(c.date);
    if (ml !== month) { month = ml; html += `<div class="month">${esc(ml)}</div>`; }
    html += cutoffCard(c, { next: c.date === nextDate, past });
  });
  return html;
}

function renderDebts() {
  const s = summary();
  const fab = `<button class="btn fab" data-act="addDebt" aria-label="Add debt">${ICON.plus}</button>`;
  if (!state.debts.length) {
    return `<div class="page-title">Debts</div>` + emptyState('💳', 'No debts listed', 'Add a debt to build your payment plan.',
      `<button class="btn" data-act="addDebt">${ICON.plus} Add a debt</button>`);
  }
  const cards = state.debts.map(d => {
    const pays = s.payments.filter(p => p.debtId === d.id);
    const paid = pays.filter(p => state.paid[p.key]);
    const paidAmt = round2(paid.reduce((a, p) => a + p.amount, 0));
    const total = debtTotal(d);
    const last = pays.reduce((a, p) => (p.date > a ? p.date : a), '');
    const pct = total ? Math.min(100, (paidAmt / total) * 100) : 0;
    const done = total > 0 && paidAmt >= total - 0.01;
    return `<div class="card">
      <div class="card-head"><div><h3>${esc(d.name)}</h3><div class="muted">${peso(d.hulog)} × ${num(d.count)} = ${peso(total)}</div></div>
        <div class="row"><button class="icon-btn" data-act="editDebt" data-id="${d.id}" aria-label="Edit">${ICON.edit}</button>
        <button class="icon-btn" data-act="delDebt" data-id="${d.id}" aria-label="Delete">${ICON.trash}</button></div></div>
      <div class="debt-meta">
        <span class="badge">Due every ${esc(d.dueDay || '—')}${ordinal(d.dueDay)}</span>
        <span class="badge">Paid on ${d.cutoff === '15' ? '15th' : 'end-of-month'} cutoff</span>
        ${d.from13th ? '<span class="badge gold">1 from 13th month</span>' : ''}
        ${done ? '<span class="badge" style="background:var(--good-soft);color:var(--good)">Fully paid 🎉</span>' : ''}
      </div>
      <div class="progress"><div data-w="${pct.toFixed(1)}"></div></div>
      <div class="row between" style="margin-top:8px">
        <span class="muted">${paid.length}/${num(d.count)} paid · last payment ${fmtDate(last)}</span>
        <strong class="amount ${done ? 'good' : 'bad'}">${peso(total - paidAmt)}</strong></div>
    </div>`;
  }).join('');
  return `<div class="page-title">Debts</div>
    <div class="card"><div class="row between"><span class="muted">Total debt</span><strong class="amount">${peso(s.grand)}</strong></div>
    <div class="row between"><span class="muted">Remaining</span><strong class="amount bad">${peso(s.remaining)}</strong></div></div>
    ${cards}${fab}`;
}

function ordinal(n) {
  n = num(n); if (!n) return '';
  const v = n % 100;
  return (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
}

function render13th() {
  const th = state.thirteenth;
  const items = state.thirteenthItems.map(x => `<li><span class="name">${esc(x.name)}</span>
    <span class="row"><span class="amount">${peso(x.amount)}</span>
    <button class="icon-btn" data-act="editItem" data-id="${x.id}" aria-label="Edit">${ICON.edit}</button>
    <button class="icon-btn" data-act="delItem" data-id="${x.id}" aria-label="Delete">${ICON.trash}</button></span></li>`).join('');
  const d13 = state.debts.filter(d => d.from13th);
  const debtsHtml = d13.map(d => `<li><span class="name">${esc(d.name)}</span><span class="amount">${peso(d.hulog)}</span></li>`).join('');
  const itemSum = round2(state.thirteenthItems.reduce((a, x) => a + num(x.amount), 0));
  const debtSum = round2(d13.reduce((a, d) => a + num(d.hulog), 0));
  const left = round2(num(th.amount) - itemSum - debtSum);
  return `<div class="page-title">13th Month</div>
    <div class="card">
      <label class="field">13th month amount<input inputmode="decimal" id="th-amount" value="${esc(th.amount || '')}" placeholder="0.00"></label>
      <label class="field" style="margin-bottom:0">Date you will receive it<input type="date" id="th-date" value="${esc(th.date)}"></label>
    </div>
    <div class="card">
      <div class="card-head"><h3>Budget & expenses</h3><button class="btn small ghost" data-act="addItem">${ICON.plus} Add</button></div>
      ${items ? `<ul class="list" style="margin-top:8px">${items}</ul>` : '<p class="muted">Nothing yet. For example: savings, gifts, family.</p>'}
      ${debtsHtml ? `<div class="section-label">Debts paid from the 13th month</div><ul class="list">${debtsHtml}</ul>
        <p class="muted">To change this, edit the debt in the Debts tab.</p>` : ''}
      <div class="totals">
        <div class="row between muted"><span>Budget & expenses</span><span class="amount">${peso(itemSum)}</span></div>
        <div class="row between muted"><span>Debts</span><span class="amount">${peso(debtSum)}</span></div>
        <div class="row between"><strong>Left over</strong><span class="left amount ${left < 0 ? 'bad' : 'good'}">${peso(left)}</span></div>
      </div>
    </div>`;
}

function renderSettings() {
  const when = { both: 'Every 15th & end of month', 15: 'Every 15th', 30: 'Every end of month' };
  const exp = state.expenses.map(x => `<li><span class="name">${esc(x.name)}<small>${when[x.when] || ''}</small></span>
    <span class="row"><span class="amount">${peso(x.amount)}</span>
    <button class="icon-btn" data-act="editExp" data-id="${x.id}" aria-label="Edit">${ICON.edit}</button>
    <button class="icon-btn" data-act="delExp" data-id="${x.id}" aria-label="Delete">${ICON.trash}</button></span></li>`).join('');
  return `<div class="page-title">Settings</div>
    <div class="card">
      <label class="field" style="margin-bottom:0">Salary per cutoff (15th & end of month)<input inputmode="decimal" id="perCutoff" value="${esc(state.perCutoff || '')}" placeholder="0.00"></label>
    </div>
    <div class="card">
      <div class="card-head"><h3>Recurring expenses</h3><button class="btn small ghost" data-act="addExp">${ICON.plus} Add</button></div>
      <p class="muted">Internet, transport, food, load… they show up on every matching cutoff.</p>
      ${exp ? `<ul class="list">${exp}</ul>` : ''}
    </div>
    <div class="card">
      <h3>Backup</h3>
      <p class="muted">Your data lives only on this device. Export a backup from time to time.</p>
      <div class="row" style="flex-wrap:wrap">
        <button class="btn small" data-act="export">${ICON.down} Export</button>
        <label class="btn small ghost">${ICON.up} Import<input type="file" id="importFile" accept="application/json,.json" hidden></label>
        <button class="btn small danger" data-act="reset">Erase all data</button>
      </div>
    </div>
    <div class="card">
      <h3>Install as an app</h3>
      <p class="muted"><b>Android (Chrome):</b> menu ⋮ → <b>Install app</b> or <b>Add to Home screen</b>.<br>
      <b>iPhone (Safari):</b> Share → <b>Add to Home Screen</b>.</p>
    </div>`;
}

/* ---------- render + animation ---------- */
const lastCount = {};
function animateCounts() {
  view.querySelectorAll('[data-count]').forEach(el => {
    const to = num(el.dataset.count);
    const id = el.dataset.id;
    const from = id in lastCount ? lastCount[id] : 0;
    lastCount[id] = to;
    if (reduceMotion || from === to) { el.textContent = peso(to); return; }
    const start = performance.now(), dur = 900;
    const step = now => {
      const k = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = peso(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function render(opts = { animate: true }) {
  const tabs = ['home', 'cutoff', 'debts', '13th', 'settings'];
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.getElementById('indicator').style.transform = `translateX(${tabs.indexOf(tab) * 100}%)`;
  const r = { home: renderHome, cutoff: renderCutoffs, debts: renderDebts, '13th': render13th, settings: renderSettings }[tab];
  view.innerHTML = r();
  if (opts.animate) {
    view.classList.remove('view-enter');
    [...view.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
    void view.offsetWidth;
    view.classList.add('view-enter');
  } else {
    view.classList.remove('view-enter');
  }
  animateCounts();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    view.querySelectorAll('[data-ring]').forEach(c => c.setAttribute('stroke-dashoffset', c.dataset.ring));
    view.querySelectorAll('[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; });
  }));
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function greet() {
  const h = new Date().getHours();
  document.getElementById('greeting').textContent =
    (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ' · ' +
    new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/* ---------- dialog ---------- */
const dlg = document.getElementById('dlg');
function openForm(title, fields, values, onSave) {
  document.getElementById('dlgTitle').textContent = title;
  document.getElementById('dlgOk').textContent = 'Save';
  document.getElementById('dlgCancel').style.display = '';
  document.getElementById('dlgFields').innerHTML = fields.map(f => {
    const v = values[f.name] ?? '';
    if (f.type === 'select') return `<label class="field">${esc(f.label)}<select name="${f.name}">${f.options.map(o =>
      `<option value="${esc(o[0])}" ${String(v) === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    if (f.type === 'checkbox') return `<label class="check" style="margin-bottom:14px"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><span class="box">${ICON.check}</span>${esc(f.label)}</label>`;
    return `<label class="field">${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" ${f.type === 'number' ? 'step="any" inputmode="decimal"' : ''}
      value="${esc(v)}" ${f.required ? 'required' : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''}></label>`;
  }).join('') + (values._hint ? `<p class="hint">${values._hint}</p>` : '');
  const form = document.getElementById('dlgForm');
  form.onsubmit = ev => {
    ev.preventDefault();
    const out = {};
    fields.forEach(f => {
      const el = form.elements[f.name];
      out[f.name] = f.type === 'checkbox' ? el.checked : f.type === 'number' ? num(el.value) : el.value.trim();
    });
    dlg.close();
    onSave(out);
  };
  dlg.showModal();
  return form;
}
document.getElementById('dlgCancel').onclick = () => dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

function suggestFirstDate(due, cutoff) {
  const t = parse(todayStr());
  const due0 = t.d >= due ? addMonths(t.y, t.m, 1) : { y: t.y, m: t.m };
  const pay = cutoff === '15' ? due0 : addMonths(due0.y, due0.m, -1);
  let date = cutoffOf(pay.y, pay.m, cutoff);
  if (date < todayStr()) { const n = addMonths(pay.y, pay.m, 1); date = cutoffOf(n.y, n.m, cutoff); }
  return date;
}

function debtForm(d) {
  const isNew = !d;
  d = d || { name: '', hulog: '', count: '', dueDay: '', cutoff: '30', firstDate: '', from13th: false };
  const form = openForm(isNew ? 'New debt' : 'Edit debt', [
    { name: 'name', label: 'Name (e.g. Motor, SPay)', required: true },
    { name: 'hulog', label: 'Monthly payment', type: 'number', required: true, min: 0 },
    { name: 'count', label: 'Payments left', type: 'number', required: true, min: 1 },
    { name: 'dueDay', label: 'Due day of the month (1–31)', type: 'number', min: 1, max: 31 },
    { name: 'cutoff', label: 'Pay it on which cutoff', type: 'select', options: [['15', '15th'], ['30', 'End of month (30th)']] },
    { name: 'firstDate', label: 'First payment (cutoff date)', type: 'date', required: true },
    { name: 'from13th', label: 'One payment comes from the 13th month', type: 'checkbox' },
  ], { ...d, _hint: 'Tip: if it is due on or before the 15th, pay it on the previous end-of-month cutoff. If it is due after the 15th, pay it on the 15th.' }, out => {
    out.count = Math.round(out.count);
    if (isNew) state.debts.push({ id: uid(), ...out });
    else Object.assign(state.debts.find(x => x.id === d.id), out);
    save({ animate: true });
    toast(isNew ? 'Debt added' : 'Debt updated');
  });
  const dueEl = form.elements.dueDay, cutEl = form.elements.cutoff, dateEl = form.elements.firstDate;
  dueEl.addEventListener('change', () => {
    const due = num(dueEl.value); if (!due) return;
    cutEl.value = due > 15 ? '15' : '30';
    dateEl.value = suggestFirstDate(due, cutEl.value);
  });
  cutEl.addEventListener('change', () => { const due = num(dueEl.value); if (due) dateEl.value = suggestFirstDate(due, cutEl.value); });
}

function simpleForm(listName, title, item, fields) {
  const isNew = !item;
  openForm(isNew ? `New ${title}` : `Edit ${title}`, fields, item || {}, out => {
    if (isNew) state[listName].push({ id: uid(), ...out });
    else Object.assign(state[listName].find(x => x.id === item.id), out);
    save({ animate: true });
    toast('Saved');
  });
}
const itemFields = [{ name: 'name', label: 'Name', required: true }, { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0 }];
const expFields = itemFields.concat([{ name: 'when', label: 'When', type: 'select', options: [['15', 'Every 15th'], ['30', 'Every end of month'], ['both', 'Both cutoffs']] }]);

/* ---------- events ---------- */
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (!b || b.dataset.tab === tab) return;
  tab = b.dataset.tab; render(); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
});

view.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) { tab = go.dataset.go; render(); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const id = a.dataset.id;
  const find = list => state[list].find(x => x.id === id);
  switch (a.dataset.act) {
    case 'addDebt': return debtForm();
    case 'editDebt': return debtForm(find('debts'));
    case 'delDebt':
      if (confirm(`Delete "${find('debts').name}"? This cannot be undone.`)) {
        state.debts = state.debts.filter(x => x.id !== id);
        Object.keys(state.paid).forEach(k => { if (k.startsWith(id + '|')) delete state.paid[k]; });
        save(); toast('Debt deleted');
      }
      return;
    case 'addItem': return simpleForm('thirteenthItems', 'item', null, itemFields);
    case 'editItem': return simpleForm('thirteenthItems', 'item', find('thirteenthItems'), itemFields);
    case 'delItem': if (confirm('Delete this item?')) { state.thirteenthItems = state.thirteenthItems.filter(x => x.id !== id); save(); } return;
    case 'addExp': return simpleForm('expenses', 'expense', null, expFields);
    case 'editExp': return simpleForm('expenses', 'expense', find('expenses'), expFields);
    case 'delExp': if (confirm('Delete this expense?')) { state.expenses = state.expenses.filter(x => x.id !== id); save(); } return;
    case 'export': exportData(); return toast('Backup downloaded');
    case 'reset':
      if (confirm('Erase ALL data on this device? Export a backup first if you want to keep it.')) { state = defaultState(); save({ animate: true }); toast('All data erased'); }
      return;
  }
});

view.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pay) {
    if (t.checked) state.paid[t.dataset.pay] = true; else delete state.paid[t.dataset.pay];
    const li = t.closest('li'); if (li) li.classList.toggle('done', t.checked);
    if (t.checked) toast('Nice! Payment marked as paid');
    setTimeout(() => save(), reduceMotion ? 0 : 420);
    return;
  }
  if (t.id === 'showPast') { showPast = t.checked; return render(); }
  if (t.id === 'perCutoff') { state.perCutoff = num(t.value); save(); return toast('Saved'); }
  if (t.id === 'th-amount') { state.thirteenth.amount = num(t.value); save(); return toast('Saved'); }
  if (t.id === 'th-date') { state.thirteenth.date = t.value; save(); return toast('Saved'); }
  if (t.id === 'importFile' && t.files[0]) importData(t.files[0]);
});

function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `budget-backup-${todayStr()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const s = JSON.parse(r.result);
      if (!s || s.version !== 1 || !Array.isArray(s.debts)) throw new Error('format');
      if (!confirm('This will replace your current data. Continue?')) return;
      state = Object.assign(defaultState(), s);
      tab = 'home';
      save({ animate: true });
      toast('Data imported');
    } catch (err) { alert('Could not read that file. Make sure it is a backup exported from this app.'); }
  };
  r.readAsText(file);
}

/* ---------- install (PWA) ---------- */
let deferredPrompt = null;
const installBtn = document.getElementById('installBtn');
// Once the app has been installed (or opened as the installed app), never
// show Install again. Chrome firing beforeinstallprompt means it is NOT
// installed anymore, so the button comes back in that case only.
const INSTALLED_KEY = 'budget-app-installed';
const runningAsApp = () => ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
const showInstall = on => { installBtn.hidden = !on; installBtn.style.display = on ? '' : 'none'; };
if (runningAsApp()) localStorage.setItem(INSTALLED_KEY, '1');
showInstall(!localStorage.getItem(INSTALLED_KEY));
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; localStorage.removeItem(INSTALLED_KEY); showInstall(true); });
window.addEventListener('appinstalled', () => { localStorage.setItem(INSTALLED_KEY, '1'); showInstall(false); toast('Installed! Check your home screen.'); });
// Ask the phone to keep this app's data permanently (not auto-cleared when storage is low).
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
installBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    return;
  }
  showInstallHelp();
});
function showInstallHelp() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua);
  const inApp = /FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\//.test(ua);
  const samsung = /SamsungBrowser/.test(ua);
  let steps;
  if (inApp) steps = ['Tap <b>⋮</b> or <b>…</b> at the top right.', 'Choose <b>Open in Chrome</b> (or <b>Open in browser</b>).', 'Tap <b>Install</b> again there.'];
  else if (ios) steps = ['Open this page in <b>Safari</b> (not Chrome).', 'Tap <b>Share</b> (square with an arrow up).', 'Scroll down and tap <b>Add to Home Screen</b> → <b>Add</b>.'];
  else if (samsung) steps = ['Tap <b>☰</b> at the bottom.', 'Tap <b>Add page to</b> → <b>Home screen</b>.'];
  else steps = ['Tap <b>⋮</b> at the top right of Chrome.', 'Tap <b>Add to Home screen</b> (or <b>Install app</b>). Scroll the menu if you don\'t see it.', 'Tap <b>Install</b> / <b>Add</b>.', 'Look for <b>Budget Ko</b> on your home screen or app drawer.'];
  openForm('Install Budget Ko', [], { _hint: '<ol class="steps">' + steps.map(s => `<li>${s}</li>`).join('') + '</ol>' }, () => {});
  document.getElementById('dlgOk').textContent = 'Got it';
  document.getElementById('dlgCancel').style.display = 'none';
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

greet();
render();
