const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1100,height:900}})).newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/');await p.fill('[name=a]','teste123');await p.fill('[name=b]','teste123');await p.click('text=Começar com senha');await p.waitForSelector('.shell');
await p.evaluate(()=>location.hash='configuracoes');await p.click('[data-act=demoOn]');await p.waitForTimeout(300);await p.evaluate(()=>location.hash='familia');
await p.click('[data-key=famTab][data-v=naoid]');await p.waitForTimeout(300);const n=await p.locator('select[data-change=famAssignOne]').count();
await p.locator('select[data-change=famAssignOne]').first().selectOption('m-levico');await p.waitForTimeout(400);
console.log('rows',n,'->',await p.locator('select[data-change=famAssignOne]').count(),(await p.locator('.toast').allTextContents()));
await p.screenshot({path:'/tmp/claude-0/shots/nid.png'});await b.close()})()
