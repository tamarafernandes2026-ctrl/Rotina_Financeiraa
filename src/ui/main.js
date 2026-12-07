import * as TV from '../tvault.js';
import { app, ui, A, F, C, P, $, V, E, mask, esc, setRenderer, render, go, toast, closeModal, persist, field, installButton } from './core.js';
import './home.js'; import './extratos.js'; import './banks.js'; import './gigs.js'; import './calendar.js'; import './budget.js'; import './cards.js'; import './goals.js'; import './family.js'; import { startCloud, badge } from './cloud.js'; import './tamara.js'; import './analysis.js'; import './reports.js';
import { restoreDialog } from './settings.js';
import { readFiles } from './extratos.js';
import { pendingCount } from './reconcile.js';
import { checkReminders, checkBudgetNotices } from './notify.js';
import { migrate } from './migrate.js';
import { emptyState } from '../engine.js';

const MENU = [['familia', '👪', 'Família'], ['taxas', '💰', 'Taxas'], ['meu', '🔐', 'Meu Financeiro']];
const MOBILE = ['familia', 'taxas', 'meu'];

function theme(t) {
  if (t) { try { localStorage.setItem('mvf-theme', t); } catch {} } else { try { t = localStorage.getItem('mvf-theme'); } catch {} }
  const dark = t === 'dark' || ((!t || t === 'auto') && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name=theme-color]')?.setAttribute('content', dark ? '#0d1b16' : '#047857');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme(app.S?.settings.theme));

function draw() {
  const root = $('#app');
  if (!app.S) return;
  theme(app.S.settings.theme);
  if (!root.querySelector('.shell')) root.innerHTML = `<div class="shell"><nav class="side" aria-label="Menu principal"></nav><div class="col"><header class="top"></header><main id="main"></main></div><nav class="bottom" aria-label="Menu"></nav></div>`;
  const r = P[ui.route] ? ui.route : 'familia';
  const link = ([id, i, l]) => `<button class="${r === id ? 'on' : ''}" ${r === id ? 'aria-current="page"' : ''} data-act="go" data-to="${id}"><span>${i}</span>${l}</button>`;
  $('.side').innerHTML = `<div class="brand"><img src="${globalThis.MVF_ICON || 'icon-192.png'}" alt=""><b>Minha Vida<br>Financeira</b></div>${MENU.map(link).join('')}`;
  $('.bottom').innerHTML = MENU.filter(m => MOBILE.includes(m[0])).map(link).join('');
  $('.top').innerHTML = `${app.demo ? '<div class="demo">🧪 Demonstração com dados fictícios <button data-act="demoOff">Sair</button></div>' : ''}<div class="tools"><button class="icon" data-act="cloud" aria-label="Sincronização">☁️</button><button class="icon" data-act="go" data-to="configuracoes" aria-label="Configurações e backup">⚙️</button><button class="icon" data-act="eye" aria-label="${app.S.settings.hideValues ? 'Mostrar valores' : 'Ocultar valores'}" title="Ocultar ou mostrar valores">${app.S.settings.hideValues ? '🙈' : '👁️'}</button><button class="icon" data-act="themeToggle" aria-label="Alternar modo claro e escuro">${document.documentElement.dataset.theme === 'dark' ? '☀️' : '🌙'}</button>${app.demo || !app.protected ? '' : '<button class="icon" data-act="lockNow" aria-label="Bloquear">🔒</button>'}</div>`;
  const active = document.activeElement?.getAttribute?.('data-input');
  try { $('#main').innerHTML = mask(P[r]()); }
  catch (e) { console.error(e); $('#main').innerHTML = `<p class="note red">Erro ao montar esta tela: ${esc(e.message)}. Seus dados continuam salvos.</p>`; }
  if (active) $(`[data-input="${active}"]`)?.focus();
}
setRenderer(draw);
A.more = () => { const d = $('#modal'); d.className = 'sheet'; d.innerHTML = `<div class="mhead"><h2>Menu</h2><button class="icon" data-act="close" aria-label="Fechar">✕</button></div><div class="mbody menugrid">${MENU.map(([id, i, l]) => `<button data-act="go" data-to="${id}"><span>${i}</span>${l}</button>`).join('')}</div>`; d.showModal(); };
A.eye = () => { app.S.settings.hideValues = !app.S.settings.hideValues; closeModal(); persist(); render(); };
A.themeToggle = () => { app.S.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; persist(); render(); };
A.save = () => { persist(); render(); };
A.tip = el => { const box = el.closest('figure')?.querySelector('.tipbox'); if (box) box.textContent = el.dataset.tip; };

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = A[el.dataset.act]; if (!fn) return;
  e.preventDefault(); touch(); fn(el, e);
});
document.addEventListener('change', e => { const k = e.target.dataset.change; if (k && C[k]) { touch(); C[k](e.target, e); } });
let deb;
document.addEventListener('input', e => { const k = e.target.dataset.input; if (!k || !C[k]) return; touch(); clearTimeout(deb); const el = e.target; deb = setTimeout(() => C[k](el), k === 'txq' ? 200 : 0); });
document.addEventListener('submit', async e => {
  const form = e.target, k = form.dataset.form; if (!k) return;
  e.preventDefault();
  const btn = form.querySelector('button:not([type=button])'); if (btn?.disabled) return; if (btn) btn.disabled = true;
  form.querySelector('.formerr')?.remove();
  try { await F[k](Object.fromEntries(new FormData(form)), form); }
  catch (err) { const p = document.createElement('p'); p.className = 'note red formerr'; p.setAttribute('role', 'alert'); p.textContent = err.message; form.append(p); }
  finally { if (btn?.isConnected) btn.disabled = false; }
});
for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  if (ev === 'drop' && app.S && ui.route === 'extratos') { ui.extTab = 'importar'; readFiles([...e.dataTransfer.files]); }
});
window.addEventListener('hashchange', () => { ui.route = location.hash.slice(1) || 'familia'; closeModal(); if (app.S) { render(); window.scrollTo(0, 0); } });

