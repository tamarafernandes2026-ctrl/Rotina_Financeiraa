import { uid, norm, esc, sum, today, ym, fmtMoney, fmtDate, fmtMonth, parseMoney, addMonths } from '../util.js';
import * as E from '../engine.js';
import * as V from '../vault.js';
import * as FM from '../family.js';
export { FM, uid, norm, esc, sum, today, ym, fmtMoney, fmtDate, fmtMonth, parseMoney, addMonths, E, V };

export const app = { S: null, demo: false, real: null };
export const ui = { route: 'inicio', period: 'mes', anchor: today(), custom: [today().slice(0, 8) + '01', today()] };
export const A = {}, F = {}, C = {}, P = {}; // ações, formulários, mudanças, páginas
export const $ = (s, r = document) => r.querySelector(s);

export const mask = h => app.S?.settings.hideValues ? String(h).replace(/-?R\$\s?[\d.]+(,\d{2})?/g, 'R$ ••••') : String(h);
export const money = c => fmtMoney(c);
export const signed = c => `<span class="num ${c > 0 ? 'in' : c < 0 ? 'out' : ''}">${c > 0 ? '+' : ''}${fmtMoney(c)}</span>`;
export const inputMoney = c => c || c === 0 ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '';

export const hooks = { afterSave: null };
export async function persist() {
  if (app.demo || !app.S) return;
  try { await V.save(app.S); hooks.afterSave?.(); }
  catch (e) { toast('Não foi possível salvar neste aparelho: ' + (e?.message || e) + '. Faça um backup agora.', 'red'); }
}
export function commit(msg) { persist(); render(); if (msg) toast(msg); }

let renderFn = () => {};
export const setRenderer = f => renderFn = f;
export const render = () => renderFn();
export function go(route) { if (location.hash === '#' + route) { ui.route = route; render(); } else location.hash = route; }

export function toast(msg, level = '') {
  const box = $('#toasts'); if (!box) return;
  const d = document.createElement('div'); d.className = 'toast ' + level; d.textContent = mask(msg);
  [...box.children].filter(c => c.textContent === d.textContent).forEach(c => c.remove());
  box.append(d); setTimeout(() => d.remove(), level ? 8000 : 4000);
}

export function modal(title, body, opts = {}) {
  let d = $('#modal');
  d.className = opts.wide ? 'wide' : '';
  d.innerHTML = `<div class="mhead"><h2>${esc(title)}</h2><button class="icon" data-act="close" aria-label="Fechar">✕</button></div><div class="mbody">${mask(body)}</div>`;
  if (!d.open) d.showModal();
  d.querySelector('.mbody').scrollTop = 0;
}
export const closeModal = () => { const d = $('#modal'); if (d?.open) d.close(); if (d) d.innerHTML = ''; };
export function confirmBox(title, text, okLabel, onOk, danger = true) {
  A.confirmOk = () => { closeModal(); onOk(); };
  modal(title, `<p>${esc(text)}</p><div class="row end"><button data-act="close">Voltar</button><button class="${danger ? 'danger' : 'primary'}" data-act="confirmOk">${esc(okLabel)}</button></div>`);
}

