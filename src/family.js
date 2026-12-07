import { norm, sum, today, ym, uid, addMonths, monthEnd } from './util.js';
import { ruleKey } from './classify.js';
import * as E from './engine.js';

import { defaultFamily, DEFAULT_LIMIT, defaultFamCats } from './family-default.js';
export { defaultFamily, DEFAULT_LIMIT, defaultFamCats };
const compact = s => norm(s).replace(/[^a-z0-9]/g, '');
export const fam = S => S.family;
export const member = (S, id) => S.family.members.find(m => m.id === id);
export const ownerLabel = (S, t) => t.owner === 'shared' ? 'Compartilhada' : member(S, t.owner)?.name || 'Não identificado';

/* ---------- responsável por compra ---------- */
export function fixedMatch(S, desc) {
  const d = compact(desc);
  for (const m of S.family.members) for (const f of m.fixed) for (const key of String(f.keys || f.name).split(/[,;|]/)) { const k = compact(key); if (k.length >= 3 && d.includes(k)) return { m, f }; }
  return null;
}
export function nameInNote(S, note) {
  const n = ' ' + norm(note).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const hit = S.family.members.filter(m => { const first = norm(m.name).split(/\s+/)[0]; return first.length >= 3 && n.includes(' ' + first + ' '); });
  return hit.length === 1 ? hit[0] : null;
}
export let actor = '';
export const setActor = n => { actor = n || ''; };
export function setOwner(S, t, owner, source = 'manual') {
  owner = owner || null;
  if ((t.owner || null) !== owner) {
    (S.family.audit ||= []).push({ id: uid(), at: new Date().toISOString(), by: actor || 'Sistema', tx: t.id, desc: String(t.desc || '').slice(0, 60), amount: t.amount, from: t.owner || null, to: owner, src: source });
    const log = t.ownerLog ||= []; log.push({ at: new Date().toISOString(), from: t.owner || null, to: owner, by: source });
    if (log.length > 30) log.splice(0, log.length - 30);
    if (source === 'manual') t.fixedId = null;
  }
  t.owner = owner; t.ownerSource = source;
}
const eligible = t => t.amount < 0 || !!t.cardId;
/* linhas ainda não gravadas (prévia da importação) */
export function presetRows(S, rows) {
  for (const r of rows) {
    r.owner = null; r.ownerSource = null; r.fixedId = null;
    if (r.amount === null || !r.desc || !(r.amount < 0 || r.cardId)) continue;
    const fm = fixedMatch(S, r.desc);
    if (fm) { Object.assign(r, { owner: fm.m.id, ownerSource: 'fixed', fixedId: fm.f.id }); continue; }
    const key = ruleKey(r.desc), rule = key.length >= 3 && S.family.rules.find(x => x.key === key);
    if (rule && member(S, rule.owner)) Object.assign(r, { owner: rule.owner, ownerSource: 'rule' });
  }
  return rows;
}
/* contas fixas, observações e preferências aprendidas; nunca mexe no que o usuário definiu à mão */
export function applyFamilyRules(S) {
  let n = 0;
  for (const t of S.transactions) {
    if (t.ownerSource === 'manual' || !eligible(t)) continue;
    const fm = fixedMatch(S, t.desc);
    if (fm) { if (t.owner !== fm.m.id || t.fixedId !== fm.f.id) { setOwner(S, t, fm.m.id, 'fixed'); t.fixedId = fm.f.id; n++; } continue; }
    if (t.ownerSource === 'fixed') { setOwner(S, t, null, 'auto'); t.fixedId = null; t.ownerSource = null; n++; continue; }
    if (t.owner) continue;
    const byNote = t.ownerNote && nameInNote(S, t.ownerNote);
    if (byNote) { setOwner(S, t, byNote.id, 'note'); n++; continue; }
    const key = ruleKey(t.desc), rule = key.length >= 3 && S.family.rules.find(x => x.key === key);
    if (rule && member(S, rule.owner)) { setOwner(S, t, rule.owner, 'rule'); n++; }
  }
  return n;
}
export function learnOwner(S, tx, owner) {
  const key = ruleKey(tx.desc); if (key.length < 3 || !owner) return 0;
  S.family.rules = S.family.rules.filter(r => r.key !== key);
  S.family.rules.push({ key, owner, example: tx.desc.slice(0, 40) });
  let n = 0;
  for (const t of S.transactions) if (t.id !== tx.id && !t.owner && t.ownerSource !== 'manual' && eligible(t) && ruleKey(t.desc) === key) { setOwner(S, t, owner, 'rule'); n++; }
  return n;
}
export function removeMember(S, id) {
  if (S.family.bills.some(b => b.split.some(s => s.memberId === id))) throw new Error('Esta pessoa participa de contas de água e luz já registradas. Ajuste ou exclua essas contas antes de remover.');
  S.transactions.forEach(t => { if (t.owner === id) setOwner(S, t, null, 'auto'); });
  S.family.rules = S.family.rules.filter(r => r.owner !== id);
  S.family.sharedParticipants = S.family.sharedParticipants.filter(p => p.memberId !== id);
  S.family.members = S.family.members.filter(m => m.id !== id);
}

