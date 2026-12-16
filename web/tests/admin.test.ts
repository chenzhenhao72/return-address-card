import {mount,flushPromises,enableAutoUnmount} from '@vue/test-utils'
import {afterEach,it,vi,expect} from 'vitest'
import Admin from '../src/Admin.vue'
enableAutoUnmount(afterEach)
afterEach(()=>vi.unstubAllGlobals())
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status})
it('authenticates, lists all states, creates and revokes cards, updates public copy and logs out',async()=>{
  let signed=false, generated=false, revoked=false
  const copy={title:'首页',hint:'请核对'}
  const fetch=vi.fn(async(path:string,opts:RequestInit)=>{
    const data=JSON.parse(opts.body as string || 'null')
    if(path==='/api/admin/login' && opts.method==='POST'){expect(data).toEqual({username:'admin',password:'demo'});signed=true;return new Response(null,{status:204})}
    if(!signed)return json({},401)
    if(path==='/api/admin/cards' && opts.method==='GET'){
      const states=['unused','active','expired','revoked',...(generated?[revoked?'revoked':'unused','unused']:[])]
      return json({cards:states.map((status,id)=>({id,code:id===4?"demo-a":id===5?"demo-b":null,duration_minutes:60,activated_at:null,expires_at:null,revoked_at:null,status}))})
    }
    if(path==='/api/copy' && opts.method==='GET')return json(copy)
    if(path==='/api/admin/cards' && opts.method==='POST'){expect(data).toEqual({count:2,minutes:30,requestId:expect.any(String)});generated=true;return json({codes:['demo-a','demo-b'],issued:[{code:'demo-b',id:5},{code:'demo-a',id:4}]})}
    if(path==='/api/admin/cards/4/revoke' && opts.method==='POST'){revoked=true;return new Response(null,{status:204})}
    if(path==='/api/admin/copy' && opts.method==='PUT'){expect(data).toEqual({title:'新标题',hint:'新提示'});return new Response(null,{status:204})}
    if(path==='/api/admin/logout' && opts.method==='POST'){signed=false;return new Response(null,{status:204})}
    throw new Error('unexpected '+path)
  })
  vi.stubGlobal('fetch',fetch)
  const w=mount(Admin)
  await flushPromises()
  await w.get('input[autocomplete=username]').setValue('admin')
  await w.get('input[type=password]').setValue('demo')
  await w.get('form').trigger('submit');await flushPromises()
  expect(w.findAll('.badge').map(x=>x.text())).toEqual(['未使用','生效中','已过期','已撤销'])
  const [create,edit]=w.findAll('form')
  const nums=create.findAll('input')
  await nums[0].setValue(2);await nums[1].setValue(30)
  await create.trigger('submit');await flushPromises()
  expect(create.findAll('.codebox code').map(el=>el.text())).toEqual(['demo-b','demo-a'])
  expect(create.get('.codebox').text()).not.toContain('编号')
  const writeText=vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}})
  await create.get('.codebox .copy-one').trigger('click');await flushPromises()
  await create.get('.copy-all').trigger('click');await flushPromises()
  const last=w.findAll('tbody tr')[4]
  expect(w.findAll('tbody tr')[0].text()).toContain('历史卡密，未保存原文')
  expect(w.findAll('tbody tr')[0].find('.copy-one').exists()).toBe(false)
  await last.get('.copy-one').trigger('click');await flushPromises()
  expect(writeText.mock.calls).toEqual([['demo-b'],['demo-b\ndemo-a'],['demo-a']])
  writeText.mockRejectedValueOnce(new Error('blocked'))
  await last.get('.copy-one').trigger('click');await flushPromises()
  expect(w.get('[role=alert]').text()).toMatch(/手动复制/)
  await last.get('.textbtn').trigger('click');expect(revoked).toBe(false)
  await last.get('.confirm-one').trigger('click');await flushPromises();expect(last.get('.badge').text()).toBe('已撤销')
  expect(last.find('code').exists()).toBe(false)
  expect(last.find('.copy-one').exists()).toBe(false)
  expect(create.text()).not.toContain('demo-a')
  await edit.get('input').setValue('新标题');await edit.get('textarea').setValue('新提示')
  await edit.trigger('submit');await flushPromises();expect(w.get('[role=status]').text()).toContain('已保存')
  await w.get('.hero button').trigger('click');await flushPromises()
  expect(signed).toBe(false);expect(w.find('input[type=password]').exists()).toBe(true);expect(w.text()).not.toContain('demo-a')
})

