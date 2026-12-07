import { app, ui, A, F, C, P, E, V, uid, esc, today, fmtDate, modal, closeModal, confirmBox, commit, render, go, toast, persist, field, inp, sel, check, download, norm, installButton } from './core.js';
import { slug, defaultCategories } from '../categories.js';
import { demoState } from './demo.js';
import { migrate } from './migrate.js';

P.configuracoes = () => {
  const S = app.S, s = S.settings;
  const sec = (title, body) => `<section class="card"><h2>${title}</h2>${body}</section>`;
  return `<h1>Configurações</h1>
  ${app.demo ? '<p class="note yellow">No modo de demonstração, as opções de segurança e backup ficam desativadas.</p>' : ''}
  ${installButton() ? sec('Aplicativo', '<p>Instale para abrir pelo ícone, em tela cheia e sem internet.</p>' + installButton()) : ''}
  ${sec('Aparência e privacidade', `<div class="grid2">${field('Tema', sel('theme', [['auto', 'Seguir o aparelho'], ['light', 'Claro'], ['dark', 'Escuro']], s.theme, 'data-change="setting"'))}${field('Seu nome completo, como no banco', inp('name', s.name, 'text', 'data-change="setting" autocomplete="off"'), 'Ajuda a reconhecer transferências entre suas contas.')}</div>${check('hideValues', 'Ocultar valores na tela', s.hideValues, 'data-change="setting"')}`)}
  ${app.demo ? '' : !app.protected ? sec('Segurança', '<p><b>O app está sem senha.</b> Quem pegar o aparelho desbloqueado pode ver seus dados.</p><button data-act="addPin">🔑 Ativar senha</button>') : sec('Segurança', `${field('Bloquear após inatividade', sel('lockMinutes', [[1, '1 minuto'], [2, '2 minutos'], [5, '5 minutos'], [10, '10 minutos'], [30, '30 minutos']], s.lockMinutes, 'data-change="setting"'))}<div class="row"><button data-act="lockNow">🔒 Bloquear agora</button><button data-act="changePin">🔑 Trocar PIN ou senha</button><button data-act="bio" id="bioBtn">👆 Biometria</button><button data-act="removePin">🔓 Retirar a senha</button></div><p class="muted">Os dados são cifrados (AES-256) neste aparelho. Sem o PIN, não há como recuperá-los: mantenha um backup.</p>`)}
  ${app.demo ? '' : sec('Backup e restauração', `<p>${s.lastBackup ? 'Último backup: ' + fmtDate(s.lastBackup) : '<b>Você ainda não fez backup.</b> Se o navegador apagar os dados do site ou o aparelho for perdido, o backup é a única cópia.'}</p><div class="row"><button class="primary" data-act="backup">⬇️ Fazer backup protegido</button><label class="filebtn">⬆️ Restaurar backup<input type="file" accept=".mvfbackup,.json,application/json" data-change="restore"></label></div>`)}
  ${sec('Categorias', `<button data-act="editCat">➕ Nova categoria</button><div class="chips">${S.categories.map(c => `<button data-act="editCat" data-id="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}</div>`)}
  ${sec('Preferências aprendidas', S.rules.length ? `<div class="list">${S.rules.map((r, i) => `<div class="item"><span class="mid"><b>${esc(r.example || r.key)}</b><small>${r.dir > 0 ? 'entrada' : 'saída'} → ${esc(E.catLabel(S, r))}</small></span><button class="danger-text" data-act="delRule" data-i="${i}">Esquecer</button></div>`).join('')}</div>` : '<p class="muted">Quando você corrige uma categoria, a preferência aparece aqui.</p>')}
  ${sec('Demonstração', app.demo ? '<button class="primary" data-act="demoOff">Sair da demonstração</button>' : '<p class="muted">Explore o app com dados fictícios, separados dos seus. Nada da demonstração é salvo.</p><button data-act="demoOn">🧪 Abrir demonstração</button>')}
  ${app.demo ? '' : sec('Excluir tudo', '<p>Apaga definitivamente deste aparelho todos os dados, o PIN e a biometria. Backups que você baixou não são apagados.</p><button class="danger" data-act="wipe">🗑️ Excluir definitivamente</button>')}
  <p class="muted">O app não pede senha de banco, não envia seus dados a servidores e não tem publicidade. O botão WhatsApp abre o WhatsApp com o resumo que você escolher compartilhar.</p>`;
};
C.setting = el => { app.S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.name === 'lockMinutes' ? +el.value : el.value; if (el.name === 'name') E.detectTransfers(app.S); commit(); };
A.delRule = el => { app.S.rules.splice(+el.dataset.i, 1); commit('Preferência removida.'); };

A.demoOn = () => { if (!app.demo) app.real = app.S; app.demo = true; app.S = demoState(); Object.assign(ui, { imp: null, tx: null, bank: null, card: null, chat: [], extTab: null }); closeModal(); go('inicio'); render(); };
A.demoOff = () => { app.demo = false; app.S = app.real; app.real = null; Object.assign(ui, { imp: null, tx: null, bank: null, card: null, chat: [], extTab: null }); go('inicio'); render(); };

A.editCat = el => {
  const c = app.S.categories.find(c => c.id === el?.dataset.id) || { name: '', icon: '🏷️', color: '#047857', subs: [] };
  const row = (s = { name: '', nat: 'V', ess: false }) => `<div class="subrow" data-id="${s.id || ''}"><input name="sname" value="${esc(s.name)}" placeholder="Subcategoria" aria-label="Nome da subcategoria">${sel('snat', [['F', 'Fixa'], ['V', 'Variável'], ['E', 'Eventual']], s.nat, 'aria-label="Comportamento"')}${sel('sess', [['1', 'Essencial'], ['0', 'Não essencial']], s.ess ? '1' : '0', 'aria-label="Prioridade"')}<button type="button" class="icon" data-act="subRemove" aria-label="Remover">✕</button></div>`;
  A.subAdd = () => document.getElementById('subs').insertAdjacentHTML('beforeend', row());
  modal(c.id ? 'Editar categoria' : 'Nova categoria', `<form data-form="cat" data-id="${c.id || ''}"><div class="grid3">${field('Nome', inp('name', c.name, 'text', 'required maxlength="40"'))}${field('Ícone (emoji)', inp('icon', c.icon, 'text', 'maxlength="8" required'))}${field('Cor', inp('color', c.color, 'color'))}</div><h3>Subcategorias</h3><div id="subs">${c.subs.map(row).join('')}</div><button type="button" data-act="subAdd">➕ Subcategoria</button><div class="row end">${c.id && !c.system ? `<button type="button" class="danger-text" data-act="delCat" data-id="${c.id}">Excluir categoria</button>` : ''}<button class="primary">Salvar</button></div></form>`);
};
A.subRemove = el => el.closest('.subrow').remove();
const orphan = (S, test) => {
  S.transactions.forEach(t => { if (test(t)) { t.cat = null; t.sub = null; t.catSource = 'none'; } });
  S.rules = S.rules.filter(r => !test(r));
  S.recurring.forEach(r => { if (test(r)) { r.cat = null; r.sub = null; } });
};
F.cat = (d, form) => {
  const S = app.S; let c = S.categories.find(c => c.id === form.dataset.id);
  const used = new Set();
  const subs = [...form.querySelectorAll('.subrow')].map(r => { const name = r.querySelector('[name=sname]').value.trim(); if (!name) return null; let id = r.dataset.id || slug(name) || uid(); while (used.has(id)) id += '-2'; used.add(id); return { id, name, nat: r.querySelector('[name=snat]').value, ess: r.querySelector('[name=sess]').value === '1' }; }).filter(Boolean);
  if (!c) { c = { id: 'u-' + uid(), subs: [] }; S.categories.push(c); }
  const removed = c.subs.filter(s => !used.has(s.id)).map(s => s.id);
  if (c.system && removed.length) { const base = defaultCategories().find(b => b.id === c.id); for (const id of removed) if (base.subs.some(s => s.id === id)) throw new Error('As subcategorias padrão desta categoria são usadas nos cálculos e não podem ser removidas.'); }
  if (removed.length) orphan(S, t => t.cat === c.id && removed.includes(t.sub));
  Object.assign(c, { name: d.name.trim(), icon: d.icon.trim(), color: d.color, subs });
  closeModal(); commit('Categoria salva.');
};
A.delCat = el => confirmBox('Excluir categoria', 'As movimentações desta categoria voltarão para “Aguardando classificação”.', 'Excluir', () => { const id = el.dataset.id; orphan(app.S, t => t.cat === id); delete app.S.budgets[id]; app.S.categories = app.S.categories.filter(c => c.id !== id); commit('Categoria excluída.'); });

A.removePin = () => modal('Retirar a senha', `<form data-form="removePin"><p>O app passará a abrir direto, sem bloqueio automático e sem biometria. <b>Quem pegar o aparelho desbloqueado poderá ver seus dados.</b></p>${field('Senha atual', inp('old', '', 'password', 'required autocomplete="current-password"'))}<div class="row end"><button type="button" data-act="close">Voltar</button><button class="danger">Retirar a senha</button></div></form>`);
F.removePin = async d => {
  try { await V.removePin(d.old); } catch { throw new Error('Senha atual incorreta.'); }
  app.protected = false; closeModal(); commit('Senha retirada.');
};
A.addPin = () => modal('Ativar senha', `<form data-form="addPin">${field('Nova senha (mínimo 6 caracteres)', inp('a', '', 'password', 'required minlength="6" autocomplete="new-password"'))}${field('Repita', inp('b', '', 'password', 'required autocomplete="new-password"'))}<p class="muted">Se você esquecer, só um backup recupera os dados.</p><div class="row end"><button class="primary">Ativar</button></div></form>`);
F.addPin = async d => {
  if (d.a !== d.b) throw new Error('Os valores não são iguais.');
  if (d.a.length < 6) throw new Error('Use pelo menos 6 caracteres.');
  await V.addPin(d.a); app.protected = true; closeModal(); commit('Senha ativada.');
};
A.changePin = () => modal('Trocar PIN ou senha', `<form data-form="pin">${field('PIN ou senha atual', inp('old', '', 'password', 'required autocomplete="current-password"'))}${field('Novo (mínimo 6 caracteres)', inp('a', '', 'password', 'required minlength="6" autocomplete="new-password"'))}${field('Repita o novo', inp('b', '', 'password', 'required autocomplete="new-password"'))}<div class="row end"><button class="primary">Trocar</button></div></form>`);
F.pin = async d => {
  if (d.a !== d.b) throw new Error('Os novos valores não são iguais.');
  if (d.a.length < 6) throw new Error('Use pelo menos 6 caracteres.');
  try { await V.changePin(d.old, d.a); } catch { throw new Error('PIN ou senha atual incorreto.'); }
  closeModal(); toast('PIN alterado.');
};
A.bio = async () => {
  const meta = await V.getMeta();
  if (meta.bio) return confirmBox('Desativar biometria', 'Você continuará entrando com o PIN.', 'Desativar', async () => { await V.bioDisable(); toast('Biometria desativada.'); }, false);
  if (!await V.bioSupported()) return toast(location.protocol === 'file:' ? 'A biometria exige o app instalado a partir de um endereço https.' : 'Este aparelho ou navegador não oferece biometria para apps web.');
  try { await V.bioEnable(); toast('Biometria ativada.'); } catch (e) { toast(e.name === 'NotAllowedError' ? 'Biometria cancelada.' : e.message, 'red'); }
};
A.backup = () => modal('Backup protegido', `<form data-form="backup"><p>Crie uma senha para o arquivo. Ela será pedida na restauração e não pode ser recuperada.</p>${field('Senha do backup (mínimo 8 caracteres)', inp('a', '', 'password', 'required minlength="8" autocomplete="new-password"'))}${field('Repita a senha', inp('b', '', 'password', 'required autocomplete="new-password"'))}<div class="row end"><button class="primary">Baixar backup</button></div></form>`);
F.backup = async d => {
  if (d.a !== d.b) throw new Error('As senhas não são iguais.');
  if (d.a.length < 8) throw new Error('Use pelo menos 8 caracteres.');
  app.S.settings.lastBackup = today();
  download(`minha-vida-financeira-${today()}.mvfbackup`, await V.makeBackup(app.S, d.a), 'application/json');
  closeModal(); commit('Backup gerado. Guarde o arquivo fora deste aparelho.');
};
export function restoreDialog(file, onDone) {
  modal('Restaurar backup', `<form data-form="restore"><p>${esc(file.name)}</p>${field('Senha do backup', inp('pw', '', 'password', 'required'))}<div class="row end"><button class="primary">Continuar</button></div></form>`);
  F.restore = async d => { const state = await V.readBackup(await file.text(), d.pw); onDone(state); };
}
C.restore = el => {
  const file = el.files[0]; if (!file) return; el.value = '';
  restoreDialog(file, state => confirmBox('Substituir os dados atuais?', `O backup tem ${state.transactions.length} movimentações e ${state.accounts.length} conta(s). Os dados deste aparelho serão substituídos.`, 'Restaurar', async () => { app.S = migrate(state); await persist(); ui.bank = ui.card = null; commit('Backup restaurado.'); }));
};
A.wipe = () => modal('Excluir definitivamente', `<form data-form="wipe"><p>Esta ação não pode ser desfeita. Digite <b>EXCLUIR</b> para confirmar.</p>${field('Confirmação', inp('w', '', 'text', 'required autocomplete="off"'))}<div class="row end"><button class="danger">Apagar tudo</button></div></form>`);
F.wipe = async d => { if (d.w.trim().toUpperCase() !== 'EXCLUIR') throw new Error('Digite EXCLUIR para confirmar.'); await V.save(app.S); V.lock(); app.S = null; await V.wipe(); try { localStorage.removeItem('mvf-theme'); } catch {} location.hash = ''; location.reload(); };
