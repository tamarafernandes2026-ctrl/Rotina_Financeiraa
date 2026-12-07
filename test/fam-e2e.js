const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || '/tmp/claude-0/shots';
(async () => {
  const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); let p = await c.newPage();
  p.on('pageerror', e => errs.push('PAGE ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8765/');
  await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
  await p.evaluate(() => location.hash = 'configuracoes'); await p.click('[data-act=demoOn]'); await p.waitForTimeout(500);
  await p.evaluate(() => location.hash = 'familia'); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/f-resumo.png', fullPage: true });
  console.log('cards', await p.locator('.famcard').count());
  await p.click('.famcard >> nth=3'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/f-pessoa.png', fullPage: true });
  await p.click('[data-key=famTab][data-v=agua]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/f-agua.png', fullPage: true });
  await p.click('[data-act=famBill] >> nth=0'); await p.waitForSelector('#modal[open]'); await p.screenshot({ path: OUT + '/f-billform.png' });
  await p.fill('[name=total]', '150,00'); await p.fill('[name=ref]', '2027-01'); await p.fill('[name=due]', '2027-01-10'); await p.click('#modal button.primary'); await p.waitForTimeout(400);
  console.log('toast', await p.locator('.toast').allTextContents());
  await p.click('[data-key=famTab][data-v=naoid]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/f-naoid.png', fullPage: true });
  const sel = p.locator('select[data-change=famAssign]').first();
  if (await sel.count()) { await sel.selectOption({ index: 2 }); await p.waitForTimeout(400); console.log('toast2', await p.locator('.toast').allTextContents()); }
  await p.click('[data-key=famTab][data-v=config]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/f-config.png', fullPage: true });
  await p.click('[data-act=famMember] >> nth=1'); await p.waitForSelector('#modal[open]'); await p.screenshot({ path: OUT + '/f-member.png' });
  await p.keyboard.press('Escape');
  const m = await b.newContext({ ...devices['Pixel 7'] }); p = await m.newPage(); p.on('pageerror', e => errs.push('PAGE ' + e.message));
  await p.goto('http://localhost:8765/'); await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
  await p.evaluate(() => location.hash = 'configuracoes'); await p.click('[data-act=demoOn]'); await p.waitForTimeout(500);
  for (const t of ['resumo', 'pessoas', 'agua', 'naoid', 'config']) {
    await p.evaluate(() => location.hash = 'familia'); await p.waitForTimeout(200);
    await p.click(`[data-key=famTab][data-v=${t}]`); await p.waitForTimeout(250);
    const w = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); console.log('mobile', t, 'overflow', w);
    if (t === 'resumo') await p.screenshot({ path: OUT + '/fm-resumo.png', fullPage: true });
  }
  console.log('errors', errs);
  await b.close();
})();
