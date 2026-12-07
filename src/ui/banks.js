import { app, ui, A, F, C, P, E, V, esc, uid, today, ym, sum, fmtMoney as $m, fmtDate, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, needMoney, inputMoney, parseMoney, empty, stat, logo, txList, byDateDesc, tabs } from './core.js';
import { monthEnd, addDays, addMonths, MONTHS } from '../util.js';
import { BANKS } from '../parsers.js';
import { barChart, lineChart, donut } from './charts.js';
import { buckets } from './home.js';

export const ACC_TYPES = [['corrente', 'Conta corrente'], ['pagamento', 'Conta de pagamento / digital'], ['poupanca', 'Poupança'], ['investimento', 'Investimentos'], ['salario', 'Conta salário'], ['dinheiro', 'Dinheiro em espécie']];
const LOGOS = ['', '🏦', '💜', '🧡', '💙', '💚', '❤️', '💛', '🖤', '💵', '🐷', '📈'];

P.bancos = () => {
  const S = app.S, id = S.accounts.some(a => a.id === ui.bank) ? ui.bank : 'all';
  const head = `<div class="between"><h1>Meus bancos</h1><button class="primary" data-act="editAcc">➕ Nova conta</button></div>`;
  if (!S.accounts.length) return head + empty('🏦', 'Cadastre uma conta, ou importe um extrato e o app cria a conta para você.', '<button data-act="go" data-to="extratos">Importar extrato</button>');
  const chips = `<div class="chips scroll"><button class="${id === 'all' ? 'on' : ''}" data-act="pickBank" data-id="all">🌐 Visão geral</button>${S.accounts.map(a => `<button class="${id === a.id ? 'on' : ''}" data-act="pickBank" data-id="${a.id}">${logo(a)} ${esc(a.name)}</button>`).join('')}</div>`;
  return head + chips + (id === 'all' ? overview() : detail(S.accounts.find(a => a.id === id)));
};
A.pickBank = el => { ui.bank = el.dataset.id; render(); };
A.openBank = el => { ui.bank = el.dataset.id; go('bancos'); };