it('selects across pages, copies in list order, skips historical rows, filters and rechecks conflicts',async()=>{
  const cards=Array.from({length:21},(_,i)=>({id:'sample-'+i,code:i===1?null:'DEMO-ABCD-2345-'+String(2000+i),status:['active','unused','expired','revoked'][i]||'unused',duration_minutes:60}))
  const writeText=vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}})
  const post=vi.fn().mockResolvedValueOnce(json({},409))
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>{
    if(path.endsWith('batch-revoke'))return post(JSON.parse(String(opts.body)))
    return path.endsWith('/cards')?json({cards}):json({title:'首页',hint:'测试'})
  }))
  const w=mount(Admin);await flushPromises()
  expect(w.findAll('tbody tr')).toHaveLength(20)
  await w.get('thead input').setValue(true)
  await w.get('.next-page').trigger('click')
  await w.get('tbody input').setValue(true)
  await w.get('.bulk-copy').trigger('click');await flushPromises()
  expect(writeText.mock.calls[0][0]).toBe(cards.flatMap(c=>c.code&&!['revoked','expired'].includes(c.status)?[c.code]:[]).join('\n'))
  expect(w.text()).toContain('已复制 18 张')
  await w.get('.bulk-revoke').trigger('click')
  expect(w.get('.batch-confirm').text()).toContain('生效中 1 张')
  await w.get('.confirm-batch').trigger('click');await flushPromises()
  expect(post.mock.calls[0][0].cards).toHaveLength(19)
  expect(w.text()).toContain('重新确认')
  expect(w.find('.batch-confirm').exists()).toBe(false)
  await w.get('input[type=search]').setValue('sample-20')
  expect(w.findAll('tbody tr')).toHaveLength(1)
  expect(w.get('.bulk-copy').attributes('disabled')).toBeDefined()
  await w.get('input[type=search]').setValue('demoabcd23452000')
  expect(w.findAll('tbody tr')).toHaveLength(1)
  await w.get('input[type=search]').setValue('')
  await w.get('.status-filter').setValue('revoked')
  expect(w.findAll('tbody tr')).toHaveLength(1)
  expect(w.get('tbody .badge').text()).toBe('已撤销')
})

it('reuses the pending batch after a lost response, then suppresses a double submit',async()=>{
  sessionStorage.clear()
  const attempts:string[]=[]
  const row={id:'one',code:'demo',status:'unused'}
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>{
    if(opts.method==='POST'){
      attempts.push(JSON.parse(String(opts.body)).requestId)
      if(attempts.length===1)throw new TypeError('lost response')
      return json({issued:[row]})
    }
    return path.endsWith('/cards')?json({cards:[row]}):json({title:'标题',hint:'提示'})
  }))
  const w=mount(Admin);await flushPromises()
  for(let i=0;i<3;i++){await w.get('form').trigger('submit');await flushPromises()}
  expect(attempts).toHaveLength(2)
  expect(attempts[0]).toMatch(/^[a-f0-9-]{36}$/)
  expect(attempts[0]).toBe(attempts[1])
  expect(sessionStorage.getItem('returns:pending-issue')).toBeNull()
})

