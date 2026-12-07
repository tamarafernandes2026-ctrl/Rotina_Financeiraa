const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices['Pixel 7'] }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.click('[data-act=install]'); console.log((await p.locator('#modal').innerText()).split('\n')[0]);
  await p.click('#modal [data-act=close]'); await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
  await p.evaluate(() => location.hash = 'configuracoes'); await p.waitForTimeout(300); console.log('botão em configurações', await p.locator('#main [data-act=install]').count());
  await p.evaluate(() => navigator.serviceWorker.ready); const cdp = await c.newCDPSession(p);
  console.log('installability', JSON.stringify((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors), 'errors', errs); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