function overview() {
  const S = app.S, list = E.enrich(S), real = list.filter(t => !['transfer'].includes(t.k));
  const inTot = sum(real.filter(t => !t.cardId && t.amount > 0), t => t.amount), outTot = -sum(real.filter(t => !t.cardId && t.amount < 0), t => t.amount);
  const T = E.totals(list);
  return `<div class="stats">${stat('Saldo total', $m(E.totalBalance(S, today())))}${stat('Total de entradas', $m(inTot), 'in', 'sem transferências próprias')}${stat('Total de saídas', $m(outTot), 'out', 'sem transferências próprias')}${stat('Tarifas', $m(T.fees), 'warn')}${stat('Rendimentos', $m(T.yields), 'res')}</div>
  <div class="grid3">${S.accounts.map(a => `<button class="card bank" style="--c:${esc(a.color)}" data-act="pickBank" data-id="${a.id}">${logo(a)}<span><b>${esc(a.name)}</b><small>${ACC_TYPES.find(t => t[0] === a.type)?.[1] || ''}</small><strong class="num">${$m(E.accountBalance(S, a, today()))}</strong></span></button>`).join('')}</div>
  <section class="card"><h2>Gastos por categoria, todo o histórico</h2>${donut(E.byCategory(list)) || empty('📭', 'Sem despesas ainda.')}</section>
  <section class="card"><h2>Movimentações recentes</h2>${txList([...list].sort(byDateDesc), 10)}</section>`;
}
function detail(a) {
  const S = app.S, list = E.enrich(S).filter(t => t.accountId === a.id && !t.cardId);
  const valid = list.filter(t => !a.initialDate || t.date >= a.initialDate);
  const inT = sum(valid.filter(t => t.amount > 0), t => t.amount), outT = -sum(valid.filter(t => t.amount < 0), t => t.amount);
  const T = E.totals(list), cards = S.cards.filter(c => c.accountId === a.id);
  const points = [...Array(6)].map((_, i) => { const m = addMonths(ym(today()), i - 5); const d = m === ym(today()) ? today() : monthEnd(m); return { label: `${fmtDate(d)}`, short: MONTHS[+m.slice(5) - 1].slice(0, 3), v: E.accountBalance(S, a, d) }; });
  const fees = list.filter(t => t.method === 'tarifa' || t.sub === 'tarifas-bancarias'), yields = list.filter(t => t.k === 'income' && (t.method === 'rendimento' || t.sub === 'rendimentos'));
  return `<section class="card bank-head" style="--c:${esc(a.color)}">${logo(a)}<div><h2>${esc(a.name)}</h2><small>${ACC_TYPES.find(t => t[0] === a.type)?.[1]} · última atualização: ${a.updatedAt ? new Date(a.updatedAt).toLocaleString('pt-BR') : 'ainda sem importação'}</small></div>
  <div class="row"><button data-act="editAcc" data-id="${a.id}">✏️ Editar</button><button data-act="adjBal" data-id="${a.id}">⚖️ Corrigir saldo</button><button data-act="newTx" data-acc="${a.id}">➕ Lançamento</button></div></section>
  <div class="stats">${stat('Saldo atualizado', $m(E.accountBalance(S, a, today())))}${stat('Saldo inicial', $m(a.initialBalance || 0), '', a.initialDate ? 'a partir de ' + fmtDate(a.initialDate) : 'antes do 1º lançamento')}${stat('Total de entradas', $m(inT), 'in', 'inclui transferências')}${stat('Total de saídas', $m(outT), 'out', 'inclui transferências')}${stat('Tarifas', $m(T.fees), 'warn', `${fees.length} lançamento(s)`)}${stat('Rendimentos', $m(T.yields), 'res', `${yields.length} lançamento(s)`)}</div>
  <div class="cols"><section class="card"><h2>Saldo nos últimos 6 meses</h2>${lineChart(points, 'in', S.settings.hideValues)}</section><section class="card"><h2>Gastos por categoria</h2>${donut(E.byCategory(list), false) || empty('📭', 'Sem despesas nesta conta.')}</section></div>
  <section class="card"><div class="between"><h2>Cartões vinculados</h2><button data-act="editCard" data-acc="${a.id}">➕ Cartão</button></div>${cards.length ? `<div class="chips">${cards.map(c => `<button data-act="openCard" data-id="${c.id}">💳 ${esc(c.name)}</button>`).join('')}</div>` : '<p class="muted">Nenhum cartão vinculado.</p>'}</section>
  ${fees.length ? `<section class="card"><h2>Tarifas bancárias</h2>${txList(fees.sort(byDateDesc), 8)}</section>` : ''}${yields.length ? `<section class="card"><h2>Rendimentos</h2>${txList(yields.sort(byDateDesc), 8)}</section>` : ''}
  <section class="card"><div class="between"><h2>Histórico</h2><button data-act="bankHistory" data-id="${a.id}">Ver com filtros</button></div>${txList(list.sort(byDateDesc), 20)}</section>`;
}
A.bankHistory = el => { ui.tx = { q: '', account: el.dataset.id, cat: '', type: '', from: '', to: '', n: 60 }; ui.extTab = 'lista'; go('extratos'); };

