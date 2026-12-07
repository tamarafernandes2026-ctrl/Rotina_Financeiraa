import { app, ui, A, F, C, P, E, esc, uid, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, check, accountOpts, catOpts, catVal, splitCat, needMoney, parseMoney, empty, stat, bar, tabs, accName, catInfo, inputMoney, txRow } from './core.js';
import { monthEnd } from '../util.js';
import { donut } from './charts.js';

const bm = () => ui.bm ||= ym(today());
P.orcamento = () => {
  const tab = ui.budTab || 'limites';
  return `<h1>Orçamento</h1>${tabs('budTab', [['limites', 'Limites por categoria'], ['fixas', 'Contas e recorrências'], ['tipos', 'Fixas e variáveis']], tab)}
  ${tab !== 'fixas' ? `<div class="stepper"><button class="icon" data-act="bmStep" data-d="-1" aria-label="Mês anterior">‹</button><strong>${fmtMonth(bm())}</strong><button class="icon" data-act="bmStep" data-d="1" aria-label="Próximo mês">›</button></div>` : ''}${{ limites, fixas, tipos }[tab]()}`;
};
A.bmStep = el => { ui.bm = addMonths(bm(), +el.dataset.d); render(); };
function limites() {
  const S = app.S, st = E.budgetStatus(S, E.enrich(S), bm()), [a, b, c] = S.settings.thresholds;
  const lim = sum(st, x => x.limit), used = sum(st, x => x.used);
  return `<div class="row"><button class="primary" data-act="editBudgets">✏️ Definir limites</button><button data-act="editThresholds">🔔 Alertas em ${a}%, ${b}% e ${c}%</button></div>
  ${st.length ? `<div class="stats">${stat('Orçado', $m(lim))}${stat('Utilizado', $m(used), 'out', lim ? Math.round(used / lim * 100) + '%' : '')}${stat('Restante', $m(lim - used), lim - used < 0 ? 'out' : 'in')}</div>
  <div class="grid2">${st.map(x => { const k = catInfo(x.cat); return `<button class="card budget" data-act="catMonth" data-cat="${x.cat}"><div class="between"><b>${k.icon} ${esc(k.name)}</b><span class="badge ${x.level === 'green' ? 'in' : x.level === 'yellow' ? 'warn' : 'red'}">${Math.round(x.pct)}%</span></div>${bar(x.pct, x.level)}<small><span class="num">${$m(x.used)}</span> de <span class="num">${$m(x.limit)}</span> · ${x.used > x.limit ? `excedido em ${$m(x.used - x.limit)}` : `restam ${$m(x.limit - x.used)}`}</small></button>`; }).join('')}</div>` : empty('🎯', 'Defina quanto quer gastar por mês em cada categoria.')}`;
}
A.catMonth = el => { ui.tx = { q: '', account: '', cat: el.dataset.cat + '/', type: '', from: bm() + '-01', to: monthEnd(bm()), n: 60 }; ui.extTab = 'lista'; go('extratos'); };
A.editBudgets = () => {
  const S = app.S, list = E.enrich(S);
  // média dos meses anteriores com dados, como referência
  const hist = [1, 2, 3].map(i => addMonths(ym(today()), -i)).map(m => E.byCategory(E.inRange(list, m + '-01', monthEnd(m)))).filter(x => x.length).map(Object.fromEntries);
  modal('Limites mensais', `<form data-form="budgets"><p class="muted">Deixe em branco as categorias sem limite.</p>${S.categories.filter(c => !['receitas', 'reservas'].includes(c.id)).map(c => { const avg = hist.length ? Math.round(sum(hist, h => h[c.id] || 0) / hist.length) : 0; return field(`${c.icon} ${esc(c.name)}`, mny(c.id, S.budgets[c.id] || null), avg ? `Média recente: ${$m(avg)}` : ''); }).join('')}<div class="row end"><button class="primary">Salvar limites</button></div></form>`);
};
F.budgets = d => { const o = {}; for (const [k, v] of Object.entries(d)) if (v.trim()) o[k] = Math.abs(needMoney(v, 'um limite válido', true)); app.S.budgets = o; closeModal(); commit('Limites salvos.'); };
A.editThresholds = () => { const t = app.S.settings.thresholds; modal('Percentuais de alerta', `<form data-form="thr"><div class="grid3">${field('1º aviso (%)', inp('a', t[0], 'number', 'min="1" max="300" required'))}${field('Atenção (%)', inp('b', t[1], 'number', 'min="1" max="300" required'))}${field('Revisão (%)', inp('c', t[2], 'number', 'min="1" max="300" required'))}</div><div class="row end"><button class="primary">Salvar</button></div></form>`); };
F.thr = d => { const t = [+d.a, +d.b, +d.c].sort((a, b) => a - b); app.S.settings.thresholds = t; app.S.settings.notified = {}; closeModal(); commit('Alertas atualizados.'); };

