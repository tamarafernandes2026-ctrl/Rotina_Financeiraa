import { app, ui, A, F, C, P, E, mask, esc, uid, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, check, needMoney, parseMoney, empty, stat, bar } from './core.js';
import { monthEnd, MONTHS } from '../util.js';
import { lineChart } from './charts.js';

const SUG = [['Reserva de emergência', '🛟'], ['Quitação da moto', '🏍️'], ['Manutenção da moto', '🔧'], ['Reserva para pets', '🐾'], ['Compra de móveis', '🛋️'], ['Viagem', '✈️'], ['Investimentos', '📈']];
const ICONS = ['🛟', '🏍️', '🔧', '🐾', '🛋️', '✈️', '📈', '🎯', '🏠', '🎓', '💻', '📱', '🚗', '💍', '🏖️', '🎁'];

export function reserveEvolution(S, n = 6) {
  return [...Array(n)].map((_, i) => { const m = addMonths(ym(today()), i - n + 1), end = monthEnd(m); return { label: fmtMonth(m), short: MONTHS[+m.slice(5) - 1].slice(0, 3), v: sum(S.goals.filter(g => !g.archived), g => (g.createdAt <= end ? g.initial || 0 : 0) + sum((g.contributions || []).filter(c => c.date <= end), c => c.amount)) }; });
}
P.metas = () => {
  const S = app.S, goals = S.goals.filter(g => !g.archived);
  const saved = sum(goals, E.goalSaved), target = sum(goals, g => g.target);
  return `<div class="between"><h1>Meus objetivos</h1><button class="primary" data-act="editGoal">➕ Novo objetivo</button></div>
  ${!goals.length ? `<section class="card"><h2>Escolha um ponto de partida</h2><div class="chips">${SUG.map(([n, i]) => `<button data-act="editGoal" data-name="${n}" data-icon="${i}">${i} ${n}</button>`).join('')}</div></section>` : `
  <div class="stats">${stat('Total acumulado', $m(saved), 'res')}${stat('Total desejado', $m(target))}${stat('Concluído', (target ? Math.round(saved / target * 100) : 0) + '%', 'res')}</div>
  <div class="grid2">${goals.map(g => { const p = E.goalPlan(g); return `<section class="card goal"><div class="between"><h2>${g.icon} ${esc(g.name)}</h2><button class="icon" data-act="editGoal" data-id="${g.id}" aria-label="Editar">✏️</button></div><p><strong class="num res">${$m(p.saved)}</strong> de <span class="num">${$m(g.target)}</span></p>${bar(p.pct, 'res')}<dl><div><dt>Concluído</dt><dd>${Math.floor(p.pct)}%</dd></div><div><dt>Falta</dt><dd class="num">${$m(p.left)}</dd></div><div><dt>Prazo</dt><dd>${g.deadline ? fmtDate(g.deadline) : 'sem prazo'}</dd></div><div><dt>Necessário por mês</dt><dd class="num">${p.left === 0 ? 'concluída 🎉' : p.monthly !== null ? $m(p.monthly) : 'defina um prazo'}</dd></div></dl>
  ${g.deadline && g.deadline < today() && p.left ? '<p class="note red">Prazo vencido. Revise a data ou o valor.</p>' : ''}<div class="row"><button class="res-btn" data-act="contrib" data-id="${g.id}">➕ Guardar</button><button data-act="contrib" data-id="${g.id}" data-out="1">➖ Retirar</button><button data-act="simGoal" data-id="${g.id}">🧮 Simular</button></div></section>`; }).join('')}</div>
  <section class="card"><h2>Evolução das reservas</h2>${lineChart(reserveEvolution(S), 'res', S.settings.hideValues)}</section>`}
  <p class="muted">Guardar dinheiro não é contado como despesa.</p>`;
};
A.editGoal = el => {
  const ds = el?.dataset || {}, g = app.S.goals.find(g => g.id === ds.id) || { name: ds.name || '', icon: ds.icon || '🎯', target: null, initial: 0, deadline: '', initialInternal: false };
  modal(g.id ? 'Editar objetivo' : 'Novo objetivo', `<form data-form="goal" data-id="${g.id || ''}">${field('Nome', inp('name', g.name, 'text', 'required maxlength="60"'))}<div class="grid2">${field('Ícone', sel('icon', ICONS.map(i => [i, i]), g.icon))}${field('Valor desejado (R$)', mny('target', g.target, 'required'))}${field('Já acumulado antes (R$)', mny('initial', g.initial || null))}${field('Prazo', inp('deadline', g.deadline || '', 'date'))}</div>${check('initialInternal', 'Esse valor já acumulado está dentro das contas de uso diário (não pode ser gasto)', g.initialInternal)}<div class="row end">${g.id ? `<button type="button" class="danger-text" data-act="delGoal" data-id="${g.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
F.goal = (d, form) => {
  let g = app.S.goals.find(g => g.id === form.dataset.id);
  const target = Math.abs(needMoney(d.target, 'o valor desejado')), initial = d.initial.trim() ? Math.abs(needMoney(d.initial, 'o valor acumulado', true)) : 0;
  if (!g) { g = { id: uid(), contributions: [], createdAt: today() }; app.S.goals.push(g); }
  Object.assign(g, { name: d.name.trim(), icon: d.icon, target, initial, deadline: d.deadline || null, initialInternal: !!d.initialInternal });
  closeModal(); commit('Objetivo salvo.');
};
A.delGoal = el => confirmBox('Excluir objetivo', 'O objetivo e seus aportes serão excluídos. Nenhuma movimentação do extrato é apagada.', 'Excluir', () => { app.S.goals = app.S.goals.filter(g => g.id !== el.dataset.id); commit('Objetivo excluído.'); });
A.contrib = el => {
  const g = app.S.goals.find(g => g.id === el.dataset.id), out = !!el.dataset.out;
  const used = new Set(app.S.goals.flatMap(g => (g.contributions || []).map(c => c.txId)).filter(Boolean));
  const txs = E.enrich(app.S).filter(t => t.k === (out ? 'redeem' : 'reserve') && !used.has(t.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  modal(`${out ? 'Retirar de' : 'Guardar em'}: ${g.name}`, `<form data-form="contrib" data-id="${g.id}" data-out="${out ? 1 : ''}">${txs.length ? field('Vincular a um lançamento do extrato (opcional)', sel('tx', [['', 'Não vincular'], ...txs.map(t => [t.id, `${fmtDate(t.date)} · ${$m(Math.abs(t.amount))} · ${t.desc.slice(0, 40)}`])], '', 'data-change="contribTx"')) : ''}<div class="grid2">${field('Valor (R$)', mny('amount', null, 'required'))}${field('Data', inp('date', today(), 'date', 'required'))}</div>
  ${field('Onde está esse dinheiro?', sel('where', [['inside', 'Continua na conta do dia a dia (apenas separado)'], ['outside', 'Em poupança, investimento ou caixinha']], 'inside'), 'Se estiver na conta do dia a dia, o app desconta do “disponível para gastar”.')}<div class="row end"><button class="primary">Confirmar</button></div></form>`);
};
C.contribTx = el => { const t = app.S.transactions.find(t => t.id === el.value); if (t) { el.form.amount.value = (Math.abs(t.amount) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); el.form.date.value = t.date; el.form.where.value = 'outside'; } };
F.contrib = (d, form) => {
  const g = app.S.goals.find(g => g.id === form.dataset.id), out = !!form.dataset.out, v = Math.abs(needMoney(d.amount)), internal = d.where === 'inside';
  if (out && v > E.goalSaved(g)) throw new Error('A retirada é maior que o valor acumulado.');
  (g.contributions ||= []).push({ id: uid(), date: d.date, amount: out ? -v : v, internal, txId: d.tx || null });
  closeModal(); commit(out ? 'Retirada registrada.' : 'Valor guardado.');
};
A.simGoal = el => {
  const g = app.S.goals.find(g => g.id === el.dataset.id), p = E.goalPlan(g);
  const start = p.monthly || Math.max(5000, Math.ceil(p.left / 12));
  const max = Math.max(start * 3, 100000);
  modal('Simular: ' + g.name, `<p>Faltam <b class="num">${$m(p.left)}</b>.</p>${field('Contribuição mensal (R$)', mny('sim', start, `data-input="sim" data-id="${g.id}"`))}<input type="range" min="1000" max="${max}" step="1000" value="${start}" data-input="simRange" data-id="${g.id}" aria-label="Ajustar contribuição"><div id="simOut">${simOut(g, start)}</div>`);
};
function simOut(g, v) {
  const r = v > 0 ? E.simulateGoal(g, v) : null;
  const alt = [.5, 1, 1.5, 2].map(f => Math.round(v * f)).filter(x => x > 0);
  return mask(`<p class="note res">${r ? r.months === 0 ? 'Meta já concluída.' : `Previsão: ${r.months} mês(es), em <b>${fmtMonth(r.month)}</b>.` : 'Informe um valor maior.'}</p><div class="tablewrap"><table><tr><th>Por mês</th><th>Meses</th><th>Conclusão</th></tr>${alt.map(x => { const s = E.simulateGoal(g, x); return `<tr><td class="num">${$m(x)}</td><td>${s?.months ?? '—'}</td><td>${s ? fmtMonth(s.month) : '—'}</td></tr>`; }).join('')}</table></div><small>Previsão sem rendimentos.</small>`);
}
const simUpdate = (el, v) => { const g = app.S.goals.find(g => g.id === el.dataset.id); document.getElementById('simOut').innerHTML = simOut(g, v); };
C.sim = el => simUpdate(el, parseMoney(el.value) || 0);
C.simRange = el => { document.querySelector('#modal [name=sim]').value = (el.value / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); simUpdate(el, +el.value); };