A.editAcc = el => {
  const a = app.S.accounts.find(x => x.id === el?.dataset.id) || { type: 'corrente', color: '#047857', logo: '', initialBalance: 0 };
  ui.logoData = a.logo?.startsWith('data:') ? a.logo : '';
  modal(a.id ? 'Editar conta' : 'Nova conta', `<form data-form="acc" data-id="${a.id || ''}">
  ${field('Nome', inp('name', a.name || '', 'text', 'required list="banklist" maxlength="40" data-change="bankName"'))}<datalist id="banklist">${BANKS.map(b => `<option value="${b.name}">`).join('')}</datalist>
  <div class="grid2">${field('Tipo de conta', sel('type', ACC_TYPES, a.type))}${field('Cor', inp('color', a.color, 'color'))}
  ${field('Logotipo: ícone ou iniciais', sel('logo', LOGOS.map(l => [l, l || 'Iniciais do nome']), a.logo?.startsWith('data:') ? '' : a.logo))}${field('…ou envie a imagem do logotipo', '<input type="file" accept="image/png,image/jpeg,image/webp" data-change="logoFile">', ui.logoData ? 'Há uma imagem salva.' : '')}
  ${field('Saldo inicial (R$)', mny('initialBalance', a.initialBalance), 'Saldo antes do primeiro lançamento. Use “-” se negativo.')}${field('Contar lançamentos a partir de (opcional)', inp('initialDate', a.initialDate || '', 'date'))}</div>
  <div class="row end">${a.id ? `<button type="button" class="danger-text" data-act="delAcc" data-id="${a.id}">Excluir conta</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
C.bankName = el => { const b = BANKS.find(b => b.name === el.value); if (b) el.form.color.value = b.color; };
C.logoFile = el => {
  const file = el.files[0]; if (!file) return;
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 96; const s = Math.min(img.width, img.height); c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96); ui.logoData = c.toDataURL('image/png'); URL.revokeObjectURL(url); toast('Logotipo carregado. Toque em Salvar.'); };
  img.onerror = () => toast('Não foi possível ler esta imagem.', 'red');
  img.src = url;
};
F.acc = (d, form) => {
  let a = app.S.accounts.find(x => x.id === form.dataset.id);
  const bal = d.initialBalance.trim() ? needMoney(d.initialBalance, 'o saldo inicial', true) : 0;
  if (!a) { a = { id: uid(), updatedAt: null }; app.S.accounts.push(a); ui.bank = a.id; }
  const known = BANKS.find(b => b.name.toLowerCase() === d.name.trim().toLowerCase());
  Object.assign(a, { name: d.name.trim(), bank: known?.name || a.bank || d.name.trim(), type: d.type, color: d.color, logo: d.logo || ui.logoData || '', initialBalance: bal, initialDate: d.initialDate || null });
  closeModal(); commit('Conta salva.');
};
A.adjBal = el => { const a = app.S.accounts.find(x => x.id === el.dataset.id); modal('Corrigir saldo', `<form data-form="adj" data-id="${a.id}"><p>Informe o saldo que o app do banco mostra hoje. O saldo inicial será ajustado, sem criar receita ou despesa.</p>${field('Saldo atual (R$)', mny('v', E.accountBalance(app.S, a, today()), 'required'))}<div class="row end"><button class="primary">Ajustar</button></div></form>`); };
F.adj = (d, form) => { const a = app.S.accounts.find(x => x.id === form.dataset.id); a.initialBalance = (a.initialBalance || 0) + needMoney(d.v, 'o saldo', true) - E.accountBalance(app.S, a, today()); closeModal(); commit('Saldo ajustado.'); };
A.delAcc = el => {
  const S = app.S, id = el.dataset.id, ids = S.transactions.filter(t => t.accountId === id && !t.cardId).map(t => t.id);
  confirmBox('Excluir conta', `A conta e suas ${ids.length} movimentações serão excluídas definitivamente.`, 'Excluir conta', () => {
    E.deleteTx(S, ids);
    S.accounts = S.accounts.filter(a => a.id !== id);
    S.cards.forEach(c => { if (c.accountId === id) c.accountId = null; });
    S.transactions.forEach(t => { if (t.accountId === id) t.accountId = null; });
    S.recurring.forEach(r => { if (r.accountId === id) r.accountId = null; });
    ui.bank = 'all'; commit('Conta excluída.');
  });
};
