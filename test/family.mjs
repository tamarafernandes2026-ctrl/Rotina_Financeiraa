import assert from 'assert/strict';
import * as E from '../src/engine.js';
import * as F from '../src/family.js';
import { sum } from '../src/util.js';
const S = E.emptyState();
S.accounts.push({ id: 'a', name: 'Alfa', initialBalance: 0 });
S.cards.push({ id: 'c', name: 'Cartão', limit: 900000, closingDay: 28, dueDay: 8, accountId: 'a' });
const imp = (rows, target) => E.commitImport(S, [{ name: 'x', format: 'CSV', target, rows: E.prepareRows(S, rows.map(([date, desc, amount]) => ({ date, desc, amount, issues: [] })), target) }]);
// membros e contas fixas padrão
assert.deepEqual(S.family.members.map(m => m.name), ['Tatiane', 'Tamara', 'Damaris', 'Marilza', 'Levico']);
assert.equal(S.family.members[0].limit, 80000);
// importação: contas fixas vão automaticamente; o resto fica "Não identificado"
imp([['2026-11-03', 'APPLE.COM/BILL', -3490], ['2026-11-04', 'PET LOVE SAUDE', -5990], ['2026-11-05', 'TOTALPASS', -12000], ['2026-11-06', 'Mercado Zé', -45000], ['2026-11-07', 'Farmácia Sol', -30000]], { cardId: 'c' });
const own = d => S.transactions.find(t => t.desc.startsWith(d));
assert.equal(own('APPLE').owner, 'm-tatiane'); assert.equal(own('APPLE').fixedId, 'f-apple');
assert.equal(own('PET').owner, 'm-tamara'); assert.equal(own('TOTALPASS').owner, 'm-damaris');
assert.equal(own('Mercado').owner, null);
// não duplicar ao reimportar
const before = S.transactions.length;
imp([['2026-11-03', 'APPLE.COM/BILL', -3490]], { cardId: 'c' });
assert.equal(S.transactions.length, before);
// observação com nome atribui; atribuição manual aprende por estabelecimento
own('Mercado').ownerNote = 'Comprou a Marilza'; F.applyFamilyRules(S);
assert.equal(own('Mercado').owner, 'm-marilza'); assert.equal(own('Mercado').ownerSource, 'note');
F.setOwner(S, own('Farm'), 'm-levico', 'manual'); F.learnOwner(S, own('Farm'), 'm-levico');
imp([['2026-11-20', 'Farmácia Sol', -25000]], { cardId: 'c' });
assert.equal(S.transactions.find(t => t.date === '2026-11-20').owner, 'm-levico');
assert.equal(own('Farm').ownerLog.length, 1);
// histórico preservado ao mudar responsável
F.setOwner(S, own('Farm'), 'm-tamara', 'manual'); assert.equal(own('Farm').ownerLog.length, 2);
// totais do mês, sem duplicar pagamento de fatura
imp([['2026-11-08', 'Pagamento de fatura cartão', -300000]], { accountId: 'a' });
let d = F.monthData(S, E.enrich(S), '2026-11');
assert.equal(d.per['m-tatiane'].fixedTotal, 3490);
assert.equal(d.per['m-marilza'].buy, 45000);
assert.equal(d.per['m-levico'].buy, 25000);
assert.equal(d.spent, 3490 + 5990 + 12000 + 45000 + 30000 + 25000);
// limites
assert.equal(F.level(55999, 80000).key, 'green'); assert.equal(F.level(56000, 80000).key, 'yellow');
assert.equal(F.level(72000, 80000).key, 'orange'); assert.equal(F.level(80000, 80000).key, 'orange'); assert.equal(F.level(80001, 80000).key, 'red');
assert.equal(d.per['m-marilza'].remaining, 35000);
S.family.members[0].limit = 1000; d = F.monthData(S, E.enrich(S), '2026-11');
assert.equal(d.per['m-tatiane'].excess, 2490); assert.equal(d.over.length, 1);
// divisão água/luz
const sp = F.splitAmount(10000, F.equalPcts(['a', 'b', 'c']));
assert.equal(sum(sp, x => x.amount), 10000);
assert.throws(() => F.splitAmount(1000, [{ memberId: 'a', pct: 60 }]), /100%/);
const b = F.saveBill(S, null, { kind: 'agua', ref: '2026-11', due: '2026-11-15', total: 14230, status: 'aberta', pcts: S.family.sharedParticipants });
assert.equal(sum(b.split, x => x.amount), 14230);
assert.throws(() => F.saveBill(S, null, { kind: 'agua', ref: '2026-11', due: '2026-11-15', total: 100, status: 'aberta', pcts: S.family.sharedParticipants }), /Já existe/);
d = F.monthData(S, E.enrich(S), '2026-11');
assert.equal(d.billShares, 14230);
assert.equal(sum(d.people, p => p.share), 14230);
// remover pessoa devolve compras a "Não identificado"
S.family.bills = []; F.removeMember(S, 'm-levico'); assert.equal(S.transactions.find(t => t.date === '2026-11-20').owner, null);
console.log('family ok');
const S2 = E.emptyState();
const T = (desc, cat, sub) => ({ desc, cat, sub });
assert.equal(F.famCatOf(S2, T('DROGASIL 123')).cat.id, 'farmacia');
assert.equal(F.famCatOf(S2, T('SHOPEE *LOJA')).cat.id, 'loja-online');
assert.equal(F.famCatOf(S2, T('XYZ', 'pets', 'racao')).cat.id, 'pet-shop');
assert.equal(F.famCatOf(S2, T('Zzz Qualquer')).cat.id, 'outros');
assert.equal(F.famCatOf(S2, { desc: 'APPLE', fixedId: 'f-apple' }).cat.id, 'contas-fixas');
assert.equal(F.famCatOf(S2, { desc: 'DROGASIL', fcat: 'saude' }).cat.id, 'saude');
console.log('famcats ok');
