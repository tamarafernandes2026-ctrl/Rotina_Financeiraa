import { app, ui, A, F, C, P, E, esc, uid, today, ym, norm, fmtMoney as $m, fmtDate, modal, closeModal, confirmBox, commit, render, go, toast, field, inp, mny, sel, check, ownerOpts, catOpts, catVal, splitCat, needMoney, empty, tabs, accName, cardName } from './core.js';
import { parseFile, rowsFromTable, BANKS } from '../parsers.js';
import { METHODS, detectMethod, categorize } from '../classify.js';
import { listView, pendingView, pendingGroups } from './tx.js';
import { reconcileView, pendingCount } from './reconcile.js';
import { libs } from './libs.js';
import { checkBudgetNotices } from './notify.js';

const imp = () => ui.imp ||= { files: [], busy: false, errors: [], choice: 'auto' };

P.extratos = () => {
  const pg = pendingGroups().length, rc = pendingCount();
  const tab = ui.extTab || 'importar';
  const views = { importar: importView, lista: listView, pendentes: pendingView, conciliar: reconcileView, historico: historyView };
  return `<div class="between"><h1>Extratos</h1><span class="row"><button data-act="go" data-to="bancos">🏦 Bancos e cartões</button><button data-act="go" data-to="familia">← Família</button></span></div>${tabs('extTab', [['importar', 'Importar'], ['lista', 'Movimentações'], ['pendentes', `Aguardando classificação${pg ? ` <em>${pg}</em>` : ''}`], ['conciliar', `Conciliar${rc ? ` <em>${rc}</em>` : ''}`], ['historico', 'Histórico']], tab)}${views[tab]()}`;
};

function importView() {
  const s = imp();
  const choices = [['auto', '✨ Identificar o banco automaticamente'], ...app.S.accounts.map(a => ['a:' + a.id, a.name]), ...app.S.cards.map(c => ['c:' + c.id, 'Fatura do cartão ' + c.name])];
  if (!s.files.length) return `<section class="card">${field('Banco dos arquivos', sel('choice', choices, s.choice, 'data-change="impChoice"'))}
  <label class="drop" id="drop"><input type="file" multiple accept=".pdf,.csv,.ofx,.qfx,.xlsx,.xls,.txt" data-change="files"><span class="big">📥</span><b>${s.busy ? 'Lendo arquivos…' : 'Toque para escolher os extratos'}</b><span>PDF, OFX, CSV, XLSX ou XLS. Pode selecionar vários, ou arrastar até aqui.</span></label>
  ${s.errors.map(e => `<p class="note red">${esc(e)}</p>`).join('')}
  <p class="muted">🔒 Os arquivos são lidos somente neste aparelho. Nada é enviado pela internet. Nada é registrado antes de você conferir a prévia.</p></section>`;
  const ready = s.files.every(f => f.target.accountId || f.target.cardId);
  const all = s.files.flatMap(f => f.rows);
  const inc = all.filter(r => r.include && !E.needsReview(r)).length, rev = all.filter(r => r.include && E.needsReview(r)).length, dups = all.filter(r => r.dup).length;
  return `<h2>Prévia da importação</h2>${s.errors.map(e => `<p class="note red">${esc(e)}</p>`).join('')}${s.files.map(fileCard).join('')}
  <div class="sticky"><div><b>${inc} pronta(s) para importar</b><small>${rev} aguardando sua confirmação · ${dups} possível(is) duplicada(s)</small></div><button data-act="impCancel">Cancelar</button><button class="primary lg" data-act="impCommit" ${ready && inc ? '' : 'disabled'}>Importar ${inc}</button></div>`;
}