/* ---------- bloqueio ---------- */
let last = Date.now(), hiddenAt = null;
const touch = () => last = Date.now();
for (const ev of ['pointerdown', 'keydown', 'scroll']) document.addEventListener(ev, () => { if (!expired()) touch(); }, { passive: true, capture: true });
const expired = () => app.S && app.protected && !app.demo && Date.now() - last > app.S.settings.lockMinutes * 60000;
setInterval(() => { if (expired()) lockNow(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && expired()) lockNow(); });

async function lockNow() {
  if (!app.S || !app.protected) return;
  if (app.demo) { app.S = app.real; app.demo = false; app.real = null; }
  await V.save(app.S);
  V.lock(); TV.lock(); app.S = null;
  Object.assign(ui, { imp: null, tx: null, chat: [], bank: null, card: null });
  closeModal(); $('#toasts').innerHTML = '';
  lockScreen();
}
A.lockNow = () => lockNow();

function enter(state) {
  app.S = migrate(state); last = Date.now();
  ui.route = location.hash.slice(1) || 'familia';
  $('#app').innerHTML = ''; render();
  checkReminders(); checkBudgetNotices(false); startCloud();
  navigator.storage?.persist?.().catch(() => {});
}

const gate = body => $('#app').innerHTML = `<div class="gate"><img src="${globalThis.MVF_ICON || 'icon-192.png'}" alt=""><h1>Minha Vida Financeira</h1>${body}${installButton()}</div>`;
let fails = 0;
async function lockScreen() {
  theme();
  if (!window.isSecureContext || !crypto.subtle) return gate('<p class="note red">Abra o app por um endereço https (ou localhost), ou pelo arquivo único no computador. Neste endereço o navegador não permite criptografar os dados.</p>');
  let meta;
  try { meta = await V.getMeta(); } catch { return gate('<p class="note red">O navegador bloqueou o armazenamento local. Saia da janela anônima ou permita o armazenamento para este site.</p>'); }
  if (meta?.noPin) {
    app.protected = false;
    try { return enter(await V.openNoPin()); }
    catch (e) { return gate(`<p class="note red">Não foi possível abrir os dados: ${esc(e.message)}</p>`); }
  }
  app.protected = true;
  if (!meta) {
    gate(`<p>Crie um PIN ou senha. Ele protege e criptografa seus dados neste aparelho.</p><form data-form="setup">${field('PIN ou senha (mínimo 6 caracteres)', '<input name="a" type="password" minlength="6" required autocomplete="new-password">', 'Uma senha com letras e números protege mais que um PIN.')}${field('Repita', '<input name="b" type="password" required autocomplete="new-password">')}<p class="muted">Se você esquecer, não há como recuperar os dados sem um backup.</p><button class="primary lg">Começar com senha</button></form><button class="lg" data-act="setupOpen">Usar sem senha</button><label class="filebtn">⬆️ Já tenho um backup<input type="file" accept=".mvfbackup,.json,application/json" data-change="setupRestore"></label>`);
  } else {
    gate(`<form data-form="unlock">${field('PIN ou senha', `<input name="pin" type="password" required autofocus autocomplete="current-password" ${meta.numeric ? 'inputmode="numeric"' : ''}>`)}<button class="primary lg">Entrar</button></form>${meta.bio ? '<button class="lg" data-act="bioIn">👆 Entrar com biometria</button>' : ''}<button class="link" data-act="forgot">Esqueci o PIN</button>`);
    $('.gate input')?.focus();
  }
}
let pendingRestore = null;
C.setupRestore = el => { const f = el.files[0]; if (f) restoreDialog(f, state => { pendingRestore = state; closeModal(); toast('Backup aberto. Agora crie uma senha ou toque em Usar sem senha.'); }); };
F.setup = async d => {
  if (d.a !== d.b) throw new Error('Os valores não são iguais.');
  if (d.a.length < 6) throw new Error('Use pelo menos 6 caracteres.');
  const state = pendingRestore ? migrate(pendingRestore) : emptyState();
  await V.create(d.a, state); app.protected = true; pendingRestore = null; location.hash = 'familia'; enter(state);
};
A.setupOpen = async () => {
  if (await V.exists()) return lockScreen();
  const state = pendingRestore ? migrate(pendingRestore) : emptyState();
  await V.createOpen(state); app.protected = false; pendingRestore = null; location.hash = 'familia'; enter(state);
};
F.unlock = async d => {
  if (fails >= 5) await new Promise(r => setTimeout(r, Math.min(30000, 2000 * (fails - 4))));
  let state;
  try { state = await V.unlock(d.pin); }
  catch (e) { if (e.name === 'OperationError') { fails++; throw new Error('PIN ou senha incorreto.'); } throw new Error('Não foi possível abrir os dados: ' + e.message); }
  fails = 0; enter(state);
};
A.bioIn = async () => { try { enter(await V.bioUnlock()); } catch { toast('Não foi possível usar a biometria. Entre com o PIN.', 'red'); } };
A.forgot = () => { const d = $('#modal'); d.className = ''; d.innerHTML = `<div class="mhead"><h2>Esqueci o PIN</h2><button class="icon" data-act="close" aria-label="Fechar">✕</button></div><div class="mbody"><p>Os dados são criptografados com o PIN, então ele não pode ser recuperado. Você pode apagar tudo e restaurar um backup (com a senha do backup).</p><form data-form="forgot">${field('Digite APAGAR para confirmar', '<input name="w" required autocomplete="off">')}<div class="row end"><button class="danger">Apagar dados deste aparelho</button></div></form></div>`; d.showModal(); };
F.forgot = async d => { if (d.w.trim().toUpperCase() !== 'APAGAR') throw new Error('Digite APAGAR.'); await V.wipe(); closeModal(); lockScreen(); };

if (globalThis.MVF_PREVIEW) startPreview();
else {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  lockScreen();
}

/* prévia: só demonstração, em memória; funciona em quadros isolados (sem armazenamento nem envio de formulários) */
function startPreview() {
  A.demoOff = () => toast('Esta é a prévia: ela usa só dados fictícios. Para usar seus dados, abra o app completo.');
  document.addEventListener('click', e => {
    const b = e.target.closest('form[data-form] button:not([type=button]):not([data-act])'); if (!b) return;
    e.preventDefault(); if (b.form.reportValidity()) b.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  A.demoOn();
}
