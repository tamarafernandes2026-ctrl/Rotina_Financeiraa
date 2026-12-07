import assert from 'assert/strict';
import * as T from '../src/tvault.js';
let blob = null; T.setIter(2000); T.setStore({ get: async () => blob, put: async v => { blob = JSON.parse(JSON.stringify(v)); } });
const code = await T.create('senha-tamara', { v: 1, secret: 'salario 3000' });
assert.ok(/^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/.test(code));
assert.ok(!JSON.stringify(blob).includes('salario'), 'dados não podem aparecer em claro');
T.lock(); assert.equal(T.get(), null);
await assert.rejects(T.unlock('errada'), /incorreta/);
await T.unlock('senha-tamara'); assert.equal(T.get().secret, 'salario 3000');
T.get().secret = 'novo'; await T.save(); T.lock(); await T.unlock('senha-tamara'); assert.equal(T.get().secret, 'novo');
await T.changePassword('senha-tamara', 'outra-senha'); T.lock();
await assert.rejects(T.unlock('senha-tamara'), /incorreta/); await T.unlock('outra-senha'); T.lock();
await assert.rejects(T.recover('AAAA-AAAA-AAAA-AAAA', 'nova-senha-1'), /Código/);
const c2 = await T.recover(code.toLowerCase(), 'nova-senha-1'); assert.equal(T.get().secret, 'novo'); assert.notEqual(c2, code);
T.lock(); await T.unlock('nova-senha-1'); T.lock();
await assert.rejects(T.recover(code, 'x-y-z-123'), /Código/); // código antigo não vale mais
// backup cifrado
const exp = await T.exportBlob(); blob = null; T.setStore({ get: async () => blob, put: async v => { blob = v; } }); await T.importBlob(exp); await T.unlock('nova-senha-1'); assert.equal(T.get().secret, 'novo');
console.log('tvault ok');