function fileCard(f, i) {
  const S = app.S;
  const opts = [['', 'Escolha o destino…'], ...(f.isCard ? [] : S.accounts.map(a => ['a:' + a.id, a.name])), ...S.cards.map(c => ['c:' + c.id, 'Cartão ' + c.name]), ...(f.isCard ? S.accounts.map(a => ['a:' + a.id, a.name + ' (como conta)']) : []), ['newa', `➕ Nova conta${f.bank ? ' ' + f.bank : ''}`], ['newc', `➕ Novo cartão${f.bank ? ' ' + f.bank : ''}`]];
  const val = f.target.cardId ? 'c:' + f.target.cardId : f.target.accountId ? 'a:' + f.target.accountId : '';
  const rev = f.rows.filter(r => r.include && E.needsReview(r) && r.date && r.amount && r.desc).length;
  const shown = f.show || 40;
  const ordered = f.rows.map((r, j) => [r, j]).sort(([a], [b]) => (E.needsReview(b) - E.needsReview(a)) || (!!b.dup - !!a.dup));
  return `<section class="card imp"><div class="between"><h3>📄 ${esc(f.name)} <span class="badge">${f.format}</span>${f.isCard ? '<span class="badge res">Fatura de cartão</span>' : ''}</h3><button class="icon" data-act="impRemove" data-i="${i}" aria-label="Remover arquivo">✕</button></div>
  <div class="grid3">${field('Importar para', sel('t', opts, val, `data-change="impTarget" data-i="${i}"`), f.bank ? `Banco identificado: <b>${esc(f.bank)}</b>` : 'Banco não identificado: escolha ao lado.')}
  ${f.target.cardId ? field('Mês de vencimento da fatura', inp('inv', f.target.invoiceMonth || '', 'month', `data-change="impInv" data-i="${i}"`), 'Em branco: calculado pela data de fechamento.') : ''}
  ${f.balance && f.target.accountId && !f.target.cardId ? check('ub', `Ajustar o saldo da conta ao informado no arquivo: <b class="num">${$m(f.balance.amount)}</b> em ${fmtDate(f.balance.date)}`, f.useBalance, `data-change="impBal" data-i="${i}"`) : ''}</div>
  <div class="row">${f.table ? `<button data-act="impColumns" data-i="${i}">🧩 Ajustar colunas</button>` : ''}${rev ? `<button data-act="impConfirmAll" data-i="${i}">✔️ Confirmar as ${rev} em revisão</button>` : ''}<button data-act="impFlip" data-i="${i}">⇅ Inverter entradas e saídas</button></div>
  ${!f.rows.length ? `<p class="note red">Nenhuma movimentação reconhecida neste arquivo. ${f.table ? 'Use “Ajustar colunas” para indicar onde estão data, descrição e valor.' : 'Tente o arquivo OFX ou CSV do mesmo período.'}</p>` : ''}
  <ul class="prev">${ordered.slice(0, shown).map(([r, j]) => {
    const need = E.needsReview(r);
    return `<li class="${r.include ? '' : 'off'} ${need ? 'need' : ''}"><input type="checkbox" ${r.include ? 'checked' : ''} data-change="impInc" data-i="${i}" data-j="${j}" aria-label="Incluir">
    <button class="plain mid" data-act="impEdit" data-i="${i}" data-j="${j}"><b>${esc(r.desc || '(sem descrição)')}</b><small>${r.date ? fmtDate(r.date) : 'data ?'} ${r.time || ''} · ${METHODS[r.method] || ''}${r.installment ? ` · parcela ${r.installment.n}/${r.installment.total}` : ''}</small></button>
    <span class="num ${r.amount > 0 ? 'in' : 'out'}">${r.amount === null ? 'valor ?' : $m(r.amount)}</span>
    <div class="extra-row">${sel('c', catOpts(r.kind === 'cardpayment' ? 'Pagamento de fatura' : r.kind === 'reserve' ? 'Reserva' : 'Aguardando classificação'), catVal(r), `data-change="impCat" data-i="${i}" data-j="${j}" aria-label="Categoria"`)}
    ${r.amount < 0 || r.cardId ? sel('o', ownerOpts('Responsável: não identificado'), r.owner || '', `data-change="impOwner" data-i="${i}" data-j="${j}" aria-label="Responsável"`) : ''}
    ${r.dup ? `<span class="badge warn">${r.dup === 'exact' ? 'Duplicada' : 'Talvez duplicada'}: já existe em ${fmtDate(r.dupOf.date)}, “${esc(r.dupOf.desc.slice(0, 40))}”</span>` : ''}
    ${need ? `<span class="badge red">${esc(r.issues.join('; ') || 'Dados incompletos')}</span> <button data-act="${r.date && r.amount && r.desc ? 'impOk' : 'impEdit'}" data-i="${i}" data-j="${j}">${r.date && r.amount && r.desc ? 'Está certo' : 'Completar'}</button>` : ''}</div></li>`;
  }).join('')}</ul>${f.rows.length > shown ? `<button class="wideb" data-act="impMore" data-i="${i}">Mostrar mais (${f.rows.length - shown})</button>` : ''}</section>`;
}