function incomeBase(m) {
  const S = app.S, T = E.totals(E.inRange(E.enrich(S), m + '-01', monthEnd(m)));
  const expected = sum(E.occurrences(S, m).filter(o => o.income), o => o.r.amount);
  return expected > T.income ? [expected, 'renda cadastrada'] : [T.income, 'receitas registradas'];
}
function fixas() {
  const S = app.S, m = ym(today()), occ = E.occurrences(S, m);
  const fixed = sum(occ.filter(o => !o.income && o.r.cat !== 'reservas'), o => o.r.amount);
  const [base, how] = incomeBase(m), pct = base ? fixed / base * 100 : 0;
  const suggest = E.subscriptions(E.enrich(S)).filter(s => !S.recurring.some(r => r.name.toLowerCase() === s.name.toLowerCase()));
  return `<section class="card"><h2>Renda comprometida com contas fixas</h2>${base ? `<p><strong class="huge num">${Math.round(pct)}%</strong></p>${bar(pct, pct > 70 ? 'red' : pct > 50 ? 'yellow' : 'green')}<p><span class="num">${$m(fixed)}</span> de <span class="num">${$m(base)}</span> (${how}). Restam <b class="num ${base - fixed < 0 ? 'out' : 'in'}">${$m(base - fixed)}</b> para outras necessidades.</p>` : '<p class="muted">Cadastre seu salário abaixo ou importe um extrato com receitas para calcular.</p>'}</section>
  <div class="row"><button class="primary" data-act="editBill">➕ Conta recorrente</button><button data-act="editBill" data-type="salario">💼 Meu salário</button></div>
  ${suggest.length ? `<section class="card"><h3>Detectadas no extrato</h3><div class="chips">${suggest.slice(0, 6).map(s => `<button data-act="editBill" data-name="${esc(s.name)}" data-amount="${s.value}" data-type="assinatura">➕ ${esc(s.name)} (${$m(s.value)})</button>`).join('')}</div></section>` : ''}
  ${S.recurring.length ? `<div class="list">${S.recurring.map(r => { const o = occ.find(o => o.r === r); return `<div class="item"><span class="ico">${r.type === 'salario' ? '💼' : catInfo(r.cat).icon}</span><button class="plain mid" data-act="editBill" data-id="${r.id}"><b>${esc(r.name)}</b><small>${r.once ? `uma vez, em ${fmtDate(r.startMonth + '-' + String(r.dueDay).padStart(2, '0'))}` : `todo dia ${r.dueDay}`} · ${esc(E.BILL_TYPES[r.type])}${r.accountId ? ' · ' + esc(accName(r.accountId)) : ''}</small></button><b class="num ${r.type === 'salario' ? 'in' : r.cat === 'reservas' ? 'res' : 'out'}">${$m(r.amount)}</b>${o ? (o.paid ? `<button data-act="unpayBill" data-key="${o.key}">✅ ${o.income ? 'Recebido' : 'Pago'}</button>` : `<button data-act="payBill" data-key="${o.key}">${o.income ? 'Recebi' : 'Pagar'}</button>`) : ''}</div>`; }).join('')}</div>` : empty('🧾', 'Cadastre aluguel, mensalidades, parcelas e salário uma única vez. Eles entram no calendário e na previsão.')}`;
}
function tipos() {
  const S = app.S, l = E.inRange(E.enrich(S), bm() + '-01', monthEnd(bm())).filter(t => t.k === 'expense' || t.k === 'refund');
  const g = { F: 0, V: 0, E: 0 }, es = { 1: 0, 0: 0 };
  l.forEach(t => { const n = E.nature(S, t); g[n.nat] -= t.amount; es[n.ess ? 1 : 0] -= t.amount; });
  const tot = sum(Object.values(g));
  if (!tot) return empty('📭', 'Sem despesas neste mês.');
  const row = (label, v, k) => `<button class="meter" data-act="natList" data-k="${k}"><span class="between"><b>${label}</b><span class="num">${$m(v)} · ${Math.round(v / tot * 100)}%</span></span>${bar(v / tot * 100)}</button>`;
  return `<div class="cols"><section class="card"><h2>Comportamento</h2>${row('Fixas', g.F, 'F')}${row('Variáveis', g.V, 'V')}${row('Eventuais', g.E, 'E')}</section><section class="card"><h2>Prioridade</h2>${row('Essenciais', es[1], 'ess1')}${row('Não essenciais', es[0], 'ess0')}</section></div><p class="muted">A separação é automática pela subcategoria. Para mudar um caso específico, abra a movimentação; para mudar a regra, edite a categoria em Configurações. Valores não classificados entram como variáveis e não essenciais.</p>`;
}
A.natList = el => {
  const S = app.S, k = el.dataset.k;
  const l = E.inRange(E.enrich(S), bm() + '-01', monthEnd(bm())).filter(t => (t.k === 'expense') && (k.startsWith('ess') ? E.nature(S, t).ess === (k === 'ess1') : E.nature(S, t).nat === k));
  modal('Despesas', `<div class="list">${l.sort((a, b) => a.amount - b.amount).map(t => txRow(t)).join('') || '<p>Nenhuma.</p>'}</div>`);
};

