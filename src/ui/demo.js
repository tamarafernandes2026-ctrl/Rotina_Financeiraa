import { uid, today, ym, addMonths, addDays, dayInMonth } from '../util.js';
import * as FM from '../family.js';
import { emptyState, prepareRows, commitImport, billMatches, payBill, linkGig } from '../engine.js';

/* dados 100% fictícios, mantidos só na memória */
export function demoState() {
  const S = emptyState(), T = today();
  S.settings.name = 'Pessoa Exemplo';
  const a = { id: 'd-a', name: 'Banco Verde (fictício)', bank: 'Banco Verde', type: 'corrente', color: '#047857', logo: '🏦', initialBalance: 120000, updatedAt: new Date().toISOString() };
  const b = { id: 'd-b', name: 'Banco Roxo (fictício)', bank: 'Banco Roxo', type: 'pagamento', color: '#7c3aed', logo: '💜', initialBalance: 35000, updatedAt: new Date().toISOString() };
  S.accounts.push(a, b);
  const card = { id: 'd-c', name: 'Cartão Exemplo', bank: 'Banco Roxo', accountId: b.id, limit: 300000, closingDay: 28, dueDay: 8, color: '#7c3aed' };
  S.cards.push(card);
  const rowsA = [], rowsB = [], rowsC = [];
  const add = (l, date, desc, v) => { if (date <= T) l.push({ date, desc, amount: Math.round(v * 100), issues: [] }); };
  for (let i = 3; i >= 0; i--) {
    const m = addMonths(ym(T), -i), d = n => dayInMonth(m, n), k = 1 + (3 - i) * 0.07;
    add(rowsA, d(5), 'Salário Empresa Fictícia', 2400);
    add(rowsA, d(6), 'Pagamento boleto Imobiliária Modelo aluguel', -750);
    add(rowsA, d(10), 'Conta de energia Exemplo', -(118 + i * 6));
    add(rowsA, d(12), 'Internet Fibra Fictícia', -99.9);
    add(rowsA, d(8), 'Consórcio Honda moto', -389);
    add(rowsA, d(15), 'Faculdade Exemplo mensalidade', -320);
    add(rowsA, d(7), 'Aplicação Caixinha reserva', -150);
    add(rowsA, d(28), 'Tarifa pacote de serviços', -14.9);
    add(rowsA, d(9), 'Pix enviado Pessoa Exemplo', -200); add(rowsB, d(9), 'Pix recebido Pessoa Exemplo', 200);
    for (const n of [3, 11, 19, 26]) add(rowsA, d(n), 'Supermercado Modelo', -(62 + n) * k);
    for (const n of [2, 8, 14, 17, 22, 27]) add(rowsB, d(n), 'Compra no débito iFood Lanche', -(21 + n % 9) * k);
    for (const n of [1, 4, 6, 9, 13, 16, 20, 23]) add(rowsB, d(n), 'Compra no débito Padaria Pão Fictício', -(7 + n % 6));
    for (const n of [4, 18]) add(rowsB, d(n), 'Posto Exemplo combustível', -45);
    add(rowsC, d(3), 'Netflix.com', -39.9); add(rowsC, d(3), 'Spotify', -21.9);
    add(rowsC, d(14), 'Loja de Roupas Modelo', -(89 + i * 11)); add(rowsC, d(20), 'Petz ração', -76);
    add(rowsC, d(21), `Magazine Exemplo - Parcela ${4 - i}/8`, -112.5);
    add(rowsC, d(5), 'APPLE.COM/BILL', -34.9); add(rowsC, d(6), 'PET LOVE SAUDE', -59.9); add(rowsC, d(7), 'TOTALPASS', -119.9);
    add(rowsC, d(9), 'Farmácia Exemplo', -(48 + i * 9)); add(rowsC, d(12), 'Shopee *Loja Fictícia', -(95 + i * 14)); add(rowsC, d(16), 'Mercado Bairro Modelo', -(210 + i * 25));
    add(rowsC, d(18), 'Renner Modelo', -(149 + i * 8)); add(rowsC, d(24), 'Compra cartão Loja X', -(37 + i * 6));
    if (i) add(rowsA, dayInMonth(addMonths(m, 1), 8), 'Pagamento de fatura cartão', -(250 + i * 11));
    add(rowsB, d(24), 'Pix recebido Buffet Fictício', 150);
  }
  const prep = (rows, target, name) => ({ name, format: 'CSV', target, rows: prepareRows(S, rows, target).map(r => ({ ...r, confirmed: true, include: true })) });
  commitImport(S, [prep(rowsA, { accountId: a.id }, 'extrato-ficticio-verde.csv'), prep(rowsB, { accountId: b.id }, 'extrato-ficticio-roxo.csv'), prep(rowsC, { cardId: card.id }, 'fatura-ficticia.csv')]);
  // família: alguns responsáveis já definidos, outros ficam "Não identificado" para o usuário experimentar
  const own = (re, id, note) => S.transactions.forEach(t => { if (t.cardId && re.test(t.desc) && !t.owner) { FM.setOwner(S, t, id, note ? 'note' : 'manual'); if (note) t.ownerNote = note; } });
  own(/Farmácia/, 'm-levico'); own(/Shopee/, 'm-marilza', 'Compra da Marilza'); own(/Renner/, 'm-tamara'); own(/Mercado Bairro/, 'm-marilza');
  const F = S.family; F.members.find(m => m.id === 'm-levico').limit = 15000;
  const cur = ym(T);
  [['agua', 'moradia', 'agua', 8450], ['luz', 'moradia', 'energia', 21230]].forEach(([kind, , , v], j) => [1, 0].forEach(k => FM.saveBill(S, null, { kind, ref: addMonths(cur, -k), due: dayInMonth(addMonths(cur, -k), 10 + j * 3), total: v + k * 380, status: k ? 'paga' : 'aberta', pcts: F.sharedParticipants })));
  const place = 'Buffet Fictício';
  const gig = (off, status) => { const date = addDays(T, off); S.gigs.push({ id: uid(), date, place, service: 'Garçom', rate: 15000, extra: 0, transport: 1200, food: 800, start: '18:00', end: '23:30', expected: addDays(date, 7), accountId: b.id, note: '', status, receivedDate: status === 'recebida' ? addDays(date, 7) : null, txId: null }); };
  [-70, -52, -40, -33].forEach(n => gig(n, 'recebida')); [-9, -5, -2].forEach(n => gig(n, 'aguardando')); [3, 10].forEach(n => gig(n, 'agendada'));
  const rec = (name, type, amount, dueDay, cat, sub) => S.recurring.push({ id: uid(), name, type, amount, dueDay, cat, sub, accountId: a.id, startMonth: ym(T), createdAt: ym(T) + '-01' });
  rec('Salário', 'salario', 240000, 5, 'receitas', 'salario'); rec('Aluguel', 'conta', 75000, 6, 'moradia', 'aluguel'); rec('Internet Fibra', 'conta', 9990, 12, 'moradia', 'internet'); rec('Consórcio Honda moto', 'parcela', 38900, 8, 'transporte', 'financiamento'); rec('Faculdade', 'mensalidade', 32000, 15, 'educacao', 'faculdade'); rec('Água', 'conta', 6800, 30, 'moradia', 'agua');
  S.budgets = { alimentacao: 70000, transporte: 55000, lazer: 15000, compras: 30000, pets: 10000 };
  const mk = (name, icon, target, initial, months, vals) => S.goals.push({ id: uid(), name, icon, target, initial, createdAt: addMonths(ym(T), -4) + '-01', deadline: dayInMonth(addMonths(ym(T), months), 28), initialInternal: false, contributions: vals.map((v, i) => ({ id: uid(), date: addDays(T, -20 - i * 30), amount: v, internal: false, txId: null })) });
  mk('Reserva de emergência', '🛟', 600000, 80000, 18, [15000, 15000, 15000]); mk('Manutenção da moto', '🔧', 90000, 20000, 6, [5000]);
  // conciliações já confirmadas na demonstração (uma taxa fica para o usuário experimentar)
  for (const m of billMatches(S)) payBill(S, m.occ.key, m.tx.id);
  S.gigs.filter(g => g.status === 'recebida').forEach(g => {
    const t = S.transactions.find(t => !t.gigIds && /Buffet/.test(t.desc) && t.amount === g.rate && t.date >= g.date);
    if (t) { g.status = 'aguardando'; g.receivedDate = null; linkGig(S, t.id, [g.id]); } else { g.status = 'aguardando'; g.receivedDate = null; }
  });
  return S;
}
