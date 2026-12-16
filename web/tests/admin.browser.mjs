import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { resolve,sep } from 'node:path'
const dist=resolve(import.meta.dirname,'../dist')
test('admin: recover lost submission, copy only live cards and revoke in mobile view',async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true})
    page.setDefaultTimeout(6000)
    const errors=[],requests=[]
    page.on('pageerror',e=>errors.push(e.message))
    const cards=[]
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
      write:async items=>{window.copied=await (await items[0].getType('text/plain')).text()}
    }}))
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url())
      assert.equal(u.origin,'https://admin.test')
      if(u.pathname==='/api/copy')return route.fulfill({json:{title:'本地',hint:'测试'}})
      if(u.pathname==='/api/admin/cards'){
        if(req.method()==='GET')return route.fulfill({json:{cards}})
        const {requestId}=req.postDataJSON()
        requests.push(requestId)
        if(requests.length===1){
          cards.push(...['test-1','test-2'].map((code,id)=>({id,code,status:'unused',duration_minutes:60})))
          return route.abort()
        }
        return route.fulfill({json:{issued:cards}})
      }
      if(u.pathname==='/api/admin/cards/1/revoke'){
        cards[1].status='revoked';cards[1].code=null
        return route.fulfill({json:{ok:true}})
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204})
      const path=resolve(dist,'.'+(u.pathname==='/admin'?'/index.html':u.pathname))
      assert.ok(path.startsWith(dist+sep));return route.fulfill({path})
    })
    await page.goto('https://admin.test/admin')
    const gen=page.getByRole('button',{name:'生成卡密',exact:true})
    await page.locator('input[type=number]').first().fill('2')
    await gen.click()
    await page.getByRole('alert').waitFor()
    await gen.click()
    await page.locator('.copy-all').waitFor()
    assert.equal(requests.length,2);assert.equal(requests[0],requests[1]);assert.ok(requests[0])
    cards[0].status='revoked';cards[0].code=null
    await page.locator('.copy-all').click()
    await page.waitForFunction(()=>window.copied==='test-2')
    await page.getByRole('button',{name:'撤销卡密'}).click()
    await page.locator('.confirm-one').click()
    await page.locator('.codebox').waitFor({state:'detached'})
    assert.equal(await page.locator('.copy-one').count(),0)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
  } finally {await browser.close()}
})
