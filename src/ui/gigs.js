import { app, ui, A, F, C, P, E, esc, uid, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, check, accountOpts, needMoney, parseMoney, inputMoney, empty, stat, accName, tabs, bar } from './core.js';
import { monthEnd, addDays, toDate, MONTHS } from '../util.js';
import { barChart } from './charts.js';
import { monthGrid } from './calendar.js';
import { reconcileView } from './reconcile.js';

const gm = () => ui.gm ||= ym(today());
const optMoney = (v, label) => v.trim() ? needMoney(v, label, true) : 0;
const ICON = { agendada: '🗓️', trabalhada: '✅', aguardando: '⏳', recebida: '💰', cancelada: '🚫' };

P.taxas = () => {
  const S = app.S, m = gm(), st = E.gigStats(S, m + '-01', monthEnd(m));
  const tab = ui.gigTab || 'cal';
  const matches = E.gigMatches(S);
  const allWorked = S.gigs.filter(g => !['cancelada', 'agendada'].includes(g.status));
  const forecastGigs = sum(S.gigs.filter(g => g.status === 'agendada' || E.gigPending(g)), E.gigGross);
  let body = '';
  if (tab === 'cal') {
    const picked = ui.gigPick || [];
    body = `<section class="card"><div class="between"><div class="stepper"><button class="icon" data-act="gmStep" data-d="-1" aria-label="Mês anterior">‹</button><strong>${fmtMonth(m)}</strong><button class="icon" data-act="gmStep" data-d="1" aria-label="Próximo mês">›</button></div><button class="${ui.gigMulti ? 'primary' : ''}" data-act="gigMulti" aria-pressed="${!!ui.gigMulti}">☑️ Marcar vários dias</button></div>
    <p class="muted">${ui.gigMulti ? 'Toque nos dias e depois registre todos de uma vez com seu valor padrão.' : 'Toque em um dia para registrar ou ver diárias.'}</p>
    ${monthGrid(m, d => { const l = S.gigs.filter(g => g.date === d); return { sel: picked.includes(d), marks: l.map(g => ({ icon: ICON[g.status], cls: g.status === 'cancelada' ? 'neutral' : 'extra' })), value: sum(l.filter(g => g.status !== 'cancelada'), E.gigGross) }; }, 'gigDay')}
    ${ui.gigMulti && picked.length ? `<div class="row end"><span>${picked.length} dia(s)</span><button data-act="gigBulk" data-quick="1" class="primary" ${S.settings.defaultRate.amount ? '' : 'disabled'}>⚡ Registrar com o padrão</button><button data-act="gigBulk">Revisar antes</button></div>` : ''}
    <div class="legend">${Object.entries(E.GIG_STATUS).map(([k, v]) => `<span>${ICON[k]} ${v}</span>`).join('')}</div></section>
    <section class="card"><h2>Diárias de ${fmtMonth(m)}</h2>${gigList(S.gigs.filter(g => ym(g.date) === m))}</section>`;
  } else if (tab === 'pend') {
    body = `<section class="card"><h2>Pagamentos pendentes</h2>${gigList(S.gigs.filter(E.gigPending))}</section>${matches.length ? `<h2>Encontrados no extrato</h2>${reconcileView()}` : ''}`;
  } else if (tab === 'ganhos') {
    const days = {}; S.gigs.filter(g => ym(g.date) === m && !['cancelada', 'agendada'].includes(g.status)).forEach(g => days[g.date] = (days[g.date] || 0) + E.gigGross(g));
    const weeks = {}; Object.entries(days).forEach(([d, v]) => { const [a] = E.periodRange('semana', d); weeks[a] = (weeks[a] || 0) + v; });
    const months = [...Array(6)].map((_, i) => { const mm = addMonths(m, i - 5), s = E.gigStats(S, mm + '-01', monthEnd(mm)); return { label: MONTHS[+mm.slice(5) - 1].slice(0, 3), full: fmtMonth(mm), values: [s.earned, s.net] }; });
    const rows = (o, f) => Object.keys(o).length ? `<div class="tablewrap"><table>${Object.entries(o).sort().reverse().map(([k, v]) => `<tr><td>${f(k)}</td><td class="num right">${$m(v)}</td></tr>`).join('')}</table></div>` : '<p class="muted">Sem diárias trabalhadas no mês.</p>';
    body = `<section class="card"><h2>Ganhos por mês</h2>${barChart(months, [{ name: 'Bruto', cls: 'extra' }, { name: 'Lucro líquido', cls: 'in' }], S.settings.hideValues)}</section>
    <div class="cols"><section class="card"><h2>Por dia em ${fmtMonth(m)}</h2>${rows(days, fmtDate)}</section><section class="card"><h2>Por semana</h2>${rows(weeks, k => `${fmtDate(k).slice(0, 5)} a ${fmtDate(addDays(k, 6))}`)}</section></div>`;
  } else {
    const paid = S.gigs.filter(g => g.status === 'recebida').sort((a, b) => (b.receivedDate || '').localeCompare(a.receivedDate || ''));
    body = `<section class="card"><h2>Histórico de pagamentos</h2>${paid.length ? gigList(paid, true) : '<p class="muted">Nenhum pagamento recebido ainda.</p>'}</section>`;
  }
  return `<div class="between"><h1>Minhas taxas</h1><div class="row"><button data-act="gigDefault">⚙️ Diária padrão</button><button class="primary" data-act="editGig">➕ Nova diária</button></div></div>
  ${matches.length && tab !== 'pend' ? `<button class="banner extra" data-act="tab" data-key="gigTab" data-v="pend">💼 <span><b>${matches.length} possível(is) pagamento(s)</b> encontrado(s) no extrato</span> <u>Conferir</u></button>` : ''}
  <div class="stats">${stat('Ganho no mês', $m(st.earned), 'extra', fmtMonth(m))}${stat('Lucro líquido no mês', $m(st.net), 'in', `despesas ${$m(st.costs)}`)}${stat('Dias trabalhados', st.days, '', `${st.count} diária(s)`)}${stat('Média por diária', $m(allWorked.length ? Math.round(sum(allWorked, E.gigGross) / allWorked.length) : 0), '', 'todo o histórico')}${stat('Total recebido', $m(sum(S.gigs.filter(g => g.status === 'recebida'), E.gigGross)), 'extra', `${$m(st.received)} no mês`)}${stat('Total pendente', $m(st.pending), 'warn', `${st.pendingList.length} diária(s)`)}${stat('Previsão de renda extra', $m(forecastGigs), 'extra', 'pendentes + agendadas')}</div>
  ${tabs('gigTab', [['cal', 'Calendário'], ['pend', 'A receber'], ['ganhos', 'Ganhos'], ['hist', 'Histórico']], tab)}${body}`;
};
function gigList(l, byPay) {
  if (!l.length) return '<p class="muted">Nada por aqui.</p>';
  return `<div class="list">${(byPay ? l : [...l].sort((a, b) => a.date.localeCompare(b.date))).map(g => `<div class="item"><span class="ico" style="--c:#7c3aed">${ICON[g.status]}</span><button class="plain mid" data-act="editGig" data-id="${g.id}"><b>${esc(g.place)}${g.service ? ' · ' + esc(g.service) : ''}</b><small>${fmtDate(g.date)} · ${E.GIG_STATUS[g.status]}${g.status === 'recebida' ? ` em ${fmtDate(g.receivedDate)} ${g.txId ? '(conferido no extrato)' : '(marcado manualmente)'}` : g.expected ? ` · previsto ${fmtDate(g.expected)}` : ''}</small></button><span class="right"><b class="num extra">${$m(E.gigGross(g))}</b><small>líquido ${$m(E.gigGross(g) - E.gigCosts(g))}</small></span>
  ${g.status === 'agendada' && g.date <= today() ? `<button data-act="gigStatus" data-id="${g.id}" data-v="aguardando">Trabalhei</button>` : E.gigPending(g) ? `<button data-act="gigStatus" data-id="${g.id}" data-v="recebida">Recebi</button>` : ''}</div>`).join('')}</div>`;
}
A.gmStep = el => { ui.gm = addMonths(gm(), +el.dataset.d); render(); };
A.gigMulti = () => { ui.gigMulti = !ui.gigMulti; ui.gigPick = []; render(); };
A.gigDay = el => {
  const d = el.dataset.date;
  if (ui.gigMulti) { const p = ui.gigPick ||= []; p.includes(d) ? p.splice(p.indexOf(d), 1) : p.push(d); render(); return; }
  const l = app.S.gigs.filter(g => g.date === d);
  if (!l.length) return A.editGig({ dataset: { date: d } });
  modal('Diárias em ' + fmtDate(d), `${gigList(l)}<div class="row end"><button class="primary" data-act="editGig" data-date="${d}">➕ Outra diária neste dia</button></div>`);
};
A.gigStatus = el => {
  const g = app.S.gigs.find(x => x.id === el.dataset.id), v = el.dataset.v;
  if (v === 'recebida') {
    const m = E.gigMatches(app.S).find(m => m.gigs.some(x => x.id === g.id));
    if (m) { ui.gigTab = 'pend'; closeModal(); render(); toast('Há um crédito no extrato que combina. Confirme-o para não contar a renda duas vezes.'); return; }
    return confirmBox('Marcar como recebida', `Confirmar o recebimento de ${$m(E.gigGross(g))} de ${g.place}? Quando o extrato for importado, o app pedirá para vincular o crédito, sem contar em dobro.`, 'Marcar recebida', () => { g.status = 'recebida'; g.receivedDate = today(); commit('Taxa marcada como recebida.'); }, false);
  }
  g.status = v; closeModal(); commit('Status atualizado.');
};
function gigForm(g, dates) {
  const S = app.S;
  return `<form data-form="gig" data-id="${g.id || ''}" data-dates="${dates ? dates.join(',') : ''}">
  ${dates ? `<p><b>${dates.length} dias:</b> ${dates.map(fmtDate).join(', ')}</p>` : field('Data do trabalho', inp('date', g.date, 'date', 'required'))}
  <div class="grid2">${field('Local ou empresa', inp('place', g.place, 'text', 'required list="places" maxlength="60"'))}${field('Tipo de serviço', inp('service', g.service, 'text', 'maxlength="60"'))}</div><datalist id="places">${[...new Set(S.gigs.map(x => x.place))].map(p => `<option value="${esc(p)}">`).join('')}</datalist>
  <div class="grid2">${field('Valor da diária (R$)', mny('rate', g.rate || null, 'required'))}${field('Valor adicional', mny('extra', g.extra || null))}${field('Início', inp('start', g.start, 'time'))}${field('Término', inp('end', g.end, 'time'))}${field('Despesa com transporte', mny('transport', g.transport || null))}${field('Despesa com alimentação', mny('food', g.food || null))}${field('Pagamento previsto para', inp('expected', g.expected, 'date'), dates ? 'Em branco: usa o prazo padrão de cada dia.' : '')}${field('Banco que vai receber', sel('accountId', accountOpts('Não definido'), g.accountId))}</div>
  ${field('Status', sel('status', [...(dates ? [['auto', 'Automático (futuro: agendada; passado: aguardando)']] : []), ...Object.entries(E.GIG_STATUS)], g.status))}
  ${field('Observação (opcional)', `<textarea name="note" rows="2" maxlength="300">${esc(g.note || '')}</textarea>`)}
  <small>As despesas informadas aqui servem para calcular o lucro. Se pagas pelo banco, elas já entram nas despesas pelo extrato.</small>
  <div class="row end">${g.id ? `<button type="button" class="danger-text" data-act="delGig" data-id="${g.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`;
}
const fromDefault = date => { const d = app.S.settings.defaultRate; return { date, place: d.place, service: d.service, rate: d.amount, start: d.start, end: d.end, accountId: d.accountId, transport: d.transport, food: d.food, expected: date ? addDays(date, d.payDays) : '', status: date > today() ? 'agendada' : 'aguardando' }; };
A.editGig = el => { const g = app.S.gigs.find(x => x.id === el?.dataset.id) || fromDefault(el?.dataset.date || today()); modal(g.id ? 'Editar diária' : 'Nova diária', gigForm(g)); };
A.gigBulk = el => {
  const dates = [...(ui.gigPick || [])].sort(); if (!dates.length) return;
  const d = app.S.settings.defaultRate;
  if (el.dataset.quick && d.amount && d.place) {
    for (const date of dates) app.S.gigs.push({ id: uid(), ...fromDefault(date), extra: 0, note: '', txId: null });
    ui.gigPick = []; ui.gigMulti = false; commit(`${dates.length} diária(s) registrada(s).`);
  } else modal('Registrar vários dias', gigForm({ ...fromDefault(''), status: 'auto' }, dates));
};
F.gig = (d, form) => {
  const S = app.S, dates = form.dataset.dates ? form.dataset.dates.split(',') : null;
  const base = { place: d.place.trim(), service: d.service.trim(), rate: needMoney(d.rate, 'o valor da diária'), extra: optMoney(d.extra, 'o adicional'), transport: optMoney(d.transport, 'o transporte'), food: optMoney(d.food, 'a alimentação'), start: d.start, end: d.end, accountId: d.accountId || '', note: d.note.trim() };
  if (dates) for (const date of dates) { const status = d.status === 'auto' ? (date > today() ? 'agendada' : 'aguardando') : d.status; S.gigs.push({ id: uid(), ...base, date, expected: d.expected || addDays(date, S.settings.defaultRate.payDays), status, receivedDate: status === 'recebida' ? today() : null, txId: null }); }
  else {
    let g = S.gigs.find(x => x.id === form.dataset.id);
    if (!g) { g = { id: uid(), txId: null }; S.gigs.push(g); }
    if (g.txId && (d.status !== 'recebida' || base.rate + base.extra !== E.gigGross(g))) E.unlinkTx(S, g.txId);
    Object.assign(g, base, { date: d.date, expected: d.expected, status: d.status });
    g.receivedDate = g.status === 'recebida' ? g.receivedDate || today() : null;
    ui.gm = ym(d.date);
  }
  ui.gigPick = []; ui.gigMulti = false; closeModal(); commit('Diária salva.');
};
A.delGig = el => confirmBox('Excluir diária', 'A diária será excluída. Um crédito vinculado continua no extrato.', 'Excluir', () => { const g = app.S.gigs.find(x => x.id === el.dataset.id); if (g.txId) E.unlinkTx(app.S, g.txId); app.S.gigs = app.S.gigs.filter(x => x.id !== el.dataset.id); commit('Diária excluída.'); });
A.gigDefault = () => {
  const d = app.S.settings.defaultRate;
  modal('Diária padrão', `<form data-form="gigDef"><p class="muted">Preenche automaticamente as novas diárias.</p><div class="grid2">${field('Valor padrão (R$)', mny('amount', d.amount || null, 'required'))}${field('Local ou empresa', inp('place', d.place))}${field('Tipo de serviço', inp('service', d.service))}${field('Banco que recebe', sel('accountId', accountOpts('Não definido'), d.accountId))}${field('Início', inp('start', d.start, 'time'))}${field('Término', inp('end', d.end, 'time'))}${field('Transporte por dia', mny('transport', d.transport || null))}${field('Alimentação por dia', mny('food', d.food || null))}${field('Dias até o pagamento', inp('payDays', d.payDays, 'number', 'min="0" max="90"'))}</div><div class="row end"><button class="primary">Salvar padrão</button></div></form>`);
};
F.gigDef = d => { app.S.settings.defaultRate = { amount: needMoney(d.amount), place: d.place.trim(), service: d.service.trim(), accountId: d.accountId, start: d.start, end: d.end, transport: optMoney(d.transport), food: optMoney(d.food), payDays: Math.max(0, +d.payDays || 0) }; closeModal(); commit('Diária padrão salva.'); };
