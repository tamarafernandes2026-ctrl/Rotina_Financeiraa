import { app, ui, A, F, C, P, E, FM, esc, uid, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, confirmBox, render, go, toast, field, inp, mny, sel, needMoney, empty, stat, bar, tabs, download } from './core.js';
import { dayInMonth, monthEnd, pad, toDate } from '../util.js';
import { barChart } from './charts.js';
import * as TV from '../tvault.js';

const ME = 'm-tamara', INACT = 2 * 60 * 1000, PROTECTED = ['meu', 'taxas'];
const SEED = [['Estacionamento', 16000, 25], ['Internet', 10480, 25], ['Pet Love', 8000, 16], ['Gasolina', 9000, null], ['Óleo da moto', 5000, null], ['Ração dos cachorros', 8000, null]];
const mon = () => ui.tvMonth ||= ym(today());
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const D = () => TV.get();
const monthNav = () => `<div class="monthnav"><button data-act="tvMonth" data-d="-1" aria-label="Mês anterior">◀</button><strong>${cap(fmtMonth(mon()))}</strong><button data-act="tvMonth" data-d="1" aria-label="Próximo mês">▶</button></div>`;
A.tvMonth = el => { ui.tvMonth = addMonths(mon(), +el.dataset.d); render(); };
const save = async msg => { try { await TV.save(); if (msg) toast(msg); } catch (e) { toast('Não foi possível salvar: ' + e.message, 'red'); } render(); };

/* ---------- bloqueio: inatividade, saída da área e troca de aparelho/aba ---------- */
let last = Date.now(), hiddenAt = null;
const relock = (why) => { if (!TV.isOpen()) return; TV.lock(); ui.tvMode = null; if (PROTECTED.includes(ui.route)) { render(); if (why) toast(why); } };
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { last = Date.now(); }, true);
setInterval(() => { if (TV.isOpen() && Date.now() - last > INACT) relock('Área pessoal bloqueada por inatividade.'); }, 10000);
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else { if (hiddenAt && Date.now() - hiddenAt > 60000) relock(); hiddenAt = null; last = Date.now(); } });
window.addEventListener('hashchange', () => { if (!PROTECTED.includes(location.hash.slice(1))) { TV.lock(); ui.tvMode = null; ui.tvCode = null; } });

