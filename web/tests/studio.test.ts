import {mount,flushPromises,enableAutoUnmount} from '@vue/test-utils'
import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import Studio from '../src/Studio.vue'
enableAutoUnmount(afterEach)
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
let fetchMock:ReturnType<typeof vi.fn>
const create=vi.fn(()=> 'blob:card'),revoke=vi.fn()
beforeEach(()=>{
  fetchMock=vi.fn().mockResolvedValueOnce(json({title:'测试制作台',hint:'测试说明'}))
  vi.stubGlobal('fetch',fetchMock)
  Object.assign(URL,{createObjectURL:create,revokeObjectURL:revoke})
  Object.assign(HTMLDialogElement.prototype,{
    showModal(this:HTMLDialogElement){this.open=true},
    close(this:HTMLDialogElement){this.open=false;this.dispatchEvent(new Event('close'))}
  })
})
afterEach(()=>{vi.unstubAllGlobals(); vi.clearAllMocks()})
const single='测试甲，13800000001，示例市样本路1号'
const mountStudio=()=>mount(Studio,{attachTo:document.body})
async function paste(w:ReturnType<typeof mountStudio>,value:string){
  const el=w.get('#paste').element as HTMLTextAreaElement
  el.setSelectionRange(0,el.value.length)
  await w.get('#paste').trigger('paste',{clipboardData:{getData:()=>value}})
}
it('loads copy and parses a paste immediately; changing raw input invalidates the old contact',async()=>{
  const w=mountStudio();await flushPromises()
  expect(w.get('h1').text()).toBe('测试制作台')
  await paste(w,single)
  expect(w.get('input[type=tel]').element.value).toBe('13800000001')
  await w.get('#paste').setValue('示例市新路2号')
  expect(w.get('input[type=tel]').element.value).toBe('')
  expect(w.get('fieldset textarea').element.value).toBe('示例市新路2号')
  expect(w.get('button.primary.full').attributes('disabled')).toBeDefined()
  await w.get('form.panel').trigger('submit')
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('requires an explicit choice after ambiguous paste and posts the edited selection',async()=>{
  const w=mountStudio()
  await paste(w,single)
  await paste(w,single+'\n测试乙 13900000002 示例市样本路2号')
  expect(w.get('button.primary.full').attributes('disabled')).toBeDefined()
  expect(w.get('input[type=tel]').element.value).toBe('')
  await w.findAll('.choices button')[1].trigger('click')
  await w.get('fieldset textarea').setValue('示例市新路3号')
  fetchMock.mockResolvedValueOnce(json({detail:'地址待核对'},422))
  await w.get('form.panel').trigger('submit');await flushPromises()
  const [url,opts]=fetchMock.mock.lastCall!
  expect(url).toBe('/api/render');expect(opts.method).toBe('POST')
  expect(JSON.parse(opts.body)).toEqual({name:'测试乙',phone:'13900000002',address:'示例市新路3号'})
  expect(w.get('[role=alert]').text()).toBe('地址待核对')
  expect(w.get('fieldset textarea').element.value).toBe('示例市新路3号')
})
it('opens a labelled modal, focuses the code field and preserves the contact on cancel',async()=>{
  const w=mountStudio();await paste(w,single)
  fetchMock.mockResolvedValueOnce(json({},401))
  await w.get('form.panel').trigger('submit');await flushPromises()
  const d=w.get('dialog')
  expect(d.element.open).toBe(true)
  expect(d.attributes('aria-labelledby')).toBe(d.get('h2').attributes('id'))
  expect(document.activeElement).toBe(d.get('input').element)
  await d.get('button[type=button]').trigger('click')
  expect(d.element.open).toBe(false);expect(document.activeElement).toBe(w.get('.primary.full').element)
  expect(w.get('input[type=tel]').element.value).toBe('13800000001')
})
it('retries 401 with code; previews, automatically downloads and shares original bytes',async()=>{
  const w=mountStudio();await paste(w,single)
  const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,23])
  const blob=new Blob([bytes],{type:'image/png'})
  fetchMock.mockResolvedValueOnce(json({},401)).mockResolvedValueOnce(json({},401)).mockResolvedValueOnce({
    ok:true,blob:async()=>blob,headers:new Headers({'Content-Disposition':"attachment; filename*=UTF-8''%E9%80%80.png"})
  })
  const downloads:string[][]=[]
  vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){downloads.push([this.href,this.download])})
  await w.get('form.panel').trigger('submit');await flushPromises()
  await w.get('dialog input').setValue('invalid');await w.get('dialog form').trigger('submit');await flushPromises()
  expect(w.get('dialog [role=alert]').text()).toContain('卡密未通过')
  await w.get('dialog input').setValue('test-code');await w.get('dialog form').trigger('submit');await flushPromises()
  expect(JSON.parse(fetchMock.mock.lastCall![1].body).code).toBe('test-code')
  expect(w.get('dialog').element.open).toBe(false)
  expect(w.get('img').attributes('src')).toBe('blob:card')
  expect(create).toHaveBeenCalledWith(blob);expect(downloads).toEqual([['blob:card','退.png']])
  expect(w.text()).toContain('长按')
  await w.get('.proof .primary').trigger('click')
  expect(downloads[1]).toEqual(downloads[0])
  const share=vi.fn().mockResolvedValue(undefined)
  Object.assign(navigator,{canShare:()=>true,share})
  await w.get('.proof .soft').trigger('click')
  const file=share.mock.calls[0][0].files[0] as File
  expect(file.name).toBe('退.png')
  const actual=await new Promise<ArrayBuffer>(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.readAsArrayBuffer(file)})
  expect(new Uint8Array(actual)).toEqual(bytes)
  await w.get('#paste').setValue('')
  expect(w.find('.actual').exists()).toBe(false);expect(revoke).toHaveBeenCalledWith('blob:card')
})

