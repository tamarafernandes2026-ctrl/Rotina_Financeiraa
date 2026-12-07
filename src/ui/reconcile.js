import { app, ui, A, E, esc, fmtMoney as $m, fmtDate, commit, go, empty, accName } from './core.js';

export function suggestions() {
  const S = app.S;
  return { gigs: E.gigMatches(S), bills: E.billMatches(S), transfers: E.transferCandidates(S).filter(c => !c.sure) };
}
export const pendingCount = () => { const s = suggestions(); return s.gigs.length + s.bills.length + s.transfers.length; };
A.goRec = () => { ui.extTab = 'conciliar'; go('extratos'); };

const line = t => `<div class="pair"><b>${esc(t.desc)}</b><small>${fmtDate(t.date)} · ${esc(accName(t.accountId))} · <span class="num">${$m(t.amount)}</span></small></div>`;
const btns = (kind, i, yes, key) => `<div class="row end"><button data-act="recNo" data-key="${esc(key)}">Não é este</button><button class="primary" data-act="recYes" data-kind="${kind}" data-i="${i}" data-key="${esc(key)}">${yes}</button></div>`;
export function reconcileView() {
  const s = suggestions();
  const cards = [
    ...s.gigs.map((m, i) => `<div class="card sug extra"><h3>💼 Este crédito é o pagamento de ${m.gigs.length > 1 ? m.gigs.length + ' taxas' : 'uma taxa'}?</h3>${line(m.tx)}<p>${m.gigs.map(g => `${esc(g.place)}, ${fmtDate(g.date)}: <span class="num">${$m(E.gigGross(g))}</span>`).join('<br>')}</p><small>Ao confirmar, a taxa vira “Recebida” e a renda é contada uma única vez.</small>${btns('gig', i, 'Confirmar recebimento', m.key)}</div>`),
    ...s.bills.map((m, i) => `<div class="card sug"><h3>🧾 ${m.occ.income ? 'Este é o recebimento de' : 'Este lançamento pagou'} “${esc(m.occ.r.name)}”?</h3>${line(m.tx)}<p>Previsto: <span class="num">${$m(m.occ.r.amount)}</span> em ${fmtDate(m.occ.due)}</p>${btns('bill', i, m.occ.income ? 'Confirmar recebimento' : 'Confirmar pagamento', m.key)}</div>`),
    ...s.transfers.map((m, i) => `<div class="card sug"><h3>🔄 Foi uma transferência entre suas contas?</h3>${line(m.out)}${line(m.in)}<small>Se confirmar, não conta como despesa nem como receita.</small>${btns('transfer', i, 'Sim, entre minhas contas', m.key)}</div>`),
  ];
  return cards.length ? `<div class="grid2">${cards.join('')}</div>` : empty('✅', 'Nada para conciliar. As sugestões aparecem quando um lançamento do extrato combina com uma taxa, conta cadastrada ou transferência.');
}
A.recNo = el => { app.S.dismissed[el.dataset.key] = true; commit('Sugestão descartada.'); };
A.recYes = el => {
  const s = suggestions(), kind = el.dataset.kind;
  const m = (kind === 'gig' ? s.gigs : kind === 'bill' ? s.bills : s.transfers).find(x => x.key === el.dataset.key);
  if (!m) return;
  if (kind === 'gig') E.linkGig(app.S, m.tx.id, m.gigs.map(g => g.id));
  else if (kind === 'bill') E.payBill(app.S, m.occ.key, m.tx.id);
  else E.markTransfer(app.S, app.S.transactions.find(t => t.id === m.out.id), app.S.transactions.find(t => t.id === m.in.id));
  commit('Confirmado.');
};
