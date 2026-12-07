import { emptyState } from '../engine.js';
/* completa campos ausentes (backups ou versões antigas) */
export function migrate(s) {
  const base = emptyState();
  const out = { ...base, ...s, settings: { ...base.settings, ...s.settings, defaultRate: { ...base.settings.defaultRate, ...s.settings?.defaultRate } } };
  out.family = { ...base.family, ...(s.family || {}) };
  out.family.members = (out.family.members || []).map(m => ({ limit: out.family.defaultLimit || 80000, fixed: [], ...m }));
  if (!out.family.cats?.length) out.family.cats = base.family.cats;
  for (const k of ['rules', 'bills', 'sharedParticipants', 'audit']) out.family[k] ||= [];
  return out;
}