/* refaz categorias e duplicidades mantendo as escolhas manuais */
function reprepare() {
  const seen = [];
  for (const f of imp().files) {
    f.rows = E.prepareRows(app.S, f.raw, f.target, seen);
    f.rows.forEach((r, i) => { const o = f.raw[i]; if (o.manualCat) Object.assign(r, o.manualCat); if (o.manualOwner) Object.assign(r, o.manualOwner); if (o.include !== undefined) r.include = o.include; });
    if (f.target.accountId || f.target.cardId) seen.push(...f.rows.filter(r => r.date && r.amount !== null && !r.dup));
  }
}
function balanceFromRows(rows) {
  const w = rows.filter(r => r.balanceAfter !== null && r.balanceAfter !== undefined && r.date);
  if (!w.length || w.length < rows.length * 0.6) return null;
  const desc = w[0].date > w.at(-1).date;
  const maxDate = w.reduce((m, r) => r.date > m ? r.date : m, '');
  const day = w.filter(r => r.date === maxDate);
  return { amount: (desc ? day[0] : day.at(-1)).balanceAfter, date: maxDate };
}
function autoTarget(f) {
  const S = app.S, s = imp();
  if (s.choice !== 'auto') { const [t, id] = s.choice.split(':'); return t === 'a' ? { accountId: id } : { cardId: id }; }
  if (!f.bank) return {};
  const hit = (list) => list.filter(x => norm(x.bank || x.name).includes(norm(f.bank)) || norm(f.bank).includes(norm(x.name)));
  const found = hit(f.isCard ? S.cards : S.accounts.filter(a => a.type !== 'poupanca' && a.type !== 'investimento'));
  return found.length === 1 ? (f.isCard ? { cardId: found[0].id } : { accountId: found[0].id }) : {};
}
export function createAccount(name, extra = {}) {
  const b = BANKS.find(b => b.name === name);
  const a = { id: uid(), name: name || `Conta ${app.S.accounts.length + 1}`, bank: name || '', type: 'corrente', color: b?.color || '#047857', logo: '', initialBalance: 0, updatedAt: null, ...extra };
  app.S.accounts.push(a); return a;
}

