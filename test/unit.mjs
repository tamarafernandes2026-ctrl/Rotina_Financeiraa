import { readFileSync } from 'fs';
import assert from 'assert/strict';
import JSZip from '/opt/npm-tools/node_modules/jszip/lib/index.js';
import * as pdfjs from '/opt/npm-tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import { parseFile } from '../src/parsers.js';
import { parseMoney } from '../src/util.js';
const libs = { JSZip, pdfjs };
for (const [s, v] of [['R$ 1.234,56', 123456], ['-1,234.56', -123456], ['(10,00)', -1000], ['50,00 D', -5000], ['1.500', 150000], ['-45.90', -4590], ['100,00-', -10000]]) assert.equal(parseMoney(s), v, s);
for (const f of ['nubank.csv', 'inter.csv', 'extrato.ofx', 'bradesco.xlsx', 'xls/bradesco.xls', 'generico.pdf', 'nustyle.pdf', 'fatura.pdf']) {
  const b = readFileSync(new URL('./fx/' + f, import.meta.url));
  const r = await parseFile(f.split('/').pop(), b.buffer.slice(b.byteOffset, b.byteOffset + b.length), libs);
  console.log(f, r.format, r.bank, r.isCard ? 'CARTÃO ' + r.dueMonth : '', r.balance ? JSON.stringify(r.balance) : '');
  for (const x of r.rows) console.log('  ', x.date, x.time, x.amount, x.desc, x.issues.join(';'));
}
