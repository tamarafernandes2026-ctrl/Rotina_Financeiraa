import { app, ui, A, F, C, P, E, esc, today, ym, sum, fmtMoney as $m, fmtDate, render, toast, empty, stat, bar, download, modal, accName, cardName, byDateDesc } from './core.js';
import { addDays } from '../util.js';
import { METHODS } from '../classify.js';
import { barChart, donut, lineChart } from './charts.js';
import { buckets, periodLabel } from './home.js';
import { toCSV, toXLSX, toPDF } from './exporters.js';

const state = () => ({ p: ui.rperiod || 'mes', anchor: ui.ranchor || today() });
export function buildReport(S, p, anchor, ref = today()) {
  const list = E.enrich(S), range = E.periodRange(p, anchor), l = E.inRange(list, ...range), T = E.totals(l);
  const prevR = E.previousRange(p, range), partial = range[0] <= ref && range[1] > ref;
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  const cmpR = partial ? [prevR[0], [addDays(prevR[0], days(range[0], ref)), prevR[1]].sort()[0]] : prevR;
  const canCmp = E.comparable(list, cmpR), PT = E.totals(E.inRange(list, ...cmpR));
  const end = range[1] < ref ? range[1] : ref;
  const cats = E.byCategory(l).map(([c, v]) => [E.catOf(S, c)?.name || 'Sem categoria', v, c]);
  const banks = S.accounts.map(a => { const al = l.filter(t => t.accountId === a.id); const t = E.totals(al); return { name: a.name, expense: t.expense, income: t.income, balance: E.accountBalance(S, a, end) }; });
  const nat = { F: 0, V: 0, E: 0 }; l.filter(t => t.k === 'expense' || t.k === 'refund').forEach(t => nat[E.nature(S, t).nat] -= t.amount);
  const gs = E.gigStats(S, ...range);
  const reservedAt = d => sum(S.goals.filter(g => !g.archived), g => (g.createdAt <= d ? g.initial || 0 : 0) + sum((g.contributions || []).filter(c => c.date <= d), c => c.amount));
  const reserve = { start: reservedAt(addDays(range[0], -1)), end: reservedAt(range[1]), moved: T.reserved, redeemed: T.redeemed };
  // pontos de atenção: do mês atual quando o período o inclui; senão, calculados na data final
  const points = range[0] > ref ? [] : E.alerts(S, list.filter(t => t.ref <= end), end).filter(a => a.level !== 'green').slice(0, 6);
  return { p, range, label: periodLabel(p, range), list: l, T, PT, canCmp, cmpR, partial, balance: E.totalBalance(S, end), balanceDate: end, cats, banks, nat, gs, reserve, points: range[1] >= addDays(ref, -31) ? points : [] };
}
const pct = (a, b) => b ? `${a >= b ? '+' : ''}${Math.round((a - b) / b * 100)}%` : '—';
export function summaryText(r) {
  return [`*Resumo financeiro: ${r.label}*`, ...(r.partial ? ['(período em andamento)'] : []), `Recebido: ${$m(r.T.income)}`, `Gasto: ${$m(r.T.expense)}`, `Resultado: ${$m(r.T.result)}`, `Saldo total em ${fmtDate(r.balanceDate)}: ${$m(r.balance)}`, `Taxas recebidas: ${$m(r.gs.received)} | pendentes: ${$m(r.gs.pending)}`, `Guardado em reservas no período: ${$m(r.reserve.end - r.reserve.start)}`, ...(r.cats.length ? ['', '*Maiores gastos*', ...r.cats.slice(0, 5).map(([c, v]) => `• ${c}: ${$m(v)}`)] : []), ...(r.points.length ? ['', '*Pontos de atenção*', ...r.points.slice(0, 3).map(a => `• ${a.title}`)] : [])].join('\n');
}