A.editBill = el => {
  const S = app.S, ds = el?.dataset || {};
  const r = S.recurring.find(r => r.id === ds.id) || { name: ds.name || (ds.type === 'salario' ? 'Salário' : ''), amount: +ds.amount || null, dueDay: ds.date ? +ds.date.slice(8) : 5, type: ds.type || 'conta', startMonth: ds.date ? ym(ds.date) : ym(today()), cat: ds.type === 'assinatura' ? 'lazer' : null, sub: ds.type === 'assinatura' ? 'assinaturas' : null };
  modal(r.id ? 'Editar compromisso' : 'Novo compromisso', `<form data-form="bill" data-id="${r.id || ''}">${field('Nome', inp('name', r.name, 'text', 'required maxlength="60"'), 'Use um trecho que apareça no extrato para facilitar a conciliação.')}
  <div class="grid2">${field('Tipo', sel('type', Object.entries(E.BILL_TYPES), r.type))}${field('Valor (R$)', mny('amount', r.amount, 'required'))}${field('Dia do vencimento', inp('dueDay', r.dueDay, 'number', 'min="1" max="31" required'))}${field('Banco usado', sel('accountId', accountOpts('Não definido'), r.accountId))}${field('A partir de', inp('startMonth', r.startMonth || ym(today()), 'month', 'required'))}${field('Até (opcional)', inp('endMonth', r.endMonth || '', 'month'))}</div>
  ${field('Categoria', sel('cat', catOpts('Escolher…'), catVal(r)))}
  ${field('Essencial?', sel('essential', [['', 'Automático'], ['1', 'Sim'], ['0', 'Não']], r.essential === true ? '1' : r.essential === false ? '0' : ''))}
  ${check('once', 'Acontece só uma vez (eventual)', r.once)}
  <div class="row end">${r.id ? `<button type="button" class="danger-text" data-act="delBill" data-id="${r.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
F.bill = (d, form) => {
  let r = app.S.recurring.find(r => r.id === form.dataset.id);
  const amount = Math.abs(needMoney(d.amount));
  if (!r) { r = { id: uid(), createdAt: today() }; app.S.recurring.push(r); }
  let { cat, sub } = splitCat(d.cat);
  if (d.type === 'salario') { cat = 'receitas'; sub = 'salario'; }
  if (d.type === 'reserva' && cat !== 'reservas') { cat = 'reservas'; sub = 'objetivos-financeiros'; }
  Object.assign(r, { name: d.name.trim(), type: d.type, amount, dueDay: Math.max(1, Math.min(31, +d.dueDay)), accountId: d.accountId || null, startMonth: d.startMonth, endMonth: d.endMonth || null, cat, sub, once: !!d.once, essential: d.essential === '' ? undefined : d.essential === '1' });
  closeModal(); commit('Compromisso salvo.');
};
A.delBill = el => confirmBox('Excluir compromisso', 'Ele sairá do calendário e da previsão. As movimentações são mantidas.', 'Excluir', () => { const id = el.dataset.id; app.S.recurring = app.S.recurring.filter(r => r.id !== id); for (const k of Object.keys(app.S.payments)) if (k.startsWith(id + ':')) delete app.S.payments[k]; commit('Compromisso excluído.'); });
A.payBill = el => {
  const S = app.S, [id, m] = el.dataset.key.split(':'), r = S.recurring.find(r => r.id === id), o = E.occurrences(S, m).find(o => o.r === r);
  const inc = r.type === 'salario', used = new Set(Object.values(S.payments).map(p => p.txId));
  const cands = S.transactions.filter(t => !t.cardId && !used.has(t.id) && !t.gigIds?.length && !t.pairId && (inc ? t.amount > 0 : t.amount < 0) && Math.abs((new Date(t.date) - new Date(o.due)) / 864e5) <= 20)
    .sort((a, b) => Math.abs(Math.abs(a.amount) - r.amount) - Math.abs(Math.abs(b.amount) - r.amount)).slice(0, 15);
  modal(`${inc ? 'Confirmar recebimento' : 'Confirmar pagamento'}: ${r.name}`, `<form data-form="pay" data-key="${el.dataset.key}">${field('Lançamento do extrato', sel('tx', [['', 'Sem vínculo (marcar manualmente)'], ...cands.map(t => [t.id, `${fmtDate(t.date)} · ${$m(Math.abs(t.amount))} · ${t.desc.slice(0, 40)}`])], cands[0] && Math.abs(cands[0].amount) === r.amount ? cands[0].id : ''))}${field('Data (se sem vínculo)', inp('date', today(), 'date'))}<p class="muted">A marcação manual não cria movimentação: o saldo muda apenas pelo extrato ou por um lançamento.</p><div class="row end"><button class="primary">Confirmar</button></div></form>`);
};
F.pay = (d, form) => { E.payBill(app.S, form.dataset.key, d.tx || null, d.tx ? null : d.date); closeModal(); commit('Confirmado.'); };
A.unpayBill = el => { const p = app.S.payments[el.dataset.key]; const t = app.S.transactions.find(t => t.id === p?.txId); if (t) delete t.billKey; delete app.S.payments[el.dataset.key]; closeModal(); commit('Confirmação desfeita.'); };