/* ---------- limite ---------- */
export function level(used, limit, th = [70, 90]) {
  if (!limit) return { key: 'green', pct: 0, label: 'Sem limite definido', icon: '⚪' };
  const pct = used / limit * 100;
  if (used > limit) return { key: 'red', pct, label: 'Limite ultrapassado', icon: '🔴' };
  if (pct >= th[1]) return { key: 'orange', pct, label: `Quase no limite (${th[1]}% ou mais)`, icon: '🟠' };
  if (pct >= th[0]) return { key: 'yellow', pct, label: `Atenção (${th[0]}% ou mais)`, icon: '🟡' };
  return { key: 'green', pct, label: 'Dentro do limite', icon: '🟢' };
}

/* ---------- agregação ---------- */
export const familyTx = list => list.filter(t => (t.k === 'expense' || t.k === 'refund') && (t.cardId || t.owner));
const amt = t => -t.amount;
export function monthData(S, list, m) {
  const F = S.family, txs = familyTx(E.inRange(list, m + '-01', monthEnd(m)));
  const per = {};
  for (const mem of F.members) per[mem.id] = { m: mem, buys: [], fixed: [], buy: 0, fixedTotal: 0, share: 0, shares: [] };
  const unid = [], sharedTx = [];
  for (const t of txs) {
    if (!t.owner) unid.push(t);
    else if (t.owner === 'shared') sharedTx.push(t);
    else if (!per[t.owner]) unid.push(t);
    else { const p = per[t.owner]; if (t.fixedId) { p.fixed.push(t); p.fixedTotal += amt(t); } else { p.buys.push(t); p.buy += amt(t); } }
  }
  for (const b of F.bills) if (b.ref === m) for (const s of b.split) if (per[s.memberId]) { per[s.memberId].share += s.amount; per[s.memberId].shares.push({ bill: b, amount: s.amount }); }
  for (const p of Object.values(per)) {
    p.total = p.buy + p.fixedTotal; p.used = p.total + (F.limitIncludesShared ? p.share : 0); p.limit = p.m.limit;
    p.remaining = Math.max(0, p.limit - p.used); p.excess = Math.max(0, p.used - p.limit); p.level = level(p.used, p.limit, F.thresholds);
  }
  const people = F.members.map(x => per[x.id]);
  const sharedBuys = sum(sharedTx, amt), billShares = sum(people, p => p.share);
  const cards = S.cards.map(c => ({ c, v: E.cardSummary(S, c).invoices[m] })).filter(x => x.v);
  return {
    m, per, people, unid, sharedTx, total: sum(people, p => p.total) + sum(unid, amt) + sharedBuys + billShares,
    spent: sum(people, p => p.total), fixedTotal: sum(people, p => p.fixedTotal), buyTotal: sum(people, p => p.buy),
    sharedTotal: sharedBuys + billShares, billShares, sharedBuys, unidSum: sum(unid, amt),
    over: people.filter(p => p.level.key === 'red'), invoice: sum(cards, x => x.v.total), invoices: cards,
  };
}
export const unidentified = (S, list = E.enrich(S)) => familyTx(list).filter(t => (!t.owner || (t.owner !== 'shared' && !member(S, t.owner))) && t.k === 'expense');
export function history(S, list, n = 6, end = ym(today())) {
  return [...Array(n)].map((_, i) => { const m = addMonths(end, i - n + 1), d = monthData(S, list, m); return { m, d }; });
}
/* acumulado de uma pessoa (todos os meses) */
export function lifetime(S, list, id) {
  const mine = familyTx(list).filter(t => t.owner === id);
  return { buy: sum(mine.filter(t => !t.fixedId), amt), fixed: sum(mine.filter(t => t.fixedId), amt), shares: sum(S.family.bills, b => sum(b.split.filter(s => s.memberId === id), s => s.amount)) };
}
export function installmentsOf(list, id) {
  const base = d => norm(d).replace(/parc(ela)?\.?\s*\d+\s*(\/|de)\s*\d+/, '').replace(/[\s(-]\d{1,2}\/\d{1,2}\)?$/, '').replace(/\s+/g, ' ').trim();
  const g = {};
  for (const t of familyTx(list).filter(t => t.owner === id && t.installment && t.cardId)) { const k = t.cardId + '|' + base(t.desc); if (!g[k] || t.installment.n > g[k].t.installment.n) g[k] = { t }; }
  return Object.values(g).map(({ t }) => ({ name: t.desc.replace(/\s*-?\s*parc(ela)?\.?\s*\d+\s*(\/|de)\s*\d+/i, '').trim() || t.desc, n: t.installment.n, total: t.installment.total, left: t.installment.total - t.installment.n, value: amt(t), lastMonth: t.invoiceMonth ? addMonths(t.invoiceMonth, t.installment.total - t.installment.n) : null })).filter(i => i.left > 0);
}

