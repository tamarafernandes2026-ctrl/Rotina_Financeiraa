import { app, ui, A, C, P, E, esc, sum, today, ym, addMonths, fmtMoney as $m, fmtDate, fmtMonth, stat, bar, logo, empty, render, go, txList, byDateDesc, inp } from './core.js';
import { monthEnd, addDays, daysBetween, MONTHS, toDate } from '../util.js';
import { barChart, donut } from './charts.js';
import { pendingCount } from './reconcile.js';

export function periodLabel(p, [a, b]) {
  if (p === 'dia') return fmtDate(a);
  if (p === 'mes') return fmtMonth(ym(a));
  if (p === 'ano') return a.slice(0, 4);
  return `${fmtDate(a)} a ${fmtDate(b)}`;
}
export function periodBar(withCustom = true) {
  const r = E.periodRange(ui.period, ui.anchor, ui.custom);
  const opts = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano'], ...(withCustom ? [['custom', 'Período']] : [])];
  return `<div class="period"><div class="seg">${opts.map(([v, l]) => `<button class="${ui.period === v ? 'on' : ''}" aria-pressed="${ui.period === v}" data-act="period" data-v="${v}">${l}</button>`).join('')}</div>
  ${ui.period === 'custom' ? `<div class="row">${inp('from', ui.custom[0], 'date', 'data-change="customDate" data-i="0" aria-label="De"')}<span>até</span>${inp('to', ui.custom[1], 'date', 'data-change="customDate" data-i="1" aria-label="Até"')}</div>` : `<div class="stepper"><button class="icon" data-act="step" data-d="-1" aria-label="Anterior">‹</button><strong>${periodLabel(ui.period, r)}</strong><button class="icon" data-act="step" data-d="1" aria-label="Próximo">›</button></div>`}</div>`;
}
A.period = el => { ui.period = el.dataset.v; ui.anchor = today(); render(); };
A.step = el => { ui.anchor = E.shiftAnchor(ui.period, ui.anchor, +el.dataset.d); render(); };
C.customDate = el => { if (el.value) { ui.custom[+el.dataset.i] = el.value; render(); } };

export function buckets(list, [a, b]) {
  const days = daysBetween(a, b) + 1, out = [];
  const add = (label, full, from, to) => { const t = E.totals(E.inRange(list, from, to)); out.push({ label, full, values: [t.income, Math.max(0, t.expense)] }); };
  if (days <= 31) for (let d = a; d <= b; d = addDays(d, 1)) add(d.slice(8), fmtDate(d), d, d);
  else if (days <= 100) for (let d = a; d <= b; d = addDays(d, 7)) { const e = addDays(d, 6) > b ? b : addDays(d, 6); add(fmtDate(d).slice(0, 5), `${fmtDate(d)} a ${fmtDate(e)}`, d, e); }
  else { let m = ym(a); for (let i = 0; i < 36 && m <= ym(b); i++, m = addMonths(m, 1)) add(MONTHS[+m.slice(5) - 1].slice(0, 3), fmtMonth(m), m + '-01' < a ? a : m + '-01', monthEnd(m) > b ? b : monthEnd(m)); }
  return out;
}
export function delta(cur, prev, goodUp) {
  if (!prev) return 'sem base anterior';
  const p = Math.round((cur - prev) / prev * 100);
  if (!p) return 'igual ao período anterior';
  return `<span class="${(p > 0) === goodUp ? 'in' : 'out'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span> vs. anterior`;
}

