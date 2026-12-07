import { app, E, today, ym, toast, persist, mask } from './core.js';
import { addDays } from '../util.js';

async function systemNotify(title, body) {
  if (!app.S.settings.notifications || !('Notification' in window) || Notification.permission !== 'granted') return;
  // não expõe valores na tela de bloqueio quando "ocultar valores" está ativo
  body = mask(body);
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.showNotification(title, { body, icon: 'icon-192.png' }); else new Notification(title, { body }); } catch { /* sem suporte */ }
}
export async function requestNotifications() {
  if (!('Notification' in window)) return toast('Este navegador não oferece notificações.');
  const p = await Notification.requestPermission();
  app.S.settings.notifications = p === 'granted'; persist();
  toast(p === 'granted' ? 'Notificações ativadas.' : 'Permissão não concedida.');
  if (p === 'granted') checkReminders(true);
}
export function checkBudgetNotices(show) {
  const S = app.S, m = ym(today()), seen = S.settings.notified ||= {};
  for (const b of E.budgetStatus(S, E.enrich(S), m)) if (b.crossed) {
    const key = `${m}:${b.cat}:${b.crossed}`; if (seen[key]) continue;
    seen[key] = true;
    const text = `${E.catOf(S, b.cat)?.name}: ${Math.round(b.pct)}% do orçamento utilizado.`;
    if (show) toast(text, b.level === 'green' ? 'yellow' : b.level);
    systemNotify('Orçamento', text);
  }
  persist();
}
export function checkReminders(force) {
  const S = app.S, limit = addDays(today(), S.settings.reminderDays);
  const items = [...E.unpaidBills(S, limit).map(o => o.r.name), ...E.invoicesDue(S, limit).map(c => 'Fatura ' + c.card.name), ...S.gigs.filter(g => E.gigPending(g) && g.expected && g.expected <= today()).map(g => 'Cobrar taxa: ' + g.place)];
  if (!items.length || (!force && S.settings.lastReminder === today())) return;
  S.settings.lastReminder = today(); persist();
  systemNotify('Lembretes financeiros', `${items.length} item(ns): ${items.slice(0, 4).join(', ')}`);
}