/* campos */
export const field = (label, input, hint = '') => `<label class="field"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ''}</label>`;
export const inp = (name, value = '', type = 'text', extra = '') => `<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
export const mny = (name, value, extra = '') => `<input name="${name}" inputmode="decimal" placeholder="0,00" value="${value || value === 0 ? inputMoney(value) : ''}" ${extra}>`;
export const sel = (name, opts, value, extra = '') => `<select name="${name}" ${extra}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
export const check = (name, label, on, extra = '') => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''} ${extra}><span>${label}</span></label>`;
export const accountOpts = (empty) => [...(empty !== undefined ? [['', empty]] : []), ...app.S.accounts.map(a => [a.id, a.name])];
export function catOpts(empty = 'Sem categoria') {
  return [['', empty], ...app.S.categories.flatMap(c => [[c.id + '/', `${c.icon} ${c.name}`], ...c.subs.map(s => [`${c.id}/${s.id}`, `   ${c.name} › ${s.name}`])])];
}
export const catVal = t => t.cat ? `${t.cat}/${t.sub || ''}` : '';
export const splitCat = v => { const [c, s] = String(v || '').split('/'); return { cat: c || null, sub: s || null }; };
export function needMoney(v, what = 'o valor', allowZero = false) {
  const c = parseMoney(v);
  if (c === null || (!allowZero && c === 0)) throw new Error(`Informe ${what} em reais, por exemplo 150,00.`);
  return c;
}

export const ownerOpts = (empty = 'Não identificado') => [['', empty], ...app.S.family.members.map(m => [m.id, m.name]), ['shared', 'Compartilhada (todos)']];
export const accName = id => app.S.accounts.find(a => a.id === id)?.name || '—';
export const cardName = id => app.S.cards.find(a => a.id === id)?.name || 'Cartão';
export const catInfo = id => E.catOf(app.S, id) || { name: 'Sem categoria', icon: '❓', color: '#9aa5a0' };
export const logo = a => `<span class="logo" style="background:${esc(a.color || '#047857')}">${a.logo?.startsWith('data:image/') ? `<img src="${esc(a.logo)}" alt="">` : esc(a.logo || (a.name || '?').slice(0, 2).toUpperCase())}</span>`;
export const empty = (icon, text, action = '') => `<div class="empty"><div class="big">${icon}</div><p>${text}</p>${action}</div>`;
export const stat = (label, value, cls = '', sub = '', act = '') => `<${act ? 'button' : 'div'} class="stat ${cls}" ${act}><span class="lbl">${label}</span><strong class="num">${value}</strong>${sub ? `<small>${sub}</small>` : ''}</${act ? 'button' : 'div'}>`;
export const bar = (pct, cls = '') => `<div class="bar ${cls}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
export const tabs = (key, items, current) => `<div class="tabs" role="tablist">${items.map(([v, l]) => `<button role="tab" aria-selected="${v === current}" class="${v === current ? 'on' : ''}" data-act="tab" data-key="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
A.tab = el => { ui[el.dataset.key] = el.dataset.v; render(); };
A.close = () => closeModal();

/* instalação como aplicativo */
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const installButton = () => !globalThis.MVF_PREVIEW && location.protocol.startsWith('http') && !installed() ? '<button class="lg" type="button" data-act="install">📲 Instalar no celular</button>' : '';
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
window.addEventListener('appinstalled', () => { installEvent = null; toast('App instalado. Abra pelo ícone na tela inicial.'); });
A.install = async () => {
  if (installEvent) { const e = installEvent; installEvent = null; e.prompt(); await e.userChoice; return; }
  modal('Instalar no celular', '<p><b>Android (Chrome):</b> toque no menu ⋮ e escolha “Instalar app” ou “Adicionar à tela inicial”.</p><p><b>iPhone (Safari):</b> toque em Compartilhar e escolha “Adicionar à Tela de Início”.</p><p>Se o app já estiver instalado, abra pelo ícone. Se você abriu este link dentro de outro aplicativo, abra-o direto no navegador.</p>');
};
A.go = el => { closeModal(); go(el.dataset.to); };

export function download(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

export function txRow(t, opts = {}) {
  const c = catInfo(t.cat), k = t.k;
  const tag = k === 'transfer' ? ['🔄', 'Transferência própria'] : k === 'reserve' ? ['🐷', 'Reserva'] : k === 'redeem' ? ['↩️', 'Resgate'] : k === 'cardpayment' ? ['💳', 'Pagamento de fatura'] : k === 'cardcredit' ? ['💳', 'Crédito no cartão'] : [t.cat ? c.icon : '❓', E.catLabel(app.S, t)];
  const cls = k === 'income' ? (t.gigIds?.length || t.sub === 'renda-extra' ? 'extra' : 'in') : k === 'expense' ? 'out' : k === 'reserve' || k === 'redeem' ? 'res' : k === 'refund' ? 'in' : 'neutral';
  return `<button class="tx" data-act="editTx" data-id="${t.id}"><span class="ico" style="--c:${esc(c.color)}">${tag[0]}</span>
  <span class="mid"><b>${esc(t.desc)}</b><small>${fmtDate(t.date)}${t.time ? ' ' + esc(t.time) : ''} · ${esc(tag[1])} · ${esc(t.cardId ? cardName(t.cardId) : accName(t.accountId))}${t.amount < 0 && (t.cardId || t.owner) && k === 'expense' ? ` · 👤 ${esc(FM.ownerLabel(app.S, t))}` : ''}</small></span>
  <span class="num ${cls}">${t.amount > 0 ? '+' : ''}${fmtMoney(t.amount)}</span></button>`;
}
export const txList = (list, n = 50) => list.length ? `<div class="list">${list.slice(0, n).map(t => txRow(t)).join('')}</div>` : empty('🧾', 'Nenhuma movimentação aqui.');
export const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '');
