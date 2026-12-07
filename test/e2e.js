const { chromium } = require('playwright');
const fs = require('fs');
const FX = __dirname + '/fx/';
const OUT = process.env.OUT;
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('request', r => { if (!r.url().startsWith('http://localhost:8765') && !/^(data|blob):/.test(r.url())) external.push(r.url()); });
  const click = s => page.locator(s).first().click();
  const main = () => page.locator('#main').innerText();
  const nav = async r => { await page.evaluate(r => location.hash = r, r); await page.waitForTimeout(250); };
  await page.goto('http://localhost:8765/');
  await page.fill('[name=a]', 'teste123'); await page.fill('[name=b]', 'teste123'); await click('text=Começar com senha');
  await page.waitForSelector('.shell');
  await nav('extratos');
  await page.setInputFiles('input[type=file][data-change=files]', ['nubank.csv', 'inter.csv', 'extrato.ofx', 'generico.pdf', 'xls/bradesco.xls'].map(f => FX + f));
  await page.waitForSelector('.imp', { timeout: 30000 });
  await page.waitForTimeout(1500);
  console.log('files', await page.locator('.imp').count(), (await main()).match(/\d+ pronta.*\n.*/)?.[0]);
  const n = await page.locator('.imp').count();
  for (let i = 0; i < n; i++) {
    const s = page.locator(`select[data-change=impTarget][data-i="${i}"]`);
    if (await s.inputValue() === '') {
      await s.selectOption('newa'); await page.waitForTimeout(200);
    }
  }
  console.log('ready', (await main()).match(/\d+ pronta.*\n.*/)?.[0]);
  await page.screenshot({ path: OUT + '/preview.png' });
  for (const b of await page.locator('[data-act=impConfirmAll]').all().then(a => a.map((_, i) => i))) { if (await page.locator('[data-act=impConfirmAll]').count()) await click('[data-act=impConfirmAll]'); }
  await click('[data-act=impCommit]'); await page.waitForTimeout(600);
  await nav('inicio'); console.log('--- HOME\n' + (await main()).slice(0, 1100));
  await nav('bancos'); console.log('--- BANKS\n' + (await main()).slice(0, 600));
  // reimportar: tudo duplicado
  await page.evaluate(() => location.hash = 'extratos'); await click('[data-key=extTab][data-v=importar]');
  await page.setInputFiles('input[data-change=files]', [FX + 'nubank.csv', FX + 'extrato.ofx']);
  await page.waitForSelector('.imp'); await page.waitForTimeout(500);
  console.log('REIMPORT', (await main()).match(/\d+ pronta.*\n.*/)?.[0]);
  await click('[data-act=impCancel]');
  // fatura
  await page.setInputFiles('input[data-change=files]', [FX + 'fatura.pdf']); await page.waitForSelector('.imp');
  await page.locator('select[data-change=impTarget]').selectOption('newc'); await page.waitForSelector('[data-form=card]');
  await page.fill('#modal [name=limit]', '3000'); await click('#modal button.primary'); await page.waitForTimeout(500);
  await click('[data-act=impCommit]'); await page.waitForTimeout(500);
  await nav('cartoes'); console.log('--- CARDS\n' + (await main()).slice(0, 900));
  // taxa + conciliação
  await nav('taxas'); await click('text=Nova diária');
  await page.fill('#modal [name=date]', '2026-11-08'); await page.fill('#modal [name=place]', 'Buffet Estrela'); await page.fill('#modal [name=rate]', '180'); await page.selectOption('#modal [name=status]', 'aguardando');
  await click('#modal button.primary'); await page.waitForTimeout(300);
  console.log('match banner', await page.locator('.banner.extra').count());
  await click('.banner.extra'); await click('[data-act=recYes][data-kind=gig]'); await page.waitForTimeout(300);
  await nav('taxas'); console.log('--- GIGS\n' + (await main()).slice(0, 600));
  // validação de formulário
  await nav('orcamento'); await click('text=Definir limites'); await page.fill('#modal [name=alimentacao]', '100'); await click('#modal button.primary');
  console.log('--- BUDGET\n' + (await main()).slice(0, 500));
  await click('[data-v=fixas]'); await click('text=Conta recorrente'); await page.fill('#modal [name=name]', 'Internet'); await page.fill('#modal [name=amount]', '99,90'); await page.fill('#modal [name=dueDay]', '30'); await click('#modal button.primary');
  await nav('calendario'); await click('[data-act=calDay][data-date="' + new Date().toISOString().slice(0, 8) + '10"]'); console.log('--- DAY\n' + (await page.locator('#modal').innerText()).slice(0, 300)); await click('#modal [data-act=close]');
  await click('text=Lembretes'); let [d] = await Promise.all([page.waitForEvent('download'), click('[data-act=ics]')]); console.log('ics', fs.readFileSync(await d.path(), 'utf8').split('BEGIN:VEVENT').length - 1); await click('#modal [data-act=close]');
  await nav('metas'); await click('#main [data-act=editGoal]'); await page.fill('#modal [name=name]', 'Reserva de emergência'); await page.fill('#modal [name=target]', '1000'); await page.fill('#modal [name=deadline]', '2027-05-30'); await click('#modal button.primary');
  await click('[data-act=contrib]'); await page.fill('#modal [name=amount]', '100'); await click('#modal button.primary');
  await click('[data-act=simGoal]'); await page.fill('#modal [name=sim]', '300'); await page.waitForTimeout(200); console.log('SIM', (await page.locator('#simOut').innerText()).split('\n')[0]); await click('#modal [data-act=close]');
  await nav('analises'); console.log('--- ALERTS\n' + (await main()).slice(0, 1200));
  await click('[data-v=assistente]');
  const qs = await page.locator('[data-act=ask]').count();
  for (let i = 0; i < qs; i++) await page.locator('[data-act=ask]').nth(i).click();
  console.log('--- CHAT\n' + await page.locator('#chatlog').innerText());
  await nav('relatorios');
  for (const f of ['pdf', 'xlsx', 'csv']) { [d] = await Promise.all([page.waitForEvent('download'), click(`[data-f=${f}]`)]); await d.saveAs(OUT + '/rel.' + f); console.log('export', f, fs.statSync(OUT + '/rel.' + f).size); }
  // pendentes e aprendizado
  await nav('extratos'); await click('[data-key=extTab][data-v=pendentes]'); console.log('--- PENDING\n' + (await main()).slice(0, 400));
  const sels = page.locator('select[data-change=pendCat]'); if (await sels.count()) await sels.first().selectOption('lazer/passeios');
  await click('[data-key=extTab][data-v=lista]'); await page.fill('[data-input=txq]', 'netflix'); await page.waitForTimeout(500); console.log('search', (await page.locator('#txresults').innerText()).split('\n')[0]);
  await click('#txresults .tx'); await page.fill('#modal [name=amount]', 'abc'); await click('#modal button.primary'); console.log('err', await page.locator('.formerr').innerText()); await click('#modal [data-act=close]');
  // todas as telas
  for (const r of ['inicio', 'extratos', 'bancos', 'taxas', 'calendario', 'orcamento', 'cartoes', 'metas', 'analises', 'relatorios', 'configuracoes']) { await nav(r); if ((await main()).includes('Erro ao montar')) console.log('FAIL', r); }
  await click('.tools [data-act=eye]'); await nav('inicio'); console.log('masked ok', !/R\$ -?\d/.test(await main())); await click('.tools [data-act=eye]');
  // persistência, PIN errado, criptografia
  const before = await main();
  await page.waitForTimeout(600); await page.reload(); await page.waitForSelector('[data-form=unlock]');
  const raw = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('minha-vida-financeira'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').getAll(); g.onsuccess = () => res(JSON.stringify(g.result)); }; }));
  console.log('encrypted', !/NETFLIX|Buffet|Internet|transactions/i.test(raw));
  await page.fill('[name=pin]', 'errado1'); await click('text=Entrar'); await page.waitForSelector('.formerr'); console.log(await page.locator('.formerr').innerText());
  await page.fill('[name=pin]', 'teste123'); await click('[data-form=unlock] button'); await page.waitForSelector('.shell'); await nav('inicio');
  console.log('persisted', (await main()) === before);
  // backup, apagar, restaurar
  await nav('configuracoes'); await click('text=Fazer backup protegido'); await page.fill('#modal [name=a]', 'backup-123'); await page.fill('#modal [name=b]', 'backup-123');
  [d] = await Promise.all([page.waitForEvent('download'), click('#modal button.primary')]); await d.saveAs(OUT + '/b.mvfbackup');
  console.log('backup encrypted', !/NETFLIX|Buffet/i.test(fs.readFileSync(OUT + '/b.mvfbackup', 'utf8')));
  await click('#main [data-act=wipe]'); await page.fill('#modal [name=w]', 'EXCLUIR'); await click('#modal button.danger'); await page.waitForSelector('[data-form=setup]');
  await page.setInputFiles('input[data-change=setupRestore]', OUT + '/b.mvfbackup'); await page.fill('#modal [name=pw]', 'senha-errada'); await click('#modal button.primary'); await page.waitForSelector('#modal .formerr'); console.log(await page.locator('#modal .formerr').innerText());
  await page.fill('#modal [name=pw]', 'backup-123'); await click('#modal button.primary'); await page.waitForTimeout(1500);
  await page.fill('.gate [name=a]', 'novo-pin-9'); await page.fill('.gate [name=b]', 'novo-pin-9'); await click('text=Começar com senha'); await page.waitForSelector('.shell'); await nav('inicio');
  console.log('restored equal', (await main()) === before);
  // offline
  await page.evaluate(() => navigator.serviceWorker.ready); await ctx.setOffline(true); await page.reload(); await page.waitForSelector('[data-form=unlock]'); console.log('offline ok'); await ctx.setOffline(false);
  const cdp = await ctx.newCDPSession(page); const inst = await cdp.send('Page.getInstallabilityErrors'); console.log('installability', JSON.stringify(inst.installabilityErrors));
  console.log('ERRORS', errors, 'EXTERNAL', external);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
