const { chromium, devices } = require('playwright');
const OUT = process.env.OUT, FX = __dirname + '/fx/';
(async () => {
  const b = await chromium.launch();
  const errs = [];
  // arquivo único via file://, com PDF e biblioteca embutida
  let p = await b.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + __dirname + '/../dist/MinhaVidaFinanceira.html');
  await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
  await p.evaluate(() => location.hash = 'extratos');
  await p.setInputFiles('input[data-change=files]', [FX + 'nustyle.pdf', FX + 'bradesco.xlsx']); await p.waitForSelector('.imp', { timeout: 20000 }); await p.waitForTimeout(800);
  console.log('file:// cards', await p.locator('.imp').count(), await p.locator('.prev li').count());
  await p.reload(); await p.fill('[name=pin]', 'teste123'); await p.click('[data-form=unlock] button'); await p.waitForSelector('.shell'); console.log('file:// unlock ok');
  // demonstração: computador
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/');
  await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
  await p.click('text=Ver demonstração'); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/d-home.png', fullPage: true });
  for (const r of ['analises', 'taxas', 'cartoes']) { await p.evaluate(r => location.hash = r, r); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/d-${r}.png` }); }
  // celular, claro e escuro
  const m = await b.newContext({ ...devices['Pixel 7'] }); p = await m.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/');
  await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
  await p.click('text=Ver demonstração'); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/m-home.png' });
  const wide = [];
  for (const r of ['inicio', 'extratos', 'bancos', 'taxas', 'calendario', 'orcamento', 'cartoes', 'metas', 'analises', 'relatorios', 'configuracoes']) {
    await p.evaluate(r => location.hash = r, r); await p.waitForTimeout(300);
    const w = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (w > 1) wide.push(r + ':' + w);
    if (r === 'calendario') await p.screenshot({ path: OUT + '/m-cal.png' });
    if (r === 'bancos') { await p.locator('[data-act=pickBank]').nth(1).click(); await p.waitForTimeout(200); const w2 = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (w2 > 1) wide.push('banco:' + w2); }
  }
  await p.evaluate(() => location.hash = 'inicio'); await p.click('.tools [data-act=themeToggle]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/m-dark.png' });
  console.log('overflow', wide, 'errors', errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