it('checks live state before copying, and refreshes status without overwriting unsaved text',async()=>{
  const writeText=vi.fn()
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}})
  let status='unused'
  vi.stubGlobal('fetch',vi.fn(async(path:string)=>path.endsWith('/cards')
    ?json({cards:[{id:'one',code:'demo',status}]}):json({title:'原始',hint:'提示'})))
  const w=mount(Admin);await flushPromises()
  const input=w.findAll('form')[1].get('input')
  await input.setValue('编辑中')
  status='active'
  document.dispatchEvent(new Event('visibilitychange'));await flushPromises()
  expect(w.get('.badge').text()).toBe('生效中')
  expect(input.element.value).toBe('编辑中')
  status='revoked'
  await w.get('tbody .copy-one').trigger('click');await flushPromises()
  expect(writeText).not.toHaveBeenCalled()
  expect(w.find('tbody .copy-one').exists()).toBe(false)
  expect(w.get('.badge').text()).toBe('已撤销')
})

it('rejects excess minutes before issuing and forgets a definite 400 rejection',async()=>{
  sessionStorage.clear()
  const post=vi.fn(()=>json({},400))
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>opts.method==='POST'
    ?post():path.endsWith('/cards')?json({cards:[]}):json({title:'测试',hint:''})))
  const w=mount(Admin);await flushPromises()
  const minutes=w.findAll('input[type=number]')[1]
  expect(minutes.attributes('max')).toBe('5256000')
  await minutes.setValue(5256001)
  await w.get('form').trigger('submit');await flushPromises()
  expect(post).not.toHaveBeenCalled()
  expect(sessionStorage.getItem('returns:pending-issue')).toBeNull()
  await minutes.setValue(5256000)
  await w.get('form').trigger('submit');await flushPromises()
  expect(post).toHaveBeenCalledOnce()
  expect(sessionStorage.getItem('returns:pending-issue')).toBeNull()
})

it('keeps a pending request after timeout and clears the receipt after a conflict',async()=>{
  sessionStorage.clear()
  const attempts:string[]=[]
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>{
    if(opts.method==='POST'){
      attempts.push(JSON.parse(String(opts.body)).requestId)
      if(attempts.length===1) throw new DOMException('deadline','TimeoutError')
      return json({},409)
    }
    return path.endsWith('/cards')?json({cards:[]}):json({title:'测试',hint:''})
  }))
  const w=mount(Admin);await flushPromises()
  await w.get('form').trigger('submit');await flushPromises()
  expect(w.get('[role=alert]').text()).toContain('超时')
  expect(sessionStorage.getItem('returns:pending-issue')).toContain(attempts[0])
  await w.get('form').trigger('submit');await flushPromises()
  expect(attempts[1]).toBe(attempts[0])
  expect(w.get('[role=alert]').text()).toContain('未重复生成')
  expect(sessionStorage.getItem('returns:pending-issue')).toBeNull()
  expect(w.find('.codebox').exists()).toBe(false)
})

it('after successful issuance a failed list refresh retries only the GET',async()=>{
  sessionStorage.clear()
  const row={id:'one',code:'demo',status:'unused'}
  let posts=0, reads=0
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>{
    if(!path.endsWith('/cards'))return json({title:'首页',hint:''})
    if(opts.method==='POST'){posts++;return json({issued:[row]})}
    if(++reads===2 || reads===3)throw new TypeError('offline')
    return json({cards:posts?[row]:[]})
  }))
  const w=mount(Admin);await flushPromises()
  const form=w.get('form')
  const submit=async()=>{await form.trigger('submit');await flushPromises()}
  await submit()
  expect(w.text()).toContain('列表刷新失败')
  expect(w.text()).not.toContain('网络连接失败，请稍后重试')
  expect(form.get('.codebox code').text()).toBe('demo')
  expect(sessionStorage.getItem('returns:pending-issue')).toBeNull()
  const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+2000)
  try {
    await submit()
    expect(form.get('button.primary').text()).toBe('刷新卡密列表')
    await submit()
    expect(posts).toBe(1)
    expect(reads).toBe(4)
    expect(form.get('button.primary').text()).toBe('生成卡密')
    expect(form.get('.codebox code').text()).toBe('demo')
  } finally {clock.mockRestore()}
})

