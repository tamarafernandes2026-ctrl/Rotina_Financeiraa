import { app, ui, A, F, C, esc, fmtDate, modal, closeModal, confirmBox, render, toast, field, sel, persist, hooks } from './core.js';
import * as FM from '../family.js';
import * as Sy from '../sync.js';

const LS = 'mvf-cloud', ME = 'mvf-me';
const rd = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const wr = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const getMe = () => rd(ME) || '';
export function setMe(id) { wr(ME, id || null); FM.setActor(app.S?.family.members.find(m => m.id === id)?.name || ''); }
export const conn = () => rd(LS);
const live = () => !!(conn() && app.S?.cloud);
export const cloud = { state: 'off', msg: '', at: null };
let token = null, tokenExp = 0, timer = null, busy = false, again = false, poll = null;

async function http(path, { method = 'GET', body, auth = true, headers = {} } = {}) {
  const c = conn(); if (!c) throw new Error('Sem conexão configurada.');
  const h = { apikey: c.key, 'Content-Type': 'application/json', ...headers };
  if (auth) h.Authorization = 'Bearer ' + await accessToken();
  const r = await fetch(c.url + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) { let t = ''; try { t = (await r.json()).message || (await r.json()).error_description || ''; } catch {} const e = new Error(t || `Servidor respondeu ${r.status}.`); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
async function login(grant, payload) {
  const c = conn(), r = await fetch(`${c.url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(r.status === 400 ? 'Senha da família incorreta.' : (j.msg || j.error_description || 'Não foi possível entrar.')); e.auth = true; throw e; }
  token = j.access_token; tokenExp = Date.now() + (j.expires_in - 60) * 1000; wr(LS, { ...c, refresh: j.refresh_token });
}
async function accessToken() {
  if (token && Date.now() < tokenExp) return token;
  const c = conn(); if (!c?.refresh) { const e = new Error('Entre de novo com a senha da família.'); e.auth = true; throw e; }
  await login('refresh_token', { refresh_token: c.refresh }); return token;
}
const api = {
  async pull(after) {
    const out = []; let cur = after;
    for (;;) {
      const rows = await http(`/rest/v1/family_records?select=key,value,deleted,rev&rev=gt.${cur}&order=rev.asc&limit=1000`);
      out.push(...rows); if (rows.length < 1000) return out; cur = rows[rows.length - 1].rev;
    }
  },
  async push(rows) { const res = await http('/rest/v1/rpc/push_records', { method: 'POST', body: { rows } }); return res.map(x => ({ key: x.rkey, rev: x.rrev, ok: x.rok })); },
};

export async function syncNow() {
  if (!live() || app.demo) return;
  if (busy) { again = true; return; }
  busy = true; cloud.state = 'sync'; badge();
  try {
    const r = await Sy.syncOnce(app.S, api);
    cloud.state = 'ok'; cloud.at = new Date(); cloud.msg = '';
    if (r.pulled || r.pushed) await persist();
    if (r.pulled) { if (!document.querySelector('dialog[open]') && !document.activeElement?.matches?.('input,select,textarea')) render(); }
    if (r.conflicts && r.pushed + r.pulled) toast('Alguém alterou algo ao mesmo tempo. Valeu a versão que chegou primeiro.');
  } catch (e) { cloud.state = e.auth ? 'login' : 'err'; cloud.msg = e.message === 'Failed to fetch' ? 'Sem internet. Tentando de novo.' : e.message; }
  finally { busy = false; badge(); if (again) { again = false; schedule(); } }
}
export function schedule() { if (!live() || app.demo) return; clearTimeout(timer); timer = setTimeout(syncNow, 1200); }
hooks.afterSave = schedule;
export function startCloud() {
  FM.setActor(app.S.family.members.find(m => m.id === getMe())?.name || '');
  clearInterval(poll); if (conn() && !app.S.cloud) wr(LS, null);
  if (!live()) { cloud.state = 'off'; return badge(); }
  syncNow(); poll = setInterval(() => { if (!document.hidden) syncNow(); }, 10000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
window.addEventListener('online', syncNow);
export function badge() {
  const b = document.querySelector('[data-act=cloud]'); if (!b) return;
  b.textContent = { off: '☁️', ok: '☁️✓', sync: '🔄', err: '☁️⚠️', login: '🔑' }[cloud.state] || '☁️';
  b.title = { off: 'Sincronização desligada', ok: 'Sincronizado', sync: 'Sincronizando…', err: cloud.msg, login: 'Entre de novo' }[cloud.state];
}

/* ---------- tela de conexão ---------- */
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s.trim()))));
A.cloud = () => {
  const c = live() ? conn() : null, members = app.S.family.members;
  if (app.demo) return modal('Sincronização', '<p>Na demonstração não há sincronização.</p>');
  const me = field('Quem é você neste aparelho?', sel('me', [['', 'Escolher…'], ...members.map(m => [m.id, m.name])], getMe()));
  if (c) return modal('Sincronização com a família', `<p><b>${esc({ ok: '✅ Sincronizado', sync: '🔄 Sincronizando…', err: '⚠️ ' + cloud.msg, login: '🔑 ' + cloud.msg, off: 'Desligado' }[cloud.state])}</b>${cloud.at ? `<br><small>última vez: ${cloud.at.toLocaleTimeString('pt-BR')}</small>` : ''}</p>
  <form data-form="cloudMe">${me}<button class="primary">Salvar</button></form>
  ${cloud.state === 'login' ? `<form data-form="cloudRelogin">${field('Senha da família', '<input name="pw" type="password" required autocomplete="current-password">')}<button class="primary">Entrar</button></form>` : ''}
  <div class="row"><button data-act="cloudNow">🔄 Sincronizar agora</button><button data-act="cloudCode">📋 Código de conexão</button><button class="danger-text" data-act="cloudOff">Desconectar</button></div>`);
  modal('Conectar à família', `<form data-form="cloudConnect"><p class="muted">Cole o código de conexão que a pessoa que configurou o servidor te enviou e digite a senha da família.</p>${field('Código de conexão', '<textarea name="code" rows="3" required></textarea>')}${field('Senha da família', '<input name="pw" type="password" required autocomplete="current-password">')}${me}<button class="primary lg">Conectar</button></form>
  <details><summary>Sou eu quem configurou o servidor</summary><form data-form="cloudMake">${field('URL do projeto', '<input name="url" placeholder="https://xxxx.supabase.co" required>')}${field('Chave pública (anon)', '<input name="key" required>')}${field('E-mail da conta da família', '<input name="email" type="email" required>')}${field('Senha da família', '<input name="pw" type="password" required autocomplete="current-password">')}${me}<button class="primary">Conectar e gerar código</button></form></details>`);
};
A.cloudNow = () => { syncNow(); toast('Sincronizando…'); };
A.cloudCode = () => { const c = conn(); modal('Código de conexão', `<p>Envie este código aos familiares (não inclui a senha). Cada um cola no app e digita a senha da família.</p><textarea rows="5" readonly onclick="this.select()">${esc(enc({ u: c.url, k: c.key, e: c.email }))}</textarea>`); };
A.cloudOff = () => confirmBox('Desconectar', 'Este aparelho deixa de sincronizar. Os dados que ele já tem continuam aqui.', 'Desconectar', () => { wr(LS, null); token = null; clearInterval(poll); delete app.S.cloud; cloud.state = 'off'; persist(); badge(); closeModal(); toast('Desconectado.'); });
F.cloudMe = d => { setMe(d.me); closeModal(); toast('Salvo.'); render(); };
F.cloudRelogin = async d => { await login('password', { email: conn().email, password: d.pw }); closeModal(); syncNow(); };
async function connect(url, key, email, pw, me) {
  url = url.trim().replace(/\/+$/, ''); if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error('A URL deve ser parecida com https://xxxx.supabase.co.');
  wr(LS, { url, key: key.trim(), email: email.trim() });
  try { await login('password', { email: email.trim(), password: pw }); } catch (e) { wr(LS, null); throw e; }
  let remote; try { remote = await http('/rest/v1/family_records?select=key&limit=1'); } catch (e) { wr(LS, null); throw new Error('Entrou, mas o banco não está pronto. Rode o arquivo SQL do roteiro. (' + e.message + ')'); }
  setMe(me);
  const go = async () => { if (remote.length) Sy.clearSynced(app.S); app.S.cloud = Sy.freshCloud(); closeModal(); await persist(); startCloud(); toast(remote.length ? 'Conectado. Baixando os dados da família…' : 'Conectado. Enviando os dados deste aparelho…'); render(); };
  if (remote.length && app.S.transactions.length) { confirmBox('Substituir dados deste aparelho?', 'A família já tem dados no servidor. Para evitar duplicidade, este aparelho vai usar os dados da família no lugar dos que tem agora. Faça um backup antes, se precisar.', 'Substituir e conectar', go); return 'confirm'; }
  await go();
}
F.cloudConnect = async d => { let o; try { o = dec(d.code); } catch { throw new Error('Código inválido. Copie de novo, inteiro.'); } return connect(o.u, o.k, o.e, d.pw, d.me); };
F.cloudMake = d => connect(d.url, d.key, d.email, d.pw, d.me);
