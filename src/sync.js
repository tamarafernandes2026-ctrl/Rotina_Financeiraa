/* Sincronização da família: o estado vira um conjunto plano de registros (chave -> valor).
   Cada registro tem uma "revisão" no servidor; quem grava primeiro vence, e o outro recebe a versão do servidor. */
export const ARR = ['transactions', 'accounts', 'cards', 'categories', 'imports', 'gigs', 'recurring', 'goals'];
export const FARR = { members: 'id', bills: 'id', cats: 'id', rules: 'key', audit: 'id' };
export const MAPS = ['budgets', 'payments', 'dismissed'];
export const FSING = ['thresholds', 'defaultLimit', 'limitIncludesShared', 'sharedParticipants'];
const stable = v => v && typeof v === 'object' ? Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v) ?? 'null';
export function sig(v) { // cyrb53
  const s = stable(v); let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
export function flatten(S) {
  const o = {};
  for (const a of ARR) for (const x of S[a] || []) o[`${a}/${x.id}`] = x;
  for (const [a, id] of Object.entries(FARR)) for (const x of S.family?.[a] || []) o[`family.${a}/${x[id]}`] = x;
  for (const m of MAPS) for (const [k, v] of Object.entries(S[m] || {})) o[`${m}/${k}`] = v;
  for (const k of FSING) if (S.family && S.family[k] !== undefined) o[`family.${k}`] = S.family[k];
  return o;
}
export function applyRec(S, key, value, deleted) {
  const i = key.indexOf('/');
  if (i < 0) { if (!deleted) S.family[key.slice(7)] = value; return; }
  const pre = key.slice(0, i), id = key.slice(i + 1);
  if (MAPS.includes(pre)) { S[pre] ||= {}; if (deleted) delete S[pre][id]; else S[pre][id] = value; return; }
  const fam = pre.startsWith('family.'), name = fam ? pre.slice(7) : pre, idf = fam ? FARR[name] : 'id';
  if (!idf) return;
  const holder = fam ? S.family : S; holder[name] ||= [];
  const arr = holder[name], at = arr.findIndex(x => String(x[idf]) === id);
  if (deleted) { if (at >= 0) arr.splice(at, 1); } else if (at >= 0) arr[at] = value; else arr.push(value);
}
export const freshCloud = () => ({ rev: 0, sig: {}, revs: {} });
export function clearSynced(S) {
  for (const a of ARR) S[a] = [];
  for (const m of MAPS) S[m] = {};
  for (const a of Object.keys(FARR)) S.family[a] = [];
}
function changes(S) {
  const flat = flatten(S), c = S.cloud, out = new Map();
  for (const [k, v] of Object.entries(flat)) if (c.sig[k] !== sig(v)) out.set(k, { value: v, deleted: false });
  for (const k of Object.keys(c.sig)) if (!(k in flat)) out.set(k, { value: null, deleted: true });
  return out;
}
/* api: { pull(afterRev) -> [{key,value,deleted,rev}], push(rows) -> [{key,rev,ok}] } */
export async function syncOnce(S, api) {
  S.cloud ||= freshCloud();
  const c = S.cloud; let pulled = 0, pushed = 0, conflicts = 0;
  const remote = await api.pull(c.rev), mine = changes(S);
  for (const r of remote) {
    c.rev = Math.max(c.rev, r.rev);
    if (c.revs[r.key] === r.rev) continue; // eco da minha própria gravação
    if (mine.has(r.key)) { conflicts++; mine.delete(r.key); }
    applyRec(S, r.key, r.value, r.deleted);
    if (r.deleted) delete c.sig[r.key]; else c.sig[r.key] = sig(r.value);
    c.revs[r.key] = r.rev; pulled++;
  }
  const rows = [...mine].map(([key, x]) => ({ key, value: x.value, deleted: x.deleted, base_rev: c.revs[key] ?? null }));
  for (let i = 0; i < rows.length; i += 150) {
    const chunk = rows.slice(i, i + 150), res = await api.push(chunk);
    for (const x of res) {
      const row = chunk.find(r => r.key === x.key); if (!row) continue;
      if (x.ok) { c.revs[x.key] = x.rev; if (row.deleted) delete c.sig[x.key]; else c.sig[x.key] = sig(row.value); pushed++; } else conflicts++;
    }
  }
  return { pulled, pushed, conflicts, pending: mine.size - pushed };
}
