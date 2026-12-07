const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const url of ['http://localhost:8765/', 'file://' + __dirname + '/../dist/MinhaVidaFinanceira.html']) {
    const p = await (await b.newContext()).newPage(); p.on('pageerror', e => errs.push(e.message));
    const cfg = async () => { await p.evaluate(() => location.hash = 'configuracoes'); await p.waitForTimeout(300); };
    // começar sem senha, salvar algo, reabrir direto
    await p.goto(url); await p.click('text=Usar sem senha'); await p.waitForSelector('.shell');
    await p.evaluate(() => location.hash = 'metas'); await p.click('#main [data-act=editGoal]'); await p.fill('#modal [name=name]', 'Meta salva'); await p.fill('#modal [name=target]', '100'); await p.click('#modal button.primary'); await p.waitForTimeout(500);
    await p.reload(); await p.waitForSelector('.shell'); await p.waitForTimeout(300);
    console.log('reabre sem senha e mantém dados:', (await p.locator('#main').innerText()).includes('Meta salva'), 'cadeado:', await p.locator('.tools [data-act=lockNow]').count());
    await p.evaluate(() => { const n = Date.now; Date.now = () => n() + 3600000; }); await p.waitForTimeout(6000);
    console.log('sem bloqueio por inatividade:', await p.locator('.shell').count() === 1);
    // ativar senha
    await p.reload(); await p.waitForSelector('.shell'); await cfg(); await p.click('[data-act=addPin]'); await p.fill('#modal [name=a]', 'abc12345'); await p.fill('#modal [name=b]', 'abc12345'); await p.click('#modal button.primary'); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForSelector('[data-form=unlock]'); await p.fill('[name=pin]', 'abc12345'); await p.click('[data-form=unlock] button'); await p.waitForSelector('.shell'); console.log('ativar senha ok');
    // retirar senha de quem já tinha
    await cfg(); await p.click('[data-act=removePin]'); await p.fill('#modal [name=old]', 'errada99'); await p.click('#modal button.danger'); await p.waitForSelector('#modal .formerr'); console.log(await p.locator('#modal .formerr').innerText());
    await p.fill('#modal [name=old]', 'abc12345'); await p.click('#modal button.danger'); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForSelector('.shell'); await p.evaluate(() => location.hash = 'metas'); await p.waitForTimeout(300);
    console.log('retirada ok, dados mantidos:', (await p.locator('#main').innerText()).includes('Meta salva'));
  }
  console.log('errors', errs); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
