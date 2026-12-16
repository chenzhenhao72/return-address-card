// A real browser with intercepted frontend assets and API replies; no listening server.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url)), dist=resolve(root,'dist')
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9lrWQAAAAASUVORK5CYII=','base64')
test('mobile viewport: paste, native modal focus & Escape, 422, original PNG download',async()=>{
  const dir=await mkdtemp(resolve(root,'.browser-test-'))
  let context
  try {
    context=await chromium.launchPersistentContext(dir,{
      ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
      headless:true,viewport:{width:375,height:812},isMobile:true,hasTouch:true,
      downloadsPath:dir,acceptDownloads:true
    })
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    const requests=[], previews=[]
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url())
      assert.equal(u.origin,'http://frontend.test')
      if(u.pathname==='/api/copy') return route.fulfill({json:{title:'退货地址卡',hint:'测试制作台'}})
      if(u.pathname==='/api/preview'){
        previews.push(true)
        return route.fulfill({status:410,json:{}})
      }
      if(u.pathname==='/api/render'){
        const data=route.request().postDataJSON()
        requests.push(data)
        if(!data.code)return route.fulfill({status:401,json:{}})
        if(data.address==='示例地址')return route.fulfill({status:422,json:{detail:'Invalid address'}})
        return route.fulfill({contentType:'image/png',headers:{'Content-Disposition':"attachment; filename*=UTF-8''%E9%80%80.png"},body:png})
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204})
      const path=resolve(dist,'.'+(u.pathname==='/'?'/index.html':u.pathname))
      assert.ok(path.startsWith(dist+sep))
      return route.fulfill({path})
    })
    await page.goto('http://frontend.test/')
    const inline=page.locator('.actual')
    assert.equal(await inline.count(),0);assert.deepEqual(previews,[])
    const generate=page.getByRole('button',{name:'生成并保存'}), modal=page.getByRole('dialog',{name:'输入卡密'})
    await page.getByLabel('详细地址',{exact:true}).fill('虚构街道')
    await page.waitForTimeout(400);assert.deepEqual(previews,[]);assert.equal(await inline.count(),0)
    await page.getByLabel('收件人',{exact:true}).fill('测试甲');await page.getByLabel('联系电话',{exact:true}).fill('13800000001');
    await page.waitForTimeout(500)
    assert.deepEqual(previews,[]);assert.deepEqual(requests,[])
    assert.equal(await inline.count(),0)
    assert.equal(await page.getByRole('button',{name:'查看整图'}).count(),0)
    await page.locator('#paste').fill('林测试 13800000001 林 13800000001\n示例市样本路30号五楼')
    assert.equal(await generate.isEnabled(),false)
    await page.getByRole('button',{name:'恢复「林」到地址开头'}).click()
    assert.equal(await page.getByLabel('详细地址',{exact:true}).inputValue(),'林 示例市样本路30号五楼')
    await page.getByRole('checkbox',{name:'我已核对并确认当前地址'}).check()
    assert.equal(await generate.isEnabled(),true)
    const oversized='路'.repeat(4200)
    await page.locator('#paste').fill(oversized)
    await page.getByRole('alert').filter({hasText:'过长'}).waitFor()
    assert.equal(await page.locator('#paste').inputValue(),oversized)
    await page.locator('#paste').evaluate(el=>{
      el.select()
      const data=new DataTransfer()
      data.setData('text/plain','测试甲，13800000001／（０２１）６５４３２１０１转02，示例市一路１号（东仓：００７）')
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    })
    const name=page.getByLabel('收件人',{exact:true}), address=page.getByLabel('详细地址',{exact:true})
    assert.equal(await name.inputValue(),'')
    await page.getByRole('button',{name:/021-65432101-02/}).click()
    assert.equal(await name.inputValue(),'测试甲')
    assert.equal(await address.inputValue(),'示例市一路１号（东仓：００７）')
    await address.fill('示例地址')
    await generate.click();await modal.waitFor()
    assert.equal(await modal.evaluate(el=>el.matches(':modal')),true)
    assert.equal(await page.getByLabel('访问卡密').evaluate(el=>el===document.activeElement),true)
    await name.evaluate(el=>el.focus())
    assert.equal(await modal.evaluate(el=>el.contains(document.activeElement)),true)
    await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'})
    await page.waitForFunction(()=>document.activeElement?.classList.contains('full'))
    assert.equal(await address.inputValue(),'示例地址')
    async function retry(){
      await generate.click()
      await modal.getByLabel('访问卡密').fill('demo-code')
      await modal.getByRole('button',{name:'验证并生成'}).click()
    }
    await retry()
    await page.getByText('信息格式有误，请检查后重试。',{exact:true}).waitFor()
    assert.equal(await address.inputValue(),'示例地址')
    await address.fill('示例市一路2号')
    const [download]=await Promise.all([page.waitForEvent('download'),retry()])
    assert.equal(download.suggestedFilename(),'退.png')
    assert.deepEqual(await readFile(await download.path()),png)
    await page.waitForFunction(()=>document.querySelector('.actual')?.naturalWidth===1)
    assert.deepEqual(requests.at(-1),{name:'测试甲',phone:'021-65432101-02',address:'示例市一路2号',code:'demo-code'})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
    await page.locator('#paste').fill('')
    assert.equal(await generate.isEnabled(),false)
    assert.equal(await inline.count(),0)
    assert.equal(await page.getByRole('button',{name:'保存原图'}).count(),0)
    assert.deepEqual(previews,[]);assert.deepEqual(errors,[])
  } finally {
    try {await context?.close()} finally {await rm(dir,{recursive:true,force:true})}
  }
})