it.each(['字'.repeat(5000),Array.from({length:40},(_,i)=>'测试甲 '+(13800000000+i)+' 示例市').join('\n')])('超限后保留完整原文、清除旧结果，修订后可继续',async raw=>{
  const w=mountStudio()
  await paste(w,single);await paste(w,raw)
  expect(w.get('#paste').element.value).toBe(raw)
  expect(w.get('[role=alert]').text()).toMatch(/过长|候选/)
  expect(w.get('input[type=tel]').element.value).toBe('')
  expect(w.findAll('.choices button')).toHaveLength(0)
  expect(w.get('button.primary.full').attributes('disabled')).toBeDefined()
  await paste(w,single)
  expect(w.find('[role=alert]').exists()).toBe(false)
  expect(w.get('button.primary.full').attributes('disabled')).toBeUndefined()
})

it('requires explicit surname review and restores only the removed character to the address',async()=>{
  const w=mountStudio()
  const text='林测试 13800000001 林 13800000001\n示例市样本路30号五楼'
  await paste(w,text)
  expect(w.get('.primary.full').attributes('disabled')).toBeDefined()
  await w.get('form.panel').trigger('submit')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await w.get('.restore').trigger('click')
  expect(w.get('fieldset textarea').element.value).toBe('林 示例市样本路30号五楼')
  await w.get('.review input').setValue(true)
  expect(w.get('.primary.full').attributes('disabled')).toBeUndefined()
  await w.get('fieldset textarea').setValue('修订地址')
  expect(w.get('.primary.full').attributes('disabled')).toBeDefined()
})

it('ignores an old render after editing, even if the same contact is entered again',async()=>{
  const w=mountStudio();await paste(w,single)
  let finish!:(r:Response)=>void
  fetchMock.mockImplementationOnce(()=>new Promise<Response>(resolve=>{finish=resolve}))
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{})
  await w.get('form.panel').trigger('submit')
  // The UI locks editing during final generation; simulate an external input event.
  const input=w.get('#paste').element as HTMLTextAreaElement
  for(const value of ['修改',single]){
    input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  finish(new Response('old',{headers:{'Content-Type':'image/png'}}));await flushPromises()
  expect(click).not.toHaveBeenCalled()
  expect(create).not.toHaveBeenCalled()
  expect(w.find('.share-image').exists()).toBe(false)
})

it('粘贴首行单字姓名后仅显示文字，无需补填收件人',async()=>{
  vi.useFakeTimers()
  try {
    const w=mountStudio();await flushPromises()
    const contact={name:'陈',phone:'13800000001',address:'陈家村样本路30号509房'}
    await paste(w,contact.name+' '+contact.phone+'\n'+contact.address)
    expect(w.get('fieldset input').element.value).toBe(contact.name)
    expect(w.get('input[type=tel]').element.value).toBe(contact.phone)
    expect(w.get('fieldset textarea').element.value).toBe(contact.address)
    expect(w.get('button.primary.full').attributes('disabled')).toBeUndefined()
    await vi.advanceTimersByTimeAsync(500);await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(w.find('.proof img, .viewer-link, .proof-viewer, .share-image').exists()).toBe(false)
    fetchMock.mockResolvedValueOnce(json({},401))
    await w.get('form.panel').trigger('submit');await flushPromises()
    expect(w.get('dialog').element.open).toBe(true)
    expect(w.find('img').exists()).toBe(false)
    await w.get('dialog button[type=button]').trigger('click')
    expect(w.get('fieldset textarea').element.value).toBe(contact.address)
    expect(create).not.toHaveBeenCalled()
  } finally {vi.useRealTimers()}
})

it('rejects invalid manual phone values before submitting and keeps landline extensions',async()=>{
  const w=mountStudio()
  await paste(w,single)
  const field=w.get('input[type=tel]')
  for(const invalid of ['1','abc','13800000001abc','13800000001 13900000002']){
    await field.setValue(invalid)
    await w.get('form.panel').trigger('submit');await flushPromises()
    expect(w.get('button.primary.full').attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('座机')
  }
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await field.setValue('（０２１）６５４３２１０１ 转 ０１２')
  fetchMock.mockResolvedValueOnce(json({},401))
  await w.get('form.panel').trigger('submit');await flushPromises()
  expect(JSON.parse(fetchMock.mock.lastCall![1].body).phone).toBe('021-65432101-012')
})

it('releases the generate button on timeout without losing contact data',async()=>{
  const w=mountStudio()
  await paste(w,single)
  const timer=vi.spyOn(AbortSignal,'timeout').mockImplementation(ms=>{
    const controller=new AbortController()
    queueMicrotask(()=>controller.abort(new DOMException('deadline','TimeoutError')))
    return controller.signal
  })
  fetchMock.mockImplementationOnce((_path,{signal})=>new Promise((_ok,fail)=>{
    signal.addEventListener('abort',()=>fail(signal.reason),{once:true})
  }))
  await w.get('form.panel').trigger('submit');await flushPromises()
  expect(timer).toHaveBeenCalledWith(30000)
  expect(fetchMock.mock.lastCall![1].signal.aborted).toBe(true)
  expect(w.get('[role=alert]').text()).toContain('超时')
  expect(w.get('button.primary.full').attributes('disabled')).toBeUndefined()
  expect(w.get('input[type=tel]').element.value).toBe('13800000001')
})
