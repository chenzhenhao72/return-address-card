import {describe,expect,it} from 'vitest'
import {parseContactReview,parseContacts} from '../src/parser'
import {filename} from '../src/api'
const row={name:'测试甲',phone:'13800000001',address:'示例市样本路1号'}
describe('粘贴解析',()=>{
  it.each([
    '测试甲，13800000001，示例市样本路1号',
    '示例市样本路1号 测试甲 +86 138-0000-0001',
    '测试甲13800000001示例市样本路1号',
    '收货人：测试甲\n手机号码：１３８０００００００１\n详细地址：示例市样本路1号',
    '收件人：测试甲 13800000001 示例市样本路1号'
  ])('extracts contact: %s',s=>expect(parseContacts(s)).toEqual([row]))
  it('merges region and street',()=>expect(parseContacts('【姓名】测试甲【电话】13800000001【所在地区】示例市【详细地址】样本路1号')[0].address).toBe('示例市 样本路1号'))
  it('keeps two recipients independent',()=>expect(parseContacts('测试甲 13800000001 示例市样本路1号\n测试乙 13900000002 示例市样本路2号')).toEqual([row,{name:'测试乙',phone:'13900000002',address:'示例市样本路2号'}]))
  it('offers alternatives rather than picking a second phone',()=>expect(parseContacts('测试甲 13800000001 13900000002 示例市样本路1号').map(x=>x.phone)).toEqual(['13800000001','13900000002']))
  it('returns missing fields instead of inventing data',()=>{expect(parseContacts('示例市样本路')).toEqual([{name:'',phone:'',address:'示例市样本路'}]);expect(parseContacts('  ')).toEqual([])})
})
describe('download names',()=>{
  it('prefers filename* and strips directory components',()=>expect(filename("attachment; filename=test.png; filename*=UTF-8''%2Ftmp%2F%E9%80%80.png")).toBe('退.png'))
  it('falls back if the encoded name is broken',()=>expect(filename('attachment; filename="card.png"; filename*=UTF-8\'\'%XX')).toBe('card.png'))
  it('names missing header',()=>expect(filename(null)).toMatch(/\.png$/))
})

import {MAX_PARSE_LENGTH, MAX_CANDIDATES} from '../src/parser'
describe('座机、原文与解析边界',()=>{
  const addr='示例市８８号，Ａ座  ２楼（仓库：０１２３，入库单 13800000009）'
  it.each([
    ['010-87654321','010-87654321'],
    ['057188812345','0571-88812345'],
    ['（０２１）６５４３２１０１ 转 ０１２','021-65432101-012'],
    ['0755-87654321-003','0755-87654321-003'],
    ['(0311) 7654321 ext. 1234','0311-7654321-1234'],
    ['020 87654321#02','020-87654321-02']
  ])('只规范化电话 %s', (source,phone)=>{
    expect(parseContacts('测试甲，'+source+'，'+addr)).toEqual([{name:'测试甲',phone,address:addr}])
  })
  it.each(['手机：１３８０００００００１ / 座机：0571-88812345 分机：006','联系电话：13800000001 或 0571-88812345 转006','13800000001／0571-88812345#006'])('同段候选 %s', source=>{
    expect(parseContacts('测试甲，'+source+'，'+addr)).toEqual(['13800000001','0571-88812345-006'].map(phone=>({name:'测试甲',phone,address:addr})))
  })
  it('地址标签之后的数字和备注逐字保留',()=>{
    const address=addr+' 编号：01087654321 邮编 ３１００００'
    expect(parseContacts('姓名：测试甲 电话：01087654321 地址：'+address)).toEqual([{name:'测试甲',phone:'010-87654321',address}])
  })
  it('不从更长的数字串里抽电话号码',()=>{
    expect(parseContacts('测试甲，010-87654321，示例市１号 901088812345678')[0].address).toBe('示例市１号 901088812345678')
  })
  it('拒绝超长原文，边界处正常识别',()=>{
    expect(parseContacts('路'.repeat(MAX_PARSE_LENGTH))).toHaveLength(1)
    expect(()=>parseContacts('路'.repeat(MAX_PARSE_LENGTH+1))).toThrow(/过长/)
  })
  it('在展开同段组合前检查上限，也限制跨行总数',()=>{
    const numbers=Array.from({length:MAX_CANDIDATES},(_,i)=>String(13800000000+i))
    expect(parseContacts('测试甲 '+numbers.join(' ')+' 示例市')).toHaveLength(MAX_CANDIDATES)
    expect(()=>parseContacts('测试甲 测试乙 '+numbers.join(' '))).toThrow(/候选/)
    expect(()=>parseContacts([...numbers,'13900000001'].map(p=>'测试甲 '+p+' 示例市').join('\n'))).toThrow(/候选/)
  })
})

it('保留嵌套仓库备注、备注内的标签及未加括号的仓号',()=>{
  const address='示例市８８号（东仓（夜班） 电话：13800000009） 仓号：057188812345'
  expect(parseContacts('测试甲，010-87654321，'+address)).toEqual([{name:'测试甲',phone:'010-87654321',address}])
})
it('识别分组座机并保留地址中的分组数字',()=>{
  expect(parseContacts('测试甲 ０１０－８７６５ ４３２１（分机：０１） 示例市 １２３４  ５６７８号')).toEqual([{name:'测试甲',phone:'010-87654321-01',address:'示例市 １２３４  ５６７８号'}])
})

