import { app, ui, A, F, C, P, E, mask, esc, today, render, go, empty, tabs, field } from './core.js';
import { answer, QUESTIONS } from '../assistant.js';

const LV = { red: ['Revisar com prioridade', '🔴'], yellow: ['Precisa de atenção', '🟡'], green: ['Situação controlada', '🟢'] };
P.analises = () => {
  const tab = ui.anTab || 'atencao';
  return `<h1>Análises</h1>${tabs('anTab', [['atencao', 'Atenção financeira'], ['assistente', 'Assistente']], tab)}${tab === 'atencao' ? attention() : assistant()}`;
};
function attention() {
  const S = app.S;
  if (!S.transactions.length && !S.recurring.length && !S.gigs.length) return empty('🔎', 'Importe um extrato para receber análises.');
  const al = E.alerts(S);
  const n = k => al.filter(a => a.level === k).length;
  const status = n('red') ? ['red', 'Há itens para revisar com prioridade'] : n('yellow') ? ['yellow', 'Alguns pontos precisam de atenção'] : ['green', 'Nenhum problema identificado com os dados atuais'];
  return `<section class="card status ${status[0]}"><span class="big">${LV[status[0]][1]}</span><div><h2>${status[1]}</h2><p>${n('red')} prioritário(s) · ${n('yellow')} de atenção · ${n('green')} informativo(s)</p></div></section>
  ${al.map(a => `<article class="card alert ${a.level}"><span class="ico">${a.icon}</span><div><small>${LV[a.level][0]}</small><h3>${esc(a.title)}</h3><p>${esc(a.text)}</p><p class="tip">💡 ${esc(a.tip)}</p><div class="row">${a.go ? `<button data-act="alertGo" data-to="${a.go}">Ver detalhes</button>` : ''}${a.dismiss ? `<button data-act="dismiss" data-key="${a.dismiss}">Já conferi</button>` : ''}</div></div></article>`).join('')}`;
}
A.alertGo = el => { const [r, sub] = el.dataset.to.split(':'); if (r === 'extratos') ui.extTab = sub || 'lista'; go(r); };
A.dismiss = el => { app.S.dismissed[el.dataset.key] = true; A.save(); };

function assistant() {
  const chat = ui.chat ||= [];
  return `<section class="card chat"><p class="muted">As respostas são calculadas neste aparelho com os seus registros. É um assistente de perguntas sobre finanças do app: não usa serviços externos e entende os assuntos das sugestões.</p>
  <div class="chips">${QUESTIONS.map(q => `<button data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <div id="chatlog">${chat.map(m => `<div class="msg q">${esc(m.q)}</div><div class="msg a">${m.a.map(p => `<div><span class="badge tag-${p.tag.replace(/[^a-z]/g, '')}">${p.tag}</span><p>${esc(p.text)}</p></div>`).join('')}</div>`).join('')}</div>
  <form data-form="ask" class="askbar"><input name="q" placeholder="Escreva sua pergunta" aria-label="Pergunta" autocomplete="off" required><button class="primary">Perguntar</button></form></section>`;
}
function ask(q) { (ui.chat ||= []).push({ q, a: answer(app.S, q) }); render(); document.querySelector('#chatlog .msg.q:nth-last-of-type(2)')?.scrollIntoView({ block: 'start' }); }
A.ask = el => ask(el.dataset.q);
F.ask = d => ask(d.q);
