/* Cofre local: dados cifrados com AES-GCM. A chave de dados é protegida por uma chave derivada do PIN/senha (PBKDF2). */
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = u => { u = new Uint8Array(u); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const ITER = 600000;
async function deriveKey(secret, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, bytes) { const iv = rnd(12); return { iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
const open = (key, box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data));
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

/* IndexedDB */
const DB = 'minha-vida-financeira';
const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function tx(mode, fn) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('kv', mode), req = fn(t.objectStore('kv')); t.oncomplete = () => { db.close(); res(req.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; }); }
export const dbGet = k => tx('readonly', s => s.get(k));
export const dbPut = (k, v) => tx('readwrite', s => s.put(v, k));
export const wipe = () => new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = () => res(); r.onerror = () => rej(r.error); r.onblocked = () => res(); });

let dataKey = null, rawKey = null;
export const lock = () => { dataKey = null; rawKey = null; };
export const exists = async () => !!(await dbGet('meta'));
export const getMeta = () => dbGet('meta');
export async function create(pin, state) {
  rawKey = rnd(32); dataKey = await aes(rawKey);
  const salt = rnd(16);
  await dbPut('meta', { v: 1, salt: b64(salt), iter: ITER, wrap: await seal(await deriveKey(pin, salt, ITER), rawKey), numeric: /^\d+$/.test(pin), bio: null });
  await save(state);
}
export async function unlock(pin) {
  const meta = await getMeta();
  const raw = new Uint8Array(await open(await deriveKey(pin, unb64(meta.salt), meta.iter), meta.wrap)); // lança erro se PIN errado
  rawKey = raw; dataKey = await aes(raw);
  return load();
}
async function load() { return JSON.parse(dec.decode(await open(dataKey, await dbGet('data')))); }
let chain = Promise.resolve();
export function save(state) {
  const bytes = enc.encode(JSON.stringify(state)), key = dataKey;
  if (!key) return chain;
  return chain = chain.catch(() => {}).then(async () => dbPut('data', await seal(key, bytes)));
}
export async function changePin(oldPin, newPin) {
  const meta = await getMeta();
  const raw = await open(await deriveKey(oldPin, unb64(meta.salt), meta.iter), meta.wrap);
  const salt = rnd(16);
  await dbPut('meta', { ...meta, salt: b64(salt), iter: ITER, wrap: await seal(await deriveKey(newPin, salt, ITER), raw), numeric: /^\d+$/.test(newPin) });
}

/* Uso sem senha (opcional): a chave fica guardada no próprio aparelho, então não protege contra quem tem acesso a ele */
export async function createOpen(state) {
  rawKey = rnd(32); dataKey = await aes(rawKey);
  await dbPut('meta', { v: 1, noPin: true, key: b64(rawKey), bio: null });
  await save(state);
}
export async function openNoPin() {
  const meta = await getMeta();
  rawKey = unb64(meta.key); dataKey = await aes(rawKey);
  return load();
}
export async function removePin(pin) {
  const meta = await getMeta();
  const raw = await open(await deriveKey(pin, unb64(meta.salt), meta.iter), meta.wrap); // confirma a senha atual
  await dbPut('meta', { v: 1, noPin: true, key: b64(raw), bio: null });
}
export async function addPin(pin) {
  if (!rawKey) throw new Error('Reabra o app e tente novamente.');
  const salt = rnd(16);
  await dbPut('meta', { v: 1, salt: b64(salt), iter: ITER, wrap: await seal(await deriveKey(pin, salt, ITER), rawKey), numeric: /^\d+$/.test(pin), bio: null });
}

/* Biometria: WebAuthn com extensão PRF — o segredo só é liberado pelo autenticador do aparelho */
export async function bioSupported() {
  try { return !!(window.PublicKeyCredential && location.protocol !== 'file:' && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
async function prfSecret(credId, salt) {
  const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: credId }], userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
  return a.getClientExtensionResults().prf?.results?.first;
}
export async function bioEnable() {
  if (!rawKey) throw new Error('Desbloqueie o app primeiro');
  const salt = rnd(32);
  const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Minha Vida Financeira' }, user: { id: rnd(16), name: 'usuario', displayName: 'Minha Vida Financeira' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, extensions: { prf: { eval: { first: salt } } } } });
  const ext = c.getClientExtensionResults().prf;
  let secret = ext?.results?.first;
  if (!secret && ext?.enabled !== false) secret = await prfSecret(c.rawId, salt);
  if (!secret) throw new Error('Este aparelho ou navegador não oferece a proteção necessária (WebAuthn PRF) para biometria. Continue usando o PIN.');
  const meta = await getMeta();
  await dbPut('meta', { ...meta, bio: { cred: b64(c.rawId), salt: b64(salt), wrap: await seal(await aes(new Uint8Array(secret)), rawKey) } });
}
export async function bioUnlock() {
  const { bio } = await getMeta();
  const secret = await prfSecret(unb64(bio.cred), unb64(bio.salt));
  const raw = new Uint8Array(await open(await aes(new Uint8Array(secret)), bio.wrap));
  rawKey = raw; dataKey = await aes(raw);
  return load();
}
export async function bioDisable() { const m = await getMeta(); await dbPut('meta', { ...m, bio: null }); }

/* Backup protegido por senha própria */
export async function makeBackup(state, password) {
  const salt = rnd(16);
  return JSON.stringify({ app: 'minha-vida-financeira', v: 1, created: new Date().toISOString(), iter: ITER, salt: b64(salt), ...(await seal(await deriveKey(password, salt, ITER), enc.encode(JSON.stringify(state)))) });
}
export async function readBackup(text, password) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('Este arquivo não é um backup válido.'); }
  if (o.app !== 'minha-vida-financeira') throw new Error('Este arquivo não é um backup do Minha Vida Financeira.');
  let state; try { state = JSON.parse(dec.decode(await open(await deriveKey(password, unb64(o.salt), o.iter), o))); } catch { throw new Error('Senha do backup incorreta ou arquivo danificado.'); }
  if (!Array.isArray(state.transactions) || !Array.isArray(state.accounts)) throw new Error('Backup incompleto.');
  return state;
}
