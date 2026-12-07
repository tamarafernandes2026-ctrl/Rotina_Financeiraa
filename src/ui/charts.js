import { esc, fmtMoney, catInfo, sum, mask } from './core.js';
const short = c => { const v = c / 100; return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(v).toString(); };
const tip = t => `data-act="tip" data-tip="${esc(t)}" tabindex="0"`;

/* barras agrupadas: data=[{label, full, values:[..]}], series=[{name, cls}] */
export function barChart(data, series, hidden) {
  const W = 640, H = 220, L = 52, B = 24, T = 8;
  const max = Math.max(1, ...data.flatMap(d => d.values));
  const step = (W - L) / data.length, bw = Math.max(2, Math.min(22, step * 0.75 / series.length));
  const y = v => T + (H - T - B) * (1 - Math.max(0, v) / max);
  const grid = [0, .5, 1].map(f => `<line class="grid" x1="${L}" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${L - 6}" y="${y(max * f) + 4}" text-anchor="end">${hidden ? '•••' : short(max * f)}</text>`).join('');
  const every = Math.ceil(data.length / 10);
  const bars = data.map((d, i) => {
    const x0 = L + i * step + (step - bw * series.length) / 2;
    const desc = `${d.full || d.label}: ` + series.map((s, j) => `${s.name} ${fmtMoney(d.values[j])}`).join(' · ');
    return `<g class="col" ${tip(mask(desc))}><rect class="hit" x="${L + i * step}" y="${T}" width="${step}" height="${H - T - B}"/>${series.map((s, j) => d.values[j] > 0 ? `<rect class="s-${s.cls}" x="${x0 + j * bw}" y="${y(d.values[j])}" width="${bw - 1}" height="${H - B - y(d.values[j])}" rx="2"/>` : '').join('')}<title>${esc(mask(desc))}</title></g>${i % every === 0 ? `<text x="${L + i * step + step / 2}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text>` : ''}`;
  }).join('');
  return `<figure class="chart"><div class="legend">${series.map(s => `<span><i class="s-${s.cls}"></i>${s.name}</span>`).join('')}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras">${grid}${bars}</svg><figcaption class="tipbox" aria-live="polite">Toque em uma coluna para ver os valores.</figcaption></figure>`;
}
export function lineChart(points, cls = 'res', hidden) {
  if (points.length < 2) return '';
  const W = 640, H = 180, L = 52, B = 24, T = 10;
  const vals = points.map(p => p.v), max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const x = i => L + 8 + i * (W - L - 20) / (points.length - 1), y = v => T + (H - T - B) * (1 - (v - min) / (max - min || 1));
  const every = Math.ceil(points.length / 8);
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de evolução">${[min, (min + max) / 2, max].map(v => `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${hidden ? '•••' : short(v)}</text>`).join('')}<polyline class="line l-${cls}" points="${points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}"/>${points.map((p, i) => `<circle class="s-${cls}" cx="${x(i)}" cy="${y(p.v)}" r="5" ${tip(mask(`${p.label}: ${fmtMoney(p.v)}`))}><title>${esc(mask(`${p.label}: ${fmtMoney(p.v)}`))}</title></circle>${i % every === 0 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.short || p.label)}</text>` : ''}`).join('')}</svg><figcaption class="tipbox" aria-live="polite">Toque em um ponto para ver o valor.</figcaption></figure>`;
}
/* rosca com legenda clicável: entries=[[catId, valor]] */
export function donut(entries, clickable = true) {
  const total = sum(entries, e => e[1]); if (!total) return '';
  let list = entries.slice(0, 7); const rest = sum(entries.slice(7), e => e[1]);
  let off = 25;
  const items = list.map(([id, v]) => ({ id, v, ...catInfo(id) })).concat(rest ? [{ id: null, v: rest, name: 'Outras', icon: '➕', color: '#b8c0bc' }] : []);
  const segs = items.map(i => { const p = i.v / total * 100; const s = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${esc(i.color)}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${off}"><title>${esc(mask(`${i.name}: ${fmtMoney(i.v)}`))}</title></circle>`; off -= p; return s; }).join('');
  return `<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="Gastos por categoria">${segs}</svg><ul>${items.map(i => `<li><${clickable && i.id ? `button data-act="catDrill" data-cat="${esc(i.id)}"` : 'span class="li"'}><i style="background:${esc(i.color)}"></i><span class="n">${i.icon} ${esc(i.name)}</span><span class="num">${fmtMoney(i.v)}</span><small>${Math.round(i.v / total * 100)}%</small></${clickable && i.id ? 'button' : 'span'}></li>`).join('')}</ul></div>`;
}