describe('isolated surname review',()=>{
  const name='林测试', phone='13800000001', address='示例市样本路30号五楼'
  const header=`${name} ${phone} 林 ${phone}`
  const raw=header+'\n'+address
  const contact={name,phone,address}
  it('removes only the surname between the repeated phone spans',()=>{
    expect(parseContacts(raw)).toEqual([contact])
    expect(parseContactReview(raw,{...contact})).toEqual({uncertainSurname:'林'})
  })
  it('uses normalized phone hits but preserves the address verbatim',()=>{
    const addr='林 林场路30号  林 五楼（仓号：13800000001）'
    const input=`${name} １３８０００００００１ 林 +86 138-0000-0001\r\n${addr}`
    expect(parseContacts(input)).toEqual([{...contact,address:addr}])
    expect(parseContactReview(input,{...contact,address:addr})).toEqual({uncertainSurname:'林'})
  })
  it.each([
    [`${name} ${phone} ${phone}\n林 ${address}`,'林 '+address],
    [`${name} ${phone} ${address} 林 ${phone}`,address+' 林'],
    [`${name} ${phone} 陈 ${phone}\n${address}`,'陈 '+address],
    [`${header}\n详细地址：林 ${address}`,'林 '+address],
    [`${name} ${phone} 林 仓号：${phone}\n${address}`,'林 仓号：'+phone+'\n'+address],
  ])('leaves unrelated text alone: %s',(input,addr)=>{
    const expected={...contact,address:addr}
    expect(parseContacts(input)).toEqual([expected])
    expect(parseContactReview(input,expected)).toBeNull()
  })
  it('keeps different phone choices without treating them as duplicates',()=>{
    const input=`${name} ${phone} 林 13900000002\n${address}`
    const expected=[phone,'13900000002'].map(p=>({...contact,phone:p,address:'林 '+address}))
    expect(parseContacts(input)).toEqual(expected)
    for(const choice of expected) expect(parseContactReview(input,choice)).toBeNull()
  })
  it('ties review to the exact candidate, not another block or edited fields',()=>{
    const other={...contact,address:'示例市样本路31号'}
    const input=raw+'\n\n'+[other.name,other.phone,other.address].join(' ')
    expect(parseContacts(input)).toEqual([contact,other])
    expect(parseContactReview(input,contact)).toEqual({uncertainSurname:'林'})
    for(const choice of [other,{...contact,name:'林甲'},{...contact,phone:'13900000002'}])
      expect(parseContactReview(input,choice)).toBeNull()
  })
  it('withholds restoration if deduplication merges conflicting evidence',()=>{
    const input=raw+'\n\n'+[name,phone,address].join(' ')
    expect(parseContacts(input)).toEqual([contact])
    expect(parseContactReview(input,contact)).toBeNull()
  })
})

it('保留多行地址、房号及含前导零的仓号',()=>{
  const address='示例市样本路1号\n三栋508室\n仓号：００７'
  expect(parseContacts('测试甲 13800000001\n'+address)).toEqual([{...row,address}])
})

describe('单字收件人首行',()=>{
  const phone='13800000001', address='陈家村样本路30号\nＡ栋  509房（仓号：００７）'
  it.each(['陈 13800000001\n','陈　１３８０００００００１\r\n'])('仅取姓名和电话，逐字保留地址',header=>{
    const raw=header+address
    const contact={name:'陈',phone,address}
    expect(parseContacts(raw)).toEqual([contact])
    expect(parseContactReview(raw,contact)).toBeNull()
  })
  it.each(['陈13800000001\n','13800000001\n'])('不从地址猜单字姓名',header=>{
    expect(parseContacts(header+address)[0].name).toBe('')
  })
  it('多个号码仍返回候选',()=>{
    expect(parseContacts('陈 13800000001 13900000002\n'+address).map(x=>x.phone)).toEqual([phone,'13900000002'])
  })
})

describe('退件标签与复制格式',()=>{
  it.each(['陈，13800000001，示例市样本路1号','陈, 13800000001, 示例市样本路1号'])('单字收件人带分隔符 %s',raw=>{
    expect(parseContacts(raw)).toEqual([{...row,name:'陈'}])
  })
  it('收件人电话与收件人地址不混入姓名',()=>{
    expect(parseContacts('收件人姓名：测试甲，收件人电话：13800000001，收件人地址：示例市样本路1号')).toEqual([row])
  })
  it('完整地区已出现在详细地址时不再重复拼接',()=>{
    expect(parseContacts('收件人：测试甲 手机：13800000001 所在地区：示例省 示例市 详细地址：示例省示例市样本路1号'))
      .toEqual([{...row,address:'示例省示例市样本路1号'}])
  })
  it('处理电话中的不换行空格但不重排地址',()=>{
    const address='示例市　样本路  1号'
    expect(parseContacts('收件人:测试甲 手机：138\u00a00000\u202f0001 地址:'+address)).toEqual([{...row,address}])
  })
})
it('keeps each two-line contact intact',()=>{
  expect(parseContacts('张三 13800000001\n浙江省杭州市西湖区文一路12号\n李四 13900000002\n北京市海淀区学院路3号')).toEqual([
    {name:'张三',phone:'13800000001',address:'浙江省杭州市西湖区文一路12号'},
    {name:'李四',phone:'13900000002',address:'北京市海淀区学院路3号'}])
})
it('retains door number before region label',()=>{
  expect(parseContacts('收件人：张三 13800000001 文一路12号\n所在地区：浙江省 杭州市 西湖区')[0].address.replace(/\s/g,'')).toBe('浙江省杭州市西湖区文一路12号')
})
it('overlapping city and district',()=>{
  expect(parseContacts('收件人：张三，联系电话：13800000001，所在地区：浙江省 杭州市 西湖区，详细地址：杭州市西湖区文一路12号')[0].address).toBe('浙江省杭州市西湖区文一路12号')
})
