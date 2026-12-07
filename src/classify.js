import { norm } from './util.js';
import { KEYWORDS } from './categories.js';

export const METHODS = { pix: 'Pix', debito: 'Compra no débito', boleto: 'Boleto', transferencia: 'Transferência', tarifa: 'Tarifa bancária', estorno: 'Estorno', rendimento: 'Rendimento', saque: 'Saque', deposito: 'Depósito', credito: 'Cartão de crédito', fatura: 'Pagamento de fatura', outro: 'Outro' };

export function detectMethod(desc, amount) {
  const d = norm(desc);
  if (/estorno|reembolso|devolu|chargeback/.test(d) && amount > 0) return 'estorno';
  if (/\btarifa|\btar\b|anuidade|cesta de servicos|manutencao de conta|pacote de servicos/.test(d)) return 'tarifa';
  if (/rendimento|\brend\b|juros sobre|remuneracao (da )?(conta|aplic|poup)/.test(d) && amount > 0) return 'rendimento';
  if (/(pagamento|pagto|pgto|pag)\.? (de |da )?(fatura|cartao)|fatura (do )?cartao|pagamento recebido/.test(d)) return 'fatura';
  if (/\bpix\b/.test(d)) return 'pix';
  if (/boleto|titulo|convenio/.test(d)) return 'boleto';
  if (/\bted\b|\bdoc\b|\btef\b|transferencia|\btransf\b/.test(d)) return 'transferencia';
  if (/saque/.test(d)) return 'saque';
  if (/deposito|\bdep\b/.test(d)) return 'deposito';
  if (/debito|compra|maestro|visa electron/.test(d)) return 'debito';
  return 'outro';
}

const NOISE = /\b(pix|enviado|enviada|recebido|recebida|transferencia|transf|compra|compras|no|na|de|do|da|em|com|para|por|pelo|pela|debito|credito|cartao|pagamento|pagto|pgto|pag|efetuado|realizado|boleto|ted|doc|tef|via|nro|num|autorizacao|visa|master|mastercard|elo|maestro|electron|qr|code|chave|agencia|conta|ag|cc|br|bra|brasil)\b/g;
/* nome limpo do estabelecimento (para exibir) */
export function merchantName(desc) {
  let s = String(desc).replace(/\s+/g, ' ').trim();
  const parts = s.split(/\s+-\s+/);
  if (parts.length > 1 && /pix|transfer|compra|pagamento|débito|debito|ted|boleto/i.test(parts[0])) s = parts[1];
  s = s.replace(/^(compra( (no|com))?( cart[aã]o( de)?)?( (d[eé]bito|cr[eé]dito))?|pix( (enviado|recebido))?|transfer[eê]ncia( (enviada|recebida))?( pelo pix)?|pagamento( de)?( boleto)?( efetuado)?|pagto|pgto|d[eé]bito|ted|doc)\b[\s:*\-–]*/i, '');
  s = s.replace(/^(para|de)\s+/i, '').replace(/\b\d{2}\/\d{2}(\/\d{2,4})?\b/g, '').replace(/\s*•+.*$/, '').replace(/\s{2,}/g, ' ').trim();
  return (s || String(desc).trim()).slice(0, 60);
}
/* chave estável para aprender correções */
export function ruleKey(desc) {
  const base = norm(merchantName(desc)).replace(/parc(ela)?\.? ?\d+ ?(\/|de) ?\d+/g, '').replace(/\b\d+\/\d+\b/g, '');
  const k = base.replace(NOISE, ' ').replace(/\b\w*\d{3,}\w*\b/g, ' ').replace(/[^a-z0-9& ]+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  return k || base.trim();
}

export function categorize(tx, state) {
  const key = ruleKey(tx.desc), dir = tx.amount > 0 ? 1 : -1;
  const rules = state?.rules || [];
  let r = rules.find(r => r.key === key && r.dir === dir);
  if (!r && key.length >= 4) r = rules.filter(r => r.dir === dir && r.key.length >= 5 && (` ${key} `).includes(` ${r.key} `)).sort((a, b) => b.key.length - a.key.length)[0];
  if (r) return { cat: r.cat, sub: r.sub, kind: r.kind || null, catSource: 'learned' };
  const d = norm(tx.desc);
  if (tx.method === 'fatura') return { cat: null, sub: null, kind: tx.cardId ? 'cardcredit' : 'cardpayment', catSource: 'rule' };
  if (tx.amount > 0) {
    if (tx.cardId) return tx.method === 'estorno' ? { cat: null, sub: null, kind: null, catSource: 'rule' } : { cat: null, sub: null, kind: 'cardcredit', catSource: 'rule' };
    if (/salario|\bsal\b|folha de pag|proventos|remuneracao salarial|pagto salario|credito salario/.test(d)) return { cat: 'receitas', sub: 'salario', catSource: 'rule' };
    if (tx.method === 'rendimento') return { cat: 'receitas', sub: 'rendimentos', catSource: 'rule' };
    if (/resgate/.test(d)) return { cat: 'reservas', sub: 'investimentos', kind: 'redeem', catSource: 'rule' };
    if (tx.method === 'estorno') return { cat: null, sub: null, catSource: 'rule' };
    return { cat: 'receitas', sub: 'outras-receitas', catSource: 'rule' };
  }
  if (tx.method === 'tarifa') return { cat: 'obrigacoes', sub: 'tarifas-bancarias', catSource: 'rule' };
  for (const [path, re] of KEYWORDS) if (re.test(d)) {
    const [cat, sub] = path.split('/');
    return { cat, sub, kind: cat === 'reservas' ? 'reserve' : null, catSource: 'rule' };
  }
  return { cat: null, sub: null, catSource: 'none' };
}
export function installmentInfo(desc) {
  const m = norm(desc).match(/(?:parc(?:ela)?\.?\s*)(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/) || norm(desc).match(/[\s(-](\d{1,2})\/(\d{1,2})\)?$/);
  if (!m) return null;
  const n = +m[1], total = +m[2];
  return n >= 1 && total >= 2 && n <= total && total <= 72 ? { n, total } : null;
}
