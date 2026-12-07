const { chromium } = require('playwright');
const OUT = process.env.OUT;
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const url of ['http://localhost:8765/', 'file://' + __dirname + '/../dist/MinhaVidaFinanceira.html']) {
    const p = await (await b.newContext()).newPage(); p.on('pageerror', e => errs.push(e.message));
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await p.goto(url);
    await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell');
    await p.evaluate(() => location.hash = 'extratos');
    await p.setInputFiles('input[data-change=files]', OUT + '/protegido.pdf');
    await p.waitForSelector('[data-form=pdfpw]', { timeout: 15000 }); await p.fill('#modal [name=pw]', '1234'); await p.click('#modal button.primary');
    await p.waitForSelector('.imp'); console.log('pdf com senha: linhas', await p.locator('.prev li').count());
    if (url.startsWith('http')) {
      await p.locator('select[data-change=impTarget]').selectOption('newa'); await p.waitForTimeout(300);
      await p.screenshot({ path: OUT + '/preview.png' });
      await p.evaluate(() => location.hash = 'configuracoes'); await p.click('#bioBtn'); await p.waitForTimeout(1500);
      console.log('bio:', await p.locator('#toasts').innerText());
      await p.click('.tools [data-act=lockNow]'); await p.waitForSelector('[data-form=unlock]');
      if (await p.locator('[data-act=bioIn]').count()) { await p.click('[data-act=bioIn]'); await p.waitForSelector('.shell', { timeout: 15000 }); console.log('desbloqueio por biometria ok'); }
      // bloqueio por inatividade
      await p.evaluate(() => { const real = Date.now; Date.now = () => real() + 6 * 60000; });
      await p.waitForSelector('[data-form=unlock]', { timeout: 12000 }); console.log('bloqueio automático ok');
    }
  }
  console.log('errors', errs); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
