import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'

test('delayed copy on refresh: no default text or form shift',async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    for (const width of [375,1280]) {
      const page=await browser.newPage({viewport:{width,height:850}})
      page.setDefaultTimeout(5000)
      await page.route('https://studio.test/**',route=>{
        const path=new URL(route.request().url()).pathname
        if(path==='/api/copy') return route.fulfill({json:{title:'退货地址',hint:'请输入收件信息'}})
        if(path!=='/' && !/^\/assets\/[\w.-]+$/.test(path)) return route.abort()
        return route.fulfill({path:resolve(import.meta.dirname,'../dist',path==='/'?'index.html':path.slice(1))})
      })
      await page.goto('https://studio.test/')
      await page.getByRole('heading',{name:'退货地址',exact:true}).waitFor()
      const pending=Promise.withResolvers()
      await page.route('**/api/copy',route=>{pending.resolve(route)})
      await page.reload({waitUntil:'domcontentloaded'})
      const route=await pending.promise
      const top=()=>page.locator('#paste').evaluate(el=>el.getBoundingClientRect().top)
      const before=await top()
      assert.equal(await page.locator('h1').innerText(),'')
      assert.equal(await page.locator('.lead').innerText(),'')
      await route.fulfill({json:{title:'退货地址',hint:'请输入收件信息'}})
      await page.getByText('请输入收件信息',{exact:true}).waitFor()
      const after=await top()
      console.log({width,before,after})
      assert.ok(Math.abs(before-after)<1)
      await page.close()
    }
  } finally { await browser.close() }
})
