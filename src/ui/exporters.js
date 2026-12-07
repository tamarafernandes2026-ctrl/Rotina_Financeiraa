import { esc } from '../util.js';
import { libs } from './libs.js';

/* texto que começa com = + - @ é tratado como fórmula por planilhas: neutraliza */
const safeText = v => /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
export function toCSV(rows) {
  const cell = v => { const s = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : safeText(String(v ?? '')); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
/* XLSX mínimo: sheets=[{name, rows}] ; números ficam como número, {money} formatado em R$ */
export async function toXLSX(sheets) {
  const zip = new libs.JSZip();
  const x = s => esc(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
  const col = i => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="164" applyNumberFormat="1"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`);
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${[0, 1, 2, 3, 4, 5, 6, 7].map(c => `<col min="${c + 1}" max="${c + 1}" width="${s.widths?.[c] || 18}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, c) => { const ref = col(c) + (y + 1); return typeof v === 'number' ? `<c r="${ref}" s="1"><v>${v}</v></c>` : v && typeof v === 'object' ? `<c r="${ref}"><v>${v.n}</v></c>` : `<c r="${ref}" t="inlineStr"${y === 0 ? ' s="2"' : ''}><is><t xml:space="preserve">${x(v ?? '')}</t></is></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
/* PDF: sections=[{title, rows:[[esq, dir]]}] */
export async function toPDF(title, subtitle, sections) {
  const { PDFDocument, StandardFonts, rgb } = libs.PDFLib;
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const clean = s => String(s).replace(/→/g, '->').replace(/−/g, '-').replace(/[  ]/g, ' ').replace(/[^\x20-\x7e¡-ÿ–—‘’“”•…]/g, '').trim();
  const fit = (s, f, size, w) => { s = clean(s); if (f.widthOfTextAtSize(s, size) <= w) return s; while (s && f.widthOfTextAtSize(s + '…', size) > w) s = s.slice(0, -1); return s + '…'; };
  const wrap = (s, size, w) => { const out = []; let cur = ''; for (const word of clean(s).split(' ')) { const t = cur ? cur + ' ' + word : word; if (font.widthOfTextAtSize(t, size) > w && cur) { out.push(cur); cur = word; } else cur = t; } if (cur) out.push(cur); return out; };
  const green = rgb(.016, .47, .34), ink = rgb(.08, .15, .12), grey = rgb(.4, .45, .42);
  let page, y;
  const newPage = () => { page = doc.addPage([595, 842]); y = 800; };
  const need = h => { if (y - h < 40) newPage(); };
  newPage();
  page.drawText(clean(title), { x: 40, y, size: 18, font: bold, color: green }); y -= 18;
  page.drawText(clean(subtitle), { x: 40, y, size: 10, font, color: grey }); y -= 14;
  for (const s of sections) {
    need(48); y -= 14;
    page.drawText(clean(s.title), { x: 40, y, size: 12, font: bold, color: green }); y -= 6;
    page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: .6, color: green }); y -= 14;
    for (const [l, r] of s.rows) {
      if (r === undefined) { for (const line of wrap(l, 9.5, 515)) { need(13); page.drawText(line, { x: 40, y, size: 9.5, font, color: ink }); y -= 13; } y -= 3; continue; }
      need(14); const rt = fit(r, font, 9.5, 190), rw = font.widthOfTextAtSize(rt, 9.5);
      page.drawText(fit(l, font, 9.5, 505 - rw), { x: 40, y, size: 9.5, font, color: ink });
      page.drawText(rt, { x: 555 - rw, y, size: 9.5, font, color: ink }); y -= 14;
    }
  }
  doc.getPages().forEach((p, i, a) => p.drawText(`Minha Vida Financeira — página ${i + 1} de ${a.length}`, { x: 40, y: 22, size: 8, font, color: grey }));
  return doc.save();
}
