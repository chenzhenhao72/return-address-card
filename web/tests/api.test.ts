import {afterEach,it,vi,expect} from 'vitest'
import {request} from '../src/api'
afterEach(()=>vi.unstubAllGlobals())
it.each([
  [422,{detail:'Invalid input'},/格式/],
  [422,{detail:'Invalid value for 地址'},/格式/],
  [422,{detail:[{msg:'Field required'}]},/格式/],
  [429,{error:'Too many requests'},/频繁/],
  [500,{message:'Internal server error'},/服务/],
  [503,'Bad gateway',/服务/],
  [403,{detail:'Forbidden'},/权限/],
  [422,{detail:'请补全门牌号'},/^请补全门牌号$/]
])('本地化 HTTP %s %j',async(status,body,expected)=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(typeof body==='string'?body:JSON.stringify(body),{status:status as number})))
  await expect(request('/api/render','POST',{})).rejects.toThrow(expected as RegExp)
})