export async function readFiles(list) {
  const s = imp(); s.busy = true; s.errors = []; render();
  for (const file of list) {
    try {
      if (file.size > 20e6) throw new Error('arquivo maior que 20 MB.');
      const buf = await file.arrayBuffer();
      let r;
      try { r = await parseFile(file.name, buf, libs); }
      catch (e) {
        if (e?.name !== 'PasswordException') throw e;
        const pw = await askPassword(file.name);
        if (pw === null) throw new Error('PDF protegido: senha não informada.');
        try { r = await parseFile(file.name, buf, libs, pw); } catch (e2) { throw e2?.name === 'PasswordException' ? new Error('senha do PDF incorreta.') : e2; }
      }
      const f = { name: file.name, format: r.format, bank: r.bank, isCard: r.isCard, raw: r.rows, table: r.table || null, mapping: r.mapping, dueMonth: r.dueMonth, rows: [] };
      f.target = autoTarget(f);
      if (f.target.cardId && r.dueMonth) f.target.invoiceMonth = r.dueMonth;
      f.balance = !r.isCard ? r.balance || balanceFromRows(r.rows) : null;
      f.useBalance = !!f.balance;
      s.files.push(f);
    } catch (e) { s.errors.push(`${file.name}: ${e?.message || 'não foi possível ler o arquivo.'}`); }
  }
  s.busy = false; reprepare(); render();
}
function askPassword(name) {
  return new Promise(res => {
    let done = false; const end = v => { if (done) return; done = true; res(v); };
    modal('PDF protegido por senha', `<form data-form="pdfpw"><p>${esc(name)}: informe a senha do arquivo (não é a senha do banco; costuma estar indicada no e-mail ou no app). Ela não é salva.</p>${field('Senha do PDF', inp('pw', '', 'password', 'required'))}<div class="row end"><button class="primary">Abrir</button></div></form>`);
    F.pdfpw = d => { end(d.pw); closeModal(); };
    document.getElementById('modal').addEventListener('close', () => end(null), { once: true });
  });
}
C.files = el => { if (el.files.length) readFiles([...el.files]); };
C.impChoice = el => { imp().choice = el.value; };
C.impTarget = el => {
  const f = imp().files[el.dataset.i], v = el.value;
  if (v === 'newa') {
    let name = f.bank || ''; if (!name || app.S.accounts.some(a => a.name === name)) name = name ? name + ' 2' : '';
    f.target = { accountId: createAccount(name).id };
    toast('Conta criada. Você pode personalizar em Bancos.');
    // arquivos do mesmo banco ainda sem destino usam a mesma conta
    imp().files.filter(o => o !== f && !o.isCard && !o.target.accountId && !o.target.cardId && f.bank && o.bank === f.bank).forEach(o => o.target = { ...f.target });
    commit();
  } else if (v === 'newc') { A.editCard({ dataset: { after: el.dataset.i, name: f.bank || '' } }); return; }
  else { const [t, id] = v.split(':'); f.target = !v ? {} : t === 'a' ? { accountId: id } : { cardId: id, invoiceMonth: f.dueMonth || '' }; }
  f.raw.forEach(r => delete r.include); reprepare(); render();
};
export function setImportCard(i, cardId) { const f = imp().files[i]; if (f) { f.target = { cardId, invoiceMonth: f.dueMonth || '' }; reprepare(); } }
C.impInv = el => { imp().files[el.dataset.i].target.invoiceMonth = el.value; reprepare(); render(); };
C.impBal = el => { imp().files[el.dataset.i].useBalance = el.checked; };
C.impInc = el => { const f = imp().files[el.dataset.i]; f.raw[el.dataset.j].include = el.checked; f.rows[el.dataset.j].include = el.checked; render(); };
C.impCat = el => {
  const f = imp().files[el.dataset.i], j = el.dataset.j, { cat, sub } = splitCat(el.value);
  const m = { cat, sub, kind: cat === 'reservas' ? (f.rows[j].amount < 0 ? 'reserve' : 'redeem') : null, catSource: 'manual' };
  f.raw[j].manualCat = m; Object.assign(f.rows[j], m);
};
C.impOwner = el => {
  const f = imp().files[el.dataset.i], j = el.dataset.j, m = { owner: el.value || null, ownerSource: el.value ? 'manual' : null, fixedId: null };
  f.raw[j].manualOwner = m; Object.assign(f.rows[j], m); render();
};
const confirmRow = (f, j) => { f.raw[j].confirmed = true; f.rows[j].confirmed = true; };
A.impOk = el => { confirmRow(imp().files[el.dataset.i], el.dataset.j); render(); };
A.impConfirmAll = el => { const f = imp().files[el.dataset.i]; f.rows.forEach((r, j) => { if (r.include && r.date && r.amount && r.desc) confirmRow(f, j); }); render(); };
A.impFlip = el => { const f = imp().files[el.dataset.i]; f.raw.forEach(r => { if (r.amount !== null) r.amount = -r.amount; delete r.include; }); reprepare(); render(); };
A.impMore = el => { const f = imp().files[el.dataset.i]; f.show = (f.show || 40) + 100; render(); };
A.impRemove = el => { imp().files.splice(+el.dataset.i, 1); reprepare(); render(); };
A.impCancel = () => { ui.imp = null; render(); };
A.impEdit = el => {
  const r = imp().files[el.dataset.i].rows[el.dataset.j];
  modal('Conferir movimentação', `<form data-form="impRow" data-i="${el.dataset.i}" data-j="${el.dataset.j}">${r.raw ? `<p class="muted">Linha original: ${esc(r.raw)}</p>` : ''}
  <div class="grid2">${field('Data', inp('date', r.date || '', 'date', 'required'))}${field('Horário', inp('time', r.time || '', 'time'))}</div>${field('Descrição', inp('desc', r.desc, 'text', 'required'))}
  <div class="grid2">${field('Sentido', sel('dir', [['-1', 'Saída'], ['1', 'Entrada']], r.amount > 0 ? '1' : '-1'))}${field('Valor (R$)', mny('amount', r.amount ? Math.abs(r.amount) : null, 'required'))}</div>
  <div class="row end"><button class="primary">Confirmar dados</button></div></form>`);
};
F.impRow = (d, form) => {
  const f = imp().files[form.dataset.i], j = form.dataset.j, o = f.raw[j];
  Object.assign(o, { date: d.date, time: d.time, desc: d.desc.trim(), amount: Math.abs(needMoney(d.amount)) * +d.dir, confirmed: true, include: true });
  closeModal(); reprepare(); render();
};
A.impColumns = el => {
  const f = imp().files[el.dataset.i], t = f.table, m = f.mapping?.map || {}, header = f.mapping?.header ?? 0;
  const n = Math.max(...t.slice(0, 40).map(r => r.length));
  const cols = [['', 'Não há'], ...[...Array(n)].map((_, c) => [c, `Coluna ${c + 1}: ${String(t[Math.max(0, header)]?.[c] ?? '').slice(0, 24)}`])];
  modal('Onde estão os dados?', `<form data-form="columns" data-i="${el.dataset.i}"><div class="tablewrap"><table><thead><tr><th>Linha</th>${[...Array(n)].map((_, c) => `<th>Coluna ${c + 1}</th>`).join('')}</tr></thead><tbody>${t.slice(0, 8).map((r, k) => `<tr><th>${k + 1}</th>${[...Array(n)].map((_, c) => `<td>${esc(String(r[c] ?? '').slice(0, 30))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="grid2">${field('Linha do cabeçalho (0 = sem cabeçalho)', inp('header', header + 1, 'number', 'min="0"'))}${[['date', 'Data'], ['desc', 'Descrição'], ['amount', 'Valor (com sinal)'], ['credit', 'Entradas (se separadas)'], ['debit', 'Saídas (se separadas)'], ['type', 'Tipo (crédito/débito)']].map(([k, l]) => field(l, sel(k, cols, m[k] ?? ''))).join('')}</div>
  <div class="row end"><button class="primary">Aplicar</button></div></form>`, { wide: true });
};
F.columns = (d, form) => {
  const f = imp().files[form.dataset.i], map = {};
  for (const k of ['date', 'desc', 'amount', 'credit', 'debit', 'type']) if (d[k] !== '') map[k] = +d[k];
  if (map.date === undefined || map.desc === undefined || (map.amount === undefined && map.credit === undefined && map.debit === undefined)) throw new Error('Indique ao menos data, descrição e valor (ou entradas/saídas).');
  f.mapping = { header: +d.header - 1, map };
  f.raw = rowsFromTable(f.table, f.mapping, { yearHint: new Date().getFullYear() }).rows;
  f.balance = balanceFromRows(f.raw); f.useBalance = !!f.balance;
  closeModal(); reprepare(); render();
};
A.impCommit = () => {
  const s = imp();
  const waiting = s.files.flatMap(f => f.rows).filter(r => r.include && E.needsReview(r)).length;
  const run = () => {
    // do mais antigo para o mais novo: o saldo informado pelo arquivo mais recente prevalece
    const files = [...s.files].sort((a, b) => (a.balance?.date || '').localeCompare(b.balance?.date || ''));
    const res = E.commitImport(app.S, files);
    ui.imp = null;
    const n = pendingCount(), pg = pendingGroups().length;
    ui.extTab = n ? 'conciliar' : pg ? 'pendentes' : 'lista';
    commit(`${res.added} movimentação(ões) importada(s).${res.transfers ? ` ${res.transfers} transferência(s) entre suas contas identificada(s).` : ''}`);
    checkBudgetNotices(true);
  };
  if (waiting) confirmBox('Há itens sem confirmação', `${waiting} movimentação(ões) ainda precisam de confirmação e NÃO serão importadas.`, 'Importar as demais', run, false);
  else run();
};

function historyView() {
  const l = app.S.imports;
  if (!l.length) return empty('🗂️', 'Nenhum arquivo importado ainda.');
  return `<div class="list">${l.map(i => `<div class="item"><span class="ico">📄</span><span class="mid"><b>${esc(i.file)}</b><small>${new Date(i.date).toLocaleString('pt-BR')} · ${i.format} · ${esc(i.cardId ? 'Cartão ' + cardName(i.cardId) : accName(i.accountId))}<br>${i.count} importada(s) · ${i.dups} duplicada(s) ignorada(s)${i.skipped ? ` · ${i.skipped} não confirmada(s)` : ''}</small></span><button class="danger-text" data-act="undoImport" data-id="${i.id}">Desfazer</button></div>`).join('')}</div>`;
}
A.undoImport = el => {
  const i = app.S.imports.find(x => x.id === el.dataset.id), ids = app.S.transactions.filter(t => t.importId === i.id).map(t => t.id);
  confirmBox('Desfazer importação', `Excluir as ${ids.length} movimentações de “${i.file}”? Um ajuste de saldo inicial feito na importação não é revertido: confira o saldo em Bancos.`, 'Desfazer', () => { E.deleteTx(app.S, ids); app.S.imports = app.S.imports.filter(x => x !== i); commit('Importação desfeita.'); });
};