/* ---------- tela de senha ---------- */
let hasPw = null;
async function refreshHas() { hasPw = await TV.exists(); }
function gate(inner) {
  TV.useDemo(!!app.demo);
  if (TV.isOpen()) return inner();
  if (hasPw === null || ui.tvStale !== app.demo) { ui.tvStale = !!app.demo; refreshHas().then(render); return '<p class="muted">Abrindo…</p>'; }
  const priv = '<p class="muted">🔒 Área pessoal e privada. Seus dados ficam cifrados com a sua senha: sem ela, nem o administrador consegue ler.</p>';
  if (!hasPw) return `<div class="card narrow"><h1>Meu Financeiro</h1>${priv}<h2>Crie sua senha</h2><form data-form="tvCreate">${field('Senha (mínimo 6 caracteres)', '<input name="a" type="password" minlength="6" required autocomplete="new-password">')}${field('Repita a senha', '<input name="b" type="password" minlength="6" required autocomplete="new-password">')}<p class="note yellow">Ao criar, você recebe um código de recuperação. Guarde-o: é a única forma de recuperar a senha.</p><button class="primary lg">Criar senha e entrar</button></form></div>`;
  if (ui.tvMode === 'forgot') return `<div class="card narrow"><h1>Recuperar senha</h1><form data-form="tvRecover">${field('Código de recuperação', '<input name="code" required autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX">')}${field('Nova senha', '<input name="a" type="password" minlength="6" required autocomplete="new-password">')}<button class="primary lg">Recuperar</button> <button type="button" data-act="tvMode" data-m="">Voltar</button></form></div>`;
  return `<div class="card narrow"><h1>Meu Financeiro</h1>${priv}<form data-form="tvUnlock">${field('Senha', '<input name="pw" type="password" required autofocus autocomplete="current-password">')}<button class="primary lg">Entrar</button></form><p><button class="plain" data-act="tvMode" data-m="forgot">Esqueci a senha</button></p></div>`;
}
A.tvMode = el => { ui.tvMode = el.dataset.m || null; render(); };
F.tvCreate = async d => {
  if (d.a !== d.b) throw new Error('As senhas não são iguais.');
  ui.tvCode = await TV.create(d.a, seedData()); hasPw = true; last = Date.now(); render();
};
F.tvUnlock = async d => { await TV.unlock(d.pw); last = Date.now(); migrateData(); ui.tvMode = null; render(); };
F.tvRecover = async d => { ui.tvCode = await TV.recover(d.code, d.a); last = Date.now(); ui.tvMode = null; toast('Senha redefinida.'); render(); };
A.tvLock = () => { TV.lock(); ui.tvMode = null; render(); };
function seedData() {
  const d = TV.emptyData(), from = ym(today());
  d.fixed = SEED.map(([name, amount, day]) => ({ id: uid(), name, amount, day, from }));
  return d;
}
function migrateData() { const d = D(); d.rate ||= 15000; d.days ||= {}; d.paid ||= {}; d.entries ||= []; d.fixed ||= []; d.salary ||= { hist: [], day: 5 }; d.salary.hist ||= []; }
const codeCard = () => ui.tvCode ? `<section class="card"><h2>🔑 Seu código de recuperação</h2><p class="num" style="font-size:1.5rem;letter-spacing:.08em">${esc(ui.tvCode)}</p><p class="note red">Anote em papel e guarde longe do celular. Ele aparece só desta vez e não é mostrado de novo; se esquecer a senha e perder o código, os dados não podem ser recuperados.</p><button class="primary" data-act="tvCodeOk">Anotei, continuar</button></section>` : '';
A.tvCodeOk = () => { ui.tvCode = null; render(); };

