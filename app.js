import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentSingleTabManager, collection, doc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './config.js';
import { pad, ymd, parseYmd, addDays, today, toMin, fromMin, durH, money, moneyPlain, parseMoney, hm, hrs, esc, WD, WDL, dm, dmy, mondayOf, TYPES, autoPay, overlaps, buildIcs, periodRange, periodLabel } from './util.js';

const COLORS = ['#2F6FED', '#6741D9', '#0C8599', '#E8590C', '#D6336C', '#1E7B34', '#B08900', '#495057'];
const REMS = [['m5', '5:00 sáng ngày đó'], ['h4', 'Trước 4 tiếng'], ['h1', 'Trước 1 tiếng']];
const MAX_PER_DAY = 5;

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');
const $toast = document.getElementById('toast');

const S = {
  user: null, jobs: [], shifts: [], ready: false,
  tab: localStorage.getItem('tab') || 'cal',
  month: (() => { const t = today(); return new Date(t.getFullYear(), t.getMonth(), 1); })(),
  sel: ymd(today()),
  rep: { mode: 'sum', kind: 'month', anchor: today(), custom: { from: ymd(addDays(today(), -30)), to: ymd(today()) }, job: '' },
  sheet: null
};

if (firebaseConfig.apiKey.startsWith('DAN_')) {
  $app.innerHTML = '<div class="login"><h1>Chưa cấu hình</h1><p>Hãy dán cấu hình Firebase vào file <b>config.js</b> theo hướng dẫn.</p></div>';
  throw new Error('missing config');
}
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
setPersistence(auth, browserLocalPersistence).catch(() => {});
let db;
try { db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }) }); }
catch (e) { db = initializeFirestore(fb, {}); }

let unsubs = [];
const col = name => collection(db, 'users', S.user.uid, name);

onAuthStateChanged(auth, u => {
  unsubs.forEach(f => f()); unsubs = [];
  S.user = u; S.ready = false; S.jobs = []; S.shifts = [];
  if (!u) { renderLogin(); return; }
  const loaded = { jobs: false, shifts: false };
  const done = k => { loaded[k] = true; S.ready = loaded.jobs && loaded.shifts; render(); };
  unsubs.push(onSnapshot(col('jobs'), snap => {
    S.jobs = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'vi'));
    done('jobs');
  }, err => toast('Lỗi tải công việc: ' + err.code)));
  unsubs.push(onSnapshot(col('shifts'), snap => {
    S.shifts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    done('shifts');
  }, err => toast('Lỗi tải lịch: ' + err.code)));
});

/* ---------- helpers ---------- */
function toast(msg) {
  const k = /^Lỗi/.test(msg) ? ['warn', '#FFA94D'] : /^Đã/.test(msg) ? ['check', '#7BD88F'] : ['info', '#fff'];
  $toast.innerHTML = `<span style="color:${k[1]};display:flex">${ic(k[0], 18)}</span><span>${esc(msg)}</span>`;
  $toast.hidden = true; void $toast.offsetWidth; $toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { $toast.hidden = true; }, 2600); }
