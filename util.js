// Pure helpers (no Firebase), easy to test.
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const toMin = t => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMin = m => { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
export const durH = (s, e) => { let d = toMin(e) - toMin(s); if (d <= 0) d += 1440; return d / 60; };
export const money = n => Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
export const moneyPlain = n => Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const parseMoney = s => Number(String(s).replace(/[^\d]/g, '')) || 0;
export const hm = t => t ? t.replace(/^0(\d):/, '$1:') : '';
export const hrs = h => (Math.round(h * 10) / 10).toString().replace('.', ',');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const WDL = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const dm = d => pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
export const dmy = d => dm(d) + '/' + d.getFullYear();
export const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));

export const TYPES = { hour: 'Tiếng lẻ', session: 'Theo buổi', day: 'Theo ngày' };

// Pay for a shift from a job preset and times.
export function autoPay(job, start, end) {
  if (!job) return 0;
  if (job.type === 'hour') return Math.round(durH(start, end) * (job.rate || 0));
  return job.rate || 0;
}

// Overlap check between [s1,e1) and [s2,e2) on the same day (minutes; end<=start means past midnight).
export function overlaps(a, b) {
  const r = x => { const s = toMin(x.start); let e = toMin(x.end); if (e <= s) e += 1440; return [s, e]; };
  const [s1, e1] = r(a), [s2, e2] = r(b);
  return s1 < e2 && s2 < e1;
}

// iCalendar text for one shift, with chosen reminders: m5 = 5:00 that day, h4 = 4h before, h1 = 1h before.
export function buildIcs(sh, place) {
  const d = sh.date.replace(/-/g, '');
  const st = sh.start.replace(':', '') + '00';
  let endDate = d;
  if (toMin(sh.end) <= toMin(sh.start)) endDate = ymd(addDays(parseYmd(sh.date), 1)).replace(/-/g, '');
  const en = sh.end.replace(':', '') + '00';
  const now = new Date();
  const utc = x => x.getUTCFullYear() + pad(x.getUTCMonth() + 1) + pad(x.getUTCDate()) + 'T' + pad(x.getUTCHours()) + pad(x.getUTCMinutes()) + '00Z';
  const t = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LichLamViec//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:' + (sh.id || now.getTime()) + '@lichlamviec', 'DTSTAMP:' + utc(now),
    'DTSTART:' + d + 'T' + st, 'DTEND:' + endDate + 'T' + en,
    'SUMMARY:' + t(sh.jobName)];
  if (place) L.push('LOCATION:' + t(place));
  L.push('DESCRIPTION:' + t('Thù lao: ' + money(sh.pay) + (sh.note ? '\n' + sh.note : '')));
  const alarm = trig => L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(sh.jobName), trig, 'END:VALARM');
  const rem = sh.reminders || [];
  if (rem.includes('m5')) { const a = parseYmd(sh.date); a.setHours(5, 0, 0, 0); alarm('TRIGGER;VALUE=DATE-TIME:' + utc(a)); }
  if (rem.includes('h4')) alarm('TRIGGER:-PT4H');
  if (rem.includes('h1')) alarm('TRIGGER:-PT1H');
  L.push('END:VEVENT', 'END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}

// Period [from,to] inclusive as Date objects.
export function periodRange(kind, anchor, custom) {
  if (kind === 'week') { const s = mondayOf(anchor); return [s, addDays(s, 6)]; }
  if (kind === 'custom') return [parseYmd(custom.from), parseYmd(custom.to)];
  return [new Date(anchor.getFullYear(), anchor.getMonth(), 1), new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)];
}
export function periodLabel(kind, from, to) {
  if (kind === 'month') return 'Tháng ' + (from.getMonth() + 1) + '/' + from.getFullYear();
  if (kind === 'week') return 'Tuần ' + dm(from) + ' – ' + dm(to);
  return dmy(from) + ' → ' + dmy(to);
}
