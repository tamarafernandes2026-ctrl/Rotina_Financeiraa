import { uid, norm, sum, today, ym, addDays, addMonths, daysBetween, monthEnd, dayInMonth, fmtMoney, fmtDate, toDate, iso } from './util.js';
import { defaultCategories } from './categories.js';
import { defaultFamily } from './family-default.js';
import { presetRows, applyFamilyRules } from './family.js';
import { categorize, detectMethod, merchantName, ruleKey, installmentInfo } from './classify.js';

export const emptyState = () => ({
  version: 1,
  settings: { name: '', theme: 'auto', hideValues: false, lockMinutes: 5, thresholds: [50, 80, 100], reminderDays: 3, notifications: false, defaultRate: { amount: 0, place: '', service: '', start: '', end: '', accountId: '', payDays: 7, transport: 0, food: 0 }, lastBackup: null },
  accounts: [], cards: [], transactions: [], categories: defaultCategories(), rules: [], imports: [], gigs: [], recurring: [], payments: {}, budgets: {}, goals: [], dismissed: {}, family: defaultFamily(),
});

export const catOf = (S, id) => S.categories.find(c => c.id === id);
export const subOf = (S, c, s) => catOf(S, c)?.subs.find(x => x.id === s);
export const catLabel = (S, t) => { const c = catOf(S, t.cat); if (!c) return 'Sem categoria'; const s = subOf(S, t.cat, t.sub); return s ? `${c.name} · ${s.name}` : c.name; };

/* tipo contábil: income | expense | refund | transfer | reserve | redeem | cardpayment | cardcredit */
export function kindOf(S, t, ctx) {
  if (t.kind === 'transfer' || t.kind === 'reserve' || t.kind === 'redeem' || t.kind === 'cardcredit') return t.kind;
  if (t.kind === 'cardpayment') {
    if (t.amount >= 0) return 'cardpayment';
    // só conta como despesa se as compras correspondentes não tiverem sido importadas
    const covered = ctx ? ctx.covered : coveredPayments(S);
    return covered.has(t.id) ? 'cardpayment' : 'expense';
  }
  if (t.cat === 'reservas') return t.amount < 0 ? 'reserve' : 'redeem';
  if (t.amount > 0) return (t.method === 'estorno' || (t.cat && t.cat !== 'receitas')) ? 'refund' : 'income';
  return 'expense';
}
/* pagamentos de fatura já representados pelas compras importadas: por mês, até o total detalhado (10% de folga) */
export function coveredPayments(S) {
  const left = {};
  for (const t of S.transactions) if (t.cardId && t.invoiceMonth && t.kind !== 'cardcredit') left[t.invoiceMonth] = (left[t.invoiceMonth] || 0) - t.amount;
  const linked = new Map();
  for (const [k, v] of Object.entries(S.payments)) if (k.startsWith('card:') && v.txId) linked.set(v.txId, k.split(':')[2]);
  const out = new Set();
  const pays = S.transactions.filter(t => t.kind === 'cardpayment' && t.amount < 0 && !t.cardId)
    .sort((a, b) => linked.has(b.id) - linked.has(a.id) || a.date.localeCompare(b.date));
  for (const t of pays) {
    const m = linked.get(t.id) || ym(t.date), v = -t.amount;
    if (linked.has(t.id) || (left[m] || 0) >= v * 0.9) { out.add(t.id); left[m] = (left[m] || 0) - v; }
  }
  return out;
}
/* data usada nos relatórios (parcelas entram no mês da fatura) */
export const refDate = t => (t.cardId && t.installment && t.invoiceMonth && ym(t.date) < addMonths(t.invoiceMonth, -1)) ? dayInMonth(t.invoiceMonth, +t.date.slice(8)) : t.date;
export function enrich(S) {
  const ctx = { covered: coveredPayments(S) };
  return S.transactions.map(t => ({ ...t, k: kindOf(S, t, ctx), ref: refDate(t) }));
}

export const incomeType = t => t.gigIds?.length || t.sub === 'renda-extra' ? 'extra' : t.sub === 'salario' ? 'salario' : t.sub === 'rendimentos' || t.method === 'rendimento' ? 'rendimento' : 'outra';

export function totals(list) {
  const r = { income: 0, expense: 0, salary: 0, extra: 0, yields: 0, fees: 0, reserved: 0, redeemed: 0, count: list.length };
  for (const t of list) {
    if (t.k === 'income') { r.income += t.amount; const it = incomeType(t); if (it === 'salario') r.salary += t.amount; if (it === 'extra') r.extra += t.amount; if (it === 'rendimento') r.yields += t.amount; }
    else if (t.k === 'expense') { r.expense += -t.amount; if (t.method === 'tarifa' || t.sub === 'tarifas-bancarias') r.fees += -t.amount; }
    else if (t.k === 'refund') r.expense -= t.amount;
    else if (t.k === 'reserve') r.reserved += -t.amount;
    else if (t.k === 'redeem') r.redeemed += t.amount;
  }
  r.result = r.income - r.expense;
  return r;
}
export const inRange = (list, a, b) => list.filter(t => t.ref >= a && t.ref <= b);
export function byCategory(list) {
  const m = {};
  for (const t of list) if (t.k === 'expense' || t.k === 'refund') m[t.cat || '_'] = (m[t.cat || '_'] || 0) - t.amount;
  return Object.entries(m).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
}

