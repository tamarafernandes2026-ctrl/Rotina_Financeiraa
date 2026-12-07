import { app, ui, A, F, C, P, E, esc, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, commit, render, go, toast, field, inp, empty, txRow, download, accName } from './core.js';
import { monthEnd, dayInMonth, toDate, addDays } from '../util.js';
import { requestNotifications } from './notify.js';

export function monthGrid(m, info, act) {
  const first = (toDate(m + '-01').getDay() + 6) % 7, days = +monthEnd(m).slice(8);
  let h = `<div class="cal">${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => `<span class="wd">${d}</span>`).join('')}${'<span></span>'.repeat(first)}`;
  for (let i = 1; i <= days; i++) {
    const d = dayInMonth(m, i), x = info(d);
    const icons = [...new Map(x.marks.map(k => [k.icon, k])).values()];
    h += `<button class="day ${d === today() ? 'today' : ''} ${x.sel ? 'sel' : ''}" data-act="${act}" data-date="${d}" aria-label="${fmtDate(d)}, ${x.marks.length} item(ns)" ${x.sel ? 'aria-pressed="true"' : ''}><b>${i}</b><span class="marks">${icons.slice(0, 3).map(k => `<i class="${k.cls}">${k.icon}</i>`).join('')}${icons.length > 3 ? '<em>+</em>' : ''}</span>${x.value ? `<small class="num">${app.S.settings.hideValues ? '••' : Math.round(x.value / 100)}</small>` : ''}</button>`;
  }
  return h + '</div>';
}

export const TYPES = { salario: ['💼', 'Salário', 'in'], extra: ['🛠️', 'Trabalho extra', 'extra'], taxa: ['💰', 'Recebimento de taxa', 'extra'], conta: ['🧾', 'Boletos e contas', 'out'], parcela: ['🔢', 'Parcelas', 'out'], mensalidade: ['🎓', 'Mensalidades', 'out'], assinatura: ['🔁', 'Assinaturas', 'out'], fatura: ['💳', 'Faturas de cartão', 'warn'], reserva: ['🐷', 'Reservas', 'res'], meta: ['🎯', 'Metas', 'res'] };

export function events(m) {
  const S = app.S, ev = [], add = (date, type, title, value, status, go, key) => ev.push({ date, type, title, value, status, go, key });
  for (const o of E.occurrences(S, m)) {
    const type = o.r.type === 'salario' ? 'salario' : o.r.type;
    add(o.due, type, o.r.name, o.r.amount, o.paid ? (o.income ? 'recebido' : 'pago') : o.due < today() && o.due >= (o.r.createdAt || '') ? 'em atraso' : 'previsto', null, o.key);
  }
  const list = E.enrich(S);
  for (const t of list.filter(t => ym(t.date) === m)) {
    if (t.k === 'income' && t.sub === 'salario' && !t.billKey) add(t.date, 'salario', t.desc, t.amount, 'recebido');
    if (t.k === 'reserve' && !t.billKey) add(t.date, 'reserva', t.desc, -t.amount, 'feita');
  }
  for (const g of S.gigs.filter(g => g.status !== 'cancelada')) {
    if (ym(g.date) === m) add(g.date, 'extra', g.place + (g.service ? ' · ' + g.service : ''), E.gigGross(g), E.GIG_STATUS[g.status].toLowerCase(), 'taxas');
    const pay = g.status === 'recebida' ? g.receivedDate : g.expected;
    if (pay && ym(pay) === m) add(pay, 'taxa', g.place, E.gigGross(g), g.status === 'recebida' ? 'recebida' : 'previsto', 'taxas');
  }
  for (const c of S.cards) { const v = E.cardSummary(S, c).invoices[m]; if (v && v.total > 0) add(v.due, 'fatura', 'Fatura ' + c.name, v.total, v.paid ? 'paga' : v.projected && !v.items.length ? 'projeção de parcelas' : 'a pagar', 'cartoes'); }
  for (const g of S.goals.filter(g => !g.archived)) {
    if (g.deadline && ym(g.deadline) === m) add(g.deadline, 'meta', 'Prazo: ' + g.name, g.target, 'meta', 'metas');
    for (const c of g.contributions || []) if (ym(c.date) === m && c.amount > 0 && !c.txId) add(c.date, 'reserva', 'Guardado para ' + g.name, c.amount, 'feita', 'metas');
  }
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}

const gm = () => ui.cm ||= ym(today());
const evRow = e => `<div class="item"><span class="ico ${TYPES[e.type][2]}">${TYPES[e.type][0]}</span><span class="mid"><b>${esc(e.title)}</b><small>${fmtDate(e.date)} · ${TYPES[e.type][1]} · ${e.status}</small></span><b class="num ${TYPES[e.type][2]}">${$m(e.value)}</b>${e.key && !['pago', 'recebido'].includes(e.status) ? `<button data-act="payBill" data-key="${e.key}">${e.type === 'salario' ? 'Recebi' : 'Pagar'}</button>` : e.key ? `<button data-act="unpayBill" data-key="${e.key}">Desfazer</button>` : e.go ? `<button data-act="go" data-to="${e.go}">Abrir</button>` : ''}</div>`;