const jobById = id => S.jobs.find(j => j.id === id);
const shiftsOn = date => S.shifts.filter(s => s.date === date).sort((a, b) => toMin(a.start) - toMin(b.start));
const colorOf = s => (jobById(s.jobId) || {}).color || s.color || '#495057';
const placeOf = s => (jobById(s.jobId) || {}).place || s.place || '';
const icon = {
  cal: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  job: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
  rep: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  img: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  icl: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M12 13v5M9.5 15.5h5"/></svg>'
};
// Icon set (same stroke style). The first 8 can be picked for a job, so jobs differ by more than colour.
const ICO = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  brief: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cross: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  coffee: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  warn: '<path d="M12 4L2.5 20h19z"/><path d="M12 10v4M12 17v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8v.5M12 11v5"/>'
};
const JOB_ICONS = ['sun', 'moon', 'brief', 'clock', 'cross', 'home', 'star', 'heart'];
function ic(k, s) { return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ICO.brief}</svg>`; }
const jobIcon = j => (JOB_ICONS.includes(j.icon) ? j.icon : { session: 'sun', day: 'brief', hour: 'clock' }[j.type] || 'brief');
const iconOf = s => { const j = jobById(s.jobId); return j ? jobIcon(j) : 'brief'; };
const hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#495057');
const rgb = c => [1, 3, 5].map(i => parseInt(hex(c).slice(i, i + 2), 16));
const tint = (c, a) => 'rgba(' + rgb(c).join(',') + ',' + a + ')';
const shade = (c, k) => '#' + rgb(c).map(v => Math.round(v * (1 - k)).toString(16).padStart(2, '0')).join('');
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- login ---------- */
function renderLogin(err) {
  const prevEm = (document.getElementById('em') || {}).value || '';
  const prevPw = (document.getElementById('pw') || {}).value || '';
  $app.innerHTML = `<form class="login" id="loginForm">
    <h1>Lịch làm việc</h1><div class="sub">Đăng nhập để lưu lịch và xem trên nhiều máy.</div>
    <div class="f"><label for="em">Email</label><input class="in" id="em" type="email" autocomplete="username" autocapitalize="off" value="${esc(prevEm)}"></div>
    <div class="f"><label for="pw">Mật khẩu (ít nhất 6 ký tự)</label><input class="in" id="pw" type="password" autocomplete="current-password" value="${esc(prevPw)}"></div>
    <div class="err" id="lerr">${err ? esc(err) : ''}</div>
    <div class="acts"><button class="btn" type="submit" id="signin">Đăng nhập</button>
    <button class="btn ol" type="button" id="signup">Tạo tài khoản mới</button></div>
    <button class="link" type="button" id="forgot">Quên mật khẩu?</button>
  </form>`;
  const em = () => document.getElementById('em').value.trim(), pw = () => document.getElementById('pw').value;
  const msg = e => ({ 'auth/invalid-credential': 'Sai email hoặc mật khẩu.', 'auth/wrong-password': 'Sai mật khẩu.', 'auth/user-not-found': 'Chưa có tài khoản với email này, hãy bấm Tạo tài khoản mới.',
    'auth/email-already-in-use': 'Email này đã có tài khoản, hãy bấm Đăng nhập.', 'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.', 'auth/invalid-email': 'Email không hợp lệ, kiểm tra lại (ví dụ ten@gmail.com).',
    'auth/missing-password': 'Nhập mật khẩu.', 'auth/network-request-failed': 'Không có mạng, thử lại.', 'auth/too-many-requests': 'Thử quá nhiều lần, đợi vài phút rồi thử lại.',
    'auth/operation-not-allowed': 'Firebase chưa bật đăng nhập Email/Password (Authentication › Sign-in method).', 'auth/configuration-not-found': 'Firebase chưa bật Authentication (Authentication › Get started).' }[e.code] || ('Lỗi: ' + (e.code || e.message)));
  const setErr = s => { document.getElementById('lerr').textContent = s; };
  const busy = (b, label) => { ['signin', 'signup'].forEach(id => { document.getElementById(id).disabled = b; }); if (b) setErr(label); };
  document.getElementById('loginForm').onsubmit = e => { e.preventDefault(); if (!em() || !pw()) return setErr('Nhập email và mật khẩu.'); busy(true, 'Đang đăng nhập…'); signInWithEmailAndPassword(auth, em(), pw()).catch(x => { busy(false); setErr(msg(x)); }); };
  document.getElementById('signup').onclick = () => { if (!em() || pw().length < 6) return setErr('Nhập email và mật khẩu ít nhất 6 ký tự.'); busy(true, 'Đang tạo tài khoản…'); createUserWithEmailAndPassword(auth, em(), pw()).then(seedJobs).catch(x => { busy(false); setErr(msg(x)); }); };
  document.getElementById('forgot').onclick = () => { if (!em()) return setErr('Nhập email trước.'); sendPasswordResetEmail(auth, em()).then(() => setErr('Đã gửi email đặt lại mật khẩu.')).catch(x => setErr(msg(x))); };
}

async function seedJobs(cred) {
  const c = collection(db, 'users', cred.user.uid, 'jobs');
  const J = [
    { name: 'VNVC nửa ngày', place: 'VNVC', color: '#2F6FED', type: 'session', hours: 4, rate: 500000, start: '07:30', order: 1 },
    { name: 'VNVC cả ngày', place: 'VNVC', color: '#6741D9', type: 'day', hours: 8, rate: 900000, start: '07:30', order: 2 }
  ];
  for (const j of J) await addDoc(c, j);
}

/* ---------- main render ---------- */
function render() {
  if (!S.user) return;
  if (!S.ready) { $app.innerHTML = '<div class="page" aria-label="Đang tải dữ liệu…"><div class="skl" style="height:34px;width:55%"></div><div class="skl" style="height:110px"></div><div class="skl" style="height:108px"></div><div class="skl" style="height:64px"></div><div class="skl" style="height:64px;width:80%"></div></div>'; render.last = ''; return; }
  S.enter = render.last !== S.tab; render.last = S.tab; S.grow = S.enter && !REDUCED;
  const body = S.tab === 'jobs' ? viewJobs() : S.tab === 'rep' ? viewReport() : viewCal();
  $app.innerHTML = body + `<nav class="tabs">
    <button class="tab ${S.tab === 'cal' ? 'on' : ''}" data-tab="cal">${icon.cal}Lịch</button>
    <button class="tab ${S.tab === 'jobs' ? 'on' : ''}" data-tab="jobs">${icon.job}Công việc</button>
    <button class="tab ${S.tab === 'rep' ? 'on' : ''}" data-tab="rep">${icon.rep}Báo cáo</button></nav>`;
  if (S.enter) { const p = $app.querySelector('.page'); if (p) p.classList.add('enter'); if (S.grow && S.tab === 'rep') growReport(); }
  if (S.slide) { const g = $app.querySelector('.grid'); if (g) g.classList.add(S.slide); S.slide = ''; }
  if (S.party) { S.party = false; party(); }
  S.pop = '';
  if (S.sheet) renderSheet();
}
// Report entrance: total counts up, ring and bars grow.
function growReport() {
  const t = $app.querySelector('#totv');
  if (t) { const v = Number(t.dataset.v) || 0, t0 = performance.now(); const f = n => { const p = Math.min(1, (n - t0) / 600), e = 1 - Math.pow(1 - p, 3); t.textContent = money(p < 1 ? Math.round(v * e / 1000) * 1000 : v); if (p < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $app.querySelectorAll('[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; });
    $app.querySelectorAll('[data-dash]').forEach(c => { c.setAttribute('stroke-dasharray', c.dataset.dash + ' 214'); });
  }));
}
// Confetti when everything in the period is ticked as paid.
function party() {
  if (REDUCED) return;
  const box = $app.querySelector('[data-party]'); if (!box) return;
  const cols = ['#FFD43B', '#FFFFFF', '#7BD88F', '#74C0FC', '#F783AC'];
  for (let i = 0; i < 28; i++) {
    const p = document.createElement('i'); p.className = 'cf';
    p.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % 5]};animation-duration:${0.9 + Math.random() * 0.7}s;animation-delay:${Math.random() * 0.25}s`;
    box.appendChild(p); setTimeout(() => p.remove(), 2200);
  }
}
// Next (or current) shift for the card at the top of the calendar.
function nextShift() {
  const now = Date.now();
  return S.shifts.map(s => { const st = parseYmd(s.date).getTime() + toMin(s.start) * 6e4; return { s, st, en: st + durH(s.start, s.end) * 36e5 }; })
    .filter(x => x.en > now).sort((a, b) => a.st - b.st)[0];
}
function untilText(x) {
  const now = Date.now(), on = x.st <= now, m = Math.max(1, Math.round(((on ? x.en : x.st) - now) / 6e4));
  const t = m < 60 ? m + ' phút' : m < 1440 ? Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) + ' phút' : '') : Math.floor(m / 1440) + ' ngày';
  return (on ? 'Đang làm · còn ' : 'Còn ') + t;
}
function heroCard() {
  const x = nextShift();
  if (!x) return `<div class="hero"><span class="hl">Chưa có ca sắp tới</span><span class="hs">Bấm nút + để thêm ca mới.</span></div>`;
  const s = x.s, d = parseYmd(s.date), when = s.date === ymd(today()) ? 'Hôm nay' : WD[d.getDay()] + ' ' + dm(d);
  return `<button class="hero" data-edit="${s.id}"><span class="row"><span class="hl">Ca tiếp theo · ${when}</span><span class="cdn" id="cdn" data-id="${s.id}">${ic('clock', 14)}<span>${untilText(x)}</span></span></span>
    <span class="hn">${esc(s.jobName)}</span><span class="hs">${hm(s.start)} – ${hm(s.end)}${placeOf(s) ? ' · ' + esc(placeOf(s)) : ''} · ${money(s.pay)}</span></button>`;
}
setInterval(() => {
  const c = document.getElementById('cdn'), x = S.ready && S.tab === 'cal' ? nextShift() : null;
  if (!c || !x) return;
  if (x.s.id !== c.dataset.id) { if (!S.sheet) render(); } else c.lastElementChild.textContent = untilText(x);
}, 30000);