export function periodRange(p, anchor = today(), custom) {
  if (p === 'dia') return [anchor, anchor];
  if (p === 'semana') { const d = toDate(anchor); const a = addDays(anchor, -((d.getDay() + 6) % 7)); return [a, addDays(a, 6)]; }
  if (p === 'ano') return [anchor.slice(0, 4) + '-01-01', anchor.slice(0, 4) + '-12-31'];
  if (p === 'custom' && custom?.[0] && custom?.[1]) return custom[0] <= custom[1] ? custom : [custom[1], custom[0]];
  return [ym(anchor) + '-01', monthEnd(ym(anchor))];
}
export function previousRange(p, [a, b]) {
  if (p === 'mes') { const m = addMonths(ym(a), -1); return [m + '-01', monthEnd(m)]; }
  if (p === 'ano') { const y = +a.slice(0, 4) - 1; return [`${y}-01-01`, `${y}-12-31`]; }
  const n = daysBetween(a, b) + 1; return [addDays(a, -n), addDays(b, -n)];
}
export function shiftAnchor(p, anchor, dir) {
  if (p === 'dia') return addDays(anchor, dir);
  if (p === 'semana') return addDays(anchor, 7 * dir);
  if (p === 'ano') return `${+anchor.slice(0, 4) + dir}-01-01`;
  return addMonths(ym(anchor), dir) + '-01';
}
/* há dados suficientes para comparar? precisa cobrir boa parte do período anterior */
export function comparable(list, [a, b]) {
  const l = inRange(list, a, b);
  if (!l.length) return false;
  const len = daysBetween(a, b) + 1;
  if (len <= 7) return true;
  const first = list.reduce((m, t) => t.ref < m ? t.ref : m, '9999');
  return l.length >= 5 && first <= addDays(a, Math.max(3, Math.floor(len * 0.2)));
}

export function accountBalance(S, acc, upTo = '9999-12-31') {
  return (acc.initialBalance || 0) + sum(S.transactions.filter(t => t.accountId === acc.id && !t.cardId && t.date <= upTo && (!acc.initialDate || t.date >= acc.initialDate)), t => t.amount);
}
export const isSavings = a => a.type === 'poupanca' || a.type === 'investimento';
export const totalBalance = (S, upTo) => sum(S.accounts, a => accountBalance(S, a, upTo));

export const goalSaved = g => (g.initial || 0) + sum(g.contributions || [], c => c.amount);
/* parte das reservas que continua dentro das contas de uso diário */
export const earmarked = S => sum(S.goals.filter(g => !g.archived), g => Math.max(0, sum((g.contributions || []).filter(c => c.internal), c => c.amount) + (g.initialInternal ? g.initial || 0 : 0)));
export function goalPlan(g, ref = today()) {
  const saved = goalSaved(g), left = Math.max(0, g.target - saved);
  let months = null, monthly = null;
  if (g.deadline) { const [y1, m1] = ref.split('-').map(Number), [y2, m2] = g.deadline.split('-').map(Number); months = Math.max(1, (y2 - y1) * 12 + m2 - m1); monthly = Math.ceil(left / months); }
  return { saved, left, months, monthly, pct: g.target ? Math.min(100, saved / g.target * 100) : 0 };
}
export function simulateGoal(g, monthly, ref = today()) {
  const left = goalPlan(g, ref).left;
  if (!left) return { months: 0, month: ym(ref) };
  if (monthly <= 0) return null;
  const months = Math.ceil(left / monthly);
  return months > 600 ? null : { months, month: addMonths(ym(ref), months) };
}