P.calendario = () => {
  const m = gm(), ev = events(m), hidden = ui.calHide ||= {};
  const vis = ev.filter(e => !hidden[e.type]);
  const open = vis.filter(e => ['previsto', 'em atraso', 'a pagar'].includes(e.status));
  return `<div class="between"><h1>Calendário financeiro</h1><div class="row"><button data-act="reminders">🔔 Lembretes</button><button class="primary" data-act="editBill">➕ Compromisso</button></div></div>
  <section class="card"><div class="stepper"><button class="icon" data-act="cmStep" data-d="-1" aria-label="Mês anterior">‹</button><strong>${fmtMonth(m)}</strong><button class="icon" data-act="cmStep" data-d="1" aria-label="Próximo mês">›</button></div>
  ${monthGrid(m, d => ({ marks: vis.filter(e => e.date === d).map(e => ({ icon: TYPES[e.type][0], cls: TYPES[e.type][2] })) }), 'calDay')}
  <div class="chips">${Object.entries(TYPES).map(([k, [i, l, c]]) => `<button class="filter ${c} ${hidden[k] ? '' : 'on'}" aria-pressed="${!hidden[k]}" data-act="calToggle" data-k="${k}">${i} ${l}</button>`).join('')}</div></section>
  <section class="card"><h2>Em aberto em ${fmtMonth(m)}</h2>${open.length ? `<div class="list">${open.map(evRow).join('')}</div>` : '<p class="muted">Nada em aberto.</p>'}</section>`;
};
A.cmStep = el => { ui.cm = addMonths(gm(), +el.dataset.d); render(); };
A.calToggle = el => { ui.calHide[el.dataset.k] = !ui.calHide[el.dataset.k]; render(); };
A.calDay = el => {
  const d = el.dataset.date, ev = events(ym(d)).filter(e => e.date === d), tx = E.enrich(app.S).filter(t => t.date === d);
  modal(fmtDate(d), `<h3>Compromissos</h3>${ev.length ? `<div class="list">${ev.map(evRow).join('')}</div>` : '<p class="muted">Nenhum compromisso.</p>'}<h3>Movimentações</h3>${tx.length ? `<div class="list">${tx.map(t => txRow(t)).join('')}</div>` : '<p class="muted">Nenhuma movimentação.</p>'}<div class="row end"><button data-act="editGig" data-date="${d}">🛠️ Nova diária</button><button data-act="editBill" data-date="${d}">➕ Compromisso</button></div>`);
};
A.reminders = () => {
  const s = app.S.settings;
  const perm = 'Notification' in window ? Notification.permission : 'indisponível';
  modal('Lembretes', `<form data-form="rem">${field('Avisar com quantos dias de antecedência', inp('days', s.reminderDays, 'number', 'min="0" max="30"'))}<div class="row end"><button class="primary">Salvar</button></div></form>
  <h3>No app</h3><p>Contas e pagamentos próximos aparecem nos alertas ao abrir o app.</p><button data-act="notifOn">${s.notifications && perm === 'granted' ? '✅ Notificações ativadas' : 'Ativar notificações do aparelho'}</button><small class="muted block">As notificações aparecem quando o app é aberto. Um app web local não consegue avisar enquanto está fechado.</small>
  <h3>Com o app fechado</h3><p>Exporte os vencimentos para a agenda do celular. Ela dispara os alarmes mesmo com o app fechado.</p><button data-act="ics">📆 Exportar para a agenda (.ics)</button>`);
};
F.rem = d => { app.S.settings.reminderDays = Math.max(0, Math.min(30, +d.days || 0)); closeModal(); commit('Lembretes atualizados.'); };
A.notifOn = () => requestNotifications();
A.ics = () => {
  const months = [0, 1, 2, 3].map(i => addMonths(ym(today()), i));
  const list = months.flatMap(events).filter(e => e.date >= today() && ['previsto', 'a pagar', 'projeção de parcelas'].includes(e.status));
  if (!list.length) return toast('Não há vencimentos futuros para exportar.');
  const x = s => s.replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, ' '), dt = d => d.replace(/-/g, '');
  const days = app.S.settings.reminderDays;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Minha Vida Financeira//PT-BR'];
  list.forEach((e, i) => lines.push('BEGIN:VEVENT', `UID:mvf-${dt(e.date)}-${i}@local`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`, `DTSTART;VALUE=DATE:${dt(e.date)}`, `DTEND;VALUE=DATE:${dt(addDays(e.date, 1))}`, `SUMMARY:${x(`${TYPES[e.type][1]}: ${e.title}`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Lembrete', days ? `TRIGGER:-P${days}D` : 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  download('vencimentos.ics', lines.join('\r\n'), 'text/calendar');
};