P.relatorios = () => {
  const { p, anchor } = state(), S = app.S, r = buildReport(S, p, anchor);
  const tbl = rows => `<div class="tablewrap"><table>${rows.map((x, i) => `<tr>${x.map((c, j) => `<${i === 0 ? 'th' : 'td'} class="${j ? 'right num' : ''}">${c}</${i === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</table></div>`;
  return `<h1>Relatórios</h1><div class="period"><div class="seg">${[['dia', 'Diário'], ['semana', 'Semanal'], ['mes', 'Mensal'], ['ano', 'Anual']].map(([v, l]) => `<button class="${p === v ? 'on' : ''}" data-act="rperiod" data-v="${v}">${l}</button>`).join('')}</div><div class="stepper"><button class="icon" data-act="rstep" data-d="-1" aria-label="Anterior">‹</button><strong>${r.label}</strong><button class="icon" data-act="rstep" data-d="1" aria-label="Próximo">›</button></div></div>
  <div class="row"><button data-act="export" data-f="pdf">📄 PDF</button><button data-act="export" data-f="xlsx">📊 Excel</button><button data-act="export" data-f="csv">🧾 CSV</button><button data-act="copySummary">📋 Copiar resumo</button><button class="primary" data-act="whats">💬 WhatsApp</button></div>
  <div class="stats">${stat('Total recebido', $m(r.T.income), 'in')}${stat('Total gasto', $m(r.T.expense), 'out')}${stat('Resultado', $m(r.T.result), r.T.result < 0 ? 'out' : 'in')}${stat('Saldo final', $m(r.balance), '', 'em ' + fmtDate(r.balanceDate))}${stat('Taxas recebidas', $m(r.gs.received), 'extra')}${stat('Taxas pendentes', $m(r.gs.pending), 'warn', 'todas as datas')}</div>
  ${r.list.length ? `<section class="card"><h2>Evolução no período</h2>${barChart(buckets(E.enrich(S), r.range), [{ name: 'Entradas', cls: 'in' }, { name: 'Saídas', cls: 'out' }], S.settings.hideValues)}</section>` : ''}
  <div class="cols"><section class="card"><h2>Gastos por categoria</h2>${donut(r.cats.map(c => [c[2], c[1]])) || '<p class="muted">Sem despesas.</p>'}</section>
  <section class="card"><h2>Comparação</h2>${r.canCmp ? tbl([['', 'Atual', 'Anterior', 'Variação'], ['Recebido', $m(r.T.income), $m(r.PT.income), pct(r.T.income, r.PT.income)], ['Gasto', $m(r.T.expense), $m(r.PT.expense), pct(r.T.expense, r.PT.expense)]]) + `<small>Comparado com ${fmtDate(r.cmpR[0])} a ${fmtDate(r.cmpR[1])}.</small>` : '<p class="muted">Não há dados suficientes do período anterior para comparar.</p>'}
  <h2>Fixas e variáveis</h2>${tbl([['Tipo', 'Valor'], ['Fixas', $m(r.nat.F)], ['Variáveis', $m(r.nat.V)], ['Eventuais', $m(r.nat.E)]])}</section></div>
  <section class="card"><h2>Por banco</h2>${tbl([['Banco', 'Recebido', 'Gasto', 'Saldo final'], ...r.banks.map(b => [esc(b.name), $m(b.income), $m(b.expense), $m(b.balance)])])}<small>Compras no cartão aparecem no banco vinculado a ele.</small></section>
  <section class="card"><h2>Evolução das reservas</h2>${tbl([['', 'Valor'], ['No início do período', $m(r.reserve.start)], ['No fim do período', $m(r.reserve.end)], ['Enviado para reservas (extrato)', $m(r.reserve.moved)], ['Resgatado (extrato)', $m(r.reserve.redeemed)]])}</section>
  <section class="card"><h2>Pontos de atenção</h2>${r.points.length ? `<ul>${r.points.map(a => `<li>${a.icon} <b>${esc(a.title)}:</b> ${esc(a.text)}</li>`).join('')}</ul>` : '<p class="muted">Nenhum ponto calculado para este período.</p>'}</section>`;
};
A.rperiod = el => { ui.rperiod = el.dataset.v; render(); };
A.rstep = el => { const s = state(); ui.ranchor = E.shiftAnchor(s.p, s.anchor, +el.dataset.d); render(); };
const current = () => { const s = state(); return buildReport(app.S, s.p, s.anchor); };

function txTable(S, r) {
  return [['Data', 'Descrição', 'Valor (R$)', 'Tipo contábil', 'Categoria', 'Forma', 'Banco', 'Cartão'], ...[...r.list].sort(byDateDesc).map(t => [fmtDate(t.date), t.desc, t.amount / 100, { income: 'Receita', expense: 'Despesa', refund: 'Estorno', transfer: 'Transferência própria', reserve: 'Reserva', redeem: 'Resgate', cardpayment: 'Pagamento de fatura', cardcredit: 'Crédito no cartão' }[t.k], E.catLabel(S, t), METHODS[t.method] || '', t.accountId ? accName(t.accountId) : '', t.cardId ? cardName(t.cardId) : ''])];
}
export async function exportReport(format, r = current()) {
  const S = app.S, name = `relatorio-${r.p}-${r.range[0]}`;
  const summary = [['Total recebido', r.T.income], ['Total gasto', r.T.expense], ['Resultado', r.T.result], ['Saldo final em ' + fmtDate(r.balanceDate), r.balance], ['Taxas recebidas', r.gs.received], ['Taxas pendentes (todas as datas)', r.gs.pending]];
  const extra = [['Despesas fixas', r.nat.F], ['Despesas variáveis', r.nat.V], ['Despesas eventuais', r.nat.E], ['Reservas no início', r.reserve.start], ['Reservas no fim', r.reserve.end]];
  const compare = r.canCmp ? [['Recebido no período anterior', r.PT.income], ['Gasto no período anterior', r.PT.expense]] : [];
  if (format === 'csv') download(name + '.csv', toCSV(txTable(S, r)), 'text/csv;charset=utf-8');
  else if (format === 'xlsx') {
    const R = v => v / 100;
    download(name + '.xlsx', await toXLSX([
      { name: 'Resumo', widths: [36, 18], rows: [['Relatório ' + r.label, ''], ...[...summary, ...extra, ...compare].map(([a, b]) => [a, R(b)]), ...(r.canCmp ? [] : [['Comparação', 'dados insuficientes']])] },
      { name: 'Categorias', widths: [30, 18], rows: [['Categoria', 'Gasto'], ...r.cats.map(c => [c[0], R(c[1])])] },
      { name: 'Bancos', rows: [['Banco', 'Recebido', 'Gasto', 'Saldo final'], ...r.banks.map(b => [b.name, R(b.income), R(b.expense), R(b.balance)])] },
      { name: 'Movimentações', widths: [12, 48, 14, 20, 34, 18, 16, 16], rows: txTable(S, r) },
      { name: 'Taxas', widths: [12, 28, 24, 22, 14, 14], rows: [['Data', 'Local', 'Serviço', 'Status', 'Bruto', 'Líquido'], ...S.gigs.filter(g => g.date >= r.range[0] && g.date <= r.range[1]).map(g => [fmtDate(g.date), g.place, g.service, E.GIG_STATUS[g.status], R(E.gigGross(g)), R(E.gigGross(g) - E.gigCosts(g))])] },
      { name: 'Atenção', widths: [30, 90], rows: [['Ponto', 'Explicação'], ...r.points.map(a => [a.title, a.text])] },
    ]));
  } else {
    const money = rows => rows.map(([a, b]) => [a, $m(b)]);
    download(name + '.pdf', await toPDF('Relatório financeiro', `${r.label}${r.partial ? ' (em andamento)' : ''} · gerado em ${fmtDate(today())}`, [
      { title: 'Resumo', rows: money(summary) },
      { title: 'Comparação com período anterior', rows: r.canCmp ? money(compare) : [['Não há dados suficientes para comparar.']] },
      { title: 'Gastos por categoria', rows: r.cats.length ? r.cats.map(c => [c[0], $m(c[1])]) : [['Sem despesas.']] },
      { title: 'Por banco (gasto / saldo final)', rows: r.banks.map(b => [b.name, `${$m(b.expense)} / ${$m(b.balance)}`]) },
      { title: 'Fixas, variáveis e reservas', rows: money(extra) },
      { title: 'Pontos de atenção', rows: r.points.length ? r.points.map(a => [`${a.title}: ${a.text}`]) : [['Nenhum ponto calculado.']] },
      { title: 'Movimentações', rows: txTable(S, r).slice(1).map(t => [`${t[0]}  ${t[1]}`, $m(Math.round(t[2] * 100))]) },
    ]), 'application/pdf');
  }
}
A.export = async el => { try { await exportReport(el.dataset.f); toast('Arquivo gerado.'); } catch (e) { toast('Não foi possível exportar: ' + e.message, 'red'); } };
A.copySummary = async () => {
  const text = summaryText(current());
  try { await navigator.clipboard.writeText(text); toast('Resumo copiado.'); }
  catch { modal('Copie o resumo', `<textarea rows="16" readonly>${esc(text)}</textarea>`); }
};
A.whats = () => window.open('https://wa.me/?text=' + encodeURIComponent(summaryText(current())), '_blank', 'noopener');