it.each([true,false])('copy feedback stays with B when A disappears (has IDs: %s)',async hasIds=>{
  sessionStorage.clear()
  const rows=['A','B','C'].map((code,id)=>({id,code,status:'unused'}))
  const writeText=vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}})
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>{
    if(opts.method==='POST')return json(hasIds?{issued:rows}:{codes:rows.map(r=>r.code)})
    return path.endsWith('/cards')?json({cards:rows}):json({title:'首页',hint:''})
  }))
  const w=mount(Admin);await flushPromises()
  await w.get('input[type=number]').setValue(3)
  await w.get('form').trigger('submit');await flushPromises()
  rows[0].status='active'
  await w.findAll('.codebox .copy-one')[1].trigger('click');await flushPromises()
  expect(writeText).toHaveBeenCalledWith('B')
  expect(w.findAll('.code-line').map(r=>[r.get('code').text(),r.get('button').text()]))
    .toEqual([['B','已复制'],['C','复制']])
})

it.each(['double click','409 then offline','auto refresh'])('issue list recovery: %s',async scenario=>{
  sessionStorage.clear()
  const attempts:string[]=[]
  const row={id:'one',code:'demo',status:'unused'}
  const conflict=scenario==='409 then offline'
  let offline=false
  vi.stubGlobal('fetch',vi.fn(async(path:string,opts:RequestInit)=>{
    if(!path.endsWith('/cards'))return json({title:'首页',hint:''})
    if(opts.method==='POST'){
      attempts.push(JSON.parse(String(opts.body)).requestId)
      if(conflict&&attempts.length===1) throw new TypeError('lost response')
      offline=true
      return conflict?json({},409):json({issued:[row]})
    }
    if(offline) throw new TypeError('offline')
    return json({cards:attempts.length?[row]:[]})
  }))
  const w=mount(Admin);await flushPromises()
  const form=w.get('form'), button=form.get('button.primary')
  const submit=async()=>{await form.trigger('submit');await flushPromises()}
  if(conflict) await submit()
  await submit()
  if(conflict){
    expect(attempts[1]).toBe(attempts[0])
    expect(w.get('[role=alert]').text()).toContain('未重复生成')
    await submit()
    expect(attempts).toHaveLength(2)
  }
  expect(button.text()).toBe('刷新卡密列表')
  offline=false
  const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+2500)
  try {
    if(scenario==='auto refresh'){
      document.dispatchEvent(new Event('visibilitychange'));await flushPromises()
    } else await submit()
    expect(button.text()).toBe('生成卡密')
    expect(w.text()).not.toContain('列表刷新失败')
    if(conflict)expect(w.get('[role=alert]').text()).toContain('未重复生成')
    await submit()
    expect(attempts).toHaveLength(conflict?2:1)
    expect(new Set(attempts).size).toBe(1)
    expect(sessionStorage.getItem('returns:pending-issue')).toBeNull()
  } finally {clock.mockRestore()}
})

it('preserves live selections and reports the actual clipboard count after concurrent revocation',async()=>{
  let cards=['A','B','C'].map(code=>({id:code,code,status:'unused',duration_minutes:60}))
  vi.stubGlobal('fetch',vi.fn(async(path:string)=>path.endsWith('/cards')?json({cards}):json({title:'首页',hint:'测试'})))
  const writeText=vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}})
  const w=mount(Admin);await flushPromises()
  await w.get('thead input').setValue(true)
  await w.get('.bulk-revoke').trigger('click')
  cards=cards.map(c=>c.id==='C'?{...c,status:'active'}:c)
  document.dispatchEvent(new Event('visibilitychange'));await flushPromises()
  expect(w.find('.batch-confirm').exists()).toBe(false)
  expect(w.get('.clear').text()).toContain('3 张')
  cards=cards.map(c=>c.id==='B'?{...c,status:'revoked',code:''}:c)
  await w.get('.bulk-copy').trigger('click');await flushPromises()
  expect(writeText).toHaveBeenCalledWith('A\nC')
  expect(w.text()).toContain('已复制 2 张，跳过 1 张')
  expect(w.get('.clear').text()).toContain('2 张')
})
