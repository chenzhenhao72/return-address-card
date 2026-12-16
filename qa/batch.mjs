// Dedicated blank demo only. Do not run against a shared instance.
import {chromium} from '../web/node_modules/playwright-core/index.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage({permissions:['clipboard-read','clipboard-write']});
  await page.goto('http://localhost:18766/admin');
  await page.fill('input[autocomplete=username]','123');
  await page.fill('input[type=password]','123');
  await page.click('.login button');
  await page.waitForSelector('.empty',{timeout:4000});
  await page.fill('input[max="1000"]','1000');
  await page.click('.admin-grid .primary');
  await page.waitForSelector('.issued-list code');
  await page.selectOption('.pager select','100');
  for(let i=0;i<10;i++){
    if(i)await page.click('.next-page');
    await page.check('thead input');
  }
  await page.click('.bulk-copy');
  await page.getByText('已复制 1000 张',{exact:false}).waitFor();
  assert.ok(await page.evaluate(async()=>{
    const values=(await navigator.clipboard.readText()).split('\n');
    const issued=new Set([...document.querySelectorAll('.issued-list code')].map(e=>e.textContent));
    return new Set(values).size===1000&&values.every(v=>issued.has(v));
  }));
  await page.click('.bulk-revoke');
  await page.click('.confirm-batch');
  await page.locator('.status-filter').selectOption('revoked');
  await page.getByText('共 1000 条',{exact:true}).waitFor();
  assert.equal(await page.locator('.inventory code').count(),0);
  await page.evaluate(()=>navigator.clipboard.writeText(''));
  console.log('1000 issued, clipboard matches, 1000 revoked');
}finally{await browser.close()}
