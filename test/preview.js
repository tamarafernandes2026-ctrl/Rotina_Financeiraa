const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 760, height: 900 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.setContent('<iframe sandbox="allow-scripts" style="width:100%;height:880px;border:0"></iframe>');
  const html = fs.readFileSync(__dirname + '/../dist/Previa-demonstracao.html', 'utf8');
  await p.$eval('iframe', (f, h) => f.srcdoc = h, html);
  const f = p.frameLocator('iframe');
  await f.locator('.shell').waitFor({ timeout: 15000 });
  await p.screenshot({ path: process.env.OUT + '/sandbox.png' });
  for (const r of ['extratos', 'bancos', 'taxas', 'calendario', 'orcamento', 'cartoes', 'metas', 'analises', 'relatorios', 'configuracoes', 'inicio']) {
    await f.locator(`.bottom [data-to=${r}], .side [data-to=${r}]`).locator('visible=true').first().click({ timeout: 3000 }).catch(async () => { await f.locator('[data-act=more]').click(); await f.locator(`#modal [data-to=${r}]`).click(); });
    await p.waitForTimeout(250);
    const t = await f.locator('#main').innerText(); console.log(r, t.split('\n')[0], t.includes('Erro ao montar') ? 'FAIL' : '');
  }
  await f.locator('.side [data-to=metas], [data-act=more]').locator('visible=true').first().click();
  if (await f.locator('#modal [data-to=metas]').count()) await f.locator('#modal [data-to=metas]').click();
  await f.locator('#main [data-act=editGoal]').first().click(); await f.locator('#modal [name=name]').fill('Teste prévia'); await f.locator('#modal [name=target]').fill('500'); await f.locator('#modal button.primary').click(); await p.waitForTimeout(300);
  console.log('formulário ok', (await f.locator('#main').innerText()).includes('Teste prévia'));
  console.log('errors', errs); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
