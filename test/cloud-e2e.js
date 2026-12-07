const { chromium } = require('playwright');
const db = new Map(); let seq = 0;
const U = 'https://teste.supabase.co';
async function route(p) {
  await p.route(U + '/**', async r => {
    const req = r.request(), u = new URL(req.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const json = (o, s = 200) => r.fulfill({ status: s, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(o) });
    if (u.pathname === '/auth/v1/token') { const b = JSON.parse(req.postData()); if (b.password && b.password !== 'familia123') return json({ msg: 'bad' }, 400); return json({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600 }); }
    if (!/Bearer tok/.test(req.headers().authorization || '')) return json({ message: 'no' }, 401);
    if (u.pathname === '/rest/v1/family_records') { const after = +(u.searchParams.get('rev') || 'gt.0').replace('gt.', ''), lim = +u.searchParams.get('limit') || 1000; return json([...db.values()].filter(x => x.rev > after).sort((a, b) => a.rev - b.rev).slice(0, lim)); }
    if (u.pathname === '/rest/v1/rpc/push_records') return json(JSON.parse(req.postData()).rows.map(x => { const c = db.get(x.key);
      if (!c) { db.set(x.key, { key: x.key, value: x.value, deleted: x.deleted, rev: ++seq }); return { rkey: x.key, rrev: seq, rok: true }; }
      if (x.base_rev != null && c.rev === x.base_rev) { Object.assign(c, { value: x.value, deleted: x.deleted, rev: ++seq }); return { rkey: x.key, rrev: seq, rok: true }; }
      return { rkey: x.key, rrev: c.rev, rok: false }; }));
    return json({}, 404);
  });
}
async function open(b) {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 900 }, permissions: [] })).newPage(); await route(p);
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto('http://localhost:8765/'); await p.fill('[name=a]', 'teste123'); await p.fill('[name=b]', 'teste123'); await p.click('text=Começar com senha'); await p.waitForSelector('.shell'); return p;
}
(async () => {
  const b = await chromium.launch();
  const A = await open(b); await A.click('[data-act=cloud]');
  await A.click('summary'); await A.fill('[name=url]', U); await A.fill('[name=key]', 'anonkey'); await A.fill('[name=email]', 'f@x.com'); await A.fill('[data-form=cloudMake] [name=pw]', 'familia123'); await A.selectOption('[data-form=cloudMake] [name=me]', 'm-tamara');
  await A.click('[data-form=cloudMake] button.primary'); await A.waitForTimeout(2500); console.log('A uploaded records', db.size);
  await A.click('[data-act=cloud]'); await A.click('[data-act=cloudCode]'); const code = await A.locator('#modal textarea').inputValue(); console.log('code len', code.length); await A.keyboard.press('Escape');
  const B = await open(b); await B.click('[data-act=cloud]'); await B.fill('[name=code]', code); await B.fill('[data-form=cloudConnect] [name=pw]', 'errada'); await B.selectOption('[data-form=cloudConnect] [name=me]', 'm-levico');
  await B.click('[data-form=cloudConnect] button.primary'); await B.waitForSelector('.formerr'); console.log('wrong pw:', await B.locator('.formerr').innerText());
  await B.fill('[data-form=cloudConnect] [name=pw]', 'familia123'); await B.click('[data-form=cloudConnect] button.primary'); await B.waitForTimeout(2500);
  // A muda o limite do Levico; B recebe
  await A.evaluate(() => location.hash = 'familia'); await A.click('[data-key=famTab][data-v=config]'); await A.click('[data-act=famMember] >> nth=5'); await A.fill('#modal [name=limit]', '1234,00'); await A.click('#modal button.primary'); await A.waitForTimeout(2500);
  await B.evaluate(() => location.hash = 'familia'); await B.click('[data-act=cloud]'); await B.click('[data-act=cloudNow]'); await B.waitForTimeout(2000); await B.keyboard.press('Escape');
  await B.click('[data-key=famTab][data-v=config]'); const txt = await B.locator('.plainlist').first().innerText(); console.log('B sees new limit:', txt.includes('1.234,00'));
  await B.click('[data-key=famTab][data-v=config]'); console.log('audit/regs visible:', (await B.locator('text=Histórico de alterações').count()) > 0);
  await B.screenshot({ path: '/tmp/claude-0/shots/c-b.png' }); await b.close();
})();
