import assert from 'assert/strict';
import * as E from '../src/engine.js';
const S = E.emptyState();
S.accounts.push({ id: 'a', name: 'Alfa', initialBalance: 100000 }, { id: 'b', name: 'Beta', initialBalance: 0 });
S.cards.push({ id: 'c', name: 'C', limit: 500000, closingDay: 28, dueDay: 8 });
const imp = (rows, target) => E.commitImport(S, [{ name: 'x', format: 'CSV', target, rows: E.prepareRows(S, rows.map(([date, desc, amount]) => ({ date, desc, amount, issues: [] })), target) }]);
const tot = () => E.totals(E.inRange(E.enrich(S), '2026-11-01', '2026-11-30'));
// pagamento sem fatura detalhada conta como despesa; com a fatura, não conta em dobro
imp([['2026-11-08', 'Pagamento de fatura cartão', -30000]], { accountId: 'a' });
assert.equal(tot().expense, 30000);
imp([['2026-10-10', 'Loja Alfa Roupas', -30000]], { cardId: 'c' });
assert.equal(tot().expense, 0);
// segundo cartão sem detalhes continua contando
imp([['2026-11-09', 'Pagamento de fatura outro cartão', -50000]], { accountId: 'a' });
assert.equal(tot().expense, 50000);
// transferência própria e reserva não são receita nem despesa
S.settings.name = 'Joana Teste';
imp([['2026-11-10', 'Pix enviado Joana Teste', -20000], ['2026-11-11', 'Aplicação Caixinha', -10000]], { accountId: 'a' });
imp([['2026-11-10', 'Pix recebido Joana Teste', 20000]], { accountId: 'b' });
assert.deepEqual([tot().income, tot().expense, tot().reserved], [0, 50000, 10000]);
// duas compras iguais no mesmo dia no mesmo arquivo são mantidas; reimportação é barrada
imp([['2026-11-12', 'Cafe', -500], ['2026-11-12', 'Cafe', -500]], { accountId: 'a' });
const again = E.prepareRows(S, [['Cafe'], ['Cafe']].map(([desc]) => ({ date: '2026-11-12', desc, amount: -500, issues: [] })), { accountId: 'a' });
assert.deepEqual(again.map(r => r.include), [false, false]);
// aprendizado de categoria
imp([['2026-11-13', 'Compra no débito LOJA XPTO', -900]], { accountId: 'a' });
E.learn(S, S.transactions.at(-1), 'pets', 'racao');
imp([['2026-11-14', 'Compra no débito LOJA XPTO', -950]], { accountId: 'a' });
assert.equal(S.transactions.at(-1).sub, 'racao');
// taxa: vínculo conta a renda uma única vez
S.gigs.push({ id: 'g', date: '2026-11-01', place: 'Buffet', rate: 15000, status: 'aguardando' });
imp([['2026-11-15', 'Pix recebido Buffet', 15000]], { accountId: 'a' });
const m = E.gigMatches(S)[0]; assert.ok(m); assert.equal(S.gigs[0].status, 'aguardando');
E.linkGig(S, m.tx.id, ['g']);
assert.equal(tot().income, 15000); assert.equal(tot().extra, 15000); assert.equal(E.gigMatches(S).length, 0);
// parcelas
imp([['2026-11-05', 'Magazine - Parcela 2/6', -10000]], { cardId: 'c' });
const cs = E.cardSummary(S, S.cards[0], '2026-11-20');
assert.equal(cs.installments[0].left, 4);
console.log('engine ok');
// conta paga no extrato e ainda não confirmada não é descontada de novo nem vira atraso
S.recurring.push({ id: 'r', name: 'Aluguel', type: 'conta', amount: 70000, dueDay: 16, cat: 'moradia', sub: 'aluguel', startMonth: '2026-11', createdAt: '2026-11-01' });
assert.equal(E.forecast(S, E.enrich(S), '2026-11-20').billsTotal, 70000);
imp([['2026-11-16', 'Boleto Aluguel Imobiliaria', -70000]], { accountId: 'a' });
assert.equal(E.forecast(S, E.enrich(S), '2026-11-20').billsTotal, 0);
assert.ok(!E.alerts(S, E.enrich(S), '2026-11-20').some(a => a.title.includes('atraso')));
console.log('bills ok');
