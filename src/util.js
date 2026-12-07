export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);

/* dinheiro sempre em centavos inteiros */
export const fmtMoney = c => (c < 0 ? '-' : '') + 'R$ ' + (Math.abs(Math.round(c)) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function parseMoney(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v ?? '').trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  const dc = s.match(/\s*\b([DC])\s*$/i) || s.match(/(?<=\d)\s*([DC])$/i);
  if (dc) { if (dc[1].toUpperCase() === 'D') neg = true; s = s.slice(0, dc.index); }
  s = s.replace(/R\$|BRL|\s| /gi, '').replace(/[−–]/g, '-');
  if (s.includes('-')) { neg = true; s = s.replace(/-/g, ''); }
  s = s.replace(/\+/g, '');
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc >= 0) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (ld >= 0 && ((s.match(/\./g).length > 1) || /\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) * (neg ? -1 : 1);
}

/* datas: strings ISO AAAA-MM-DD, sem fuso */
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1, 12); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const ym = s => s.slice(0, 7);
export const addMonths = (m, n) => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1, 12); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const monthEnd = m => { const [y, mm] = m.split('-').map(Number); return `${m}-${pad(new Date(y, mm, 0).getDate())}`; };
export const dayInMonth = (m, day) => `${m}-${pad(Math.min(Math.max(1, day), Number(monthEnd(m).slice(8))))}`;
export const fmtDate = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—';
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const fmtMonth = m => `${MONTHS[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
const MON3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const monthIndex = s => MON3.indexOf(norm(s).slice(0, 3)) + 1;
export function validDate(y, m, d) {
  const t = new Date(y, m - 1, d, 12);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}
export function parseDate(v, defYear) {
  if (v instanceof Date) return iso(v);
  const s = String(v ?? '').trim();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return validDate(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})/))) return validDate(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}|\d{2}))?(?![\d])/))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : defYear;
    return y ? validDate(y, +m[2], +m[1]) : null;
  }
  if ((m = s.match(/^(\d{1,2})[\s\/-]*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:[\s\/-]*(?:de\s+)?(\d{4}|\d{2}(?!\d|[:,.])))?/i))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : defYear;
    return y ? validDate(y, monthIndex(m[2]), +m[1]) : null;
  }
  return null;
}
