import assert from 'assert/strict';
import * as Sy from '../src/sync.js';
import * as E from '../src/engine.js';
// servidor falso com a mesma regra do SQL push_records
function server() {
  const db = new Map(); let seq = 0;
  return {
    db,
    pull: async after => [...db.values()].filter(r => r.rev > after).sort((a, b) => a.rev - b.rev).map(r => JSON.parse(JSON.stringify(r))),
    push: async rows => rows.map(r => { const cur = db.get(r.key);
      if (!cur) { db.set(r.key, { key: r.key, value: r.value, deleted: r.deleted, rev: ++seq }); return { key: r.key, rev: seq, ok: true }; }
      if (r.base_rev != null && cur.rev === r.base_rev) { Object.assign(cur, { value: r.value, deleted: r.deleted, rev: ++seq }); return { key: r.key, rev: seq, ok: true }; }
      return { key: r.key, rev: cur.rev, ok: false }; }),
  };
}
const srv = server();
const A = E.emptyState(), B = E.emptyState();
A.transactions.push({ id: 't1', desc: 'Mercado', amount: -5000, owner: null }, { id: 't2', desc: 'Farmácia', amount: -3000, owner: null });
let r = await Sy.syncOnce(A, srv); assert.ok(r.pushed > 10);
// B entra vazio: limpa o que é sincronizado e recebe tudo
Sy.clearSynced(B); B.cloud = Sy.freshCloud(); r = await Sy.syncOnce(B, srv);
assert.equal(B.transactions.length, 2); assert.equal(B.family.members.length, 5);
// sem mudanças: nada trafega
r = await Sy.syncOnce(A, srv); assert.equal(r.pushed + r.pulled, 0);
// B reconhece t1; A ainda não sabe
B.transactions.find(t => t.id === 't1').owner = 'm-levico'; r = await Sy.syncOnce(B, srv); assert.equal(r.pushed, 1);
r = await Sy.syncOnce(A, srv); assert.equal(r.pulled, 1); assert.equal(A.transactions.find(t => t.id === 't1').owner, 'm-levico');
// disputa: os dois reconhecem t2 ao mesmo tempo; quem grava primeiro vence
A.transactions.find(t => t.id === 't2').owner = 'm-tamara'; B.transactions.find(t => t.id === 't2').owner = 'm-damaris';
await Sy.syncOnce(A, srv); r = await Sy.syncOnce(B, srv); assert.equal(r.conflicts, 1);
assert.equal(B.transactions.find(t => t.id === 't2').owner, 'm-tamara');
r = await Sy.syncOnce(B, srv); assert.equal(r.pushed + r.pulled, 0);
// exclusão e novo registro
A.transactions = A.transactions.filter(t => t.id !== 't2'); A.family.audit.push({ id: 'a1', by: 'Tamara' }); await Sy.syncOnce(A, srv);
await Sy.syncOnce(B, srv); assert.equal(B.transactions.length, 1); assert.equal(B.family.audit.length, 1);
// mapas e valores soltos
A.budgets.mercado = 10000; A.family.thresholds = [60, 85]; await Sy.syncOnce(A, srv); await Sy.syncOnce(B, srv);
assert.equal(B.budgets.mercado, 10000); assert.deepEqual(B.family.thresholds, [60, 85]);
// configurações locais não sincronizam
A.settings.name = 'Segredo'; await Sy.syncOnce(A, srv); await Sy.syncOnce(B, srv); assert.notEqual(B.settings.name, 'Segredo');
console.log('sync ok');
