/* Budget Ko — simpleng budget at plano sa utang, bawat cutoff.
   Lahat ng data ay naka-save lang sa device (localStorage). */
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
const fmtDate = (s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => {
  if (!s) return '—';
  const { y, m, d } = parse(s);
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', opts);
};
const monthLabel = s => fmtDate(s, { month: 'long', year: 'numeric' });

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
let tab = 'buod';
let showPast = false;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { alert('Hindi ma-save sa device na ito. Subukan i-export ang data bilang backup.'); }
  render();
}

/* ---------- schedule ---------- */
function debtTotal(d) { return round2(num(d.hulog) * num(d.count)); }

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
  let months = (e.y * 12 + e.m) - (s.y * 12 + s.m);
  if (months < 2) months = 2;

  for (let i = 0; i <= months; i++) {
    const { y, m } = addMonths(s.y, s.m, i);
    for (const type of ['15', '30']) {
      const date = cutoffOf(y, m, type);
      map.set(date, {
        date, type, income: num(state.perCutoff), is13: false,
        debts: [], items: [],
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

/* ---------- rendering ---------- */
function cutoffCard(c, opts = {}) {
  const tag = c.is13 ? '<span class="badge gold">13th Month</span>' : `<span class="badge">${esc(c.type === '30' ? 'Katapusan' : c.type === '15' ? '15th' : c.type)}</span>`;
  const debts = c.debts.map(p => {
    const done = !!state.paid[p.key];
    return `<li class="${done ? 'done' : ''}">
      <label><input type="checkbox" data-pay="${esc(p.key)}" ${done ? 'checked' : ''}>
      <span class="name">${esc(p.name)}</span></label>
      <span class="amount">${peso(p.amount)}</span></li>`;
  }).join('');
  const others = c.items.concat(c.expenses).map(x =>
    `<li><span class="name">${esc(x.name)}</span><span class="amount">${peso(x.amount)}</span></li>`).join('');
  return `<div class="card ${opts.highlight ? 'highlight' : ''} ${opts.past ? 'past' : ''}" id="c-${c.date}">
    <div class="row between"><h3>${fmtDate(c.date)}</h3>${tag}</div>
    <div class="row between muted"><span>Papasok</span><span class="amount">${peso(c.income)}</span></div>
    ${c.debts.length ? `<div class="section-label">Utang</div><ul class="list">${debts}</ul>` : ''}
    ${others ? `<div class="section-label">${c.is13 ? 'Budget / Gastos' : 'Gastos'}</div><ul class="list">${others}</ul>` : ''}
    <div class="totals">
      <div class="row between"><span>Total labas</span><span class="amount">${peso(c.out)}</span></div>
      <div class="row between"><strong>Natitira</strong><strong class="amount ${c.left < 0 ? 'bad' : 'good'}">${peso(c.left)}</strong></div>
      <div class="row between muted"><span>Natitirang utang (plano)</span><span class="amount">${peso(c.debtAfter)}</span></div>
    </div>
  </div>`;
}

function renderBuod() {
  const s = summary();
  if (!state.debts.length && !state.perCutoff) {
    return `<div class="card empty">
      <p><strong>Wala pang laman.</strong></p>
      <p>Simulan sa <b>Settings</b> (sahod bawat cutoff), tapos idagdag ang mga <b>Utang</b>.<br>
      May backup file ka? Pumunta sa <b>Settings → Import</b>.</p>
      <button class="btn" data-go="settings">Pumunta sa Settings</button></div>`;
  }
  const pct = s.grand ? Math.min(100, (s.paidAmt / s.grand) * 100) : 0;
  const t = todayStr();
  const next = s.list.find(c => c.date >= t);
  return `
    <div class="grid2">
      <div class="stat"><div class="label">Natitirang utang</div><div class="value bad amount">${peso(s.remaining)}</div></div>
      <div class="stat"><div class="label">Nabayaran na</div><div class="value good amount">${peso(s.paidAmt)}</div></div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row between"><span class="muted">Kabuuang utang</span><span class="amount">${peso(s.grand)}</span></div>
      <div class="progress"><div style="width:${pct.toFixed(1)}%"></div></div>
      <div class="row between" style="margin-top:8px"><span class="muted">${pct.toFixed(1)}% bayad na</span>
      <span>Wala nang utang: <strong>${s.lastPay ? fmtDate(s.lastPay) : '—'}</strong></span></div>
    </div>
    <h2>Susunod na cutoff</h2>
    ${next ? cutoffCard(next, { highlight: true }) : '<div class="card empty">Walang susunod na cutoff.</div>'}
    <p class="muted">I-check ang utang kapag nabayaran mo na para gumalaw ang "Natitirang utang".</p>`;
}

function renderCutoffs() {
  const s = summary();
  const t = todayStr();
  const nextDate = (s.list.find(c => c.date >= t) || {}).date;
  let html = `<label class="toggle"><input type="checkbox" id="showPast" ${showPast ? 'checked' : ''}> Ipakita ang mga lumipas na cutoff</label>`;
  let month = '';
  s.list.forEach(c => {
    const past = c.date < t;
    if (past && !showPast) return;
    const ml = monthLabel(c.date);
    if (ml !== month) { month = ml; html += `<div class="month">${esc(ml)}</div>`; }
    html += cutoffCard(c, { highlight: c.date === nextDate, past });
  });
  return html;
}

function renderUtang() {
  const s = summary();
  if (!state.debts.length) {
    return `<div class="card empty"><p>Wala pang utang na nakalista.</p></div>
      <button class="btn block" data-act="addDebt">+ Magdagdag ng utang</button>`;
  }
  const cards = state.debts.map(d => {
    const pays = s.payments.filter(p => p.debtId === d.id);
    const paidN = pays.filter(p => state.paid[p.key]).length;
    const paidAmt = round2(pays.filter(p => state.paid[p.key]).reduce((a, p) => a + p.amount, 0));
    const total = debtTotal(d);
    const last = pays.reduce((a, p) => (p.date > a ? p.date : a), '');
    const pct = total ? Math.min(100, (paidAmt / total) * 100) : 0;
    return `<div class="card">
      <div class="row between"><h3>${esc(d.name)}</h3>
        <span><button class="icon-btn" data-act="editDebt" data-id="${d.id}" aria-label="I-edit">✏️</button>
        <button class="icon-btn" data-act="delDebt" data-id="${d.id}" aria-label="Burahin">🗑️</button></span></div>
      <div class="muted">${peso(d.hulog)} × ${num(d.count)} = ${peso(total)}</div>
      <div class="muted">Due tuwing ${esc(d.dueDay || '—')} · bayad tuwing ${d.cutoff === '15' ? '15th' : 'katapusan'} cutoff${d.from13th ? ' · unang hulog galing sa 13th' : ''}</div>
      <div class="progress"><div style="width:${pct.toFixed(1)}%"></div></div>
      <div class="row between" style="margin-top:6px">
        <span>${paidN}/${num(d.count)} bayad · natitira <strong class="bad amount">${peso(total - paidAmt)}</strong></span>
        <span class="muted">Huling bayad: ${fmtDate(last)}</span></div>
    </div>`;
  }).join('');
  return `${cards}
    <div class="card"><div class="row between"><strong>Kabuuan</strong><strong class="amount">${peso(s.grand)}</strong></div>
    <div class="row between"><span>Natitira</span><strong class="bad amount">${peso(s.remaining)}</strong></div></div>
    <button class="btn block" data-act="addDebt">+ Magdagdag ng utang</button>`;
}

function render13th() {
  const th = state.thirteenth;
  const items = state.thirteenthItems.map(x => `<li><span class="name">${esc(x.name)}</span>
    <span class="row"><span class="amount">${peso(x.amount)}</span>
    <button class="icon-btn" data-act="editItem" data-id="${x.id}" aria-label="I-edit">✏️</button>
    <button class="icon-btn" data-act="delItem" data-id="${x.id}" aria-label="Burahin">🗑️</button></span></li>`).join('');
  const d13 = state.debts.filter(d => d.from13th);
  const debtsHtml = d13.map(d => `<li><span class="name">${esc(d.name)}</span><span class="amount">${peso(d.hulog)}</span></li>`).join('');
  const itemSum = round2(state.thirteenthItems.reduce((a, x) => a + num(x.amount), 0));
  const debtSum = round2(d13.reduce((a, d) => a + num(d.hulog), 0));
  const left = round2(num(th.amount) - itemSum - debtSum);
  return `<div class="card">
      <label class="field">Halaga ng 13th Month<input inputmode="decimal" id="th-amount" value="${esc(th.amount || '')}" placeholder="0.00"></label>
      <label class="field">Petsa na matatanggap<input type="date" id="th-date" value="${esc(th.date)}"></label>
    </div>
    <div class="card">
      <h3>Budget / Gastos</h3>
      ${items ? `<ul class="list">${items}</ul>` : '<p class="muted">Wala pa. Hal: Savings, Pamasko, at iba pa.</p>'}
      <button class="btn small ghost" data-act="addItem" style="margin-top:8px">+ Idagdag</button>
      ${debtsHtml ? `<div class="section-label">Utang na babayaran mula sa 13th</div><ul class="list">${debtsHtml}</ul>
        <p class="muted">Para baguhin ito, i-edit ang utang sa tab na Utang.</p>` : ''}
      <div class="totals">
        <div class="row between"><span>Budget / Gastos</span><span class="amount">${peso(itemSum)}</span></div>
        <div class="row between"><span>Utang</span><span class="amount">${peso(debtSum)}</span></div>
        <div class="row between"><strong>Natitira sa 13th</strong><strong class="amount ${left < 0 ? 'bad' : 'good'}">${peso(left)}</strong></div>
      </div>
    </div>`;
}

function renderSettings() {
  const exp = state.expenses.map(x => `<li><span class="name">${esc(x.name)}<br><span class="muted">${x.when === 'both' ? 'Tuwing 15th at katapusan' : x.when === '15' ? 'Tuwing 15th' : 'Tuwing katapusan'}</span></span>
    <span class="row"><span class="amount">${peso(x.amount)}</span>
    <button class="icon-btn" data-act="editExp" data-id="${x.id}" aria-label="I-edit">✏️</button>
    <button class="icon-btn" data-act="delExp" data-id="${x.id}" aria-label="Burahin">🗑️</button></span></li>`).join('');
  return `<div class="card">
      <label class="field">Sahod bawat cutoff (15th at katapusan)<input inputmode="decimal" id="perCutoff" value="${esc(state.perCutoff || '')}" placeholder="0.00"></label>
    </div>
    <div class="card">
      <h3>Buwanang gastos</h3>
      <p class="muted">Hal: Internet, pamasahe, pagkain, load. Kusang lalabas sa bawat cutoff.</p>
      ${exp ? `<ul class="list">${exp}</ul>` : ''}
      <button class="btn small ghost" data-act="addExp" style="margin-top:8px">+ Idagdag</button>
    </div>
    <div class="card">
      <h3>Backup ng data</h3>
      <p class="muted">Nasa device na ito lang naka-save ang data mo. Mag-export paminsan-minsan para may backup.</p>
      <div class="row" style="flex-wrap:wrap">
        <button class="btn small" data-act="export">⬇️ I-export</button>
        <label class="btn small ghost">⬆️ Import<input type="file" id="importFile" accept="application/json,.json" hidden></label>
        <button class="btn small danger" data-act="reset">Burahin lahat</button>
      </div>
    </div>
    <p class="muted">Para i-install bilang app: sa Chrome (Android), pindutin ang ⋮ → <b>Add to Home screen</b> / <b>Install app</b>. Sa iPhone (Safari): Share → <b>Add to Home Screen</b>.</p>`;
}

function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  const r = { buod: renderBuod, cutoff: renderCutoffs, utang: renderUtang, '13th': render13th, settings: renderSettings }[tab];
  view.innerHTML = r();
}

/* ---------- dialog ---------- */
const dlg = document.getElementById('dlg');
function openForm(title, fields, values, onSave) {
  document.getElementById('dlgTitle').textContent = title;
  document.getElementById('dlgFields').innerHTML = fields.map(f => {
    const v = values[f.name] ?? '';
    if (f.type === 'select') return `<label class="field">${esc(f.label)}<select name="${f.name}">${f.options.map(o =>
      `<option value="${esc(o[0])}" ${String(v) === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
    return `<label class="field">${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" ${f.type === 'number' ? 'step="any" inputmode="decimal"' : ''}
      value="${esc(v)}" ${f.required ? 'required' : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''}></label>`;
  }).join('') + (values._hint ? `<p class="muted">${values._hint}</p>` : '');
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

function suggestFirstDate(due, cutoff) {
  const t = parse(todayStr());
  let due0 = { y: t.y, m: t.m };
  if (t.d >= due) due0 = addMonths(t.y, t.m, 1);
  let pay = cutoff === '15' ? { y: due0.y, m: due0.m } : addMonths(due0.y, due0.m, -1);
  let date = cutoffOf(pay.y, pay.m, cutoff);
  if (date < todayStr()) { const n = addMonths(pay.y, pay.m, 1); date = cutoffOf(n.y, n.m, cutoff); }
  return date;
}

function debtForm(d) {
  const isNew = !d;
  d = d || { name: '', hulog: '', count: '', dueDay: '', cutoff: '30', firstDate: '', from13th: false };
  const form = openForm(isNew ? 'Bagong utang' : 'I-edit ang utang', [
    { name: 'name', label: 'Pangalan (hal. Motor, SPay)', required: true },
    { name: 'hulog', label: 'Hulog bawat buwan', type: 'number', required: true, min: 0 },
    { name: 'count', label: 'Ilang hulog pa ang natitira', type: 'number', required: true, min: 1 },
    { name: 'dueDay', label: 'Due tuwing anong araw (1–31)', type: 'number', min: 1, max: 31 },
    { name: 'cutoff', label: 'Babayaran sa anong cutoff', type: 'select', options: [['15', '15th'], ['30', 'Katapusan (30th)']] },
    { name: 'firstDate', label: 'Unang bayad (petsa ng cutoff)', type: 'date', required: true },
    { name: 'from13th', label: 'Ang isang hulog ay galing sa 13th month', type: 'checkbox' },
  ], { ...d, _hint: 'Tip: kapag due bago mag-15, bayaran sa katapusan ng nakaraang buwan. Kapag due pagkatapos ng 15, bayaran sa 15th.' }, out => {
    out.count = Math.round(out.count);
    if (isNew) state.debts.push({ id: uid(), ...out });
    else Object.assign(state.debts.find(x => x.id === d.id), out);
    save();
  });
  const dueEl = form.elements.dueDay, cutEl = form.elements.cutoff, dateEl = form.elements.firstDate;
  const autofill = () => {
    const due = num(dueEl.value);
    if (!due) return;
    cutEl.value = due > 15 ? '15' : '30';
    dateEl.value = suggestFirstDate(due, cutEl.value);
  };
  dueEl.addEventListener('change', autofill);
  cutEl.addEventListener('change', () => { const due = num(dueEl.value); if (due) dateEl.value = suggestFirstDate(due, cutEl.value); });
}

function simpleForm(listName, title, item, fields) {
  const isNew = !item;
  openForm(isNew ? `Bagong ${title}` : `I-edit: ${title}`, fields, item || {}, out => {
    if (isNew) state[listName].push({ id: uid(), ...out });
    else Object.assign(state[listName].find(x => x.id === item.id), out);
    save();
  });
}
const itemFields = [{ name: 'name', label: 'Pangalan', required: true }, { name: 'amount', label: 'Halaga', type: 'number', required: true, min: 0 }];
const expFields = itemFields.concat([{ name: 'when', label: 'Kailan', type: 'select', options: [['15', 'Tuwing 15th'], ['30', 'Tuwing katapusan'], ['both', 'Pareho (15th at katapusan)']] }]);

/* ---------- events ---------- */
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});

view.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) { tab = go.dataset.go; render(); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const id = a.dataset.id;
  const find = (list) => state[list].find(x => x.id === id);
  switch (a.dataset.act) {
    case 'addDebt': return debtForm();
    case 'editDebt': return debtForm(find('debts'));
    case 'delDebt':
      if (confirm(`Burahin ang "${find('debts').name}"? Hindi na ito maibabalik.`)) {
        state.debts = state.debts.filter(x => x.id !== id);
        Object.keys(state.paid).forEach(k => { if (k.startsWith(id + '|')) delete state.paid[k]; });
        save();
      }
      return;
    case 'addItem': return simpleForm('thirteenthItems', 'budget', null, itemFields);
    case 'editItem': return simpleForm('thirteenthItems', 'budget', find('thirteenthItems'), itemFields);
    case 'delItem': if (confirm('Burahin ito?')) { state.thirteenthItems = state.thirteenthItems.filter(x => x.id !== id); save(); } return;
    case 'addExp': return simpleForm('expenses', 'gastos', null, expFields);
    case 'editExp': return simpleForm('expenses', 'gastos', find('expenses'), expFields);
    case 'delExp': if (confirm('Burahin ito?')) { state.expenses = state.expenses.filter(x => x.id !== id); save(); } return;
    case 'export': return exportData();
    case 'reset':
      if (confirm('Burahin LAHAT ng data sa device na ito? Mag-export muna kung gusto mo ng backup.')) { state = defaultState(); save(); }
      return;
  }
});

view.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pay) {
    if (t.checked) state.paid[t.dataset.pay] = true; else delete state.paid[t.dataset.pay];
    return save();
  }
  if (t.id === 'showPast') { showPast = t.checked; return render(); }
  if (t.id === 'perCutoff') { state.perCutoff = num(t.value); return save(); }
  if (t.id === 'th-amount') { state.thirteenth.amount = num(t.value); return save(); }
  if (t.id === 'th-date') { state.thirteenth.date = t.value; return save(); }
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
      if (!confirm('Papalitan nito ang kasalukuyang data. Ituloy?')) return;
      state = Object.assign(defaultState(), s);
      tab = 'buod';
      save();
      alert('Na-import na ang data.');
    } catch (err) { alert('Hindi mabasa ang file. Siguraduhing backup ito galing sa app na ito.'); }
  };
  r.readAsText(file);
}

/* ---------- install (PWA) ---------- */
let deferredPrompt = null;
const installBtn = document.getElementById('installBtn');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; installBtn.hidden = false; });
installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null; installBtn.hidden = true;
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

render();
