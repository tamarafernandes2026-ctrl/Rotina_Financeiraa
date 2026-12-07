/* Cofre exclusivo da Tamara: dados cifrados com uma chave própria (AES-256-GCM).
   A chave dos dados fica protegida pela senha dela e por um código de recuperação; sem um dos dois, os dados são ilegíveis. */
import { b64, unb64, dbGet, dbPut } from './vault.js';
const enc = new TextEncoder(), dec = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
let ITER = 600000;
export const setIter = n => { ITER = n; };
const idbStore = { get: () => dbGet('tamara'), put: v => dbPut('tamara', v) };
let memBlob = null;
const memStore = { get: async () => memBlob, put: async v => { memBlob = v; } };
let store = idbStore, rec = null, dk = null, data = null, demoMode = false;
export const setStore = s => { store = s; rec = null; lock(); };
export function useDemo(on) { if (on !== demoMode) { demoMode = on; store = on ? memStore : idbStore; rec = null; lock(); } }
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => [...rnd(16)].map(b => ALPH[b & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
const cleanCode = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
async function keyFrom(secret, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(String(secret).normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rec?.iter || ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const seal = async (key, bytes) => { const iv = rnd(12); return { iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; };
const open = (key, box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data));
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const load = async () => rec ||= await store.get();
const bad = () => new Error('Senha incorreta.');
export const exists = async () => !!(await load());
export const isOpen = () => !!dk;
export const get = () => data;
export function lock() { dk = null; data = null; }
export const emptyData = () => ({ v: 1, rate: 15000, salary: { hist: [], day: 5 }, fixed: [], entries: [], paid: {}, days: {}, createdAt: new Date().toISOString() });
async function persist() { await store.put(rec); }
export async function create(password, initial) {
  if (String(password).length < 6) throw new Error('A senha precisa ter ao menos 6 caracteres.');
  if (await exists()) throw new Error('Já existe uma senha cadastrada.');
  const raw = rnd(32), code = newCode();
  rec = { v: 1, iter: ITER, pwSalt: b64(rnd(16)), recSalt: b64(rnd(16)) };
  rec.pw = await seal(await keyFrom(password, unb64(rec.pwSalt)), raw);
  rec.rec = await seal(await keyFrom(cleanCode(code), unb64(rec.recSalt)), raw);
  dk = await aes(raw); data = initial || emptyData();
  rec.data = await seal(dk, enc.encode(JSON.stringify(data)));
  await persist(); return code;
}
async function openWith(raw) { dk = await aes(raw); data = JSON.parse(dec.decode(await open(dk, rec.data))); }
export async function unlock(password) {
  await load(); if (!rec) throw new Error('Ainda não há senha cadastrada.');
  let raw; try { raw = await open(await keyFrom(password, unb64(rec.pwSalt)), rec.pw); } catch { throw bad(); }
  await openWith(raw);
}
export async function changePassword(oldPw, newPw) {
  if (String(newPw).length < 6) throw new Error('A nova senha precisa ter ao menos 6 caracteres.');
  await load(); let raw; try { raw = await open(await keyFrom(oldPw, unb64(rec.pwSalt)), rec.pw); } catch { throw new Error('Senha atual incorreta.'); }
  rec.pwSalt = b64(rnd(16)); rec.pw = await seal(await keyFrom(newPw, unb64(rec.pwSalt)), raw); await persist();
}
/* esqueci a senha: o código de recuperação abre o cofre, define nova senha e gera outro código */
export async function recover(code, newPw) {
  if (String(newPw).length < 6) throw new Error('A nova senha precisa ter ao menos 6 caracteres.');
  await load(); if (!rec) throw new Error('Ainda não há senha cadastrada.');
  let raw; try { raw = await open(await keyFrom(cleanCode(code), unb64(rec.recSalt)), rec.rec); } catch { throw new Error('Código de recuperação incorreto.'); }
  const next = newCode();
  rec.pwSalt = b64(rnd(16)); rec.pw = await seal(await keyFrom(newPw, unb64(rec.pwSalt)), raw);
  rec.recSalt = b64(rnd(16)); rec.rec = await seal(await keyFrom(cleanCode(next), unb64(rec.recSalt)), raw);
  await persist(); await openWith(raw); return next;
}
export async function save() { if (!dk) throw new Error('Área bloqueada.'); rec.data = await seal(dk, enc.encode(JSON.stringify(data))); await persist(); }
export async function exportBlob() { await load(); if (!rec) throw new Error('Nada para exportar.'); return JSON.stringify(rec); }
export async function importBlob(text) {
  const r = JSON.parse(text); if (!r?.pw || !r?.rec || !r?.data || !r?.pwSalt) throw new Error('Arquivo inválido.');
  rec = r; await persist(); lock();
}
