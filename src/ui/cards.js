import { app, ui, A, F, C, P, E, esc, uid, today, ym, sum, addMonths, fmtMoney as $m, fmtDate, fmtMonth, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, accountOpts, needMoney, empty, stat, bar, txList, byDateDesc, accName } from './core.js';
import { donut } from './charts.js';
import { setImportCard } from './extratos.js';

P.cartoes = () => {
  const S = app.S, head = `<div class="between"><h1>Cartões de crédito</h1><button class="primary" data-act="editCard">➕ Novo cartão</button></div>`;
  if (!S.cards.length) return head + empty('💳', 'Cadastre um cartão com limite, fechamento e vencimento. Depois é só importar as faturas.');
  const c = S.cards.find(c => c.id === ui.card) || S.cards[0], sm = E.cardSummary(S, c);
  const months = [...new Set([...Object.keys(sm.invoices), sm.curMonth])].sort();
  const m = months.includes(ui.invoice) ? ui.invoice : sm.curMonth;
  const inv = sm.invoices[m] || { items: [], total: 0, projected: 0, due: m + '-' + String(c.dueDay).padStart(2, '0') };
  const next = months.filter(x => x > sm.curMonth);
  const items = E.enrich(S).filter(t => t.cardId === c.id && t.invoiceMonth === m).sort(byDateDesc);
  return `${head}<div class="chips scroll">${S.cards.map(x => `<button class="${x === c ? 'on' : ''}" data-act="pickCard" data-id="${x.id}">💳 ${esc(x.name)}</button>`).join('')}</div>
  <section class="card creditcard" style="--c:${esc(c.color)}"><div class="between"><h2>${esc(c.name)}</h2><button data-act="editCard" data-id="${c.id}">✏️ Editar</button></div><p>${c.accountId ? 'Vinculado a ' + esc(accName(c.accountId)) : 'Sem banco vinculado'} · fecha dia ${c.closingDay} · vence dia ${c.dueDay}</p>${bar(c.limit ? sm.used / c.limit * 100 : 0)}<div class="between"><span>Utilizado <b class="num">${$m(sm.used)}</b></span><span>Disponível <b class="num">${$m(sm.available)}</b></span><span>Limite <b class="num">${$m(c.limit)}</b></span></div><small>Limite utilizado estimado pelas faturas em aberto e parcelas registradas.</small></section>
  <div class="row"><button class="primary" data-act="importInvoice" data-id="${c.id}">📥 Importar fatura</button><button data-act="cardBuy" data-id="${c.id}">🛒 Registrar compra</button></div>
  <div class="stats">${stat('Fatura atual', $m(sm.current), 'out', fmtMonth(sm.curMonth))}${stat('Próximas faturas', $m(sum(next, x => sm.invoices[x].total)), 'warn', `${next.length} mês(es) com valores`)}${stat('Compras parceladas', sm.installments.length, '', 'em andamento')}</div>
  <section class="card"><h2>Fatura</h2><div class="chips scroll">${months.map(x => `<button class="${x === m ? 'on' : ''}" data-act="pickInv" data-m="${x}">${fmtMonth(x).replace(' de ', '/')} ${sm.invoices[x]?.paid ? '✅' : ''}</button>`).join('')}</div>
  <div class="between"><p>Total <b class="num">${$m(inv.total)}</b> · vence ${fmtDate(inv.due)}${inv.projected ? ` · inclui <span class="num">${$m(inv.projected)}</span> de parcelas previstas` : ''}</p>${inv.total > 0 ? (inv.paid ? `<button data-act="invUnpay" data-key="card:${c.id}:${m}">✅ Paga em ${fmtDate(inv.paid.date)} · desfazer</button>` : `<button data-act="invPay" data-key="card:${c.id}:${m}">Marcar como paga</button>`) : ''}</div>
  ${items.length ? donut(E.byCategory(items), false) : ''}${txList(items, 200)}</section>
  <section class="card"><h2>Compras parceladas</h2>${sm.installments.length ? `<div class="list">${sm.installments.map(i => `<div class="item"><span class="ico">🔢</span><span class="mid"><b>${esc(i.name)}</b><small>última fatura conhecida: ${i.n}/${i.total} · restam ${i.left} parcela(s) · termina em ${fmtMonth(i.lastMonth)}</small></span><b class="num">${$m(i.value)}</b></div>`).join('')}</div>` : '<p class="muted">Nenhuma parcela em andamento.</p>'}</section>
  <p class="muted">As compras contam como despesa na categoria de cada uma. O pagamento da fatura sai do saldo do banco, mas não é somado de novo como despesa.</p>`;
};
A.pickCard = el => { ui.card = el.dataset.id; ui.invoice = null; render(); };
A.openCard = el => { ui.card = el.dataset.id; ui.invoice = null; go('cartoes'); };
A.pickInv = el => { ui.invoice = el.dataset.m; render(); };
A.importInvoice = el => { ui.imp = { files: [], busy: false, errors: [], choice: 'c:' + el.dataset.id }; ui.extTab = 'importar'; go('extratos'); };
A.invPay = el => { app.S.payments[el.dataset.key] = { txId: null, date: today() }; commit('Fatura marcada como paga. O saldo muda quando o pagamento aparecer no extrato.'); };
A.invUnpay = el => { delete app.S.payments[el.dataset.key]; commit(); };
A.editCard = el => {
  const ds = el?.dataset || {}, c = app.S.cards.find(c => c.id === ds.id) || { name: ds.name || '', limit: null, closingDay: 1, dueDay: 10, color: '#047857', accountId: ds.acc || '' };
  modal(c.id ? 'Editar cartão' : 'Novo cartão', `<form data-form="card" data-id="${c.id || ''}" data-after="${ds.after ?? ''}">${field('Nome do cartão', inp('name', c.name, 'text', 'required maxlength="40"'))}<div class="grid2">${field('Banco vinculado', sel('accountId', accountOpts('Nenhum'), c.accountId))}${field('Limite total (R$)', mny('limit', c.limit, 'required'))}${field('Dia de fechamento', inp('closingDay', c.closingDay, 'number', 'min="1" max="31" required'))}${field('Dia de vencimento', inp('dueDay', c.dueDay, 'number', 'min="1" max="31" required'))}${field('Cor', inp('color', c.color, 'color'))}</div><div class="row end">${c.id ? `<button type="button" class="danger-text" data-act="delCard" data-id="${c.id}">Excluir cartão</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
F.card = (d, form) => {
  let c = app.S.cards.find(c => c.id === form.dataset.id);
  const limit = Math.abs(needMoney(d.limit, 'o limite', true));
  if (!c) { c = { id: uid() }; app.S.cards.push(c); ui.card = c.id; }
  Object.assign(c, { name: d.name.trim(), bank: c.bank || d.name.trim(), accountId: d.accountId || null, limit, closingDay: +d.closingDay, dueDay: +d.dueDay, color: d.color });
  if (form.dataset.after !== '') setImportCard(+form.dataset.after, c.id);
  closeModal(); commit('Cartão salvo.');
};
A.delCard = el => {
  const id = el.dataset.id, ids = app.S.transactions.filter(t => t.cardId === id).map(t => t.id);
  confirmBox('Excluir cartão', `O cartão e suas ${ids.length} compras serão excluídos.`, 'Excluir', () => { E.deleteTx(app.S, ids); app.S.cards = app.S.cards.filter(c => c.id !== id); for (const k of Object.keys(app.S.payments)) if (k.startsWith(`card:${id}:`)) delete app.S.payments[k]; commit('Cartão excluído.'); });
};
A.cardBuy = el => modal('Registrar compra no cartão', `<form data-form="buy" data-id="${el.dataset.id}">${field('Descrição', inp('desc', '', 'text', 'required'))}<div class="grid2">${field('Data', inp('date', today(), 'date', 'required'))}${field('Valor de cada parcela (R$)', mny('amount', null, 'required'))}${field('Total de parcelas', inp('total', 1, 'number', 'min="1" max="72"'))}${field('Esta é a parcela nº', inp('n', 1, 'number', 'min="1" max="72"'))}</div><p class="muted">A categoria é sugerida automaticamente.</p><div class="row end"><button class="primary">Registrar</button></div></form>`);
F.buy = (d, form) => {
  const card = app.S.cards.find(c => c.id === form.dataset.id), total = +d.total || 1, n = Math.min(total, +d.n || 1);
  const desc = d.desc.trim() + (total > 1 ? ` - Parcela ${n}/${total}` : '');
  const [r] = E.prepareRows(app.S, [{ date: d.date, desc, amount: -Math.abs(needMoney(d.amount)), issues: [] }], { cardId: card.id });
  const t = { id: uid(), accountId: r.accountId, cardId: card.id, date: r.date, time: '', desc, amount: r.amount, method: 'credito', cat: r.cat, sub: r.sub, kind: r.kind || null, catSource: r.catSource, invoiceMonth: E.invoiceMonthFor(card, d.date) };
  if (total > 1) t.installment = { n, total };
  app.S.transactions.push(t); ui.invoice = t.invoiceMonth; closeModal(); commit('Compra registrada.');
};
