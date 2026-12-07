import { norm, parseMoney, parseDate, monthIndex, validDate } from './util.js';

export const BANKS = [
  { name: 'Nubank', code: '0260', re: /nubank|nu pagamentos|nu financeira/, color: '#820ad1' },
  { name: 'Inter', code: '0077', re: /banco inter|\binter\b.*(extrato|s\.?a)|bancointer|intermedium/, color: '#ff7a00' },
  { name: 'Itaú', code: '0341', re: /itau/, color: '#ec7000' },
  { name: 'Bradesco', code: '0237', re: /bradesco/, color: '#cc092f' },
  { name: 'Banco do Brasil', code: '0001', re: /banco do brasil|\bbb\.com/, color: '#e5c100' },
  { name: 'Caixa', code: '0104', re: /caixa economica|\bcaixa tem\b|caixa\.gov/, color: '#005ca9' },
  { name: 'Santander', code: '0033', re: /santander/, color: '#ec0000' },
  { name: 'C6 Bank', code: '0336', re: /\bc6\b/, color: '#242424' },
  { name: 'PicPay', code: '0380', re: /picpay/, color: '#11c76f' },
  { name: 'Mercado Pago', code: '0323', re: /mercado ?pago/, color: '#009ee3' },
  { name: 'PagBank', code: '0290', re: /pagbank|pagseguro/, color: '#1bb99a' },
  { name: 'Sicredi', code: '0748', re: /sicredi/, color: '#3fa110' },
  { name: 'Sicoob', code: '0756', re: /sicoob|bancoob/, color: '#00695c' },
  { name: 'BTG Pactual', code: '0208', re: /\bbtg\b/, color: '#05132a' },
  { name: 'Banco Original', code: '0212', re: /banco original/, color: '#00a857' },
];
/* identifica pelo código, pelo nome do arquivo e pelo cabeçalho (não pelas descrições das transações) */
export function detectBank({ bankId, org, fileName, header }) {
  if (bankId) { const c = String(bankId).replace(/\D/g, '').padStart(4, '0'); const b = BANKS.find(b => b.code === c); if (b) return b.name; }
  for (const t of [org, fileName, header]) {
    const n = norm(t || '').replace(/[_\-.]+/g, ' ');
    if (!n) continue;
    const hit = BANKS.map(b => ({ b, i: n.search(b.re) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i)[0];
    if (hit) return hit.b.name;
  }
  return null;
}

export function decodeText(buf) {
  const u8 = new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^﻿/, ''); }
  catch { return new TextDecoder('windows-1252').decode(u8); }
}

/* ---------- OFX ---------- */
export function parseOFX(text) {
  const tag = (blk, t) => { const m = blk.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i')); return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : ''; };
  const isCard = /<CCSTMTRS>/i.test(text);
  const blocks = text.split(/<STMTTRN>/i).slice(1).map(b => b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]);
  const rows = blocks.map(b => {
    const dt = tag(b, 'DTPOSTED');
    const date = parseDate(dt);
    const hh = dt.slice(8, 14);
    const time = /^\d{6}/.test(hh) && !['000000', '120000'].includes(hh) ? `${hh.slice(0, 2)}:${hh.slice(2, 4)}` : '';
    let amount = parseMoney(tag(b, 'TRNAMT').replace(',', '.').replace(/^\+/, ''));
    const raw = tag(b, 'TRNAMT').trim();
    if (/^[+-]?\d+([.,]\d+)?$/.test(raw)) amount = Math.round(Number(raw.replace(',', '.')) * 100);
    const name = tag(b, 'NAME'), memo = tag(b, 'MEMO');
    const desc = [name, memo].filter((x, i, a) => x && a.indexOf(x) === i).join(' - ') || tag(b, 'TRNTYPE');
    return { date, time, desc, amount, fitid: tag(b, 'FITID') || null, issues: [] };
  });
  const led = text.match(/<LEDGERBAL>([\s\S]*?)(<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>|$)/i);
  let balance = null;
  if (led) { const a = tag(led[1], 'BALAMT'); if (a) balance = { amount: Math.round(Number(a.replace(',', '.')) * 100), date: parseDate(tag(led[1], 'DTASOF')) }; }
  return { rows, isCard, balance, bankId: tag(text, 'BANKID'), org: tag(text, 'ORG') };
}