P.inicio = () => {
  const S = app.S;
  if (!S.accounts.length && !S.gigs.length) return `<h1>Início</h1><section class="card welcome"><h2>Comece com um extrato</h2><p>Baixe o extrato no app do seu banco (OFX é o formato mais preciso; CSV, Excel e PDF também funcionam) e importe aqui. O app cria a conta, classifica os gastos e monta o painel.</p>
  <div class="row"><button class="primary lg" data-act="go" data-to="extratos">📥 Importar extrato</button><button class="lg" data-act="go" data-to="bancos">🏦 Cadastrar banco</button><button class="lg" data-act="demoOn">🧪 Ver demonstração</button></div></section>`;
  const list = E.enrich(S), range = E.periodRange(ui.period, ui.anchor, ui.custom), cur = E.inRange(list, ...range), T = E.totals(cur);
  const prevR = E.previousRange(ui.period, range);
  // período em andamento: compara com o mesmo ponto do período anterior
  const partial = range[0] <= today() && range[1] > today();
  const prevEnd = partial ? [prevR[0], [addDays(prevR[0], daysBetween(range[0], today())), prevR[1]].sort()[0]] : prevR;
  const canCmp = E.comparable(list, prevEnd), PT = E.totals(E.inRange(list, ...prevEnd));
  const cmp = (c, p, up) => canCmp ? delta(c, p, up) : 'sem dados para comparar';
  const f = E.forecast(S, list), total = E.totalBalance(S, today()), savings = total - f.spendable;
  const gs = E.gigStats(S, ...range);
  const m = ym(today()), occ = E.occurrences(S, m).filter(o => !o.income);
  const invDue = E.invoicesDue(S, monthEnd(addMonths(m, 1)));
  const paid = occ.filter(o => o.paid), due = E.unpaidBills(S, addDays(today(), 31));
  const goalsTotal = sum(S.goals.filter(g => !g.archived), E.goalSaved);
  const alerts = E.alerts(S, list).filter(a => a.level !== 'green');
  const rec = pendingCount();
  // barra: de onde é o dinheiro
  const committed = f.billsTotal + f.cardTotal;
  const parts = [['res', 'Guardado (poupança e reservas)', Math.max(0, savings) + f.reserved], ['out', 'Comprometido até ' + fmtDate(f.end).slice(0, 5), committed], ['free', 'Livre para gastar', Math.max(0, f.available)]];
  const base = sum(parts, p => p[2]) || 1;
  const bc = E.byCategory(cur);
  return `<h1>Início</h1>
  <section class="hero card">
    <div class="herotop"><div><span class="lbl">Disponível para gastar</span><strong class="huge num ${f.available < 0 ? 'out' : ''}">${$m(f.available)}</strong>${f.available > 0 ? `<small>cerca de ${$m(Math.floor(f.available / (f.daysLeft + 1)))} por dia até ${fmtDate(f.end)}</small>` : f.available < 0 ? '<small>Contas e reservas superam o saldo atual.</small>' : ''}</div>
    <div class="right"><span class="lbl">Saldo total nos bancos</span><strong class="num">${$m(total)}</strong><span class="lbl">Previsão para ${fmtDate(f.end)}</span><strong class="num ${f.projected < 0 ? 'out' : ''}">${$m(f.projected)}</strong><small>${f.variable === null ? 'previsão sem gastos variáveis (pouco histórico)' : 'estimativa com sua média de gastos'}</small></div></div>
    <div class="split" aria-hidden="true">${parts.map(([c, , v]) => v > 0 ? `<i class="s-${c}" style="width:${v / base * 100}%"></i>` : '').join('')}</div>
    <div class="legend">${parts.map(([c, l, v]) => `<span><i class="s-${c}"></i>${l}: <b class="num">${$m(v)}</b></span>`).join('')}</div>
    <div class="banks">${S.accounts.map(a => `<button data-act="openBank" data-id="${a.id}">${logo(a)}<span><small>${esc(a.name)}</small><b class="num">${$m(E.accountBalance(S, a, today()))}</b></span></button>`).join('')}</div>
  </section>
  ${rec ? `<button class="banner" data-act="goRec">🔗 <span><b>${rec} sugestão(ões) de conciliação</b> aguardando sua confirmação</span> <u>Revisar</u></button>` : ''}
  ${alerts.length ? `<button class="banner ${alerts[0].level}" data-act="go" data-to="analises">${alerts[0].icon} <span><b>${esc(alerts[0].title)}</b>${alerts.length > 1 ? ` e mais ${alerts.length - 1} alerta(s)` : ''}</span> <u>Ver</u></button>` : ''}
  ${periodBar()}
  <div class="stats">
    ${stat('Receitas', $m(T.income), 'in', cmp(T.income, PT.income, true))}
    ${stat('Despesas', $m(T.expense), 'out', cmp(T.expense, PT.expense, false))}
    ${stat('Salário recebido', $m(T.salary), 'in')}
    ${stat('Renda extra recebida', $m(T.extra), 'extra', 'confirmada no extrato')}
    ${stat('Taxas recebidas', $m(gs.received), 'extra', `${gs.receivedList.length} diária(s)`, 'data-act="go" data-to="taxas"')}
    ${stat('Taxas a receber', $m(gs.pending), 'warn', `${gs.pendingList.length} pendente(s), todas as datas`, 'data-act="go" data-to="taxas"')}
    ${stat('Contas pagas no mês', $m(sum(paid, o => o.r.amount)), '', `${paid.length} de ${occ.length}`, 'data-act="go" data-to="calendario"')}
    ${stat('Contas a vencer', $m(sum(due, o => o.r.amount) + sum(invDue, i => i.total)), 'warn', `${due.length + invDue.length} nos próximos dias ou em atraso`, 'data-act="go" data-to="calendario"')}
    ${stat('Total em reservas', $m(goalsTotal), 'res', `${$m(T.reserved)} guardados no período`, 'data-act="go" data-to="metas"')}
  </div>
  <div class="cols">
    <section class="card"><h2>Entradas e saídas</h2>${cur.length ? barChart(buckets(list, range), [{ name: 'Entradas', cls: 'in' }, { name: 'Saídas', cls: 'out' }], S.settings.hideValues) : empty('📭', 'Sem movimentações neste período.')}</section>
    <section class="card"><h2>Para onde foi o dinheiro</h2>${bc.length ? donut(bc) : empty('📭', 'Sem despesas neste período.')}</section>
  </div>
  <section class="card"><div class="between"><h2>Últimas movimentações do período</h2><button data-act="go" data-to="extratos:lista">Ver todas</button></div>${txList(cur.sort(byDateDesc), 6)}</section>`;
};
