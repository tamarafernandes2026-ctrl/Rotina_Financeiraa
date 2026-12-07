import { app, ui, A, F, C, E, FM, ownerOpts, mask, esc, today, ym, uid, fmtMoney as $m, fmtDate, modal, closeModal, confirmBox, commit, render, go, field, inp, mny, sel, check, accountOpts, catOpts, catVal, splitCat, needMoney, empty, txList, byDateDesc, norm, sum, accName, download } from './core.js';
import { METHODS, ruleKey } from '../classify.js';

export const txFilters = () => ui.tx ||= { q: '', account: '', cat: '', type: '', from: '', to: '', n: 60 };
export function filtered() {
  const f = txFilters(), q = norm(f.q);
  return E.enrich(app.S).filter(t =>
    (!q || norm(t.desc + ' ' + E.catLabel(app.S, t)).includes(q)) &&
    (!f.account || (f.account.startsWith('card:') ? t.cardId === f.account.slice(5) : t.accountId === f.account && !t.cardId)) &&
    (!f.cat || (f.cat === '_' ? !t.cat : f.cat.endsWith('/') ? t.cat === f.cat.slice(0, -1) : `${t.cat}/${t.sub}` === f.cat)) &&
    (!f.type || (f.type === 'in' ? t.amount > 0 : f.type === 'out' ? t.amount < 0 : f.type.startsWith('m:') ? t.method === f.type.slice(2) : t.k === f.type)) &&
    (!f.from || t.ref >= f.from) && (!f.to || t.ref <= f.to)).sort(byDateDesc);
}
function results() {
  const l = filtered(), f = txFilters(), T = E.totals(l);
  return `<p class="muted">${l.length} movimentação(ões) · receitas <b class="num in">${$m(T.income)}</b> · despesas <b class="num out">${$m(T.expense)}</b></p>${txList(l, f.n)}${l.length > f.n ? '<button class="wideb" data-act="moreTx">Mostrar mais</button>' : ''}`;
}
export function listView() {
  const f = txFilters();
  const accs = [['', 'Todos os bancos e cartões'], ...app.S.accounts.map(a => [a.id, a.name]), ...app.S.cards.map(c => ['card:' + c.id, 'Cartão ' + c.name])];
  const types = [['', 'Todos os tipos'], ['in', 'Entradas'], ['out', 'Saídas'], ['transfer', 'Transferências próprias'], ['reserve', 'Reservas'], ['refund', 'Estornos e reembolsos'], ...Object.entries(METHODS).map(([k, v]) => ['m:' + k, v])];
  const cats = catOpts('Todas as categorias'); cats.splice(1, 0, ['_', '❓ Sem categoria']);
  return `<div class="filters"><input type="search" placeholder="Buscar descrição ou categoria" value="${esc(f.q)}" data-input="txq" aria-label="Buscar">${sel('account', accs, f.account, 'data-change="txf" aria-label="Banco"')}${sel('cat', cats, f.cat, 'data-change="txf" aria-label="Categoria"')}${sel('type', types, f.type, 'data-change="txf" aria-label="Tipo"')}${inp('from', f.from, 'date', 'data-change="txf" aria-label="De"')}${inp('to', f.to, 'date', 'data-change="txf" aria-label="Até"')}</div>
  <div class="row"><button data-act="newTx">➕ Lançamento manual</button><button data-act="clearTx">Limpar filtros</button>${Object.values(f).slice(0, 6).some(Boolean) ? '<button class="danger-text" data-act="delFiltered">Excluir os filtrados</button>' : ''}</div>
  <div id="txresults">${results()}</div>`;
}
export const updateResults = () => { const el = document.getElementById('txresults'); if (el) { el.innerHTML = mask(results()); } };
C.txq = el => { txFilters().q = el.value; updateResults(); };
C.txf = el => { txFilters()[el.name] = el.value; txFilters().n = 60; render(); };
A.moreTx = () => { txFilters().n += 100; render(); };
A.clearTx = () => { ui.tx = null; render(); };
A.delFiltered = () => { const ids = filtered().map(t => t.id); confirmBox('Excluir movimentações', `Excluir definitivamente ${ids.length} movimentação(ões) filtradas?`, 'Excluir', () => { E.deleteTx(app.S, ids); commit('Movimentações excluídas.'); }); };
A.catDrill = el => { ui.tx = null; const f = txFilters(); f.cat = el.dataset.cat === '_' ? '_' : el.dataset.cat + '/'; if (ui.route === 'inicio' || ui.route === 'relatorios') [f.from, f.to] = E.periodRange(ui.route === 'inicio' ? ui.period : ui.rperiod || 'mes', ui.route === 'inicio' ? ui.anchor : ui.ranchor || today(), ui.custom); ui.extTab = 'lista'; go('extratos'); };