/* ---------- taxas (diárias) ---------- */
export const GIG_STATUS = { agendada: 'Agendada', trabalhada: 'Trabalhada', aguardando: 'Aguardando pagamento', recebida: 'Recebida', cancelada: 'Cancelada' };
export const gigGross = g => (g.rate || 0) + (g.extra || 0);
export const gigCosts = g => (g.transport || 0) + (g.food || 0);
export const gigPending = g => g.status === 'trabalhada' || g.status === 'aguardando';
export function gigStats(S, a, b) {
  const worked = S.gigs.filter(g => g.date >= a && g.date <= b && !['cancelada', 'agendada'].includes(g.status));
  const days = new Set(worked.map(g => g.date)).size;
  const earned = sum(worked, gigGross), costs = sum(worked, gigCosts);
  const received = S.gigs.filter(g => g.status === 'recebida' && (g.receivedDate || g.date) >= a && (g.receivedDate || g.date) <= b);
  const pending = S.gigs.filter(gigPending), scheduled = S.gigs.filter(g => g.status === 'agendada' && g.date >= a && g.date <= b);
  return { count: worked.length, days, earned, costs, net: earned - costs, avg: worked.length ? Math.round(earned / worked.length) : 0, received: sum(received, gigGross), receivedList: received, pending: sum(pending, gigGross), pendingList: pending, scheduled: sum(scheduled, gigGross) };
}
/* sugere vínculos entre créditos do extrato e taxas pendentes. Nunca altera nada sozinho. */
export function gigMatches(S) {
  const credits = S.transactions.filter(t => t.amount > 0 && !t.cardId && !t.gigIds?.length && !['transfer', 'redeem', 'cardcredit'].includes(t.kind) && t.sub !== 'salario' && t.sub !== 'rendimentos' && t.method !== 'estorno');
  const open = S.gigs.filter(g => gigPending(g) || (g.status === 'recebida' && !g.txId));
  const out = [];
  for (const t of credits) {
    const cand = open.filter(g => t.date >= g.date && daysBetween(g.date, t.date) <= 60);
    const d = norm(t.desc);
    const placeHit = g => norm(g.place).split(' ').filter(w => w.length >= 4).some(w => d.includes(w));
    const score = gs => 50 + (gs.every(placeHit) ? 35 : 0) + (gs.every(g => g.accountId === t.accountId) ? 10 : 0) + (gs.some(g => g.expected && Math.abs(daysBetween(g.expected, t.date)) <= 3) ? 10 : 0) - (gs.length - 1) * 5;
    let options = cand.filter(g => gigGross(g) === t.amount).map(g => [g]);
    if (!options.length) { // várias diárias do mesmo local pagas juntas
      const byPlace = {}; cand.forEach(g => (byPlace[norm(g.place)] ||= []).push(g));
      for (const gs of Object.values(byPlace)) { gs.sort((a, b) => a.date.localeCompare(b.date)); for (let i = 0; i < gs.length; i++) for (let j = i + 2; j <= gs.length; j++) if (sum(gs.slice(i, j), gigGross) === t.amount) options.push(gs.slice(i, j)); }
    }
    for (const gs of options) { const key = `gig:${t.id}:${gs.map(g => g.id).join(',')}`; if (!S.dismissed[key]) out.push({ key, tx: t, gigs: gs, score: score(gs) }); }
  }
  return out.sort((a, b) => b.score - a.score);
}
export function linkGig(S, txId, gigIds) {
  const t = S.transactions.find(x => x.id === txId);
  const gs = gigIds.map(id => S.gigs.find(g => g.id === id)).filter(g => g && !g.txId);
  if (!t || !gs.length || t.gigIds?.length) return false;
  t.gigIds = gs.map(g => g.id); t.cat = 'receitas'; t.sub = 'renda-extra'; t.kind = null; t.catSource = 'manual';
  gs.forEach(g => { g.status = 'recebida'; g.txId = txId; g.receivedDate = t.date; });
  return true;
}
export function unlinkTx(S, txId) {
  const t = S.transactions.find(x => x.id === txId);
  S.gigs.filter(g => g.txId === txId).forEach(g => { g.txId = null; g.receivedDate = null; g.status = 'aguardando'; });
  if (t?.gigIds) { delete t.gigIds; t.sub = 'outras-receitas'; }
  for (const [k, v] of Object.entries(S.payments)) if (v.txId === txId) delete S.payments[k];
  S.goals.forEach(g => g.contributions = (g.contributions || []).filter(c => c.txId !== txId));
}
export function deleteTx(S, ids) {
  const set = new Set(ids);
  ids.forEach(id => unlinkTx(S, id));
  S.transactions.forEach(t => { if (set.has(t.id) && t.pairId) { const p = S.transactions.find(x => x.id === t.pairId); if (p) { p.pairId = null; if (p.kind === 'transfer') p.kind = null; } } });
  S.transactions = S.transactions.filter(t => !set.has(t.id));
}