/* ---------- água e luz ---------- */
export const BILL_KINDS = { agua: ['💧', 'Água'], luz: ['💡', 'Luz'] };
export const equalPcts = ids => ids.map(memberId => ({ memberId, pct: Math.round(10000 / ids.length) / 100 }));
export function splitAmount(total, pcts) {
  const act = pcts.filter(p => p.pct > 0), tot = sum(act, p => p.pct);
  if (!act.length) throw new Error('Escolha ao menos uma pessoa para dividir a conta.');
  if (Math.abs(tot - 100) > 0.05) throw new Error(`As proporções precisam somar 100%. Agora somam ${String(Math.round(tot * 100) / 100).replace('.', ',')}%.`);
  const out = act.map(p => ({ memberId: p.memberId, pct: p.pct, amount: Math.floor(total * p.pct / 100 + 1e-9) }));
  let rest = total - sum(out, o => o.amount);
  for (let i = 0; rest > 0; i = (i + 1) % out.length, rest--) out[i].amount++;
  return out;
}
export function saveBill(S, id, d) {
  const F = S.family;
  if (!/^\d{4}-\d{2}$/.test(d.ref)) throw new Error('Informe o mês de referência.');
  if (!d.due) throw new Error('Informe o vencimento.');
  if (!(d.total > 0)) throw new Error('Informe o valor total da conta em reais, por exemplo 142,30.');
  if (F.bills.some(b => b.id !== id && b.kind === d.kind && b.ref === d.ref)) throw new Error(`Já existe uma conta de ${BILL_KINDS[d.kind][1].toLowerCase()} para ${d.ref.slice(5)}/${d.ref.slice(0, 4)}. Edite a existente.`);
  const split = splitAmount(d.total, d.pcts);
  let b = F.bills.find(x => x.id === id);
  if (!b) { b = { id: uid() }; F.bills.push(b); }
  Object.assign(b, { kind: d.kind, ref: d.ref, due: d.due, total: d.total, status: d.status, paidDate: d.status === 'paga' ? d.paidDate || today() : null, split, note: d.note || '' });
  return b;
}

/* ---------- categorias familiares (camada própria, sobre as categorias do app) ---------- */
export const famCat = (S, id) => S.family.cats.find(c => c.id === id);
export function famCatOf(S, t) {
  const cats = S.family.cats, byId = id => cats.find(c => c.id === id);
  if (t.fcat && byId(t.fcat)) return { cat: byId(t.fcat), sub: t.fsub || null };
  if (t.fixedId) return { cat: byId('contas-fixas') || byId('outros'), sub: null };
  const d = norm(t.desc);
  for (const c of cats) if (c.keys && String(c.keys).split(',').some(k => { k = norm(k); return k.length >= 2 && d.includes(k); })) return { cat: c, sub: null };
  const base = t.cat ? `${t.cat}/${t.sub || ''}` : '';
  if (base) for (const c of cats) if (String(c.map || '').split(',').some(m => m && (m.endsWith('/') ? base.startsWith(m) : base === m))) return { cat: c, sub: null };
  return { cat: byId('outros') || cats[cats.length - 1], sub: null };
}
export function byFamCat(S, txs) {
  const m = new Map();
  for (const t of txs) { const { cat } = famCatOf(S, t); const r = m.get(cat.id) || { cat, total: 0, n: 0 }; r.total += -t.amount; r.n++; m.set(cat.id, r); }
  return [...m.values()].sort((a, b) => b.total - a.total);
}