/* ---------- CSV ---------- */
export function parseCSVText(text) {
  const lines = text.split(/\r?\n/).slice(0, 25);
  const delim = [';', ',', '\t', '|'].map(d => {
    const counts = lines.map(l => l.replace(/"[^"]*"/g, '').split(d).length - 1).filter(c => c > 0);
    const freq = {}; counts.forEach(c => freq[c] = (freq[c] || 0) + 1);
    const best = Object.entries(freq).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    return { d, score: best ? best[1] * 10 + Math.min(+best[0], 9) + (d === ';' ? 5 : 0) : 0 };
  }).sort((a, b) => b.score - a.score)[0].d;
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell.trim() === '') { q = true; cell = ''; }
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim()));
}

/* ---------- Tabelas (CSV, XLSX, XLS) ---------- */
const HEAD = {
  date: /^(data|date|dt\.?)( |$)|data (do )?(lanc|mov|trans|compra)/,
  time: /^(hora|horario|time)/,
  desc: /descri|historico|lancamento|^title$|estabelecimento|^memo$|detalhe|movimentacao|transacao/,
  extra: /complemento|favorecido|^nome|origem\s*\/\s*destino/,
  amount: /^(valor|amount|quantia|montante)( |$|\()/,
  credit: /^(credito|entrada)s?( |$|\()/,
  debit: /^(debito|saida)s?( |$|\()/,
  type: /^(tipo|natureza|d\/c|c\/d|debito\/credito)/,
  balance: /^saldo/,
  id: /^(identificador|id|fitid|documento|docto|n[ºo] ?doc)/,
};
export function findMapping(table) {
  for (let h = 0; h < Math.min(table.length, 30); h++) {
    const cells = table[h].map(c => norm(c));
    const map = {};
    cells.forEach((c, i) => {
      if (!c || c.length > 40) return;
      for (const k of ['date', 'time', 'balance', 'type', 'credit', 'debit', 'amount', 'desc', 'extra', 'id']) {
        if (map[k] === undefined && HEAD[k].test(c) && !(k === 'desc' && /^data/.test(c))) { map[k] = i; return; }
      }
      if (map.extra === undefined && HEAD.desc.test(c)) map.extra = i;
    });
    if (map.desc === undefined && map.extra !== undefined) { map.desc = map.extra; delete map.extra; }
    if (map.desc === undefined && map.type !== undefined && map.date !== undefined) { map.desc = map.type; delete map.type; }
    if (map.date !== undefined && (map.amount !== undefined || map.debit !== undefined || map.credit !== undefined)) return { header: h, map, cardStyle: cells.join(',') === 'date,title,amount' || cells.join(',') === 'date,category,title,amount' };
  }
  return null;
}
/* sem cabeçalho: deduz colunas pelo conteúdo */
export function guessMapping(table) {
  const sample = table.slice(0, 60), n = Math.max(...sample.map(r => r.length));
  const stat = [...Array(n)].map((_, i) => {
    const v = sample.map(r => r[i]).filter(x => String(x ?? '').trim() !== '');
    return { i, dates: v.filter(x => parseDate(x, 2000)).length, money: v.filter(x => (typeof x === 'number' && !Number.isInteger(x)) || /^-?\s*(R\$)?\s*-?[\d.]*\d[,.]\d{2}\s*[DC-]?$/.test(String(x).trim())).length, text: v.reduce((t, x) => t + (/[a-zA-Z]{3}/.test(String(x)) ? String(x).length : 0), 0) };
  });
  const date = [...stat].sort((a, b) => b.dates - a.dates)[0];
  const money = stat.filter(s => s.i !== date.i && s.money > 0).sort((a, b) => b.money - a.money || a.i - b.i)[0];
  const desc = stat.filter(s => s.i !== date.i && s.i !== money?.i).sort((a, b) => b.text - a.text)[0];
  if (!date.dates || !money || !desc?.text) return null;
  return { header: -1, map: { date: date.i, amount: money.i, desc: desc.i }, guessed: true };
}
export function rowsFromTable(table, mapping, opts = {}) {
  const { map, header, cardStyle, guessed } = mapping, rows = [];
  const yearHint = opts.yearHint;
  for (let r = header + 1; r < table.length; r++) {
    const c = table[r], get = k => map[k] === undefined ? '' : (c[map[k]] ?? '');
    const rawDate = get('date'), date = parseDate(rawDate, yearHint);
    let desc = String(get('desc')).trim();
    const extra = String(get('extra')).trim();
    if (extra && norm(extra) !== norm(desc)) desc = desc ? `${desc} - ${extra}` : extra;
    if (/^saldo\b|^s a l d o|saldo (anterior|do dia|final|total|disponivel|em conta)|^total\b/.test(norm(desc))) continue;
    let amount = null; const issues = [];
    const cr = parseMoney(get('credit')), db = parseMoney(get('debit'));
    if (cr) amount = Math.abs(cr); else if (db) amount = -Math.abs(db);
    else if (map.amount !== undefined) {
      amount = parseMoney(get('amount'));
      if (map.type !== undefined && amount !== null) {
        const t = norm(get('type'));
        if (/^d$|debito|saida|despesa/.test(t) && !/credito|entrada/.test(t)) amount = -Math.abs(amount);
        else if (/^c$|^credito|entrada|receita/.test(t)) amount = Math.abs(amount);
      }
    }
    if (!date && (amount === null || amount === 0)) continue; // linha informativa
    if (amount === 0) continue;
    if (!date) issues.push('Data não reconhecida');
    if (amount === null) issues.push('Valor não reconhecido');
    if (!desc) issues.push('Sem descrição');
    if (cardStyle && amount !== null) amount = -amount;
    if (guessed) issues.push('Arquivo sem cabeçalho: confira data, valor e descrição');
    const tm = String(get('time') || rawDate).match(/\b([01]\d|2[0-3]):([0-5]\d)/);
    rows.push({ date, time: tm ? tm[0] : '', desc, amount, fitid: map.id !== undefined && String(get('id')).length > 12 ? String(get('id')) : null, balanceAfter: map.balance !== undefined ? parseMoney(get('balance')) : null, issues, raw: c.filter(x => x !== '').join(' | ') });
  }
  if (map.amount !== undefined && map.type === undefined && !cardStyle && rows.length > 2 && rows.every(r => r.amount === null || r.amount > 0))
    rows.forEach(r => r.issues.push('Todos os valores vieram sem sinal: confirme se é entrada ou saída'));
  return { rows, isCard: !!cardStyle };
}

/* ---------- XLSX (zip + XML) ---------- */
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const texts = x => [...x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => unxml(m[1])).join('');
export function serialDate(n, with1904) {
  const d = new Date(Math.round((n + (with1904 ? 1462 : 0) - 25569) * 864e5));
  const date = validDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  const frac = n - Math.floor(n);
  return frac > 0.0001 ? `${date} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` : date;
}
const isDateFmt = (id, code) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (code && /[dy]|mmm/i.test(code.replace(/\[[^\]]*\]|"[^"]*"/g, '')));
export async function parseXLSX(buf, JSZip) {
  const zip = await JSZip.loadAsync(buf);
  const read = async p => zip.file(p) ? zip.file(p).async('string') : '';
  const ss = [...(await read('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => texts(m[1]));
  const styles = await read('xl/styles.xml');
  const fmts = {}; for (const m of styles.matchAll(/<(?:\w+:)?numFmt\s[^>]*>/g)) fmts[m[0].match(/numFmtId="(\d+)"/)?.[1]] = unxml(m[0].match(/formatCode="([^"]*)"/)?.[1] || '');
  const xfsBlock = styles.match(/<(?:\w+:)?cellXfs[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/)?.[1] || '';
  const xfs = [...xfsBlock.matchAll(/<(?:\w+:)?xf\b[^>]*>/g)].map(m => +(m[0].match(/numFmtId="(\d+)"/)?.[1] || 0));
  const date1904 = /date1904="(1|true)"/.test(await read('xl/workbook.xml'));
  const sheets = Object.keys(zip.files).filter(f => /^xl\/worksheets\/[^/]+\.xml$/.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const out = [];
  for (const s of sheets) {
    const xml = await read(s), table = [];
    for (const rm of xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const row = []; let next = 0;
      for (const cm of (rm[1] || '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const attrs = cm[1], body = cm[2] || '';
        const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
        const col = ref ? [...ref].reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1 : next;
        next = col + 1;
        const t = attrs.match(/\bt="(\w+)"/)?.[1];
        const v = body.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
        let val = '';
        if (t === 's') val = ss[+v] ?? '';
        else if (t === 'inlineStr') val = texts(body);
        else if (t === 'str' || t === 'e') val = unxml(v || '');
        else if (v !== undefined) { const n = Number(v); const id = xfs[+(attrs.match(/\bs="(\d+)"/)?.[1] || 0)]; val = isDateFmt(id, fmts[id]) && n > 20000 ? serialDate(n, date1904) : Math.round(n * 1e6) / 1e6; }
        row[col] = val;
      }
      table.push(Array.from(row, x => x ?? ''));
    }
    if (table.length) out.push(table);
  }
  return out;
}

/* ---------- XLS antigo (OLE2 + BIFF8) ---------- */
export function parseXLS(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const u16 = o => dv.getUint16(o, true), u32 = o => dv.getUint32(o, true);
  const ss = 1 << u16(30), off = s => (s + 1) * ss;
  const difat = []; for (let i = 0; i < 109; i++) { const s = u32(76 + i * 4); if (s < 0xfffffffa) difat.push(s); }
  let d = u32(68); for (let k = 0; d < 0xfffffffa && k < 1000; k++) { for (let i = 0; i < ss / 4 - 1; i++) { const s = u32(off(d) + i * 4); if (s < 0xfffffffa) difat.push(s); } d = u32(off(d) + ss - 4); }
  const fat = []; for (const s of difat) for (let i = 0; i < ss / 4; i++) fat.push(u32(off(s) + i * 4));
  const concat = parts => { const o = new Uint8Array(parts.reduce((t, p) => t + p.length, 0)); let p = 0; for (const x of parts) { o.set(x, p); p += x.length; } return o; };
  const chain = start => { const parts = []; for (let s = start, k = 0; s < 0xfffffffa && k <= fat.length; s = fat[s], k++) parts.push(u8.subarray(off(s), off(s) + ss)); return concat(parts); };
  const dir = chain(u32(48)), ddv = new DataView(dir.buffer);
  const entries = []; for (let o = 0; o + 128 <= dir.length; o += 128) { const len = ddv.getUint16(o + 64, true); entries.push({ name: new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.max(0, len - 2))), start: ddv.getUint32(o + 116, true), size: ddv.getUint32(o + 120, true) }); }
  const wbE = entries.find(e => e.name === 'Workbook' || e.name === 'Book');
  if (!wbE) throw new Error('Planilha .xls não reconhecida');
  let wb;
  if (wbE.size >= u32(56)) wb = chain(wbE.start).subarray(0, wbE.size);
  else {
    const mini = chain(entries[0].start), mfRaw = chain(u32(60)), mdv = new DataView(mfRaw.buffer), parts = [];
    for (let s = wbE.start, k = 0; s < 0xfffffffa && k < 100000; s = mdv.getUint32(s * 4, true), k++) parts.push(mini.subarray(s * 64, s * 64 + 64));
    wb = concat(parts).subarray(0, wbE.size);
  }
  const w = new DataView(wb.buffer, wb.byteOffset, wb.byteLength);
  const recs = []; for (let o = 0; o + 4 <= wb.length;) { const id = w.getUint16(o, true), len = w.getUint16(o + 2, true); recs.push({ id, o: o + 4, len }); o += 4 + len; }
  if (recs.some(r => r.id === 0x2f)) throw new Error('Esta planilha está protegida por senha. Salve uma cópia sem senha e importe novamente.');
  if (recs[0]?.id === 0x809 && w.getUint16(recs[0].o, true) !== 0x600) throw new Error('Formato .xls muito antigo. Salve como .xlsx e importe novamente.');
  const sst = [], xfs = [], fmts = {}; let d1904 = false;
  const sheets = []; let cur = null, depth = 0, lastFormula = null;
  const rk = v => { let n; if (v & 2) n = v >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xfffffffc, true); n = b.getFloat64(0, true); } return v & 1 ? n / 100 : n; };
  const shortStr = o => { const n = w.getUint16(o, true), flags = wb[o + 2]; let p = o + 3; if (flags & 8) p += 2; if (flags & 4) p += 4; return new TextDecoder(flags & 1 ? 'utf-16le' : 'windows-1252').decode(wb.subarray(p, p + n * (flags & 1 ? 2 : 1))); };
  for (let i = 0; i < recs.length; i++) {
    const { id, o, len } = recs[i];
    if (id === 0x809) { depth++; if (w.getUint16(o + 2, true) === 0x10) { cur = []; sheets.push(cur); } continue; }
    if (id === 0x0a) { depth--; cur = null; continue; }
    if (id === 0x22) d1904 = !!w.getUint16(o, true);
    if (id === 0x41e) fmts[w.getUint16(o, true)] = shortStr(o + 2);
    if (id === 0xe0) xfs.push(w.getUint16(o + 2, true));
    if (id === 0xfc) { /* SST com registros CONTINUE */
      const segs = [wb.subarray(o, o + len)]; while (recs[i + 1]?.id === 0x3c) { i++; segs.push(wb.subarray(recs[i].o, recs[i].o + recs[i].len)); }
      let s = 0, p = 8; const count = new DataView(segs[0].buffer, segs[0].byteOffset).getUint32(4, true);
      const byte = () => { while (p >= segs[s].length) { s++; p = 0; if (!segs[s]) throw new Error('XLS corrompido'); } return segs[s][p++]; };
      const w16 = () => byte() | (byte() << 8), w32 = () => (w16() | (w16() << 16)) >>> 0;
      for (let k = 0; k < count; k++) {
        const n = w16(); let flags = byte(); const runs = flags & 8 ? w16() : 0, ext = flags & 4 ? w32() : 0; let str = '';
        for (let c = 0; c < n; c++) { if (p >= segs[s].length) { s++; p = 0; flags = (flags & ~1) | (segs[s][p++] & 1); } str += String.fromCharCode(flags & 1 ? w16() : byte()); }
        for (let c = 0; c < runs * 4 + ext; c++) byte();
        sst.push(str);
      }
    }
    if (!cur) continue;
    const put = (r, c, v) => { (cur[r] ||= [])[c] = v; };
    const num = (xf, n) => { const f = xfs[xf]; return isDateFmt(f, fmts[f]) && n > 20000 ? serialDate(n, d1904) : Math.round(n * 1e6) / 1e6; };
    if (id === 0x203) put(w.getUint16(o, true), w.getUint16(o + 2, true), num(w.getUint16(o + 4, true), w.getFloat64(o + 6, true)));
    else if (id === 0x27e) put(w.getUint16(o, true), w.getUint16(o + 2, true), num(w.getUint16(o + 4, true), rk(w.getInt32(o + 6, true))));
    else if (id === 0xbd) { const r = w.getUint16(o, true), c0 = w.getUint16(o + 2, true); for (let k = 0; k < (len - 6) / 6; k++) put(r, c0 + k, num(w.getUint16(o + 4 + k * 6, true), rk(w.getInt32(o + 6 + k * 6, true)))); }
    else if (id === 0xfd) put(w.getUint16(o, true), w.getUint16(o + 2, true), sst[w.getUint32(o + 6, true)] ?? '');
    else if (id === 0x204) put(w.getUint16(o, true), w.getUint16(o + 2, true), shortStr(o + 6));
    else if (id === 0x06) { const r = w.getUint16(o, true), c = w.getUint16(o + 2, true); if (w.getUint16(o + 12, true) !== 0xffff) put(r, c, num(w.getUint16(o + 4, true), w.getFloat64(o + 6, true))); else lastFormula = [r, c]; }
    else if (id === 0x207 && lastFormula) { put(lastFormula[0], lastFormula[1], shortStr(o)); lastFormula = null; }
  }
  return sheets.map(s => Array.from(s, r => Array.from(r || [], x => x ?? ''))).filter(s => s.length);
}
export function parseHTMLTable(text) {
  return [...text.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(r => [...r[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => unxml(c[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')).replace(/\s+/g, ' ').trim())).filter(r => r.length);
}
export function parseXMLSpreadsheet(text) {
  return [...text.matchAll(/<Row[\s\S]*?<\/Row>/g)].map(r => { const out = []; let i = 0; for (const c of r[0].matchAll(/<Cell([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/g)) { const ix = c[1].match(/ss:Index="(\d+)"/); if (ix) i = ix[1] - 1; out[i++] = unxml((c[2] || '').match(/<Data[^>]*>([\s\S]*?)<\/Data>/)?.[1] || ''); } return Array.from(out, x => x ?? ''); });
}

/* ---------- PDF: recebe linhas de texto já reconstruídas ---------- */
const MONEY_RE = /(?<![\d.,\/])([+\-−–]\s?)?(R\$\s?)?([+\-−–]\s?)?(\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?!\d|%|\.\d)(\s?(?:\([+\-]\)|[CD](?![A-Za-zÀ-ú])|-(?![\d\sA-Za-z]*[A-Za-z])))?/g;
const DATE_START = /^(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}\s*(?:de\s+)?(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s*(?:de\s+)?\d{4})?)(?![\wÀ-ú])/i;
const NEG_WORDS = /enviad|compra|pagamento|pagto|pgto|debito|saque|tarifa|boleto|aplicacao|juros|multa|iof|anuidade|saida/;
const POS_WORDS = /recebid|credito em conta|estorno|reembolso|salario|rendimento|resgate|deposito|devolu|entrada|proventos/;
export function parsePDFLines(lines, opts = {}) {
  const full = lines.join('\n'), nf = norm(full);
  const years = full.match(/\b20\d{2}\b/g) || [];
  const yf = {}; years.forEach(y => yf[y] = (yf[y] || 0) + 1);
  const defYear = +(Object.entries(yf).sort((a, b) => b[1] - a[1])[0]?.[0] || opts.year || new Date().getFullYear());
  const isCard = /fatura/.test(nf) && /(vencimento|limite (total|de credito)|pagamento minimo)/.test(nf);
  let dueMonth = null, dueDate = null;
  if (isCard) { const m = full.match(/vencimento[^\d]{0,30}(\d{1,2}[\/ ](?:\d{1,2}|[A-Za-z]{3})(?:[\/ ]\d{2,4})?)/i); if (m) { dueDate = parseDate(m[1], defYear); dueMonth = dueDate?.slice(0, 7); } }
  const rows = []; let curDate = null, section = 0, pending = '', prevBalance = null, openRow = null;
  for (let line of lines) {
    line = line.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const nl = norm(line);
    const dm = line.match(DATE_START);
    let rest = line, dateHere = null;
    if (dm) {
      let date = parseDate(dm[1], defYear);
      if (date && isCard && dueDate && !/\d{4}/.test(dm[1]) && date > dueDate) date = `${+date.slice(0, 4) - 1}${date.slice(4)}`;
      if (date) { curDate = date; dateHere = date; rest = line.slice(dm[0].length).trim().replace(/^\d{1,2}\/\d{1,2}(\/\d{2,4})?\s+/, ''); }
    }
    const nr = norm(rest);
    if (/total de entradas/.test(nr)) { section = 1; openRow = null; pending = ''; continue; }
    if (/total de saidas/.test(nr)) { section = -1; openRow = null; pending = ''; continue; }
    const values = [...rest.matchAll(MONEY_RE)];
    if (/saldo (anterior|inicial|do dia|final|total|disponivel|em conta|bloqueado|em \d)|^saldo\b|^s a l d o/.test(nr)) { if (values.length) prevBalance = parseMoney(values.at(-1)[0]); openRow = null; pending = ''; continue; }
    if (/^(total|subtotal|limite|pagamento minimo|vencimento|resumo|periodo|extrato|agencia|conta|cpf|pagina|data |ouvidoria|sac\b|atendimento|valor total|fatura anterior|total a pagar)/.test(nr) || /pagina \d+ de \d+|\d+ de \d+$/.test(nr) && !values.length) { openRow = null; pending = ''; continue; }
    if (!values.length) {
      if (openRow && !dateHere && openRow.cont < 2 && rest.length < 90) { openRow.row.desc += ' ' + rest; openRow.cont++; }
      else if (rest && curDate) pending = dateHere ? rest : (pending ? pending + ' ' + rest : rest).slice(-120);
      continue;
    }
    if (!curDate) continue;
    let desc = rest.slice(0, values[0].index).trim().replace(/[\s\-–|]+$/, '');
    if (!desc && pending) desc = pending;
    pending = '';
    if (!desc) desc = rest.replace(MONEY_RE, '').trim();
    if (!desc || !/[A-Za-zÀ-ú]{2}/.test(desc)) { openRow = null; continue; }
    const tm = desc.match(/\b([01]\d|2[0-3]):([0-5]\d)(:\d\d)?\b/);
    if (tm) desc = desc.replace(tm[0], '').trim();
    desc = desc.replace(/^\d{6,}\s+/, '');
    const v = values[0][0];
    let amount = parseMoney(v.replace(/\(\+\)/, '').replace(/\(-\)/, '-'));
    const explicitNeg = /[\-−–]|D\s*$/.test(v), explicitPos = /\+|C\s*$/.test(v);
    const balanceAfter = values.length > 1 ? parseMoney(values.at(-1)[0]) : null;
    const issues = []; const nd = norm(desc);
    if (!amount) { openRow = null; continue; }
    if (isCard) {
      amount = explicitNeg || /pagamento (recebido|efetuado|de fatura)|estorno|credito de/.test(nd) ? Math.abs(amount) : -Math.abs(amount);
    } else if (explicitNeg) amount = -Math.abs(amount);
    else if (explicitPos) amount = Math.abs(amount);
    else if (balanceAfter !== null && prevBalance !== null && Math.abs(Math.abs(balanceAfter - prevBalance) - Math.abs(amount)) <= 1) amount = balanceAfter >= prevBalance ? Math.abs(amount) : -Math.abs(amount);
    else if (section) amount = section * Math.abs(amount);
    else {
      const p = POS_WORDS.test(nd), n = NEG_WORDS.test(nd);
      amount = (p && !n) || /recebid|estorno/.test(nd) ? Math.abs(amount) : -Math.abs(amount);
      issues.push('Confirme se é entrada ou saída');
    }
    if (balanceAfter !== null) prevBalance = balanceAfter;
    const row = { date: curDate, time: tm ? `${tm[1]}:${tm[2]}` : '', desc, amount, balanceAfter, fitid: null, issues, raw: line };
    rows.push(row); openRow = { row, cont: 0 };
  }
  return { rows, isCard, dueMonth };
}
export async function pdfToLines(data, pdfjs, password) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), password, isEvalSupported: false, useSystemFonts: true }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const items = (await (await doc.getPage(p)).getTextContent()).items.filter(i => i.str && i.str.trim());
    const rows = [];
    for (const it of items.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4])) {
      const y = it.transform[5];
      let r = rows.at(-1);
      if (!r || Math.abs(r.y - y) > 3) rows.push(r = { y, items: [] });
      r.items.push(it);
    }
    for (const r of rows) lines.push(r.items.sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str).join(' ').replace(/\s+/g, ' '));
  }
  return lines;
}

/* ---------- ponto de entrada ---------- */
export async function parseFile(name, buf, libs, password) {
  const u8 = new Uint8Array(buf.slice(0, 8));
  const ext = name.toLowerCase().split('.').pop();
  const done = (format, res, header, extra = {}) => ({ format, ...res, ...extra, bank: detectBank({ bankId: res.bankId, org: res.org, fileName: name, header }) });
  if (u8[0] === 0x25 && u8[1] === 0x50) {
    const lines = await pdfToLines(buf, libs.pdfjs, password);
    if (!lines.join('').trim()) throw new Error('Este PDF não tem texto (parece ser uma foto ou digitalização). Baixe o extrato em PDF original, OFX ou CSV pelo app do banco.');
    return done('PDF', parsePDFLines(lines), lines.slice(0, 12).join(' '));
  }
  const tabular = (format, tables) => {
    let best = null;
    for (const t of tables) { const m = findMapping(t); if (m) { const r = rowsFromTable(t, m); if (!best || r.rows.length > best.res.rows.length) best = { t, m, res: r }; } }
    if (!best) for (const t of tables) { const m = guessMapping(t); if (m) { const r = rowsFromTable(t, m); if (!best || r.rows.length > best.res.rows.length) best = { t, m, res: r }; } }
    const t = best?.t || tables.sort((a, b) => b.length - a.length)[0] || [];
    const head = t.slice(0, best ? Math.max(0, best.m.header) : 5).flat().join(' ');
    return done(format, best?.res || { rows: [], isCard: false }, head, { table: t, mapping: best?.m || null });
  };
  if (u8[0] === 0x50 && u8[1] === 0x4b) return tabular('XLSX', await parseXLSX(buf, libs.JSZip));
  if (u8[0] === 0xd0 && u8[1] === 0xcf) return tabular('XLS', parseXLS(buf));
  const text = decodeText(buf);
  if (/<OFX>|OFXHEADER/i.test(text.slice(0, 2000))) return done('OFX', parseOFX(text), '');
  if (/<\?mso-application|urn:schemas-microsoft-com:office:spreadsheet/.test(text.slice(0, 2000))) return tabular('XLS', [parseXMLSpreadsheet(text)]);
  if (/<table/i.test(text)) return tabular('XLS', [parseHTMLTable(text)]);
  if (['csv', 'txt', 'tsv', 'xls'].includes(ext)) return tabular('CSV', [parseCSVText(text)]);
  throw new Error('Formato não suportado. Use PDF, XLSX, XLS, CSV ou OFX.');
}