/* aguardando classificação: agrupa semelhantes para resolver com um toque */
export function pendingGroups() {
  const g = {};
  for (const t of E.enrich(app.S)) if (!t.cat && ['income', 'expense', 'refund'].includes(t.k)) (g[`${Math.sign(t.amount)}|${ruleKey(t.desc)}`] ||= []).push(t);
  return Object.values(g).sort((a, b) => b.length - a.length || b[0].date.localeCompare(a[0].date));
}
export function pendingView() {
  const g = pendingGroups();
  if (!g.length) return empty('🎉', 'Tudo classificado.');
  const quick = ['alimentacao/supermercado', 'alimentacao/lanches', 'transporte/combustivel', 'familia/ajuda-financeira', 'compras/compras-online'].filter(v => { const [c, s] = v.split('/'); return E.subOf(app.S, c, s); });
  return `<p class="muted">Escolha a categoria uma vez: o app usa a mesma para lançamentos semelhantes.</p><div class="grid2">${g.slice(0, 40).map(l => { const t = l[0]; return `<div class="card pend"><button class="plain" data-act="editTx" data-id="${t.id}"><b>${esc(t.desc)}</b><small>${l.length > 1 ? l.length + ' lançamentos · ' : fmtDate(t.date) + ' · '}<span class="num ${t.amount > 0 ? 'in' : 'out'}">${$m(sum(l, x => x.amount))}</span></small></button>
  ${t.amount < 0 ? `<div class="chips">${quick.map(v => { const [c, s] = v.split('/'); return `<button data-act="quickCat" data-id="${t.id}" data-v="${v}">${E.catOf(app.S, c).icon} ${esc(E.subOf(app.S, c, s).name)}</button>`; }).join('')}</div>` : ''}
  ${sel('c', catOpts('Escolher categoria…'), '', `data-change="pendCat" data-id="${t.id}" aria-label="Categoria"`)}</div>`; }).join('')}</div>`;
}
function classify(id, v) {
  const t = app.S.transactions.find(x => x.id === id), { cat, sub } = splitCat(v);
  if (!t || !cat) return;
  const n = E.learn(app.S, t, cat, sub);
  commit(n ? `Categoria salva e aplicada a mais ${n} semelhante(s).` : 'Categoria salva para as próximas.');
}
A.quickCat = el => classify(el.dataset.id, el.dataset.v);
C.pendCat = el => classify(el.dataset.id, el.value);

