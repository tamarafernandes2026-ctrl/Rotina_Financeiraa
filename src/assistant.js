import { norm, sum, today, ym, addMonths, monthEnd, dayInMonth, fmtMoney as $, fmtDate, fmtMonth, parseMoney } from './util.js';
import * as E from './engine.js';

export const QUESTIONS = ['Onde estou gastando mais?', 'Quanto recebi de taxas neste mês?', 'Qual banco possui mais dinheiro?', 'Quanto posso gastar até o final do mês?', 'Quanto consegui economizar?', 'Quais gastos aumentaram?', 'Quais despesas posso reduzir?', 'Quanto preciso guardar para alcançar minha meta?', 'Quantas diárias preciso trabalhar para juntar R$ 1.000?', 'Como ficará meu próximo mês considerando minhas despesas fixas?'];
const ok = text => ({ tag: 'confirmado', text }), est = text => ({ tag: 'estimativa', text }), prev = text => ({ tag: 'previsão', text }), nd = text => ({ tag: 'sem dados', text });

export function answer(S, q, ref = today()) {
  const list = E.enrich(S), n = norm(q);
  let month = ym(ref);
  if (/mes passado|mes anterior|ultimo mes/.test(n)) month = addMonths(month, -1);
  const cur = E.inRange(list, month + '-01', monthEnd(month)), T = E.totals(cur), mName = fmtMonth(month);
  const cname = c => E.catOf(S, c)?.name || 'Sem categoria';
  if (!S.transactions.length && !S.gigs.length) return [nd('Ainda não há movimentações. Importe um extrato ou cadastre suas taxas para eu responder com os seus dados.')];

  if (/diaria|quantas? (taxa|dia)/.test(n) && /quant/.test(n) && /precis|trabalhar|alcancar|juntar/.test(n)) {
    const worked = S.gigs.filter(g => !['cancelada', 'agendada'].includes(g.status));
    const avgNet = worked.length ? sum(worked, g => E.gigGross(g) - E.gigCosts(g)) / worked.length : 0;
    const d = S.settings.defaultRate;
    const per = Math.round(avgNet || (d.amount - d.transport - d.food));
    const mv = q.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(\s*mil)?/i);
    let target = mv ? parseMoney(mv[1]) * (mv[2] ? 1000 : 1) : null;
    if (per <= 0) return [nd('Registre pelo menos uma diária trabalhada (ou um valor padrão) para eu calcular.')];
    if (!target) return [est(`Cada diária rende em média ${$(per)} líquidos. Escreva o valor desejado, por exemplo: “quantas diárias para juntar R$ 1.500?”`)];
    return [est(`Para alcançar ${$(target)} líquidos você precisa de cerca de ${Math.ceil(target / per)} diária(s), com média de ${$(per)} por diária ${worked.length ? `(base: ${worked.length} diária(s) registradas, já descontando transporte e alimentação)` : '(base: seu valor padrão)'}.`)];
  }
  if (/taxa|renda extra|diaria|bico/.test(n) && !/tarifa/.test(n)) {
    const st = E.gigStats(S, month + '-01', monthEnd(month));
    const linked = sum(cur.filter(t => t.k === 'income' && t.gigIds?.length), t => t.amount);
    return [ok(`Em ${mName}, taxas marcadas como recebidas: ${$(st.received)} (${$(linked)} já conferidas no extrato).`), ok(`Pendentes no total: ${$(st.pending)} em ${st.pendingList.length} diária(s).`), ok(`Trabalho no mês: ${st.days} dia(s), ${$(st.earned)} brutos e ${$(st.net)} líquidos.`), ...(st.scheduled ? [prev(`Diárias agendadas no mês: ${$(st.scheduled)}.`)] : [])];
  }
  if (/banco|conta/.test(n) && /mais dinheiro|maior saldo|mais saldo|saldo/.test(n)) {
    if (!S.accounts.length) return [nd('Nenhum banco cadastrado.')];
    const r = S.accounts.map(a => [a.name, E.accountBalance(S, a, ref)]).sort((a, b) => b[1] - a[1]);
    return [ok(`${r[0][0]} é onde há mais dinheiro: ${$(r[0][1])}.`), ok(r.map(([a, v]) => `${a}: ${$(v)}`).join('\n')), ok(`Os saldos refletem o saldo inicial informado mais as movimentações registradas até hoje.`)];
  }
  if (/proximo mes|mes que vem|como ficara/.test(n)) {
    const f = E.nextMonthForecast(S, list, ref);
    return [prev(`${fmtMonth(f.month)}:\nSalário previsto: ${$(f.salary)}\nTaxas agendadas/pendentes: ${$(f.gigs)}\nDespesas fixas cadastradas: −${$(f.fixed)}\nFaturas de cartão já conhecidas: −${$(f.cards)}\n${f.variable === null ? 'Gastos variáveis: sem histórico suficiente (não incluídos)' : `Gastos variáveis (média): −${$(f.variable)}`}`), prev(`Resultado do mês: ${$(f.result)}.`), ...(!f.salary ? [nd('Atenção: não há salário cadastrado, então o resultado acima não o inclui. Cadastre-o em Orçamento › Contas e recorrências.')] : []), ...(!f.fixed ? [nd('Não há despesas fixas cadastradas. Cadastre-as em Orçamento para melhorar a previsão.')] : [])];
  }
  if (/posso gastar|disponivel|sobra/.test(n)) {
    if (!S.accounts.length) return [nd('Cadastre um banco e importe o extrato.')];
    const f = E.forecast(S, list, ref);
    return [ok(`Saldo nas contas de uso diário: ${$(f.spendable)}.`), est(`Descontando contas pendentes (${$(f.billsTotal)}), faturas a vencer (${$(f.cardTotal)}) e reservas guardadas nessas contas (${$(f.reserved)}), o disponível é ${$(f.available)}${f.daysLeft > 0 && f.available > 0 ? `, cerca de ${$(Math.floor(f.available / (f.daysLeft + 1)))} por dia até ${fmtDate(f.end)}` : ''}.`), prev(`Saldo previsto em ${fmtDate(f.end)}: ${$(f.projected)} (inclui ${$(f.salary + f.gigs)} a receber${f.variable === null ? '; sem histórico para estimar gastos variáveis' : ` e ${$(f.variable)} de gastos variáveis estimados`}).`)];
  }
  if (/econom|poup|guardei/.test(n) && !/meta|preciso/.test(n)) {
    if (!cur.length) return [nd(`Não há movimentações em ${mName}.`)];
    return [ok(`Em ${mName}: entradas de ${$(T.income)} e despesas de ${$(T.expense)}. ${T.result >= 0 ? `Sobraram ${$(T.result)}` : `Você gastou ${$(-T.result)} a mais do que recebeu`}${T.income ? ` (${Math.round(T.result / T.income * 100)}% da renda)` : ''}.`), ok(`Enviado para reservas/investimentos: ${$(T.reserved)}; resgatado: ${$(T.redeemed)}. Isso não conta como despesa.`)];
  }
  if (/aument|cresce|subiu|subiram/.test(n)) {
    const pm = addMonths(month, -1), end = month === ym(ref) ? ref : monthEnd(month);
    const pr = [pm + '-01', end === monthEnd(month) ? monthEnd(pm) : dayInMonth(pm, +end.slice(8))];
    if (!E.comparable(list, pr)) return [nd('Não há dados suficientes do mês anterior para comparar com segurança.')];
    const a = Object.fromEntries(E.byCategory(E.inRange(list, month + '-01', end))), b = Object.fromEntries(E.byCategory(E.inRange(list, ...pr)));
    const up = Object.keys(a).map(c => [c, a[c] - (b[c] || 0), b[c] || 0, a[c]]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 5);
    return [ok(up.length ? 'Comparando o mesmo período dos dois meses:\n' + up.map(([c, d, x, y]) => `${cname(c)}: ${$(x)} → ${$(y)} (+${$(d)}${x ? `, ${Math.round(d / x * 100)}%` : ''})`).join('\n') : 'Nenhuma categoria aumentou em relação ao mesmo período do mês anterior.')];
  }
  if (/reduz|cortar|diminuir|economizar em/.test(n)) {
    const opt = cur.filter(t => t.k === 'expense' && t.cat && !E.nature(S, t).ess);
    const g = {}; opt.forEach(t => { const k = E.catLabel(S, t); g[k] = (g[k] || 0) - t.amount; });
    const top = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (!top.length && !T.fees) return [nd(`Não encontrei despesas não essenciais classificadas em ${mName}.`)];
    return [ok('Maiores gastos não essenciais:\n' + top.map(([k, v]) => `${k}: ${$(v)}`).join('\n')), est(`Cortando 30% desses itens, a economia seria de cerca de ${$(Math.round(sum(top, x => x[1]) * .3))} no mês.`), ...(T.fees ? [ok(`Há ainda ${$(T.fees)} em tarifas bancárias que podem ser evitáveis.`)] : [])];
  }
  if (/meta|objetivo|guardar|juntar/.test(n)) {
    const goals = S.goals.filter(g => !g.archived);
    if (!goals.length) return [nd('Você ainda não cadastrou objetivos. Crie um na área Metas.')];
    const named = goals.filter(g => norm(g.name).split(' ').some(w => w.length > 3 && n.includes(w)) && !/^minha meta$/.test(n));
    return (named.length ? named : goals).map(g => { const p = E.goalPlan(g, ref); return est(`${g.icon} ${g.name}: acumulado ${$(p.saved)} de ${$(g.target)}; faltam ${$(p.left)}. ${p.left === 0 ? 'Meta concluída!' : p.monthly !== null ? `Para cumprir até ${fmtDate(g.deadline)}, guarde cerca de ${$(p.monthly)} por mês.` : g.monthly ? `Guardando ${$(g.monthly)} por mês, conclui em ${E.simulateGoal(g, g.monthly, ref)?.months} mês(es).` : 'Defina um prazo para eu calcular o valor mensal.'}`); });
  }
  if (/gast|despesa|onde/.test(n)) {
    const bc = E.byCategory(cur);
    if (!bc.length) return [nd(`Não há despesas registradas em ${mName}.`)];
    const mer = {}; cur.filter(t => t.k === 'expense').forEach(t => { const k = t.desc.length ? t.desc : '?'; mer[k] = (mer[k] || 0) - t.amount; });
    const top = Object.entries(mer).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return [ok(`Em ${mName} você gastou ${$(T.expense)}. Por categoria:\n` + bc.slice(0, 5).map(([c, v], i) => `${i + 1}. ${cname(c)}: ${$(v)} (${Math.round(v / sum(bc, x => x[1]) * 100)}%)`).join('\n')), ok('Maiores destinos:\n' + top.map(([k, v]) => `${k.slice(0, 50)}: ${$(v)}`).join('\n'))];
  }
  if (/receb|ganhei|renda|salario|entrada/.test(n)) return [ok(`Em ${mName}: total recebido ${$(T.income)} (salário ${$(T.salary)}, renda extra ${$(T.extra)}, rendimentos ${$(T.yields)}).`)];
  return [nd('Ainda não sei responder essa pergunta. Toque em uma das sugestões ou pergunte sobre gastos, taxas, bancos, quanto pode gastar, economia, metas ou o próximo mês.')];
}