/* ---------- cálculo do mês ---------- */
const salaryFor = (d, m) => [...d.salary.hist].filter(h => h.from <= m).sort((a, b) => b.from.localeCompare(a.from))[0]?.net || 0;
export function fixedStatus(d, f, m) {
  if (d.paid[m]?.[f.id]) return ['paga', 'Paga', 'in'];
  if (f.day && dayInMonth(m, f.day) < today()) return ['atrasada', 'Atrasada', 'red'];
  return ['pendente', 'Pendente', 'warn'];
}
export function calc(d, m, L = E.enrich(app.S)) {
  const md = FM.monthData(app.S, L, m), me = md.per[ME];
  const fixed = d.fixed.filter(f => f.from <= m).map(f => {
    // se a conta já aparece no cartão do pai, conta só uma vez (pelo cartão)
    const keys = String(f.name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    const onCard = !!me && me.fixed.some(t => { const dd = (t.desc || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); return keys.length >= 3 && dd.includes(keys); });
    return { f, st: onCard ? ['paga', 'Paga no cartão', 'in'] : fixedStatus(d, f, m), onCard };
  });
  const inM = d.entries.filter(e => e.date.startsWith(m));
  const sal = salaryFor(d, m), rendas = sum(inM.filter(e => e.type === 'renda'), e => e.amount), desc = sum(inM.filter(e => e.type === 'desconto'), e => e.amount), gastos = sum(inM.filter(e => e.type === 'gasto'), e => e.amount);
  const tdays = Object.keys(d.days).filter(k => k.startsWith(m)), taxas = tdays.length * d.rate;
  const fixedTotal = sum(fixed.filter(x => !x.onCard), x => x.f.amount), card = me ? me.total : 0;
  const income = sal + rendas + taxas - desc, committed = fixedTotal + card + gastos;
  return { m, fixed, entries: inM, sal, rendas, desc, gastos, taxas, tdays, fixedTotal, card, income, committed, saldo: income - committed, me, md };
}

/* ---------- página Meu Financeiro ---------- */
P.meu = () => gate(() => {
  const d = D(), t = ui.meuTab ||= 'painel';
  const T = [['painel', '📊 Painel'], ['fixas', '📌 Despesas fixas'], ['salario', '💰 Salário'], ['cartao', '💳 Cartão do pai'], ['lanc', '🧾 Outros lançamentos'], ['seg', '🔐 Segurança']];
  return `<div class="between"><h1>Meu Financeiro</h1><button data-act="tvLock">🔒 Bloquear agora</button></div>${codeCard()}${tabs('meuTab', T, t)}${monthNav()}${{ painel, fixas, salario, cartao, lanc, seg }[t](d)}`;
});
const rowBar = (label, v, max, cls = '') => `<div class="catrow"><span>${label}</span><span class="num">${$m(v)}</span>${bar(max ? v / max * 100 : 0, cls)}</div>`;
function painel(d) {
  const c = calc(d, mon()), max = Math.max(1, c.income, c.committed);
  const hist = [...Array(6)].map((_, i) => addMonths(mon(), i - 5)).map(m => ({ m, c: calc(d, m) }));
  const next = [];
  for (const m of [ym(today()), addMonths(ym(today()), 1)]) for (const x of calc(d, m).fixed) if (x.f.day && x.st[0] !== 'paga') { const due = dayInMonth(m, x.f.day); if (due <= addDaysIso(today(), 30)) next.push({ name: x.f.name, due, amount: x.f.amount, st: x.st }); }
  next.sort((a, b) => a.due.localeCompare(b.due));
  return `<div class="stats">${stat('Salário', $m(c.sal), 'in')}${stat('Despesas fixas', $m(c.fixedTotal), 'out')}${stat('Cartão do pai', $m(c.card), 'out')}${stat('Taxas realizadas', $m(c.taxas), 'extra', `${c.tdays.length} taxa(s)`)}${stat('Outras despesas', $m(c.gastos), 'out')}${stat('Saldo disponível', $m(c.saldo), c.saldo < 0 ? 'out' : 'res')}</div>
  <section class="card"><h2>Resumo do mês</h2>${rowBar('Salário recebido', c.sal, max)}${c.rendas ? rowBar('Rendas adicionais', c.rendas, max) : ''}${rowBar('Taxas realizadas', c.taxas, max, 'res')}${c.desc ? rowBar('Descontos e ajustes', c.desc, max, 'yellow') : ''}
  <hr>${rowBar('Despesas fixas', c.fixedTotal, max, 'red')}${rowBar('Gastos no cartão do pai', c.card, max, 'red')}${rowBar('Outras despesas', c.gastos, max, 'red')}${rowBar('Total comprometido', c.committed, max, 'red')}
  <p class="between"><b>Saldo restante</b><b class="num ${c.saldo < 0 ? 'out' : 'res'}">${$m(c.saldo)}</b></p>
  <p class="muted">Salário + taxas + rendas − descontos − despesas fixas − gastos pessoais − cartão do pai.</p>${c.saldo < 0 ? '<p class="note red">Os compromissos passaram da renda do mês.</p>' : ''}</section>
  <section class="card"><h2>Próximos vencimentos</h2>${next.length ? `<ul class="plainlist">${next.slice(0, 6).map(n => `<li><span>${esc(n.name)} <small>vence ${fmtDate(n.due)}</small></span><span><b class="num">${$m(n.amount)}</b> <span class="badge ${n.st[2]}">${n.st[1]}</span></span></li>`).join('')}</ul>` : '<p class="muted">Nada pendente com data nos próximos 30 dias.</p>'}</section>
  <section class="card"><h2>Últimos 6 meses</h2>${barChart(hist.map(h => ({ label: h.m.slice(5) + '/' + h.m.slice(2, 4), full: fmtMonth(h.m), values: [h.c.income, h.c.committed] })), [{ name: 'Renda', cls: 'in' }, { name: 'Comprometido', cls: 'out' }], app.S.settings.hideValues)}</section>`;
}
const addDaysIso = (s, n) => { const x = toDate(s); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };

/* despesas fixas */
function fixas(d) {
  const c = calc(d, mon());
  return `<div class="between"><p><b>Total do mês:</b> <span class="num">${$m(sum(c.fixed, x => x.f.amount))}</span> <small>(${c.fixed.length} despesas)</small></p><button class="primary" data-act="tvFixed">➕ Nova despesa</button></div>
  ${c.fixed.length ? `<section class="card"><ul class="plainlist">${c.fixed.map(({ f, st, onCard }) => `<li><span><b>${esc(f.name)}</b><br><small>${f.day ? 'vence dia ' + f.day : 'vencimento a definir'}${onCard ? ' · já aparece no cartão do pai (contada uma vez)' : ''}</small></span><span class="right"><b class="num">${$m(f.amount)}</b> <span class="badge ${st[2]}">${st[1]}</span><br>${onCard ? '' : `<button data-act="tvPaid" data-id="${f.id}">${st[0] === 'paga' ? '↩️ Desfazer' : '✅ Paga'}</button>`} <button class="icon" data-act="tvFixed" data-id="${f.id}" aria-label="Editar">✏️</button></span></li>`).join('')}</ul></section>` : empty('📌', 'Nenhuma despesa fixa neste mês.')}
  <p class="muted">As despesas se repetem todos os meses a partir de quando foram cadastradas. Quando a mesma cobrança aparece no cartão do pai, ela é contada uma vez só.</p>`;
}
A.tvFixed = el => {
  const f = D().fixed.find(x => x.id === el?.dataset.id) || { name: '', amount: null, day: '' };
  modal(f.id ? 'Editar despesa' : 'Nova despesa fixa', `<form data-form="tvFixed" data-id="${f.id || ''}">${field('Nome', inp('name', f.name, 'text', 'required maxlength="40"'))}<div class="grid2">${field('Valor (R$)', mny('amount', f.amount, 'required'))}${field('Dia do vencimento', inp('day', f.day || '', 'number', 'min="1" max="31" placeholder="A definir"'))}</div>
  <div class="row end">${f.id ? `<button type="button" class="danger-text" data-act="tvFixedDel" data-id="${f.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
F.tvFixed = async (d, form) => {
  const D_ = D(); let f = D_.fixed.find(x => x.id === form.dataset.id);
  if (!f) { f = { id: uid(), from: mon() }; D_.fixed.push(f); }
  Object.assign(f, { name: d.name.trim(), amount: Math.abs(needMoney(d.amount)), day: d.day ? Math.min(31, Math.max(1, +d.day)) : null });
  closeModal(); await save('Despesa salva.');
};
A.tvFixedDel = el => confirmBox('Excluir despesa', 'Ela deixa de aparecer em todos os meses.', 'Excluir', async () => { const d = D(); d.fixed = d.fixed.filter(x => x.id !== el.dataset.id); await save('Despesa excluída.'); });
A.tvPaid = async el => { const d = D(), m = mon(); (d.paid[m] ||= {}); if (d.paid[m][el.dataset.id]) delete d.paid[m][el.dataset.id]; else d.paid[m][el.dataset.id] = today(); await save(); };

/* salário */
function salario(d) {
  const m = mon(), c = calc(d, m), cur = salaryFor(d, ym(today())), hist = [...d.salary.hist].sort((a, b) => b.from.localeCompare(a.from));
  const received = m < ym(today()) || (m === ym(today()) && dayInMonth(m, d.salary.day || 5) <= today());
  return `<section class="card"><h2>Salário líquido</h2><p><b class="num in" style="font-size:1.4rem">${$m(c.sal)}</b> <span class="badge ${received ? 'in' : 'warn'}">${c.sal ? (received ? 'Recebido' : 'A receber') : 'Não cadastrado'}</span></p>
  <p class="muted">Recebimento: dia ${d.salary.day || 5}. Fica salvo até você atualizar.</p><button class="primary" data-act="tvSalary">✏️ ${hist.length ? 'Atualizar salário' : 'Cadastrar salário'}</button>
  ${hist.length > 1 ? `<details><summary>Histórico de salários</summary><ul class="plainlist">${hist.map(h => `<li><span>a partir de ${h.from.slice(5)}/${h.from.slice(0, 4)}</span><b class="num">${$m(h.net)}</b></li>`).join('')}</ul></details>` : ''}</section>
  <section class="card"><div class="between"><h2>Rendas adicionais e descontos</h2><button data-act="tvEntry" data-type="renda">➕ Renda</button><button data-act="tvEntry" data-type="desconto">➖ Desconto</button></div>${entryList(c.entries.filter(e => e.type !== 'gasto'))}</section>
  <section class="card"><h2>Conta do mês</h2>${[['Salário', c.sal], ['+ Rendas adicionais', c.rendas], ['+ Taxas realizadas', c.taxas], ['− Descontos e ajustes', -c.desc], ['− Despesas fixas', -c.fixedTotal], ['− Gastos pessoais', -c.gastos], ['− Cartão do pai', -c.card]].map(([l, v]) => `<p class="between"><span>${l}</span><span class="num">${$m(v)}</span></p>`).join('')}<hr><p class="between"><b>= Saldo disponível</b><b class="num ${c.saldo < 0 ? 'out' : 'res'}">${$m(c.saldo)}</b></p></section>`;
}
A.tvSalary = () => { const d = D(); modal('Salário líquido', `<form data-form="tvSalary">${field('Valor líquido mensal (R$)', mny('net', salaryFor(d, mon()) || null, 'required'))}<div class="grid2">${field('Dia do recebimento', inp('day', d.salary.day || 5, 'number', 'min="1" max="31" required'))}${field('Vale a partir de', inp('from', mon(), 'month', 'required'))}</div><div class="row end"><button class="primary">Salvar</button></div></form>`); };
F.tvSalary = async d => {
  const D_ = D(), net = Math.abs(needMoney(d.net, 'o salário líquido'));
  D_.salary.hist = D_.salary.hist.filter(h => h.from !== d.from); D_.salary.hist.push({ from: d.from, net }); D_.salary.day = Math.min(31, Math.max(1, +d.day || 5));
  closeModal(); await save('Salário salvo.');
};

/* outros lançamentos */
const TYPES = { renda: ['Renda adicional', 'in', 1], desconto: ['Desconto ou ajuste', 'warn', -1], gasto: ['Gasto pessoal', 'out', -1] };
const entryList = l => l.length ? `<ul class="plainlist">${l.sort((a, b) => b.date.localeCompare(a.date)).map(e => `<li><span>${esc(e.desc)} <small>${fmtDate(e.date)} · ${TYPES[e.type][0]}</small></span><span><b class="num ${TYPES[e.type][1]}">${$m(e.amount)}</b> <button class="icon" data-act="tvEntry" data-id="${e.id}" aria-label="Editar">✏️</button></span></li>`).join('')}</ul>` : '<p class="muted">Nada neste mês.</p>';
function lanc(d) {
  const c = calc(d, mon());
  return `<div class="between"><p><b>Outras despesas:</b> <span class="num out">${$m(c.gastos)}</span></p><button class="primary" data-act="tvEntry" data-type="gasto">➕ Novo gasto</button></div><section class="card">${entryList(c.entries)}</section>
  <p class="muted">Aqui entram gastos que não são despesa fixa nem estão no cartão do pai.</p>`;
}
A.tvEntry = el => {
  const e = D().entries.find(x => x.id === el.dataset.id) || { type: el.dataset.type || 'gasto', date: mon() === ym(today()) ? today() : mon() + '-01', desc: '', amount: null };
  modal(e.id ? 'Editar lançamento' : 'Novo lançamento', `<form data-form="tvEntry" data-id="${e.id || ''}">${field('Tipo', sel('type', Object.entries(TYPES).map(([k, v]) => [k, v[0]]), e.type))}${field('Descrição', inp('desc', e.desc, 'text', 'required maxlength="80"'))}<div class="grid2">${field('Data', inp('date', e.date, 'date', 'required'))}${field('Valor (R$)', mny('amount', e.amount, 'required'))}</div>
  <div class="row end">${e.id ? `<button type="button" class="danger-text" data-act="tvEntryDel" data-id="${e.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
F.tvEntry = async (d, form) => {
  const D_ = D(); let e = D_.entries.find(x => x.id === form.dataset.id);
  if (!e) { e = { id: uid() }; D_.entries.push(e); }
  Object.assign(e, { type: d.type, desc: d.desc.trim(), date: d.date, amount: Math.abs(needMoney(d.amount)) });
  closeModal(); await save('Lançamento salvo.');
};
A.tvEntryDel = el => confirmBox('Excluir lançamento', 'Esta ação não pode ser desfeita.', 'Excluir', async () => { const d = D(); d.entries = d.entries.filter(x => x.id !== el.dataset.id); await save('Lançamento excluído.'); });

/* cartão do pai: vem do cadastro da Tamara na área familiar, sem digitar de novo */
function cartao(d) {
  const L = E.enrich(app.S), c = calc(d, mon(), L), me = c.me;
  if (!me) return empty('💳', 'A Tamara não está cadastrada na área familiar.');
  const life = FM.lifetime(app.S, L, ME), inst = FM.installmentsOf(L, ME), txs = [...me.buys, ...me.fixed].sort((a, b) => b.date.localeCompare(a.date));
  const cats = FM.byFamCat(app.S, txs), max = Math.max(1, ...cats.map(x => x.total));
  return `<div class="stats">${stat('Gasto no mês', $m(me.total), 'out', `limite ${$m(me.limit)}`)}${stat('Total acumulado', $m(life.buy + life.fixed))}${stat('Pendente (parcelas a vencer)', $m(sum(inst, i => i.value * i.left)), 'warn')}</div>
  <p class="muted">Estas compras vêm do cadastro familiar. Você não precisa lançar de novo.</p>
  <section class="card"><h2>Compras de ${esc(fmtMonth(mon()))}</h2>${txs.length ? `<ul class="plainlist">${txs.map(t => { const k = FM.famCatOf(app.S, t).cat; return `<li><span><b>${esc(t.desc)}</b><br><small>${fmtDate(t.date)} · ${k.icon} ${esc(k.name)}${t.installment ? ` · parcela ${t.installment.n}/${t.installment.total}` : ''}</small></span><b class="num out">${$m(-t.amount)}</b></li>`; }).join('')}</ul>` : '<p class="muted">Nenhuma compra neste mês.</p>'}</section>
  ${cats.length ? `<section class="card"><h2>Por categoria</h2>${cats.map(x => rowBar(`${x.cat.icon} ${esc(x.cat.name)}`, x.total, max)).join('')}</section>` : ''}
  ${inst.length ? `<section class="card"><h2>Parcelamentos</h2><ul class="plainlist">${inst.map(i => `<li><span>${esc(i.name)} <small>${i.n}/${i.total}${i.lastMonth ? ' · até ' + fmtMonth(i.lastMonth) : ''}</small></span><span class="num">${$m(i.value)} <small>× ${i.left}</small></span></li>`).join('')}</ul></section>` : ''}`;
}

/* segurança */
function seg() {
  return `<section class="card"><h2>Trocar senha</h2><form data-form="tvChange">${field('Senha atual', '<input name="o" type="password" required autocomplete="current-password">')}${field('Nova senha (mínimo 6)', '<input name="n" type="password" minlength="6" required autocomplete="new-password">')}<button class="primary">Trocar senha</button></form></section>
  <section class="card"><h2>Backup da área pessoal</h2><p class="muted">O arquivo já é cifrado: só abre com a sua senha. O backup geral do app não inclui esta área.</p><div class="row"><button data-act="tvExport">⬇️ Baixar backup</button><label class="btn">⬆️ Restaurar<input type="file" accept=".mvftamara,application/json" data-change="tvImport" hidden></label></div></section>
  <p class="muted">A área bloqueia sozinha após 2 minutos parada, ao sair desta tela e ao deixar o app em segundo plano por 1 minuto.</p>`;
}
F.tvChange = async d => { await TV.changePassword(d.o, d.n); toast('Senha trocada.'); render(); };
A.tvExport = async () => download('meu-financeiro-tamara.mvftamara', await TV.exportBlob(), 'application/json');
C.tvImport = el => {
  const f = el.files[0]; if (!f) return;
  confirmBox('Restaurar backup', 'Isto substitui a área pessoal deste aparelho. Você precisará da senha do backup.', 'Restaurar', async () => { try { await TV.importBlob(await f.text()); hasPw = true; toast('Backup restaurado. Entre com a senha dele.'); render(); } catch (e) { toast(e.message, 'red'); } });
};

/* ---------- Taxas: calendário de um toque ---------- */
P.taxas = () => gate(() => {
  const d = D(), m = mon(), n = Object.keys(d.days).filter(k => k.startsWith(m)).length, yr = Object.keys(d.days).filter(k => k.startsWith(m.slice(0, 4))).length;
  const first = new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).getDay(), last = +monthEnd(m).slice(8);
  const cells = [...Array(first).fill('<span></span>'), ...[...Array(last)].map((_, i) => { const day = `${m}-${pad(i + 1)}`, on = d.days[day]; return `<button class="taxday ${on ? 'on' : ''} ${day === today() ? 'today' : ''}" data-act="tvDay" data-date="${day}" aria-pressed="${!!on}" aria-label="Dia ${i + 1}${on ? ', taxa realizada' : ''}">${i + 1}${on ? '<small>✓</small>' : ''}</button>`; })];
  return `<div class="between"><h1>Minhas Taxas</h1><button data-act="tvLock">🔒 Bloquear</button></div>${codeCard()}${monthNav()}
  <div class="stats">${stat('Taxas no mês', String(n), 'extra')}${stat('Total do mês', $m(n * d.rate), 'res')}${stat('Acumulado no ano', $m(yr * d.rate), 'res', `${yr} taxa(s) em ${m.slice(0, 4)}`)}</div>
  <section class="card"><div class="taxcal">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<b>${x}</b>`).join('')}${cells.join('')}</div>
  <p class="muted">Toque no dia para registrar uma taxa de ${$m(d.rate)}. Toque de novo para desmarcar. Os valores contam como ganhos realizados, não como dinheiro já recebido.</p><button data-act="tvRate">Alterar valor da taxa</button></section>`;
});
A.tvDay = async el => { const d = D(), k = el.dataset.date; if (d.days[k]) delete d.days[k]; else d.days[k] = 1; await save(); };
A.tvRate = () => modal('Valor da taxa', `<form data-form="tvRate">${field('Valor por taxa (R$)', mny('rate', D().rate, 'required'))}<p class="muted">O novo valor vale para todos os dias marcados, inclusive os antigos.</p><div class="row end"><button class="primary">Salvar</button></div></form>`);
F.tvRate = async d => { D().rate = Math.abs(needMoney(d.rate)); closeModal(); await save('Valor salvo.'); };