const SPECIAL = [['', 'Normal (receita ou despesa)'], ['transfer', 'Transferência entre minhas contas'], ['reserve', 'Guardado em reserva/investimento'], ['redeem', 'Resgate de reserva/investimento'], ['cardpayment', 'Pagamento de fatura de cartão']];
function familyFields(t, e) {
  const S = app.S, auto = t.id ? FM.famCatOf(S, e || t) : null;
  const fopts = [['', auto ? `Automática (${auto.cat.name})` : 'Automática'], ...S.family.cats.flatMap(c => [[c.id + '/', `${c.icon} ${c.name}`], ...c.subs.map(s => [`${c.id}/${s.id}`, `   ${c.name} › ${s.name}`])])];
  const src = { fixed: 'conta fixa vinculada', rule: 'sugerido por compras parecidas', note: 'definido pela observação', manual: 'definido por você' }[t.ownerSource];
  return `<fieldset class="fam"><legend>👪 Família</legend>
  ${field('Responsável pela compra', sel('owner', ownerOpts('Não identificado'), t.owner || ''), src ? `Atual: ${src}.` : 'Escolha quem fez a compra. Pode ficar “Não identificado” por enquanto.')}
  ${field('Observação (quem comprou?)', inp('ownerNote', t.ownerNote || '', 'text', 'maxlength="200" placeholder="Ex.: compra da Marilza"'), 'Se a observação trouxer o nome de um familiar, a compra vai para ele automaticamente.')}
  ${field('Categoria da família', sel('fcat', fopts, t.fcat ? `${t.fcat}/${t.fsub || ''}` : ''))}
  ${t.id ? check('learnOwner', 'Usar este responsável nas próximas compras deste estabelecimento', false) : ''}
  ${t.ownerLog?.length ? `<details><summary>Histórico de responsáveis (${t.ownerLog.length})</summary><ul class="hist">${[...t.ownerLog].reverse().map(l => `<li>${fmtDate(l.at.slice(0, 10))} · ${esc(l.from ? (S.family.members.find(m => m.id === l.from)?.name || (l.from === 'shared' ? 'Compartilhada' : '?')) : 'Não identificado')} → <b>${esc(l.to ? (S.family.members.find(m => m.id === l.to)?.name || (l.to === 'shared' ? 'Compartilhada' : '?')) : 'Não identificado')}</b></li>`).join('')}</ul></details>` : ''}</fieldset>`;
}
export function txForm(t) {
  const S = app.S, isNew = !t.id;
  const e = t.id ? E.enrich(S).find(x => x.id === t.id) : null;
  const nat = e && E.nature(S, e);
  const target = t.cardId ? 'card:' + t.cardId : t.accountId || S.accounts[0]?.id;
  const targets = [...S.accounts.map(a => [a.id, a.name]), ...S.cards.map(c => ['card:' + c.id, 'Cartão ' + c.name])];
  return `<form data-form="tx" data-id="${t.id || ''}">
  <div class="grid2">${field('Data', inp('date', t.date || today(), 'date', 'required'))}${field('Horário (opcional)', inp('time', t.time || '', 'time'))}</div>
  ${field('Descrição', inp('desc', t.desc || '', 'text', 'required maxlength="200"'))}
  <div class="grid2">${field('Sentido', sel('dir', [['-1', 'Saída'], ['1', 'Entrada']], t.amount > 0 ? '1' : '-1'))}${field('Valor (R$)', mny('amount', t.amount ? Math.abs(t.amount) : null, 'required'))}
  ${field('Banco ou cartão', sel('target', targets, target))}${field('Forma', sel('method', Object.entries(METHODS), t.method || 'outro'))}</div>
  ${t.gigIds?.length ? '<p class="note extra">Vinculado a uma taxa. Para mudar a classificação, desfaça o vínculo.</p><button type="button" data-act="unlinkTx" data-id="' + t.id + '">Desfazer vínculo com a taxa</button>' : `${field('Categoria', sel('cat', catOpts(), catVal(t)))}
  ${field('Tratamento', sel('kind', SPECIAL, ['cardcredit'].includes(t.kind) ? '' : t.kind || ''), 'Transferências próprias, reservas e faturas detalhadas não contam como consumo.')}
  ${!isNew ? check('learn', 'Usar esta categoria em movimentações semelhantes', true) : ''}`}
  ${t.amount > 0 && !t.cardId ? '' : familyFields(t, e)}
  <div class="grid2">${field('Tipo de despesa', sel('nature', [['', nat ? `Automático (${{ F: 'fixa', V: 'variável', E: 'eventual' }[nat.nat]})` : 'Automático'], ['F', 'Fixa'], ['V', 'Variável'], ['E', 'Eventual']], t.nature || ''))}${field('Essencial?', sel('essential', [['', nat ? `Automático (${nat.ess ? 'sim' : 'não'})` : 'Automático'], ['1', 'Essencial'], ['0', 'Não essencial']], t.essential === true ? '1' : t.essential === false ? '0' : ''))}</div>
  <div class="row end">${!isNew ? `<button type="button" class="danger-text" data-act="delTx" data-id="${t.id}">Excluir</button>` : ''}<button class="primary">Salvar</button></div></form>`;
}
A.newTx = el => { if (!app.S.accounts.length && !app.S.cards.length) { go('bancos'); return; } modal('Novo lançamento', txForm({ accountId: el?.dataset.acc, cardId: el?.dataset.card, amount: 0, method: el?.dataset.card ? 'credito' : 'outro' })); };
A.editTx = el => { const t = app.S.transactions.find(x => x.id === el.dataset.id); if (t) modal('Movimentação', txForm(t)); };
A.delTx = el => confirmBox('Excluir movimentação', 'Esta ação não pode ser desfeita.', 'Excluir', () => { E.deleteTx(app.S, [el.dataset.id]); commit('Movimentação excluída.'); });
A.unlinkTx = el => { E.unlinkTx(app.S, el.dataset.id); closeModal(); commit('Vínculo desfeito. A taxa voltou para “Aguardando pagamento”.'); };
F.tx = (d, form) => {
  const S = app.S, id = form.dataset.id;
  const amount = Math.abs(needMoney(d.amount)) * +d.dir;
  let t = S.transactions.find(x => x.id === id);
  const isNew = !t; t ||= { id: uid(), catSource: 'manual' };
  const old = { cat: t.cat, sub: t.sub, kind: t.kind || '', sign: Math.sign(t.amount || 0) };
  if (t.gigIds?.length && amount <= 0) throw new Error('Um pagamento de taxa precisa ser uma entrada. Desfaça o vínculo antes.');
  Object.assign(t, { date: d.date, time: d.time, desc: d.desc.trim(), amount, method: d.method });
  if (d.target.startsWith('card:')) {
    const card = S.cards.find(c => c.id === d.target.slice(5));
    if (t.cardId !== card.id || !t.invoiceMonth || isNew) t.invoiceMonth = E.invoiceMonthFor(card, d.date);
    t.cardId = card.id; t.accountId = card.accountId || null;
  } else { t.accountId = d.target; t.cardId = null; delete t.invoiceMonth; }
  t.nature = d.nature || undefined; t.essential = d.essential === '' ? undefined : d.essential === '1';
  if (isNew) S.transactions.push(t);
  let extra = 0;
  if (!t.gigIds?.length) {
    const { cat, sub } = splitCat(d.cat), kind = d.kind || (t.kind === 'cardcredit' ? 'cardcredit' : null);
    const changed = isNew || cat !== old.cat || sub !== old.sub || (kind || '') !== old.kind;
    if (changed) {
      if (t.pairId && kind !== 'transfer') { const p = S.transactions.find(x => x.id === t.pairId); if (p) { p.pairId = null; p.kind = null; p.catSource = 'manual'; } t.pairId = null; }
      if (d.learn && cat && kind !== 'transfer') extra = E.learn(S, t, cat, sub, kind);
      else Object.assign(t, { cat, sub, kind, catSource: 'manual' });
    }
  }
  if (t.amount < 0 || t.cardId) {
    const [fc, fs] = String(d.fcat || '').split('/'); t.fcat = fc || undefined; t.fsub = fs || undefined;
    t.ownerNote = (d.ownerNote || '').trim();
    let want = d.owner || null, src = 'manual';
    if (!want) { const hit = t.ownerNote && FM.nameInNote(S, t.ownerNote); if (hit) { want = hit.id; src = 'note'; } }
    if (want !== (t.owner || null)) FM.setOwner(S, t, want, want ? src : 'manual');
    else if (want && src === 'note' && t.ownerSource !== 'manual') t.ownerSource = 'note';
    if (d.learnOwner && want) FM.learnOwner(S, t, want);
    FM.applyFamilyRules(S);
  }
  closeModal(); commit(extra ? `Salvo. Categoria aplicada a mais ${extra} semelhante(s).` : 'Movimentação salva.');
};
