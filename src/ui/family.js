import { app, ui, A, F, C, P, E, FM, mask, esc, uid, norm, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, check, ownerOpts, needMoney, parseMoney, empty, stat, bar, tabs, txList, txRow, download } from './core.js';
import { ruleKey } from '../classify.js';
import { barChart } from './charts.js';
import { getMe, setMe } from './cloud.js';
import { merchantName } from '../classify.js';

const mon = () => ui.famMonth ||= (() => {
  const now = ym(today()), last = FM.familyTx(list()).map(t => t.ref).filter(r => r <= today()).sort().pop();
  return FM.familyTx(list()).some(t => t.ref.startsWith(now)) || !last ? now : ym(last);
})();
const tab = () => ui.famTab ||= (getMe() ? 'pessoas' : 'resumo');
const F_ = () => app.S.family;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const pctTxt = v => String(Math.round(v * 100) / 100).replace('.', ',');
const lvBadge = l => `<span class="badge lv-${l.key}">${l.icon} ${esc(l.label)}</span>`;
const barCls = l => ({ green: '', yellow: 'yellow', orange: 'orange', red: 'red' }[l.key]);
const avatar = m => `<span class="avatar" style="background:${esc(m.color || '#047857')}">${esc((m.name || '?').slice(0, 1).toUpperCase())}</span>`;
const list = () => E.enrich(app.S);
const unidCount = () => FM.unidentified(app.S, list()).length;