/* ---------- calendar ---------- */
function viewCal() {
  const t = today(), tY = ymd(t);
  const strip = [...Array(7)].map((_, i) => {
    const d = addDays(t, i), k = ymd(d), sh = shiftsOn(k);
    const lb = sh.length ? sh.slice(0, 2).map(s => esc(s.jobName.split(' ')[0])).join('<br>') + (sh.length > 2 ? '<br>+' + (sh.length - 2) : '') : 'Nghỉ';
    const c0 = sh.length ? colorOf(sh[0]) : '';
    return `<button class="sd ${i === 0 ? 'today' : ''}" data-day="${k}"${c0 ? ` style="background:${tint(c0, .14)}"` : ''}><span class="cb" style="background:${c0 ? hex(c0) : 'transparent'}"></span><span class="w">${i === 0 ? 'Nay' : WD[d.getDay()]}</span><span class="d">${d.getDate()}</span>
      <span class="ics">${sh.slice(0, 3).map(s => `<span style="color:${shade(colorOf(s), .25)};display:flex">${ic(iconOf(s), 13)}</span>`).join('')}</span><span class="t"${c0 ? ` style="color:${shade(c0, .45)}"` : ' style="color:var(--mut)"'}>${lb}</span></button>`;
  }).join('');
  const m = S.month, first = mondayOf(m);
  const last = new Date(m.getFullYear(), m.getMonth() + 1, 0);
  const weeks = Math.ceil(((last - first) / 864e5 + 1) / 7);
  let cells = '', total = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(first, i), k = ymd(d), sh = shiftsOn(k);
    const cls = ['cell', d.getMonth() !== m.getMonth() ? 'out' : '', d.getDay() === 0 ? 'sun' : '', k === tY ? 'today' : '', k === S.sel ? 'sel' : ''].join(' ');
    cells += `<button class="${cls}" data-day="${k}" aria-label="${dmy(d)}${sh.length ? ', ' + sh.length + ' ca' : ''}"><span class="n">${d.getDate()}</span><span class="ics">${sh.slice(0, 3).map(s => `<span style="color:${hex(colorOf(s))};display:flex">${ic(iconOf(s), 12)}</span>`).join('')}</span></button>`;
  }
  S.shifts.forEach(s => { const d = parseYmd(s.date); if (d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear()) total += s.pay || 0; });
  const selD = parseYmd(S.sel), sel = shiftsOn(S.sel);
  return `<div class="page">
    <div class="hdr"><div><div class="sub">Hôm nay, ${WDL[t.getDay()]} ${dm(t)}</div><h1>Tháng ${m.getMonth() + 1}, ${m.getFullYear()}</h1></div>
      <div><button class="rbtn" data-act="mprev" aria-label="Tháng trước">‹</button> <button class="rbtn" data-act="mnext" aria-label="Tháng sau">›</button></div></div>
    ${heroCard()}
    <div class="lbl">7 ngày tới</div><div class="strip">${strip}</div>
    <div class="wk"><span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span style="color:var(--red)">CN</span></div>
    <div class="grid">${cells}</div>
    <div class="day"><div class="row" style="justify-content:space-between;align-items:baseline"><span class="b">${S.sel === tY ? 'Hôm nay' : WDL[selD.getDay()] + ' ' + dm(selD)} · ${sel.length} ca</span>
      <span class="sub">Tháng này <b class="nw" style="color:var(--ink)">${money(total)}</b></span></div>
      ${sel.length ? sel.map(shiftRow).join('') : `<div class="rest"><span class="restic">${ic('coffee', 26)}</span><div class="b">Ngày nghỉ, thư giãn nhé</div><div class="sub">Bấm vào ngày hoặc nút + để thêm ca làm</div></div>`}</div>
  </div><button class="fab" data-day="${S.sel}" aria-label="Thêm lịch">+</button>`;
}
function shiftRow(s) {
  const c = colorOf(s), more = [placeOf(s), s.note].filter(Boolean).map(esc).join(' · ');
  return `<button class="shift" data-edit="${s.id}" style="background:${tint(c, .14)};color:${shade(c, .45)}"><span class="sic" style="color:${hex(c)}">${ic(iconOf(s), 20)}</span>
    <span class="grow"><span class="nm">${esc(s.jobName)}</span><span class="tm">${hm(s.start)}–${hm(s.end)}</span>${more ? `<span class="mt">${more}</span>` : ''}</span>
    <span class="b nw">${money(s.pay)}</span></button>`;
}