/* ---------- contas fixas / calendário ---------- */
export const BILL_TYPES = { conta: 'Conta / boleto', parcela: 'Parcela', mensalidade: 'Mensalidade', assinatura: 'Assinatura', salario: 'Salário (entrada)', reserva: 'Transferência para reserva' };
export function occurrences(S, m) {
  const out = [];
  for (const r of S.recurring) {
    if (r.startMonth && m < r.startMonth) continue;
    if (r.once && m !== r.startMonth) continue;
    if (r.endMonth && m > r.endMonth) continue;
    const key = `${r.id}:${m}`, due = dayInMonth(m, r.dueDay), paid = S.payments[key] || null;
    out.push({ key, r, due, paid, income: r.type === 'salario' });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
/* contas em aberto: mês atual e anterior (atrasadas), até a data limite */
export function openBills(S, until, ref = today()) {
  const months = [addMonths(ym(ref), -1), ym(ref)]; for (let m = addMonths(ym(ref), 1); m <= ym(until); m = addMonths(m, 1)) months.push(m);
  return months.flatMap(m => occurrences(S, m)).filter(o => !o.paid && !o.income && o.due <= until && o.due >= (o.r.createdAt || '0000'));
}
export function billMatches(S) {
  const out = [], used = new Set(Object.values(S.payments).map(p => p.txId).filter(Boolean));
  const months = [...new Set(S.transactions.map(t => ym(t.date)))];
  const allMonths = new Set(months.flatMap(m => [m, addMonths(m, 1)]));
  for (const m of allMonths) for (const o of occurrences(S, m)) {
    if (o.paid) continue;
    const r = o.r;
    const cands = S.transactions.filter(t => !used.has(t.id) && !t.cardId && (o.income ? t.amount > 0 : t.amount < 0) && Math.abs(daysBetween(o.due, t.date)) <= (o.income ? 6 : 10) && (!t.gigIds?.length) && t.kind !== 'transfer');
    let best = null;
    for (const t of cands) {
      const diff = Math.abs(Math.abs(t.amount) - r.amount) / Math.max(1, r.amount);
      const name = norm(r.name).split(' ').filter(w => w.length >= 3).some(w => norm(t.desc).includes(w));
      const same = r.sub && t.cat === r.cat && t.sub === r.sub;
      if (!((diff === 0) || (diff <= 0.15 && (name || same)))) continue;
      const score = 40 + (diff === 0 ? 30 : 10) + (name ? 20 : 0) + (same ? 10 : 0) - Math.abs(daysBetween(o.due, t.date));
      const key = `bill:${o.key}:${t.id}`;
      if (!S.dismissed[key] && (!best || score > best.score)) best = { key, occ: o, tx: t, score };
    }
    if (best) out.push(best);
  }
  const taken = new Set();
  return out.sort((a, b) => b.score - a.score).filter(x => !taken.has(x.tx.id) && taken.add(x.tx.id));
}
/* contas em aberto que ainda não têm um pagamento aparente no extrato (evita descontar duas vezes) */
export function unpaidBills(S, until, ref = today()) {
  const found = new Set(billMatches(S).map(m => m.occ.key));
  return openBills(S, until, ref).filter(o => !found.has(o.key));
}
export function payBill(S, occKey, txId, date) {
  S.payments[occKey] = { txId: txId || null, date: date || S.transactions.find(t => t.id === txId)?.date || today() };
  const r = S.recurring.find(r => r.id === occKey.split(':')[0]), t = S.transactions.find(x => x.id === txId);
  if (r && t) { t.billKey = occKey; if (r.cat) { t.cat = r.cat; t.sub = r.sub; t.catSource = 'manual'; if (r.cat === 'reservas') t.kind = 'reserve'; } }
}

/* natureza da despesa */
export function nature(S, t) {
  const r = t.billKey && S.recurring.find(r => r.id === t.billKey.split(':')[0]);
  const s = subOf(S, t.cat, t.sub);
  let nat = t.nature || (r && !r.once ? 'F' : s?.nat) || 'V';
  if (!t.nature && !r && t.installment) nat = 'F';
  const ess = t.essential ?? r?.essential ?? s?.ess ?? false;
  return { nat, ess };
}

/* ---------- cartões ---------- */
export function invoiceMonthFor(card, date) {
  // mês de VENCIMENTO da fatura em que a compra cai
  const day = +date.slice(8);
  const close = day >= card.closingDay ? addMonths(ym(date), 1) : ym(date);
  return card.dueDay > card.closingDay ? close : addMonths(close, 1);
}
export function cardSummary(S, card, ref = today()) {
  const txs = S.transactions.filter(t => t.cardId === card.id && t.invoiceMonth);
  const inv = {};
  for (const t of txs) if (t.kind !== 'cardcredit') (inv[t.invoiceMonth] ||= { items: [], total: 0, projected: 0 }).items.push(t), inv[t.invoiceMonth].total -= t.amount;
  // parcelas futuras projetadas a partir da última parcela conhecida de cada compra
  const series = {};
  for (const t of txs) if (t.installment && t.amount < 0) {
    const k = `${ruleKey(t.desc)}|${t.installment.total}|${Math.round(-t.amount / 10)}`;
    if (!series[k] || series[k].installment.n < t.installment.n) series[k] = t;
  }
  const installments = [];
  for (const t of Object.values(series)) {
    const left = t.installment.total - t.installment.n;
    const lastMonth = addMonths(t.invoiceMonth, left);
    for (let i = 1; i <= left; i++) { const m = addMonths(t.invoiceMonth, i); (inv[m] ||= { items: [], total: 0, projected: 0 }).projected -= t.amount; inv[m].total -= t.amount; }
    const cur = invoiceMonthFor(card, ref);
    const remaining = Math.max(0, t.installment.total - Math.max(t.installment.n, t.installment.n + Math.max(0, monthDiff(t.invoiceMonth, cur) - 1)));
    if (lastMonth >= ym(ref)) installments.push({ name: merchantName(t.desc), value: -t.amount, n: t.installment.n, total: t.installment.total, left: remaining, lastMonth });
  }
  for (const [m, v] of Object.entries(inv)) {
    v.due = dayInMonth(m, card.dueDay);
    v.paid = S.payments[`card:${card.id}:${m}`] || null;
  }
  const curMonth = invoiceMonthFor(card, ref);
  const unpaid = Object.entries(inv).filter(([m, v]) => !v.paid && (m >= curMonth || v.due >= ref));
  const used = Math.max(0, sum(unpaid, ([, v]) => v.total));
  return { invoices: inv, curMonth, current: inv[curMonth]?.total || 0, used, available: card.limit - used, installments };
}
const monthDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
/* faturas fechadas a vencer, ainda não pagas */
export function invoicesDue(S, until, ref = today()) {
  return S.cards.flatMap(c => Object.entries(cardSummary(S, c, ref).invoices).filter(([, v]) => !v.paid && v.total > 0 && v.due >= ref && v.due <= until).map(([m, v]) => ({ card: c, month: m, due: v.due, total: v.total })));
}
export function matchCardPayments(S) {
  for (const t of S.transactions.filter(t => t.kind === 'cardpayment' && t.amount < 0 && !t.cardId)) {
    for (const c of S.cards) {
      const inv = cardSummary(S, c, t.date).invoices;
      const m = Object.keys(inv).find(m => !inv[m].paid && Math.abs(inv[m].total + t.amount) <= 100 && Math.abs(daysBetween(inv[m].due, t.date)) <= 15);
      if (m) { S.payments[`card:${c.id}:${m}`] = { txId: t.id, date: t.date }; break; }
    }
  }
}

/* ---------- previsão e disponível ---------- */
export function averageVariable(S, list, ref = today()) {
  const start = addDays(ref, -90);
  const l = list.filter(t => t.ref >= start && t.ref < ref && (t.k === 'expense' || t.k === 'refund') && nature(S, t).nat === 'V' && !t.billKey);
  const first = list.reduce((m, t) => t.ref < m ? t.ref : m, '9999');
  const days = Math.min(90, daysBetween(first > start ? first : start, ref));
  if (days < 30 || l.length < 8) return null;
  return Math.max(0, -sum(l, t => t.amount)) / days;
}
export function forecast(S, list = enrich(S), ref = today()) {
  const end = monthEnd(ym(ref));
  const spendable = sum(S.accounts.filter(a => !isSavings(a)), a => accountBalance(S, a, ref));
  const bills = unpaidBills(S, end, ref), billsTotal = sum(bills, o => o.r.amount);
  const cards = invoicesDue(S, end, ref), cardTotal = sum(cards, c => c.total);
  const reserved = earmarked(S);
  const available = spendable - billsTotal - cardTotal - reserved;
  const salary = sum(occurrences(S, ym(ref)).filter(o => o.income && !o.paid && o.due >= ref), o => o.r.amount);
  const gigs = sum(S.gigs.filter(g => (gigPending(g) || g.status === 'agendada') && (g.expected || g.date) >= ref && (g.expected || g.date) <= end), gigGross);
  const daily = averageVariable(S, list, ref);
  const daysLeft = daysBetween(ref, end);
  const variable = daily === null ? null : Math.round(daily * daysLeft);
  const projected = spendable + salary + gigs - billsTotal - cardTotal - (variable || 0);
  return { end, spendable, bills, billsTotal, cards, cardTotal, reserved, available, salary, gigs, variable, projected, daysLeft };
}
export function nextMonthForecast(S, list = enrich(S), ref = today()) {
  const m = addMonths(ym(ref), 1);
  const occ = occurrences(S, m);
  const salary = sum(occ.filter(o => o.income), o => o.r.amount);
  const fixed = sum(occ.filter(o => !o.income), o => o.r.amount);
  const cards = sum(S.cards, c => cardSummary(S, c, ref).invoices[m]?.total || 0);
  const daily = averageVariable(S, list, ref);
  const variable = daily === null ? null : Math.round(daily * 30);
  const gigs = sum(S.gigs.filter(g => g.status !== 'cancelada' && g.status !== 'recebida' && ym(g.expected || g.date) === m), gigGross);
  return { month: m, salary, fixed, cards, variable, gigs, result: salary + gigs - fixed - cards - (variable || 0), list: occ };
}

/* ---------- orçamento ---------- */
export function budgetStatus(S, list, m) {
  const spent = Object.fromEntries(byCategory(inRange(list, m + '-01', monthEnd(m))));
  const [t1, t2, t3] = S.settings.thresholds;
  return Object.entries(S.budgets).filter(([, v]) => v > 0).map(([cat, limit]) => {
    const used = spent[cat] || 0, pct = used / limit * 100;
    return { cat, limit, used, pct, level: pct >= t2 ? (pct >= t3 ? 'red' : 'yellow') : 'green', crossed: [t3, t2, t1].find(x => pct >= x) || 0 };
  }).sort((a, b) => b.pct - a.pct);
}

/* ---------- Atenção financeira ---------- */
export function alerts(S, list = enrich(S), ref = today()) {
  const out = [], add = (level, icon, title, text, tip, go) => out.push({ level, icon, title, text, tip, go });
  const m = ym(ref), pm = addMonths(m, -1);
  const cur = inRange(list, m + '-01', ref);
  const day = +ref.slice(8);
  const prevSame = [pm + '-01', dayInMonth(pm, ref === monthEnd(m) ? 31 : day)];
  const canCompare = comparable(list, prevSame);
  const exp = l => l.filter(t => t.k === 'expense');
  const T = totals(cur);
  const f = forecast(S, list, ref);

  if (S.accounts.length) {
    if (f.spendable < 0) add('red', '⛔', 'Saldo negativo', `O saldo das contas de uso diário está em ${fmtMoney(f.spendable)}.`, 'Revise os próximos pagamentos e evite novos gastos não essenciais.', 'bancos');
    else if (f.projected < 0) add('red', '📉', 'Risco de saldo negativo', `Previsão para ${fmtDate(f.end)}: ${fmtMoney(f.projected)}, considerando contas pendentes${f.variable !== null ? ' e sua média de gastos variáveis' : ''}.`, 'Adie compras não essenciais ou antecipe um recebimento.', 'inicio');
    else if (f.available < 0) add('yellow', '⚠️', 'Saldo comprometido', `Contas, faturas e reservas superam o saldo atual em ${fmtMoney(-f.available)}.`, 'Confira a data dos próximos recebimentos antes de gastar.', 'calendario');
  }
  const soon = unpaidBills(S, addDays(ref, S.settings.reminderDays), ref).map(o => ({ name: o.r.name, due: o.due, v: o.r.amount }))
    .concat(invoicesDue(S, addDays(ref, S.settings.reminderDays), ref).map(c => ({ name: `Fatura ${c.card.name}`, due: c.due, v: c.total })));
  const late = soon.filter(x => x.due < ref), near = soon.filter(x => x.due >= ref);
  if (late.length) add('red', '⏰', `${late.length} conta(s) em atraso`, late.map(x => `${x.name} (${fmtDate(x.due)}, ${fmtMoney(x.v)})`).join('; '), 'Pague o quanto antes para evitar juros. Se já pagou, confirme no calendário ou importe o extrato.', 'calendario');
  if (near.length) add('yellow', '📅', 'Contas perto do vencimento', near.map(x => `${x.name}: ${fmtMoney(x.v)} em ${fmtDate(x.due)}`).join('; '), 'Separe o valor antes do vencimento.', 'calendario');
  const toConfirm = billMatches(S).filter(x => !x.occ.income && ym(x.occ.due) >= addMonths(m, -1));
  if (toConfirm.length) add('yellow', '🔗', 'Pagamentos aguardando confirmação', `${toConfirm.length} conta(s) parecem pagas no extrato: ${toConfirm.slice(0, 4).map(x => x.occ.r.name).join(', ')}.`, 'Confirme na área de conciliação.', 'extratos:conciliar');
  const lateGigs = S.gigs.filter(g => gigPending(g) && g.expected && g.expected < ref);
  if (lateGigs.length) add('yellow', '💼', 'Taxas com pagamento atrasado', `${lateGigs.length} diária(s), total de ${fmtMoney(sum(lateGigs, gigGross))}, passaram da data prevista.`, 'Confirme com o contratante ou importe o extrato mais recente.', 'taxas');

  for (const b of budgetStatus(S, list, m)) if (b.crossed) {
    const c = catOf(S, b.cat);
    add(b.level, c?.icon || '🎯', `Orçamento de ${c?.name}`, `Você já utilizou ${Math.round(b.pct)}% do orçamento destinado a ${c?.name.toLowerCase()} (${fmtMoney(b.used)} de ${fmtMoney(b.limit)}).`, b.pct >= 100 ? 'Limite atingido: evite novos gastos nesta categoria até o próximo mês.' : `Restam ${fmtMoney(b.limit - b.used)} para o restante do mês.`, 'orcamento');
  }
  if (canCompare) {
    const a = Object.fromEntries(byCategory(cur)), p = Object.fromEntries(byCategory(inRange(list, ...prevSame)));
    for (const [cat, v] of Object.entries(a)) {
      const before = p[cat]; if (!before || before < 3000) continue;
      const pc = (v - before) / before * 100;
      if (pc >= 20 && v - before >= 3000) add(pc >= 50 ? 'red' : 'yellow', '📈', `Aumento em ${catOf(S, cat)?.name || 'sem categoria'}`, `Seus gastos com ${(catOf(S, cat)?.name || 'itens sem categoria').toLowerCase()} aumentaram ${Math.round(pc)}% em comparação ao mesmo período do mês anterior (${fmtMoney(before)} → ${fmtMoney(v)}).`, 'Veja as maiores compras da categoria e defina um limite no orçamento.', 'extratos');
    }
  }
  const small = exp(cur).filter(t => -t.amount <= 3000 && t.method !== 'tarifa');
  if (small.length >= 8) { const v = -sum(small, t => t.amount); add(v > Math.max(30000, T.expense * 0.2) ? 'red' : 'yellow', '🪙', 'Muitas compras pequenas', `Você realizou ${small.length} compras de pequenos valores (até R$ 30) neste mês, totalizando ${fmtMoney(v)}.`, 'Defina um valor semanal para pequenos gastos.', 'extratos'); }
  const deliv = exp(cur).filter(t => t.cat === 'alimentacao' && t.sub === 'delivery');
  const dv = -sum(deliv, t => t.amount), food = -sum(exp(cur).filter(t => t.cat === 'alimentacao'), t => t.amount);
  if (deliv.length >= 6 || (deliv.length >= 3 && dv > food * 0.3)) add('yellow', '🛵', 'Delivery em destaque', `Foram ${deliv.length} pedidos, somando ${fmtMoney(dv)} (${Math.round(dv / food * 100)}% da alimentação).`, `Reduzir pela metade economizaria cerca de ${fmtMoney(Math.round(dv / 2))} por mês (estimativa).`, 'extratos');

  // gasto acima do habitual (precisa de 2 meses completos anteriores)
  const hist = [1, 2, 3].map(i => addMonths(m, -i)).filter(x => comparable(list, [x + '-01', monthEnd(x)]));
  if (hist.length >= 2) {
    const avg = sum(hist, x => totals(inRange(list, x + '-01', dayInMonth(x, day))).expense) / hist.length;
    if (avg > 0 && T.expense > avg * 1.2) add(T.expense > avg * 1.4 ? 'red' : 'yellow', '📊', 'Gastos acima da média', `Até hoje você gastou ${fmtMoney(T.expense)}; sua média no mesmo ponto dos últimos ${hist.length} meses foi ${fmtMoney(Math.round(avg))}.`, 'Confira as categorias que mais cresceram.', 'relatorios');
  }
  const subs = subscriptions(list, ref);
  if (subs.length) add('green', '🔁', `${subs.length} assinatura(s) recorrente(s)`, subs.map(s => `${s.name}: ${fmtMoney(s.value)}`).join('; ') + `. Total aproximado: ${fmtMoney(sum(subs, s => s.value))} por mês.`, 'Cancele as que você não usa mais.', 'extratos');
  const dup = possibleCharges(inRange(list, addDays(ref, -45), ref)).filter(g => !S.dismissed['dupc:' + g.map(t => t.id).sort().join()]);
  for (const g of dup.slice(0, 4)) { add('yellow', '👀', 'Possível cobrança duplicada', `${g.length} cobranças de ${fmtMoney(-g[0].amount)} em “${merchantName(g[0].desc)}” no dia ${fmtDate(g[0].date)}.`, 'Pode ser legítimo. Confira o comprovante e, se for indevido, conteste no banco.', 'extratos'); out.at(-1).dismiss = 'dupc:' + g.map(t => t.id).sort().join(); }
  if (T.fees > 0) add(T.fees > 3000 ? 'yellow' : 'green', '🏦', 'Tarifas bancárias', `Você pagou ${fmtMoney(T.fees)} em tarifas neste mês.`, 'Verifique se há conta ou pacote sem tarifa no seu banco.', 'bancos');
  const interest = exp(cur).filter(t => t.sub === 'juros'); if (interest.length) add('red', '💸', 'Juros e multas', `${interest.length} lançamento(s) somando ${fmtMoney(-sum(interest, t => t.amount))}.`, 'Priorize quitar dívidas com juros e pagar contas antes do vencimento.', 'extratos');
  const planned = sum(occurrences(S, m).filter(o => !o.income && o.r.cat !== 'reservas'), o => o.r.amount);
  const base = Math.max(T.income, sum(occurrences(S, m).filter(o => o.income), o => o.r.amount));
  if (base > 0 && planned / base > 0.5) add(planned / base > 0.7 ? 'red' : 'yellow', '🔒', 'Renda comprometida', `Despesas fixas cadastradas (${fmtMoney(planned)}) representam ${Math.round(planned / base * 100)}% da renda de referência (${fmtMoney(base)}).`, 'Evite novas parcelas e renegocie o que for possível.', 'orcamento');
  const un = list.filter(t => !t.cat && (t.k === 'expense' || t.k === 'income')).length;
  if (un) add('yellow', '❓', 'Aguardando classificação', `${un} movimentação(ões) sem categoria podem distorcer as análises.`, 'Classifique-as: o app aprende para as próximas.', 'extratos:pendentes');
  const orphan = list.filter(t => t.kind === 'cardpayment' && t.k === 'expense' && ym(t.date) === m);
  if (orphan.length) add('yellow', '💳', 'Fatura sem detalhes', `O pagamento de fatura (${fmtMoney(-sum(orphan, t => t.amount))}) está contando como uma única despesa.`, 'Importe a fatura do cartão para separar por categoria. O pagamento deixará de ser contado em dobro.', 'cartoes');
  if (!canCompare) add('green', 'ℹ️', 'Comparações ainda limitadas', 'Não há dados suficientes do mês anterior para tirar conclusões sobre aumento ou queda de gastos.', 'Importe extratos dos meses anteriores.', 'extratos');
  const order = { red: 0, yellow: 1, green: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
export function subscriptions(list, ref = today()) {
  const g = {};
  for (const t of list) if (t.k === 'expense' && t.ref >= addDays(ref, -100) && t.ref <= ref) (g[ruleKey(t.desc)] ||= []).push(t);
  const out = [];
  for (const [, l] of Object.entries(g)) {
    const months = new Set(l.map(t => ym(t.ref)));
    const known = l.some(t => t.sub === 'assinaturas');
    const steady = months.size >= 3 && l.length <= months.size + 1 && Math.max(...l.map(t => -t.amount)) <= Math.min(...l.map(t => -t.amount)) * 1.1 && ['lazer', 'saude', 'compras', 'educacao', null].includes(l[0].cat);
    if (known || steady) { const last = l.sort((a, b) => b.ref.localeCompare(a.ref))[0]; out.push({ name: merchantName(last.desc), value: -last.amount, months: months.size }); }
  }
  return out.sort((a, b) => b.value - a.value);
}
export function possibleCharges(list) {
  const g = {};
  for (const t of list) if (t.k === 'expense' && -t.amount >= 1000 && !['tarifa', 'transferencia', 'saque'].includes(t.method)) (g[`${t.accountId}|${t.cardId}|${t.date}|${t.amount}|${ruleKey(t.desc)}`] ||= []).push(t);
  return Object.values(g).filter(l => l.length > 1);
}

/* ---------- importação ---------- */
export const dupKey = t => `${t.cardId || t.accountId}|${t.date}|${t.amount}|${norm(t.desc).replace(/[^a-z0-9]/g, '')}`;
/* prepara a prévia: categoriza e marca duplicadas. `extra` = linhas de arquivos anteriores no mesmo lote */
export function prepareRows(S, rows, target, extra = []) {
  const pool = [...S.transactions, ...extra].filter(t => target.cardId ? t.cardId === target.cardId : (t.accountId === target.accountId && !t.cardId));
  const used = new Set(), byFit = new Map(), byKey = {}, byDay = {};
  for (const t of pool) {
    if (t.fitid) byFit.set(t.fitid, t);
    (byKey[dupKey(t)] ||= []).push(t);
    (byDay[`${t.date}|${t.amount}`] ||= []).push(t);
  }
  const card = target.cardId && S.cards.find(c => c.id === target.cardId);
  const out = rows.map(r => {
    const x = { ...r, tmp: uid(), accountId: card ? card.accountId || null : target.accountId, cardId: target.cardId || null };
    x.method = card ? (r.amount > 0 ? (/estorno|devolu|reembolso/.test(norm(r.desc)) ? 'estorno' : /pagamento/.test(norm(r.desc)) ? 'fatura' : 'estorno') : 'credito') : detectMethod(r.desc, r.amount || 0);
    Object.assign(x, categorize(x, S));
    x.installment = card ? installmentInfo(r.desc) : null;
    if (card && x.date) x.invoiceMonth = target.invoiceMonth || invoiceMonthFor(card, x.date);
    return x;
  });
  // 1ª passada: correspondências exatas. 2ª: prováveis.
  for (const x of out) {
    if (!x.date || x.amount === null) continue;
    let m = x.fitid && byFit.get(x.fitid);
    if (m && (m.amount !== x.amount || m.date !== x.date)) m = null;
    m ||= (byKey[dupKey(x)] || []).find(t => !used.has(t) && !(x.fitid && t.fitid && t.fitid !== x.fitid) && (!x.installment || t.invoiceMonth === x.invoiceMonth));
    if (m && !used.has(m)) { used.add(m); x.dup = 'exact'; x.dupOf = m; }
  }
  for (const x of out) {
    if (x.dup || !x.date || x.amount === null) continue;
    const m = (byDay[`${x.date}|${x.amount}`] || []).find(t => !used.has(t) && !(x.fitid && t.fitid) && (!x.installment || t.invoiceMonth === x.invoiceMonth));
    if (m) { used.add(m); x.dup = 'maybe'; x.dupOf = m; }
  }
  out.forEach(x => { x.include = !x.dup; });
  presetRows(S, out);
  return out;
}
export const needsReview = r => !r.date || r.amount === null || r.amount === 0 || !r.desc || (r.issues.length > 0 && !r.confirmed);
export function commitImport(S, files) {
  let added = 0; const newIds = [];
  for (const f of files) {
    const rows = f.rows.filter(r => r.include && !needsReview(r));
    const imp = { id: uid(), date: new Date().toISOString(), file: f.name, format: f.format, accountId: f.target.accountId || null, cardId: f.target.cardId || null, count: rows.length, dups: f.rows.filter(r => r.dup && !r.include).length, skipped: f.rows.filter(r => needsReview(r)).length };
    for (const r of rows) {
      const t = { id: uid(), accountId: r.accountId, cardId: r.cardId, date: r.date, time: r.time || '', desc: r.desc, amount: r.amount, method: r.method, cat: r.cat || null, sub: r.sub || null, kind: r.kind || null, catSource: r.catSource, fitid: r.fitid || null, importId: imp.id, owner: r.owner || null, ownerSource: r.ownerSource || null, fixedId: r.fixedId || null, ownerNote: r.ownerNote || '' };
      if (r.installment) t.installment = r.installment;
      if (r.invoiceMonth) t.invoiceMonth = r.invoiceMonth;
      S.transactions.push(t); newIds.push(t.id); added++;
    }
    S.imports.unshift(imp);
    const acc = S.accounts.find(a => a.id === f.target.accountId);
    if (acc && !f.target.cardId) {
      if (f.useBalance && f.balance?.date) {
        const diff = f.balance.amount - accountBalance(S, acc, f.balance.date);
        acc.initialBalance = (acc.initialBalance || 0) + diff;
      }
      acc.updatedAt = new Date().toISOString();
    }
  }
  const transfers = detectTransfers(S);
  matchCardPayments(S);
  applyFamilyRules(S);
  return { added, transfers };
}
/* transferências entre contas do próprio usuário */
export function transferCandidates(S) {
  const own = norm(S.settings.name), out = [];
  const free = S.transactions.filter(t => !t.cardId && !t.pairId && !t.gigIds?.length && !t.billKey && t.kind !== 'cardpayment' && t.sub !== 'salario' && !['tarifa', 'debito', 'boleto', 'rendimento', 'estorno'].includes(t.method));
  const inByAmt = {}; free.filter(t => t.amount > 0).forEach(t => (inByAmt[t.amount] ||= []).push(t));
  const used = new Set();
  for (const a of free.filter(t => t.amount < 0).sort((x, y) => x.date.localeCompare(y.date))) {
    const cands = (inByAmt[-a.amount] || []).filter(b => !used.has(b.id) && b.accountId !== a.accountId && Math.abs(daysBetween(a.date, b.date)) <= 2).sort((x, y) => Math.abs(daysBetween(a.date, x.date)) - Math.abs(daysBetween(a.date, y.date)));
    for (const b of cands) {
      const key = `tr:${a.id}:${b.id}`; if (S.dismissed[key]) continue;
      const txt = [a, b].map(t => norm(t.desc));
      const transferish = [a, b].every(t => ['pix', 'transferencia', 'outro', 'deposito'].includes(t.method));
      const names = id => norm(S.accounts.find(x => x.id === id)?.name || '#');
      const mentionsOwn = own.length >= 5 && txt.every(d => d.includes(own));
      const mentionsBank = txt[0].includes(names(b.accountId)) && txt[1].includes(names(a.accountId));
      const explicit = txt.every(d => /mesma titularidade|entre contas|conta propria/.test(d));
      if (!transferish) continue;
      used.add(b.id); out.push({ key, out: a, in: b, sure: mentionsOwn || mentionsBank || explicit }); break;
    }
  }
  return out;
}
export function markTransfer(S, a, b) {
  for (const [x, y] of [[a, b], [b, a]]) if (x) { x.kind = 'transfer'; x.pairId = y?.id || null; x.cat = null; x.sub = null; x.catSource = 'manual'; }
}
export function detectTransfers(S) {
  let n = 0;
  for (const c of transferCandidates(S)) if (c.sure) { markTransfer(S, S.transactions.find(t => t.id === c.out.id), S.transactions.find(t => t.id === c.in.id)); n++; }
  return n;
}
/* correção do usuário: salva a preferência e aplica a movimentações semelhantes não ajustadas à mão */
export function learn(S, tx, cat, sub, kind = null, apply = true) {
  const key = ruleKey(tx.desc), dir = tx.amount > 0 ? 1 : -1;
  const k2 = kind || (cat === 'reservas' ? (dir < 0 ? 'reserve' : 'redeem') : null);
  S.rules = S.rules.filter(r => !(r.key === key && r.dir === dir));
  if (key.length >= 3) S.rules.push({ key, dir, cat, sub, kind: k2, example: merchantName(tx.desc) });
  let n = 0;
  if (apply && key.length >= 3) for (const t of S.transactions) if (t.id !== tx.id && t.catSource !== 'manual' && !t.gigIds?.length && !t.pairId && Math.sign(t.amount) === dir && ruleKey(t.desc) === key) { Object.assign(t, { cat, sub, kind: k2, catSource: 'learned' }); n++; }
  const t = S.transactions.find(x => x.id === tx.id); if (t) Object.assign(t, { cat, sub, kind: k2, catSource: 'manual' });
  return n;
}