P.familia = () => {
  const S = app.S, t = tab(), n = unidCount();
  const T = [['resumo', '👪 Resumo'], ['pessoas', '👤 Por pessoa'], ['agua', '💧 Água e luz'], ['naoid', `❓ Não identificadas${n ? ` <em>${n}</em>` : ''}`], ['config', '⚙️ Ajustes']];
  const meSel = `<label class="inline">Você é <select data-change="famMe" aria-label="Quem é você">${[['', 'escolher…'], ...S.family.members.map(m => [m.id, m.name])].map(([v, l]) => `<option value="${esc(v)}" ${v === getMe() ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  return `${meSel}<div class="between"><h1>Controle familiar</h1><button class="primary" data-act="go" data-to="extratos">📥 Importar extrato ou fatura</button></div>${tabs('famTab', T, t)}${t === 'resumo' ? resumo() : t === 'pessoas' ? pessoas() : t === 'agua' ? agua() : t === 'naoid' ? naoid() : config()}`;
};
const monthNav = () => `<div class="monthnav"><button data-act="famMonth" data-d="-1" aria-label="Mês anterior">◀</button><strong>${cap(fmtMonth(mon()))}</strong><button data-act="famMonth" data-d="1" aria-label="Próximo mês">▶</button></div>`;
C.famMe = el => { setMe(el.value); ui.famPerson = el.value || ui.famPerson; render(); };
A.famMonth = el => { ui.famMonth = addMonths(mon(), +el.dataset.d); render(); };
A.famGo = el => { ui.famTab = el.dataset.tab; if (el.dataset.id) ui.famPerson = el.dataset.id; render(); window.scrollTo(0, 0); };

/* ---------- resumo ---------- */
function resumo() {
  const S = app.S, m = mon(), d = FM.monthData(S, list(), m), F = F_();
  if (!F.members.length) return empty('👪', 'Cadastre os familiares que usam o cartão.', '<button class="primary" data-act="famMember">➕ Adicionar pessoa</button>');
  const hist = FM.history(S, list(), 6, m);
  const cats = FM.byFamCat(S, [...d.people.flatMap(p => [...p.buys, ...p.fixed]), ...d.unid, ...d.sharedTx]);
  const catMax = Math.max(1, ...cats.map(c => c.total));
  return `${monthNav()}
  <div class="stats">${stat('Total gasto pela família', $m(d.total), 'out', 'compras, contas fixas, água e luz')}${stat('Fatura do cartão', $m(d.invoice), '', d.invoices.length ? d.invoices.map(x => esc(x.c.name)).join(', ') : 'sem fatura importada')}${stat('Contas fixas', $m(d.fixedTotal), '', 'Apple, Pet Love, Total Pass…')}${stat('Água e luz', $m(d.billShares), 'res', 'parcelas divididas')}${stat('Compras não identificadas', $m(d.unidSum), d.unid.length ? 'warn' : '', `${d.unid.length} compra(s)`, 'data-act="famGo" data-tab="naoid"')}${stat('Acima do limite', String(d.over.length), d.over.length ? 'out' : '', d.over.length ? d.over.map(p => esc(p.m.name)).join(', ') : 'ninguém')}</div>
  ${d.over.length || d.people.some(p => p.level.key === 'orange' || p.level.key === 'yellow') ? `<section class="card">${d.people.filter(p => p.level.key !== 'green').sort((a, b) => b.level.pct - a.level.pct).map(p => `<p class="note ${p.level.key === 'red' ? 'red' : 'yellow'}">${p.level.icon} <b>${esc(p.m.name)}</b>: ${p.level.key === 'red' ? `passou ${$m(p.excess)} do limite de ${$m(p.limit)}` : `usou ${Math.round(p.level.pct)}% do limite (${$m(p.used)} de ${$m(p.limit)})`}.</p>`).join('')}</section>` : ''}
  <div class="grid2">${d.people.map(p => `<button class="card famcard lv-${p.level.key}" data-act="famGo" data-tab="pessoas" data-id="${p.m.id}">
    <span class="between"><span class="who">${avatar(p.m)}<b>${esc(p.m.name)}</b></span>${lvBadge(p.level)}</span>
    ${bar(p.level.pct, barCls(p.level))}
    <span class="between"><span>Gasto <b class="num">${$m(p.used)}</b></span><span>${p.excess ? `Excedente <b class="num out">${$m(p.excess)}</b>` : `Restante <b class="num res">${$m(p.remaining)}</b>`}</span></span>
    <small>Limite ${$m(p.limit)} · compras ${$m(p.buy)} · contas fixas ${$m(p.fixedTotal)} · água e luz ${$m(p.share)}${F.limitIncludesShared ? ' (no limite)' : ''}</small></button>`).join('')}</div>
  <section class="card"><h2>Por categoria</h2>${cats.length ? cats.map(c => `<div class="catrow"><span>${c.cat.icon} ${esc(c.cat.name)} <small>${c.n}</small></span><span class="num">${$m(c.total)}</span>${bar(c.total / catMax * 100)}</div>`).join('') : '<p class="muted">Sem compras de familiares neste mês.</p>'}</section>
  <section class="card"><h2>Histórico por mês</h2>${barChart(hist.map(h => ({ label: h.m.slice(5) + '/' + h.m.slice(2, 4), full: fmtMonth(h.m), values: [h.d.spent + h.d.unidSum, h.d.sharedTotal] })), [{ name: 'Compras e contas fixas', cls: 'out' }, { name: 'Compartilhadas', cls: 'extra' }], app.S.settings.hideValues)}
  <div class="tablewrap"><table><tr><th>Mês</th>${F.members.map(x => `<th>${esc(x.name)}</th>`).join('')}<th>Fatura</th></tr>${hist.map(h => `<tr><td>${fmtMonth(h.m).replace(' de ', '/')}</td>${h.d.people.map(p => `<td class="num ${p.level.key === 'red' ? 'out' : ''}">${$m(p.used)}</td>`).join('')}<td class="num">${$m(h.d.invoice)}</td></tr>`).join('')}</table></div>
  <button data-act="famCsv">⬇️ Baixar resumo do mês (CSV)</button></section>
  <p class="muted">Pagamento de fatura e transferências entre contas não entram aqui como gasto: só as compras de cada pessoa.</p>`;
}
A.famCsv = () => {
  const S = app.S, d = FM.monthData(S, list(), mon());
  const rows = [['Pessoa', 'Limite', 'Compras', 'Contas fixas', 'Água e luz', 'Total usado', 'Restante', 'Excedente'], ...d.people.map(p => [p.m.name, p.limit, p.buy, p.fixedTotal, p.share, p.used, p.remaining, p.excess].map((v, i) => i ? (v / 100).toFixed(2).replace('.', ',') : v)), ['Não identificadas', '', '', '', '', (d.unidSum / 100).toFixed(2).replace('.', ','), '', '']];
  download(`familia-${mon()}.csv`, '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
};

/* ---------- por pessoa ---------- */
function pessoas() {
  const S = app.S, F = F_(), m = mon();
  if (!F.members.length) return empty('👤', 'Nenhuma pessoa cadastrada.', '<button class="primary" data-act="famMember">➕ Adicionar pessoa</button>');
  if (!F.members.some(x => x.id === ui.famPerson)) ui.famPerson = F.members.some(x => x.id === getMe()) ? getMe() : F.members[0].id;
  const L = list(), d = FM.monthData(S, L, m), p = d.per[ui.famPerson], life = FM.lifetime(S, L, p.m.id), inst = FM.installmentsOf(L, p.m.id);
  const cats = FM.byFamCat(S, [...p.buys, ...p.fixed]), catMax = Math.max(1, ...cats.map(c => c.total));
  const notes = L.filter(t => t.owner === p.m.id && t.ownerNote).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const all = L.filter(t => t.owner === p.m.id && (t.k === 'expense' || t.k === 'refund')).sort((a, b) => b.date.localeCompare(a.date));
  const hist = FM.history(S, L, 6, m).map(h => ({ m: h.m, p: h.d.per[p.m.id] }));
  const fixedRows = p.m.fixed.map(f => { const hit = p.fixed.filter(t => t.fixedId === f.id); return `<li><span>📌 <b>${esc(f.name)}</b>${f.amount ? ` <small>esperado ${$m(f.amount)}</small>` : ''}</span><span class="num">${hit.length ? $m(sum(hit, t => -t.amount)) : '<small>não apareceu neste mês</small>'}</span></li>`; }).join('');
  return `<div class="chips">${F.members.map(x => `<button class="${x.id === p.m.id ? 'on' : ''}" data-act="famGo" data-tab="pessoas" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>${monthNav()}
  <section class="card famcard lv-${p.level.key}"><div class="between"><span class="who">${avatar(p.m)}<h2>${esc(p.m.name)}</h2></span>${lvBadge(p.level)}</div>${bar(p.level.pct, barCls(p.level))}
  <div class="stats">${stat('Total devido no mês', $m(p.total + p.share), '', 'compras, fixas, água e luz')}${stat('Gasto no limite', $m(p.used))}${stat('Limite', $m(p.limit), '', '', `data-act="famMember" data-id="${p.m.id}"`)}${stat(p.excess ? 'Excedente' : 'Restante', $m(p.excess || p.remaining), p.excess ? 'out' : 'res')}${stat('Acumulado (todos os meses)', $m(life.buy + life.fixed + life.shares), '', `compras ${$m(life.buy)} · fixas ${$m(life.fixed)} · água/luz ${$m(life.shares)}`)}</div></section>
  <section class="card"><h2>Contas fixas</h2>${p.m.fixed.length ? `<ul class="plainlist">${fixedRows}</ul>` : '<p class="muted">Nenhuma conta fixa. Cadastre em Ajustes para vincular automaticamente.</p>'}
  <button data-act="famMember" data-id="${p.m.id}">✏️ Editar contas fixas</button></section>
  ${p.shares.length ? `<section class="card"><h2>Água e luz do mês</h2><ul class="plainlist">${p.shares.map(s => `<li><span>${FM.BILL_KINDS[s.bill.kind][0]} ${FM.BILL_KINDS[s.bill.kind][1]} <small>vence ${fmtDate(s.bill.due)}</small></span><span class="num">${$m(s.amount)}</span></li>`).join('')}</ul></section>` : ''}
  <section class="card"><h2>Categorias do mês</h2>${cats.length ? cats.map(c => `<div class="catrow"><span>${c.cat.icon} ${esc(c.cat.name)} <small>${c.n}</small></span><span class="num">${$m(c.total)}</span>${bar(c.total / catMax * 100)}</div>`).join('') : '<p class="muted">Nada neste mês.</p>'}</section>
  <section class="card"><h2>Compras de ${esc(fmtMonth(m))}</h2>${txList([...p.buys, ...p.fixed].sort((a, b) => b.date.localeCompare(a.date)), 80)}</section>
  ${inst.length ? `<section class="card"><h2>Parcelas em andamento</h2><ul class="plainlist">${inst.map(i => `<li><span>${esc(i.name)} <small>${i.n}/${i.total}${i.lastMonth ? ' · até ' + fmtMonth(i.lastMonth) : ''}</small></span><span class="num">${$m(i.value)} <small>× ${i.left}</small></span></li>`).join('')}</ul><p class="muted">Ainda a pagar: <b class="num">${$m(sum(inst, i => i.value * i.left))}</b></p></section>` : ''}
  ${notes.length ? `<section class="card"><h2>Observações</h2><ul class="plainlist">${notes.map(t => `<li><span>${esc(t.desc)} <small>${fmtDate(t.date)}</small><br><small>“${esc(t.ownerNote)}”</small></span><span class="num">${$m(-t.amount)}</span></li>`).join('')}</ul></section>` : ''}
  <section class="card"><h2>Histórico dos últimos meses</h2><div class="tablewrap"><table><tr><th>Mês</th><th>Compras</th><th>Fixas</th><th>Água/luz</th><th>Total</th></tr>${hist.map(h => `<tr><td>${h.m.slice(5)}/${h.m.slice(0, 4)}</td><td class="num">${$m(h.p.buy)}</td><td class="num">${$m(h.p.fixedTotal)}</td><td class="num">${$m(h.p.share)}</td><td class="num"><b>${$m(h.p.total + h.p.share)}</b></td></tr>`).join('')}</table></div>
  <p class="muted">${all.length} compra(s) no histórico completo desta pessoa.</p></section>`;
}

/* ---------- não identificadas ---------- */
function naoid() {
  const S = app.S, items = FM.unidentified(S, list()).sort((a, b) => b.date.localeCompare(a.date));
  if (!items.length) return empty('🎉', 'Todas as compras têm responsável.');
  const g = {};
  for (const t of items) (g[ruleKey(t.desc) || norm(t.desc)] ||= []).push(t);
  const groups = Object.entries(g).sort((a, b) => sum(b[1], t => -t.amount) - sum(a[1], t => -t.amount));
  const me = getMe(), more = (ui.famNidN ||= 40);
  const rows = items.slice(0, more).map(t => `<li class="nid"><span><b>${esc(merchantName(t.desc))}</b><br><small>${fmtDate(t.date)} · ${FM.famCatOf(S, t).cat.icon} ${esc(FM.famCatOf(S, t).cat.name)}<br>${esc(t.desc)}</small></span><span class="right"><b class="num out">${$m(-t.amount)}</b><br>${sel('o', ownerOpts('Quem comprou?'), '', `data-change="famAssignOne" data-id="${t.id}" aria-label="Quem comprou"`)}<br><button data-act="famMine" data-id="${t.id}">Essa compra é minha</button></span></li>`).join('');
  return `${me ? '' : '<p class="note yellow">Escolha “Você é” no alto da página para marcar as compras no seu nome.</p>'}<section class="card"><ul class="plainlist">${rows}</ul>${items.length > more ? `<button class="wideb" data-act="famMoreNid">Mostrar mais (${items.length - more})</button>` : ''}</section>
  <h2>Atribuir várias de uma vez</h2><details open><summary>Por estabelecimento</summary><p class="muted">Escolha o responsável uma vez: o app usa a mesma escolha nas compras parecidas, hoje e nas próximas importações.</p>
  <p><b>${items.length}</b> compra(s) · <b class="num out">${$m(sum(items, t => -t.amount))}</b></p>
  <div class="grid2">${groups.slice(0, 50).map(([k, l]) => `<div class="card pend"><b>${esc(l[0].desc)}</b><small>${l.length} compra(s) · ${$m(sum(l, t => -t.amount))} · última ${fmtDate(l[0].date)}</small>
  ${sel('o', ownerOpts('Escolher responsável…'), '', `data-change="famAssign" data-key="${esc(k)}" aria-label="Responsável"`)}
  <details><summary>Ver compras</summary><div class="list">${l.slice(0, 8).map(t => txRow(t)).join('')}</div></details></div>`).join('')}</div>
  ${groups.length > 50 ? `<p class="muted">Mostrando 50 de ${groups.length} grupos.</p>` : ''}</details>`;
}
A.famMoreNid = () => { ui.famNidN += 40; render(); };
A.famMine = el => {
  const S = app.S, t = S.transactions.find(x => x.id === el.dataset.id), me = getMe();
  if (!me) return toast('Escolha quem é você no alto da página.', 'red');
  if (!t) return;
  if (t.owner) return toast(`Esta compra já foi identificada por ${t.owner === 'shared' ? 'compartilhada' : FM.member(S, t.owner)?.name || 'outra pessoa'}.`, 'red');
  FM.setOwner(S, t, me, 'manual'); FM.learnOwner(S, t, me);
  commit('Compra adicionada ao seu nome.');
};
C.famAssignOne = el => {
  const S = app.S, t = S.transactions.find(x => x.id === el.dataset.id), owner = el.value; if (!t || !owner) return;
  FM.setOwner(S, t, owner, 'manual'); if (owner !== 'shared') FM.learnOwner(S, t, owner);
  commit(`Compra atribuída a ${owner === 'shared' ? 'compras compartilhadas' : FM.member(S, owner)?.name}.`);
};
C.famAssign = el => {
  const S = app.S, key = el.dataset.key, owner = el.value; if (!owner) return;
  const l = FM.unidentified(S, list()).filter(t => (ruleKey(t.desc) || norm(t.desc)) === key);
  const real = l.map(x => S.transactions.find(t => t.id === x.id)).filter(Boolean);
  real.forEach(t => FM.setOwner(S, t, owner, 'manual'));
  if (real[0] && owner !== 'shared') FM.learnOwner(S, real[0], owner);
  commit(`${real.length} compra(s) atribuída(s) a ${owner === 'shared' ? 'compras compartilhadas' : FM.member(S, owner)?.name}.`);
};

/* ---------- água e luz ---------- */
const billStatus = b => b.status === 'paga' ? ['paga', 'Paga', 'in'] : b.due < today() ? ['atrasada', 'Atrasada', 'red'] : ['aberta', 'Aberta', 'warn'];
function agua() {
  const S = app.S, F = F_(), bills = [...F.bills].sort((a, b) => b.ref.localeCompare(a.ref) || a.kind.localeCompare(b.kind));
  const part = F.sharedParticipants.map(p => `${esc(FM.member(S, p.memberId)?.name || '?')} ${pctTxt(p.pct)}%`).join(' · ');
  return `<div class="between"><p class="muted">Divisão padrão: ${part || 'ninguém definido'}</p><span class="row"><button data-act="famParticipants">👥 Participantes</button><button class="primary" data-act="famBill">➕ Nova conta</button></span></div>
  ${!bills.length ? empty('💧', 'Registre a conta de água ou luz do mês. O app divide e soma a parcela no gasto de cada pessoa.', '<button class="primary" data-act="famBill">➕ Nova conta</button>') : bills.map(b => { const st = billStatus(b), [ic, nm] = FM.BILL_KINDS[b.kind]; return `<section class="card"><div class="between"><h2>${ic} ${nm} · ${b.ref.slice(5)}/${b.ref.slice(0, 4)}</h2><span class="badge ${st[2]}">${st[1]}</span></div>
  <p><b class="num">${$m(b.total)}</b> <small>vence ${fmtDate(b.due)}${b.paidDate ? ` · paga em ${fmtDate(b.paidDate)}` : ''}</small></p>
  <ul class="plainlist">${b.split.map(s => `<li><span>${esc(FM.member(S, s.memberId)?.name || 'Pessoa removida')} <small>${pctTxt(s.pct)}%</small></span><span class="num">${$m(s.amount)}</span></li>`).join('')}</ul>
  ${b.note ? `<p class="muted">${esc(b.note)}</p>` : ''}
  <div class="row"><button data-act="famBillPaid" data-id="${b.id}">${b.status === 'paga' ? '↩️ Reabrir' : '✅ Marcar como paga'}</button><button data-act="famBill" data-id="${b.id}">✏️ Editar</button><button class="danger-text" data-act="famBillDel" data-id="${b.id}">Excluir</button></div></section>`; }).join('')}
  <p class="muted">A parcela de cada pessoa entra no registro individual dela. O pagamento da conta no extrato do banco não vira outra despesa da família.</p>`;
}
const pctRows = (pcts, name = 'pct_') => `<div class="tablewrap"><table><tr><th>Participa</th><th>Pessoa</th><th>Proporção (%)</th></tr>${F_().members.map(m => { const p = pcts.find(x => x.memberId === m.id); return `<tr><td><input type="checkbox" name="in_${m.id}" ${p ? 'checked' : ''} aria-label="Participa: ${esc(m.name)}"></td><td>${esc(m.name)}</td><td><input name="${name}${m.id}" inputmode="decimal" value="${p ? pctTxt(p.pct) : ''}" style="max-width:6rem"></td></tr>`; }).join('')}</table></div><button type="button" data-act="famEqual">⚖️ Dividir igualmente entre os marcados</button>`;
const readPcts = d => F_().members.filter(m => d['in_' + m.id]).map(m => ({ memberId: m.id, pct: parseFloat(String(d['pct_' + m.id] || '0').replace(',', '.')) || 0 }));
A.famEqual = el => {
  const f = el.closest('form'), ids = F_().members.filter(m => f.elements['in_' + m.id]?.checked).map(m => m.id);
  FM.equalPcts(ids).forEach(p => f.elements['pct_' + p.memberId].value = pctTxt(p.pct));
  if (ids.length) { const last = ids[ids.length - 1], rest = ids.slice(0, -1).reduce((t, id) => t + (parseFloat(f.elements['pct_' + id].value.replace(',', '.')) || 0), 0); f.elements['pct_' + last].value = pctTxt(Math.round((100 - rest) * 100) / 100); }
};
A.famBill = el => {
  const F = F_(), b = F.bills.find(x => x.id === el?.dataset.id) || { kind: ui.famKind || 'agua', ref: mon(), due: '', total: null, status: 'aberta', note: '', split: F.sharedParticipants.map(p => ({ memberId: p.memberId, pct: p.pct })) };
  if (!F.members.length) return toast('Cadastre as pessoas primeiro, em Ajustes.', 'red');
  modal(b.id ? 'Editar conta' : 'Nova conta de água ou luz', `<form data-form="famBill" data-id="${b.id || ''}">
  <div class="grid2">${field('Conta', sel('kind', Object.entries(FM.BILL_KINDS).map(([k, v]) => [k, v.join(' ')]), b.kind))}${field('Mês de referência', inp('ref', b.ref, 'month', 'required'))}</div>
  <div class="grid2">${field('Vencimento', inp('due', b.due, 'date', 'required'))}${field('Valor total (R$)', mny('total', b.total, 'required'))}</div>
  <div class="grid2">${field('Situação', sel('status', [['aberta', 'Aberta'], ['paga', 'Paga']], b.status))}${field('Data do pagamento', inp('paidDate', b.paidDate || '', 'date'))}</div>
  ${pctRows(b.split)}${field('Observação', inp('note', b.note || '', 'text', 'maxlength="200"'))}
  <div class="row end"><button type="button" data-act="close">Cancelar</button><button class="primary">Salvar</button></div></form>`);
};
F.famBill = (d, form) => {
  FM.saveBill(app.S, form.dataset.id || null, { kind: d.kind, ref: d.ref, due: d.due, total: Math.abs(needMoney(d.total, 'o valor total')), status: d.status, paidDate: d.paidDate, note: (d.note || '').trim(), pcts: readPcts(d) });
  ui.famKind = d.kind; ui.famMonth = d.ref; closeModal(); commit('Conta salva e dividida.');
};
A.famBillPaid = el => { const b = F_().bills.find(x => x.id === el.dataset.id); if (!b) return; b.status = b.status === 'paga' ? 'aberta' : 'paga'; b.paidDate = b.status === 'paga' ? today() : null; commit(b.status === 'paga' ? 'Conta marcada como paga.' : 'Conta reaberta.'); };
A.famBillDel = el => confirmBox('Excluir conta', 'A conta e as parcelas dela nos registros individuais serão removidas.', 'Excluir', () => { F_().bills = F_().bills.filter(b => b.id !== el.dataset.id); commit('Conta excluída.'); });
A.famParticipants = () => modal('Participantes de água e luz', `<form data-form="famParticipants"><p class="muted">Quem divide estas contas por padrão. Cada nova conta já começa assim, e você ainda pode mudar na hora.</p>${pctRows(F_().sharedParticipants)}<div class="row end"><button type="button" data-act="close">Cancelar</button><button class="primary">Salvar</button></div></form>`);
F.famParticipants = d => {
  const pcts = readPcts(d); FM.splitAmount(10000, pcts);
  F_().sharedParticipants = pcts.filter(p => p.pct > 0); closeModal(); commit('Participantes salvos.');
};

/* ---------- ajustes ---------- */
function config() {
  const S = app.S, F = F_();
  return `<section class="card"><h2>Limite e alertas</h2>
  <form data-form="famSettings">${field('Limite mensal padrão para novas pessoas (R$)', mny('defaultLimit', F.defaultLimit))}
  <div class="grid2">${field('1º alerta (% do limite)', inp('t1', F.thresholds[0], 'number', 'min="1" max="99"'))}${field('2º alerta (% do limite)', inp('t2', F.thresholds[1], 'number', 'min="2" max="99"'))}</div>
  <p class="muted">Acima de 100% o alerta fica vermelho.</p>
  ${check('inclShared', 'Contar a parcela de água e luz dentro do limite de cada pessoa', F.limitIncludesShared)}<div class="row end"><button class="primary">Salvar</button></div></form></section>
  <section class="card"><div class="between"><h2>Pessoas</h2><button class="primary" data-act="famMember">➕ Adicionar pessoa</button></div>
  <ul class="plainlist">${F.members.map(m => `<li><span class="who">${avatar(m)}<span><b>${esc(m.name)}</b><br><small>limite ${$m(m.limit)} · ${m.fixed.length ? m.fixed.map(f => esc(f.name)).join(', ') : 'contas a definir'}</small></span></span><button data-act="famMember" data-id="${m.id}">✏️ Editar</button></li>`).join('')}</ul></section>
  <section class="card"><div class="between"><h2>Categorias da família</h2><button data-act="famCat">➕ Nova categoria</button></div>
  <ul class="plainlist">${F.cats.map(c => `<li><span>${c.icon} <b>${esc(c.name)}</b>${c.subs.length ? ` <small>${c.subs.map(s => esc(s.name)).join(', ')}</small>` : ''}<br><small>${c.keys ? 'Palavras: ' + esc(c.keys) : 'Sem palavras-chave'}</small></span><button data-act="famCat" data-id="${c.id}">✏️</button></li>`).join('')}</ul>
  <p class="muted">As palavras-chave reconhecem a compra pelo nome do estabelecimento. Você sempre pode trocar a categoria de uma compra ao editá-la.</p></section>
  <section class="card"><h2>Histórico de alterações</h2>${F.audit?.length ? `<ul class="plainlist">${[...F.audit].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40).map(a => `<li><span>${esc(a.desc)} <small>${fmtDate(a.at.slice(0, 10))} ${a.at.slice(11, 16)} · por ${esc(a.by)}</small><br><small>${esc(a.from ? (FM.member(S, a.from)?.name || (a.from === 'shared' ? 'Compartilhada' : '?')) : 'Não identificado')} → <b>${esc(a.to ? (FM.member(S, a.to)?.name || (a.to === 'shared' ? 'Compartilhada' : '?')) : 'Não identificado')}</b></small></span><span class="num">${$m(-a.amount)}</span></li>`).join('')}</ul>` : '<p class="muted">Nenhuma alteração ainda.</p>'}</section>
  <section class="card"><h2>Regras aprendidas</h2>${F.rules.length ? `<ul class="plainlist">${F.rules.slice(-30).reverse().map(r => `<li><span>${esc(r.example || r.key)}</span><span>→ <b>${esc(r.owner === 'shared' ? 'Compartilhada' : FM.member(S, r.owner)?.name || '?')}</b> <button class="icon" data-act="famRuleDel" data-key="${esc(r.key)}" aria-label="Esquecer regra">✕</button></span></li>`).join('')}</ul>` : '<p class="muted">Quando você escolher um responsável, o app lembra do estabelecimento.</p>'}</section>`;
}
F.famSettings = d => {
  const F = F_(), t1 = +d.t1, t2 = +d.t2;
  if (!(t1 > 0 && t2 > t1 && t2 < 100)) throw new Error('Os alertas precisam ser crescentes, por exemplo 70 e 90.');
  F.thresholds = [t1, t2]; F.defaultLimit = Math.abs(needMoney(d.defaultLimit, 'o limite padrão')); F.limitIncludesShared = !!d.inclShared;
  commit('Ajustes salvos.');
};
A.famRuleDel = el => { F_().rules = F_().rules.filter(r => r.key !== el.dataset.key); commit('Regra esquecida.'); };

/* pessoa */
A.famMember = el => {
  const F = F_(), m = F.members.find(x => x.id === el?.dataset.id) || { name: '', limit: F.defaultLimit, color: '#047857', fixed: [] };
  modal(m.id ? `Editar ${m.name}` : 'Nova pessoa', `<form data-form="famMember" data-id="${m.id || ''}">
  <div class="grid2">${field('Nome', inp('name', m.name, 'text', 'required maxlength="40"'))}${field('Limite mensal (R$)', mny('limit', m.limit, 'required'))}</div>${field('Cor', inp('color', m.color, 'color'))}
  <h3>Contas fixas</h3><p class="muted">Compras com estas palavras vão sempre para esta pessoa, sem você atribuir todo mês.</p>
  <div id="famFixed">${m.fixed.map(fixedRow).join('')}</div><button type="button" data-act="famFixedAdd">➕ Adicionar conta fixa</button>
  <div class="row end">${m.id ? '<button type="button" class="danger-text" data-act="famMemberDel" data-id="' + m.id + '">Remover pessoa</button>' : ''}<button class="primary">Salvar</button></div></form>`);
};
const fixedRow = (f = { id: '', name: '', keys: '', amount: null }) => `<div class="fixrow card"><input type="hidden" name="fid" value="${esc(f.id)}"><div class="grid2">${field('Nome da conta', `<input name="fname" value="${esc(f.name)}" maxlength="40" placeholder="Ex.: Apple">`)}${field('Valor esperado (R$)', `<input name="famt" inputmode="decimal" placeholder="0,00" value="${f.amount ? (f.amount / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''}">`)}</div>${field('Palavras que aparecem no extrato', `<input name="fkeys" value="${esc(f.keys || f.name)}" maxlength="120" placeholder="apple, icloud">`, 'Separe por vírgula.')}<button type="button" class="danger-text" data-act="famFixedRm">Remover esta conta fixa</button></div>`;
A.famFixedAdd = () => document.getElementById('famFixed').insertAdjacentHTML('beforeend', fixedRow());
A.famFixedRm = el => el.closest('.fixrow').remove();
F.famMember = (d, form) => {
  const S = app.S, F = F_(), name = d.name.trim(); if (!name) throw new Error('Informe o nome.');
  if (F.members.some(m => m.id !== form.dataset.id && norm(m.name) === norm(name))) throw new Error('Já existe uma pessoa com esse nome.');
  let m = F.members.find(x => x.id === form.dataset.id);
  if (!m) { m = { id: 'm-' + uid(), fixed: [] }; F.members.push(m); }
  const rows = [...form.querySelectorAll('.fixrow')].map(r => ({ id: r.querySelector('[name=fid]').value, name: r.querySelector('[name=fname]').value.trim(), keys: r.querySelector('[name=fkeys]').value.trim(), amt: r.querySelector('[name=famt]').value }));
  const fixed = rows.filter(r => r.name).map(r => ({ id: r.id || 'f-' + uid(), name: r.name, keys: r.keys || r.name, amount: r.amt.trim() ? Math.abs(parseMoney(r.amt) || 0) : 0 }));
  Object.assign(m, { name, limit: Math.abs(needMoney(d.limit, 'o limite', true)), color: d.color, fixed });
  const n = FM.applyFamilyRules(S);
  closeModal(); commit(n ? `Pessoa salva. ${n} compra(s) ajustada(s) pelas contas fixas.` : 'Pessoa salva.');
};
A.famMemberDel = el => {
  const m = FM.member(app.S, el.dataset.id);
  confirmBox(`Remover ${m.name}`, 'As compras dessa pessoa voltam para “Não identificado”. Nada é apagado do extrato.', 'Remover', () => { try { FM.removeMember(app.S, m.id); commit('Pessoa removida.'); } catch (e) { toast(e.message, 'red'); } });
};

/* categorias */
A.famCat = el => {
  const c = F_().cats.find(x => x.id === el?.dataset.id) || { name: '', icon: '🏷️', keys: '', subs: [] };
  modal(c.id ? 'Editar categoria' : 'Nova categoria', `<form data-form="famCat" data-id="${c.id || ''}"><div class="grid2">${field('Nome', inp('name', c.name, 'text', 'required maxlength="30"'))}${field('Ícone', inp('icon', c.icon, 'text', 'maxlength="4"'))}</div>
  ${field('Palavras-chave do estabelecimento', inp('keys', c.keys || '', 'text', 'maxlength="300"'), 'Separe por vírgula. Ex.: petz, cobasi')}${field('Subcategorias', inp('subs', c.subs.map(s => s.name).join(', '), 'text', 'maxlength="300"'), 'Separe por vírgula. Ex.: Ração, Banho e tosa')}
  <div class="row end">${c.id && !['outros', 'contas-fixas'].includes(c.id) ? `<button type="button" class="danger-text" data-act="famCatDel" data-id="${c.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
const slugify = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid();
F.famCat = (d, form) => {
  const F = F_(), name = d.name.trim(); if (!name) throw new Error('Informe o nome da categoria.');
  let c = F.cats.find(x => x.id === form.dataset.id);
  if (!c) { c = { id: slugify(name), map: '', subs: [] }; if (F.cats.some(x => x.id === c.id)) c.id += '-' + uid().slice(-3); F.cats.splice(Math.max(0, F.cats.length - 2), 0, c); }
  const old = c.subs, subs = d.subs.split(',').map(s => s.trim()).filter(Boolean).map(n => old.find(o => norm(o.name) === norm(n)) || { id: slugify(n), name: n });
  Object.assign(c, { name, icon: d.icon.trim() || '🏷️', keys: d.keys.trim(), subs });
  closeModal(); commit('Categoria salva.');
};
A.famCatDel = el => confirmBox('Excluir categoria', 'As compras dela passam para a classificação automática ou “Outros”.', 'Excluir', () => {
  const F = F_(); F.cats = F.cats.filter(c => c.id !== el.dataset.id);
  app.S.transactions.forEach(t => { if (t.fcat === el.dataset.id) { t.fcat = undefined; t.fsub = undefined; } });
  commit('Categoria excluída.');
});