/* ---------- shift sheet ---------- */
function openShift(date, id) {
  S.sel = date;
  const ex = id ? S.shifts.find(s => s.id === id) : null;
  if (ex) S.sheet = { kind: 'shift', date: ex.date, id, f: { jobId: ex.jobId, start: ex.start, end: ex.end, pay: ex.pay, note: ex.note || '', reminders: ex.reminders || [], payTouched: true } };
  else {
    if (!S.jobs.length) { toast('Hãy tạo công việc trước ở tab Công việc.'); S.tab = 'jobs'; render(); return; }
    const j = S.jobs[0];
    S.sheet = { kind: 'shift', date, id: null, f: jobDefaults(j, { reminders: JSON.parse(localStorage.getItem('rem') || '["m5","h1"]'), note: '' }) };
  }
  render();
}
function jobDefaults(j, base) {
  const start = j.start || '07:30', end = fromMin(toMin(start) + Math.round((j.hours || 4) * 60));
  return { ...base, jobId: j.id, start, end, pay: autoPay(j, start, end), payTouched: false };
}
function shiftSheet() {
  const sh = S.sheet, f = sh.f, d = parseYmd(sh.date), j = jobById(f.jobId);
  const others = shiftsOn(sh.date).filter(s => s.id !== sh.id);
  const clash = others.find(o => overlaps(o, f));
  const full = !sh.id && others.length >= MAX_PER_DAY;
  const hint = j ? (j.type === 'hour' ? hrs(durH(f.start, f.end)) + ' giờ × ' + money(j.rate) : TYPES[j.type] + ' · ' + hrs(j.hours) + ' tiếng') : '';
  const opts = S.jobs.map(x => `<option value="${x.id}" ${x.id === f.jobId ? 'selected' : ''}>${esc(x.name)}${x.place ? ' · ' + esc(x.place) : ''}</option>`).join('')
    + (f.jobId && !j ? `<option value="${esc(f.jobId)}" selected>(công việc đã xoá)</option>` : '');
  return `<div class="sh"><button class="x" data-act="close">Đóng</button><span></span><span style="width:40px"></span></div>
    <h2 style="margin:0;font-size:24px;font-weight:800">${WDL[d.getDay()]}, ${dmy(d)}</h2>
    <div class="sub">${others.length + (sh.id ? 1 : 0)} ca trong ngày · tối đa ${MAX_PER_DAY}</div>
    ${others.length ? '<div>' + others.map(shiftRow).join('') + '</div>' : ''}
    ${full ? `<div class="warn">Ngày này đã đủ ${MAX_PER_DAY} ca, không thêm được nữa.</div>` : `
    <div class="lbl" style="margin-left:0;font-size:15px;color:var(--ink)">${sh.id ? 'Sửa ca' : 'Thêm ca mới'}</div>
    <div class="f"><label for="fjob">Làm gì</label><select class="in" id="fjob" data-f="jobId">${opts}</select></div>
    <div class="two"><div class="f"><label for="fs">Từ</label><input class="in ${clash ? 'bad' : ''}" type="time" id="fs" data-f="start" value="${f.start}"></div>
      <div class="f"><label for="fe">Đến</label><input class="in ${clash ? 'bad' : ''}" type="time" id="fe" data-f="end" value="${f.end}"></div></div>
    ${clash ? `<div class="warn">${ic('warn', 18)}<span>Trùng giờ với ${esc(clash.jobName)} (${hm(clash.start)}–${hm(clash.end)}). Vẫn lưu được nếu chắc chắn.</span></div>` : ''}
    <div class="f"><label for="fp">Thù lao (tự điền, sửa được)</label><div class="payw"><input class="in" id="fp" data-f="pay" inputmode="numeric" value="${moneyPlain(f.pay)}"><span class="hint nw">${esc(hint)}</span></div></div>
    <div class="f"><label for="fn">Ghi chú</label><input class="in" id="fn" data-f="note" value="${esc(f.note)}" placeholder="Ví dụ: mang áo blouse"></div>
    <div class="f"><span class="flabel">Nhắc lịch (Lịch iPhone sẽ báo)</span><div class="chips">${REMS.map(([k, l]) => `<button type="button" class="chip ${f.reminders.includes(k) ? 'on' : ''}" data-rem="${k}">${f.reminders.includes(k) ? ic('check', 16) : ''}${l}</button>`).join('')}</div></div>
    <div class="acts" style="grid-template-columns:minmax(0,1fr) minmax(0,1.3fr)"><button class="btn ol" data-act="save">Chỉ lưu</button><button class="btn" data-act="saveics">${icon.icl}Lưu + Lịch iPhone</button></div>
    ${sh.id ? '<div class="acts"><button class="btn gh" data-act="delshift">Xoá ca này</button></div>' : ''}`}`;
}
async function saveShift(withIcs) {
  const sh = S.sheet, f = sh.f, j = jobById(f.jobId);
  if (!f.jobId) return toast('Chọn công việc.');
  if (!sh.id && shiftsOn(sh.date).length >= MAX_PER_DAY) return toast('Đã đủ ' + MAX_PER_DAY + ' ca trong ngày.');
  const data = { date: sh.date, jobId: f.jobId, jobName: j ? j.name : (S.shifts.find(s => s.id === sh.id) || {}).jobName || '', color: j ? j.color : '', place: j ? (j.place || '') : '',
    start: f.start, end: f.end, pay: Number(f.pay) || 0, note: f.note.trim(), reminders: f.reminders, updatedAt: serverTimestamp() };
  localStorage.setItem('rem', JSON.stringify(f.reminders));
  let id = sh.id;
  // write without awaiting the server so it works offline; Firestore syncs later
  if (id) updateDoc(doc(db, 'users', S.user.uid, 'shifts', id), data).catch(e => toast('Lỗi lưu: ' + e.code));
  else { const ref = doc(col('shifts')); id = ref.id; setDoc(ref, { ...data, paid: false, createdAt: serverTimestamp() }).catch(e => toast('Lỗi lưu: ' + e.code)); }
  S.sheet = null;
  if (withIcs) { closeSheet(); render(); addToCalendar({ ...data, id }); }
  else doneThen('save', () => { closeSheet(); render(); toast('Đã lưu ca.'); });
}
// Save button turns into "✓ Đã lưu" for a moment, then the sheet closes (data is already written).
function doneThen(act, fn) {
  const b = $sheet.querySelector(`[data-act="${act}"]`);
  if (!b) return fn();
  $sheet.querySelectorAll('button').forEach(x => { x.disabled = true; });
  b.classList.add('done'); b.innerHTML = ic('check', 20) + 'Đã lưu';
  setTimeout(fn, 450);
}
function addToCalendar(sh) {
  const ics = buildIcs(sh, sh.place);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const file = new File([blob], 'lich-' + sh.date + '.ics', { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  // iOS Safari opens a .ics link with the "Add to Calendar" screen.
  const a = document.createElement('a'); a.href = url; a.rel = 'noopener';
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- jobs ---------- */
function viewJobs() {
  const mk = ymd(today()).slice(0, 7);
  const list = S.jobs.map(j => {
    const unit = j.type === 'hour' ? '/ giờ' : j.type === 'day' ? '/ ngày' : '/ buổi';
    const mine = S.shifts.filter(s => s.jobId === j.id && s.date.startsWith(mk));
    const cnt = j.type === 'hour' ? hrs(mine.reduce((a, s) => a + durH(s.start, s.end), 0)) + ' giờ' : mine.length + (j.type === 'day' ? ' ngày' : ' buổi');
    return `<button class="job" data-job="${j.id}" style="background:${tint(j.color, .14)};color:${shade(j.color, .45)}"><span class="jic" style="color:${hex(j.color)}">${ic(jobIcon(j), 24)}</span><span class="grow">
      <span class="row" style="justify-content:space-between;align-items:baseline"><span style="font-size:16px;font-weight:700">${esc(j.name)}</span><span class="nw" style="font-size:16px;font-weight:800">${money(j.rate)}</span></span>
      <span class="row" style="justify-content:space-between;font-size:13px;font-weight:500"><span>${esc(j.place || '')}</span><span class="nw">${unit}</span></span>
      <span class="mchip">${ic('chart', 14)}Tháng này: ${cnt}</span></span></button>`;
  }).join('');
  return `<div class="page"><div class="hdr"><div><h1>Công việc</h1><div class="sub">Mẫu có sẵn để chọn nhanh khi nhập lịch</div></div></div>
    ${list || '<div class="empty">Chưa có công việc nào.</div>'}
    <button class="add" data-job="new">+ Thêm công việc</button>
    <div class="foot">Sửa giá một công việc không làm đổi các ca đã lưu trước đó.<br>Tài khoản: ${esc(S.user.email)} · <button class="link" data-act="logout">Đăng xuất</button></div></div>`;
}
function openJob(id) {
  const j = id === 'new' ? { name: '', place: '', color: COLORS[S.jobs.length % COLORS.length], type: 'session', hours: 4, rate: 0, start: '07:30' } : { ...jobById(id) };
  S.sheet = { kind: 'job', id: id === 'new' ? null : id, f: j }; renderSheet();
}
function jobSheet() {
  const f = S.sheet.f;
  const hL = f.type === 'hour' ? 'Số giờ mặc định' : f.type === 'day' ? 'Số giờ một ngày' : 'Số giờ một buổi';
  const mL = f.type === 'hour' ? 'Giá mỗi giờ' : f.type === 'day' ? 'Giá một ngày' : 'Giá một buổi';
  const end = fromMin(toMin(f.start || '07:30') + Math.round((f.hours || 0) * 60));
  const ex = f.type === 'hour' ? `Làm ${hm(f.start)}–${hm(end)} = ${hrs(f.hours)} giờ × ${money(f.rate)} = ${money(f.hours * f.rate)}. Đổi giờ thì tiền tự tính lại.` : `Giờ ${hm(f.start)}–${hm(end)} và ${money(f.rate)} mỗi ${f.type === 'day' ? 'ngày' : 'buổi'}, vẫn sửa được từng ca.`;
  return `<div class="sh"><button class="x" data-act="close">Đóng</button><span></span><span style="width:40px"></span></div>
    <h2 style="margin:0;font-size:24px;font-weight:800">${S.sheet.id ? 'Sửa công việc' : 'Thêm công việc'}</h2>
    <div class="f"><label for="jn">Tên công việc</label><input class="in" id="jn" data-j="name" value="${esc(f.name)}" placeholder="Ví dụ: VNVC nửa ngày"></div>
    <div class="f"><label for="jp">Nơi làm</label><input class="in" id="jp" data-j="place" value="${esc(f.place)}" placeholder="Ví dụ: VNVC Gò Vấp"></div>
    <div class="f"><span class="flabel">Màu trên lịch</span><div class="swatches">${COLORS.map(c => `<button type="button" class="sw ${c === f.color ? 'on' : ''}" data-color="${c}" style="background:${c};color:${c}" aria-label="Màu ${c}"></button>`).join('')}</div></div>
    <div class="f"><span class="flabel">Biểu tượng (để phân biệt khi màu giống nhau)</span><div class="swatches">${JOB_ICONS.map((k, i) => `<button type="button" class="ico ${k === jobIcon(f) ? 'on' : ''}" data-icon="${k}" style="color:${hex(f.color)}" aria-label="Biểu tượng ${['mặt trời', 'mặt trăng', 'cặp', 'đồng hồ', 'chữ thập', 'nhà', 'ngôi sao', 'trái tim'][i]}">${ic(k, 22)}</button>`).join('')}</div></div>
    <div class="f"><span class="flabel">Cách tính tiền</span><div class="segc" style="grid-template-columns:repeat(3,minmax(0,1fr))">${Object.entries(TYPES).map(([k, l]) => `<button type="button" class="${f.type === k ? 'on' : ''}" data-type="${k}">${l}</button>`).join('')}</div></div>
    <div class="two"><div class="f"><label for="jh">${hL}</label><input class="in" id="jh" data-j="hours" inputmode="decimal" value="${hrs(f.hours)}"></div>
      <div class="f"><label for="jr">${mL}</label><input class="in" id="jr" data-j="rate" inputmode="numeric" value="${moneyPlain(f.rate)}" style="font-weight:700"></div></div>
    <div class="f"><label for="js">Giờ bắt đầu thường dùng</label><input class="in" id="js" type="time" data-j="start" value="${f.start || '07:30'}"></div>
    <div class="card" style="font-size:14px"><b>Khi nhập lịch sẽ tự điền</b><div style="color:#435047" id="jex">${esc(ex)}</div></div>
    <div class="acts" style="grid-template-columns:${S.sheet.id ? 'minmax(0,1fr) minmax(0,2fr)' : '1fr'}">${S.sheet.id ? '<button class="btn gh" data-act="deljob">Xoá</button>' : ''}<button class="btn" data-act="savejob">Lưu công việc</button></div>`;
}
function saveJob() {
  const f = S.sheet.f;
  if (!f.name.trim()) return toast('Nhập tên công việc.');
  if (!f.rate) return toast('Nhập mức thù lao.');
  const data = { name: f.name.trim(), place: (f.place || '').trim(), color: f.color, icon: f.icon || '', type: f.type, hours: Number(f.hours) || 0, rate: Number(f.rate) || 0, start: f.start || '07:30', order: f.order ?? Date.now() };
  const p = S.sheet.id ? updateDoc(doc(db, 'users', S.user.uid, 'jobs', S.sheet.id), data) : addDoc(col('jobs'), data);
  p.catch(e => toast('Lỗi lưu: ' + e.code));
  S.sheet = null; doneThen('savejob', () => { closeSheet(); toast('Đã lưu công việc.'); });
}

/* ---------- report ---------- */
function repData() {
  const r = S.rep, [from, to] = periodRange(r.kind, r.anchor, r.custom);
  const a = ymd(from), b = ymd(to);
  const list = S.shifts.filter(s => s.date >= a && s.date <= b).sort((x, y) => x.date.localeCompare(y.date) || toMin(x.start) - toMin(y.start));
  return { from, to, list, label: periodLabel(r.kind, from, to) };
}
function groupByJob(list) {
  const g = new Map();
  list.forEach(s => {
    const k = s.jobId || s.jobName;
    if (!g.has(k)) g.set(k, { key: k, name: (jobById(s.jobId) || {}).name || s.jobName, color: colorOf(s), job: jobById(s.jobId), items: [], total: 0, hours: 0 });
    const x = g.get(k); x.items.push(s); x.total += s.pay || 0; x.hours += durH(s.start, s.end);
  });
  return [...g.values()].sort((a, b) => b.total - a.total);
}
function jobMeta(g) {
  const j = g.job, n = g.items.length;
  if (j && j.type === 'session') return n + ' buổi · ' + hrs(g.hours) + ' giờ';
  if (j && j.type === 'day') return n + ' ngày · ' + hrs(g.hours) + ' giờ';
  return hrs(g.hours) + ' giờ · ' + n + ' ca';
}
function viewReport() {
  const r = S.rep, d = repData();
  const total = d.list.reduce((s, x) => s + (x.pay || 0), 0), paid = d.list.filter(x => x.paid).reduce((s, x) => s + (x.pay || 0), 0);
  const hours = d.list.reduce((s, x) => s + durH(x.start, x.end), 0);
  const head = `<div class="page"><div class="hdr"><h1>Báo cáo</h1><button class="pill" data-act="export">${icon.img}Xuất ảnh</button></div>
    <div class="segc" style="grid-template-columns:repeat(2,minmax(0,1fr))"><button class="${r.mode === 'sum' ? 'on' : ''}" data-rmode="sum">Tổng hợp</button><button class="${r.mode === 'job' ? 'on' : ''}" data-rmode="job">Theo công việc</button></div>
    <div class="chips" style="margin-top:10px">${[['month', 'Theo tháng'], ['week', 'Theo tuần'], ['custom', 'Tự chọn ngày']].map(([k, l]) => `<button class="chip dk ${r.kind === k ? 'on' : ''}" data-kind="${k}">${l}</button>`).join('')}</div>
    ${r.kind === 'custom' ? `<div class="two"><div class="f"><label for="rf">Từ ngày</label><input class="in" type="date" id="rf" data-rc="from" value="${r.custom.from}"></div><div class="f"><label for="rt">Đến ngày</label><input class="in" type="date" id="rt" data-rc="to" value="${r.custom.to}"></div></div>`
      : `<div class="range"><span class="nw">${d.label}</span><span><button class="rbtn" style="border-radius:12px" data-act="pprev" aria-label="Kỳ trước">‹</button> <button class="rbtn" style="border-radius:12px" data-act="pnext" aria-label="Kỳ sau">›</button></span></div>`}`;
  if (r.mode === 'job') return head + viewReportJob(d) + '</div>';
  const groups = groupByJob(d.list), max = Math.max(1, ...groups.map(g => g.total));
  const pc = total ? paid / total : 0, dash = (213.6 * pc).toFixed(1);
  return head + `<div class="tot" data-party="1"><div class="grow"><div class="tl">Tổng thu nhập</div><div class="big" id="totv" data-v="${total}">${money(S.grow ? 0 : total)}</div>
    <div class="tl">${d.list.length} ca · ${hrs(hours)} giờ làm</div>
    <div class="tp">Đã nhận <b class="nw">${money(paid)}</b></div><div class="tl">Chưa nhận <span class="nw">${money(total - paid)}</span></div></div>
    <svg class="ring" width="88" height="88" viewBox="0 0 86 86" role="img" aria-label="Đã nhận ${Math.round(pc * 100)}%"><circle cx="43" cy="43" r="34" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="10"/>
      <circle class="rv" cx="43" cy="43" r="34" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" transform="rotate(-90 43 43)" stroke-dasharray="${S.grow ? 0 : dash} 214" data-dash="${dash}"${paid ? '' : ' stroke-opacity="0"'}/>
      <text x="43" y="49" text-anchor="middle" fill="#fff" font-size="17" font-weight="800">${Math.round(pc * 100)}%</text></svg></div>
    <div style="margin-top:8px">${groups.map(g => {
      const allPaid = g.items.every(x => x.paid);
      return `<div class="rr"><button class="grow" data-rjob="${esc(g.key)}" style="border:0;background:none;text-align:left;padding:0"><div class="row" style="justify-content:space-between;align-items:baseline"><span style="font-size:15px;font-weight:600">${esc(g.name)}</span><span class="b nw">${money(g.total)}</span></div>
        <div class="rb"><span style="width:${S.grow ? 0 : Math.round(g.total / max * 100)}%;background:${hex(g.color)}" data-w="${Math.round(g.total / max * 100)}"></span></div><div class="hint">${jobMeta(g)} · ${allPaid ? 'đã nhận' : 'chưa nhận'}</div></button>
        <button class="tick ${allPaid ? 'on' : ''}${allPaid && S.pop === g.key ? ' pop' : ''}" data-paid="${esc(g.key)}" aria-label="Đã đối chiếu và nhận tiền">${allPaid ? ic('check', 24) : ''}</button></div>`;
    }).join('') || '<div class="empty">Không có ca nào trong kỳ này.</div>'}</div>
    <div class="foot">Ô tick: đã đối chiếu và nhận tiền của công việc đó trong kỳ đang xem.</div></div>`;
}
function jobFilters() {
  const opts = S.jobs.map(j => ({ v: 'j:' + j.id, l: j.name }));
  const places = {}; S.jobs.forEach(j => { if (j.place) (places[j.place] = places[j.place] || []).push(j.id); });
  Object.entries(places).forEach(([p, ids]) => { if (ids.length > 1) opts.unshift({ v: 'p:' + p, l: p + ' (tất cả)' }); });
  return opts;
}
function filterJob(list, v) {
  if (!v) return [];
  if (v.startsWith('p:')) { const p = v.slice(2); return list.filter(s => placeOf(s) === p); }
  const id = v.slice(2); return list.filter(s => s.jobId === id);
}
function viewReportJob(d) {
  const opts = jobFilters();
  if (!S.rep.job || !opts.find(o => o.v === S.rep.job)) S.rep.job = opts[0] ? opts[0].v : '';
  const items = filterJob(d.list, S.rep.job);
  const total = items.reduce((s, x) => s + (x.pay || 0), 0), hours = items.reduce((s, x) => s + durH(x.start, x.end), 0);
  const allPaid = items.length && items.every(x => x.paid);
  return `<div class="f"><label for="rj">Công việc</label><select class="in" id="rj" data-rj="1">${opts.map(o => `<option value="${esc(o.v)}" ${o.v === S.rep.job ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></div>
    <div class="card row" data-party="1" style="background:var(--gt);justify-content:space-between;position:relative;overflow:hidden"><div><div class="sub" style="color:var(--g2);font-weight:700">Thu nhập dự kiến</div><div style="font-size:26px;font-weight:800;color:var(--g2)">${money(total)}</div>
      <div class="hint">${items.length} ca · ${hrs(hours)} giờ · ${allPaid ? 'Đã nhận' : 'Chưa đối chiếu'}</div></div>
      ${items.length ? `<button class="chip ${allPaid ? 'on' : ''}${allPaid && S.pop === 'f' ? ' pop' : ''}" data-paidf="1" style="height:44px">${allPaid ? ic('check', 18) + 'Đã nhận' : 'Tick đã nhận'}</button>` : ''}</div>
    <table class="tbl"><thead><tr><th>Ngày</th><th>Giờ làm</th><th>Tiền</th></tr></thead><tbody>${items.map(s => { const x = parseYmd(s.date); return `<tr><td class="b">${WD[x.getDay()]} ${dm(x)}</td><td><span class="dot" style="display:inline-block;background:${esc(colorOf(s))};margin-right:6px"></span>${hm(s.start)}–${hm(s.end)} · ${hrs(durH(s.start, s.end))}h</td><td>${money(s.pay)}</td></tr>`; }).join('') || '<tr><td colspan="3" class="empty">Không có ca nào.</td></tr>'}</tbody></table>`;
}
function setPaid(items) {
  const v = !items.every(x => x.paid);
  const b = writeBatch(db);
  items.forEach(s => b.update(doc(db, 'users', S.user.uid, 'shifts', s.id), { paid: v }));
  b.commit().catch(e => toast('Lỗi: ' + e.code));
}

/* ---------- export image ---------- */
function drawReport() {
  const d = repData(), r = S.rep, W = 1080, P = 64;
  let rows, title, big, sub, foot = [];
  if (r.mode === 'job') {
    const opt = jobFilters().find(o => o.v === r.job);
    const items = filterJob(d.list, r.job);
    const total = items.reduce((s, x) => s + (x.pay || 0), 0), hours = items.reduce((s, x) => s + durH(x.start, x.end), 0);
    title = (opt ? opt.l : '') + ' · ' + d.label; big = money(total); sub = items.length + ' ca · ' + hrs(hours) + ' giờ · thu nhập dự kiến';
    rows = items.map(s => { const x = parseYmd(s.date); return { a: WD[x.getDay()] + ' ' + dm(x), b: hm(s.start) + '–' + hm(s.end) + ' · ' + hrs(durH(s.start, s.end)) + 'h', c: money(s.pay), color: colorOf(s), st: s.paid ? 'Đã nhận' : '' }; });
  } else {
    const total = d.list.reduce((s, x) => s + (x.pay || 0), 0), paid = d.list.filter(x => x.paid).reduce((s, x) => s + (x.pay || 0), 0);
    title = 'Báo cáo thu nhập · ' + d.label; big = money(total); sub = dmy(d.from) + ' – ' + dmy(d.to) + ' · ' + d.list.length + ' ca · ' + hrs(d.list.reduce((s, x) => s + durH(x.start, x.end), 0)) + ' giờ';
    rows = groupByJob(d.list).map(g => ({ a: g.name, b: jobMeta(g), c: money(g.total), color: g.color, st: g.items.every(x => x.paid) ? 'Đã nhận' : 'Chưa nhận' }));
    foot = ['Đã nhận ' + money(paid), 'Chưa nhận ' + money(total - paid)];
  }
  const rowH = r.mode === 'job' ? 76 : 104, headH = 300;
  const H = headH + 30 + rows.length * rowH + (foot.length ? 90 : 0) + 110;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), F = '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#1E7B34'; x.fillRect(0, 0, W, headH);
  x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '600 34px ' + F; x.fillText(title, P, 80, W - 2 * P);
  x.fillStyle = '#fff'; x.font = '800 104px ' + F; x.fillText(big, P, 200, W - 2 * P);
  x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '500 30px ' + F; x.fillText(sub, P, 256, W - 2 * P);
  let y = headH + 30;
  rows.forEach(rw => {
    x.fillStyle = rw.color; x.beginPath(); x.arc(P + 9, y + (r.mode === 'job' ? 36 : 40), 9, 0, 7); x.fill();
    x.fillStyle = '#18211B'; x.font = (r.mode === 'job' ? '700 34px ' : '700 36px ') + F; x.fillText(rw.a, P + 32, y + (r.mode === 'job' ? 48 : 52), 330);
    x.textAlign = 'right'; x.font = '800 36px ' + F; x.fillText(rw.c, W - P, y + (r.mode === 'job' ? 48 : 52));
    if (rw.st && r.mode !== 'job') { x.font = '600 26px ' + F; x.fillStyle = rw.st === 'Đã nhận' ? '#1E7B34' : '#B54708'; x.fillText(rw.st, W - P, y + 90); }
    x.textAlign = 'left'; x.fillStyle = '#5D685F'; x.font = '500 28px ' + F;
    if (r.mode === 'job') x.fillText(rw.b, P + 380, y + 48, 360); else x.fillText(rw.b, P + 32, y + 90, 600);
    x.fillStyle = '#E3EBE4'; x.fillRect(P, y + rowH - 2, W - 2 * P, 2);
    y += rowH;
  });
  if (foot.length) { x.font = '600 32px ' + F; x.fillStyle = '#18211B'; x.fillText(foot[0], P, y + 60); x.textAlign = 'right'; x.fillStyle = '#B54708'; x.fillText(foot[1], W - P, y + 60); x.textAlign = 'left'; y += 90; }
  x.fillStyle = '#7F8A81'; x.font = '500 26px ' + F; x.fillText('Lập ngày ' + dmy(new Date()), P, y + 60);
  return c;
}
function exportImage() {
  const c = drawReport();
  c.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    S.sheet = { kind: 'img', url, blob }; renderSheet();
  }, 'image/png');
}
async function shareImage() {
  const file = new File([S.sheet.blob], 'bao-cao.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Báo cáo thu nhập' }); } catch (e) { /* user cancelled */ }
  } else toast('Nhấn giữ vào ảnh để lưu hoặc chia sẻ.');
}

/* ---------- sheet ---------- */
function renderSheet() {
  const sh = S.sheet; if (!sh) return closeSheet();
  let html = '';
  if (sh.kind === 'shift') html = shiftSheet();
  else if (sh.kind === 'job') html = jobSheet();
  else if (sh.kind === 'img') html = `<div class="sh"><button class="x" data-act="close">Đóng</button><b>Ảnh báo cáo</b><span style="width:40px"></span></div>
    <img class="preview" src="${sh.url}" alt="Ảnh báo cáo"><div class="hint" style="margin-top:8px">Có thể nhấn giữ vào ảnh để lưu.</div>
    <div class="acts"><button class="btn" data-act="share">Lưu vào Ảnh / Chia sẻ (Zalo…)</button></div>`;
  const keep = document.activeElement && document.activeElement.id;
  const prev = $sheet.querySelector('.sheet'), top = prev ? prev.scrollTop : 0;
  $sheet.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  $sheet.hidden = false; document.body.style.overflow = 'hidden';
  $sheet.querySelector('.sheet').scrollTop = top;
  if (keep && keep !== 'fs' && keep !== 'fe') { const el = document.getElementById(keep); if (el && el.tagName === 'INPUT' && el.type !== 'time') { el.focus(); const v = el.value; try { el.setSelectionRange(v.length, v.length); } catch (e) {} } }
}
function closeSheet() {
  if (S.sheet && S.sheet.url) URL.revokeObjectURL(S.sheet.url);
  S.sheet = null; $sheet.hidden = true; $sheet.innerHTML = ''; document.body.style.overflow = '';
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-day]'); if (!t) { if (e.target === $sheet) closeSheet(); return; }
  const ds = t.dataset;
  if (ds.tab) { S.tab = ds.tab; localStorage.setItem('tab', ds.tab); closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (ds.day) { openShift(ds.day); return; }
  if (ds.edit) { const s = S.shifts.find(x => x.id === ds.edit); if (s) openShift(s.date, s.id); return; }
  if (ds.job) { openJob(ds.job); return; }
  if (ds.rem) { const f = S.sheet.f; f.reminders = f.reminders.includes(ds.rem) ? f.reminders.filter(r => r !== ds.rem) : [...f.reminders, ds.rem]; renderSheet(); return; }
  if (ds.color) { S.sheet.f.color = ds.color; renderSheet(); return; }
  if (ds.icon) { S.sheet.f.icon = ds.icon; renderSheet(); return; }
  if (ds.type) { S.sheet.f.type = ds.type; renderSheet(); return; }
  if (ds.rmode) { S.rep.mode = ds.rmode; render(); return; }
  if (ds.kind) { S.rep.kind = ds.kind; render(); return; }
  if (ds.rjob) { const v = S.jobs.find(j => j.id === ds.rjob) ? 'j:' + ds.rjob : ''; if (v) { S.rep.job = v; S.rep.mode = 'job'; render(); window.scrollTo(0, 0); } return; }
  if (ds.paid) { const d = repData(), items = d.list.filter(s => (s.jobId || s.jobName) === ds.paid); celebrate(d.list, items, ds.paid); setPaid(items); return; }
  if (ds.paidf) { const d = repData(), items = filterJob(d.list, S.rep.job); celebrate(items, items, 'f'); setPaid(items); return; }
  const act = ds.act;
  if (act === 'close') closeSheet();
  else if (act === 'mprev' || act === 'mnext') { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + (act === 'mnext' ? 1 : -1), 1); S.slide = act === 'mnext' ? 'sl' : 'sr'; render(); }
  else if (act === 'save') saveShift(false);
  else if (act === 'saveics') saveShift(true);
  else if (act === 'delshift') { if (t.dataset.sure) { deleteDoc(doc(db, 'users', S.user.uid, 'shifts', S.sheet.id)).catch(x => toast('Lỗi: ' + x.code)); closeSheet(); toast('Đã xoá ca. Nhớ xoá trong Lịch iPhone nếu đã thêm.'); } else { t.dataset.sure = '1'; t.textContent = 'Bấm lần nữa để xoá'; } }
  else if (act === 'savejob') saveJob();
  else if (act === 'deljob') { if (t.dataset.sure) { deleteDoc(doc(db, 'users', S.user.uid, 'jobs', S.sheet.id)).catch(x => toast('Lỗi: ' + x.code)); closeSheet(); toast('Đã xoá công việc. Các ca cũ vẫn giữ.'); } else { t.dataset.sure = '1'; t.textContent = 'Bấm lần nữa'; } }
  else if (act === 'pprev' || act === 'pnext') { const k = act === 'pnext' ? 1 : -1, a = S.rep.anchor; S.rep.anchor = S.rep.kind === 'week' ? addDays(a, 7 * k) : new Date(a.getFullYear(), a.getMonth() + k, 1); render(); }
  else if (act === 'export') exportImage();
  else if (act === 'share') shareImage();
  else if (act === 'logout') signOut(auth);
});
document.addEventListener('change', e => {
  const t = e.target, ds = t.dataset;
  if (ds.f && S.sheet && S.sheet.kind === 'shift') {
    const f = S.sheet.f;
    if (ds.f === 'jobId') { const j = jobById(t.value); if (j) Object.assign(f, jobDefaults(j, { reminders: f.reminders, note: f.note })); }
    else if (ds.f === 'start' || ds.f === 'end') {
      const j = jobById(f.jobId);
      if (ds.f === 'start' && j && j.type !== 'hour') { const len = toMin(f.end) - toMin(f.start); f.start = t.value; f.end = fromMin(toMin(t.value) + (len > 0 ? len : (j.hours || 4) * 60)); }
      else f[ds.f] = t.value;
      if (!f.payTouched && j) f.pay = autoPay(j, f.start, f.end);
    }
    renderSheet();
  }
  if (ds.rc) { S.rep.custom[ds.rc] = t.value; if (S.rep.custom.from > S.rep.custom.to) S.rep.custom[ds.rc === 'from' ? 'to' : 'from'] = t.value; render(); }
  if (ds.rj) { S.rep.job = t.value; render(); }
});
document.addEventListener('input', e => {
  const t = e.target, ds = t.dataset;
  if (ds.f && S.sheet && S.sheet.kind === 'shift') {
    if (ds.f === 'pay') { S.sheet.f.pay = parseMoney(t.value); S.sheet.f.payTouched = true; const p = t.selectionStart, before = t.value.length; t.value = moneyPlain(S.sheet.f.pay); try { t.setSelectionRange(p + t.value.length - before, p + t.value.length - before); } catch (x) {} }
    if (ds.f === 'note') S.sheet.f.note = t.value;
  }
  if (ds.j && S.sheet && S.sheet.kind === 'job') {
    const f = S.sheet.f;
    if (ds.j === 'rate') { f.rate = parseMoney(t.value); t.value = moneyPlain(f.rate); }
    else if (ds.j === 'hours') f.hours = Number(t.value.replace(',', '.')) || 0;
    else f[ds.j] = t.value;
    if (ds.j !== 'name' && ds.j !== 'place') { const ex = document.getElementById('jex'); const tmp = document.createElement('div'); tmp.innerHTML = jobSheet(); const n = tmp.querySelector('#jex'); if (ex && n) ex.textContent = n.textContent; }
  }
});
$sheet.addEventListener('click', e => { if (e.target === $sheet) closeSheet(); });
// Ticking "paid": the tick pops, and confetti if this makes everything in the period paid.
function celebrate(all, items, key) {
  const on = items.length > 0 && !items.every(x => x.paid);
  S.pop = on ? key : '';
  S.party = on && all.every(x => items.includes(x) || x.paid);
}
// Swipe left/right on the month grid to change month.
let swipe = null;
$app.addEventListener('touchstart', e => { swipe = e.target.closest('.grid') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$app.addEventListener('touchend', e => {
  if (!swipe) return;
  const dx = e.changedTouches[0].clientX - swipe[0], dy = e.changedTouches[0].clientY - swipe[1]; swipe = null;
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  const k = dx < 0 ? 1 : -1;
  S.month = new Date(S.month.getFullYear(), S.month.getMonth() + k, 1); S.slide = k > 0 ? 'sl' : 'sr'; render();
}, { passive: true });

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
