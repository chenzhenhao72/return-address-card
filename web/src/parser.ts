export type Contact = { name: string; phone: string; address: string }
export const blank = (): Contact => ({ name: '', phone: '', address: '' })
export const MAX_PARSE_LENGTH = 4096
export const MAX_CANDIDATES = 24
export class ParseLimitError extends Error {}
type Span = { start: number; end: number }
type Hit = Span & { value: string }

// Search a length-preserving shadow; all offsets still refer to the original UTF-16 text.
const foldPhone = (s: string) => s.replace(/[\u00a0\u202f\u3000]/g,' ').replace(/[０-９（）＋＃：－．]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[–—]/g,'-')
const area = '0(?:10|2[0-9]|[3-9][0-9]{2})'
const ext = '(?:转(?:接|分机)?|分机|ext\\.?|[#-])[ \\t]*:?[ \\t]*(\\d{1,6})'
const phonePattern = new RegExp(
  '(?<![a-z0-9])(?:\\+?86[ \\t-]*)?(?:(1[3-9]\\d[ \\t-]?\\d{4}[ \\t-]?\\d{4})|'+
  '(?:\\(('+area+')\\)|('+area+'))[ \\t-]*(\\d{3,4}[ \\t-]?\\d{4})(?:[ \\t]*\\('+ext+'\\)|[ \\t]*'+ext+')?)(?![0-9a-z])','gi')
function hideNotes(s:string, allowTelParts=false) {
  // Warehouse notes can contain nested parentheses, contact labels and number-like IDs.
  // Keep only standalone telephone area/extension syntax visible to the phone scanner.
  const chunks:string[]=[]
  let depth=0, start=0, last=0
  for(let i=0;i<s.length;i++){
    if(s[i]==='（' || s[i]==='(') { if(depth++===0) start=i }
    else if((s[i]==='）'||s[i]===')') && depth>0 && --depth===0) {
      const part=s.slice(start,i+1)
      const tel=allowTelParts && /^\((?:0\d{2,3}|(?:转(?:接|分机)?|分机|ext\.?|#)\s*:?\s*\d{1,6})\)$/i.test(part)
      chunks.push(s.slice(last,start),tel?part:'_'.repeat(part.length));last=i+1
    }
  }
  return chunks.join('')+s.slice(last)
}
function phones(s:string):Hit[] {
  const view=hideNotes(foldPhone(s),true)
  const found:Hit[]=[]
  for (const m of view.matchAll(phonePattern)) {
    const start=m.index!, end=start+m[0].length
    // Explicit identifiers and building/room numbers belong to the address.
    if (/(?:编号|单号|订单号|邮编|货号|编码|库号|仓号|单据号)[ \t:：#-]*$/.test(view.slice(0,start)) || /^[栋室层楼]/.test(view.slice(end))) continue
    const extension=m[5] || m[6]
    found.push({start,end,value:m[1] ? m[1].replace(/[ \t-]/g,'') : [m[2]||m[3],m[4].replace(/[ \t-]/g,''),extension].filter(Boolean).join('-')})
  }
  return found
}

// Manual entry must match a whole number, not just contain one.
export function normalizePhone(input:string):string {
  const text=input.trim()
  if(!text || text.length>128)return ''
  const hit=phones(text)[0]
  return hit?.start===0 && hit.end===text.length ? hit.value : ''
}

const labels = /(?:【\s*)?(收货人姓名|收件人姓名|收件人电话|收货人电话|收件人手机|收货人手机|收件人地址|收货人地址|收件人|收货人|联系人|姓名|手机号码|手机号|手机|座机号码|座机|固定电话|电话号码|联系电话|联系方式|电话|所在地区|收货地址|退货地址|详细地址|收件地址|地址)(?:\s*】\s*[:：]?|\s*[:：])\s*/g
const clean = (s:string)=>s.replace(/^[\s，,;；|、/／]+|[\s，,;；|、/／]+$/g,'')
const possibleName = (s:string)=>/^[\p{L}·•*]{2,8}$/u.test(s) && !/[省市县区镇乡村街道路栋楼室号园仓库座层]/.test(s)
function remaining(text:string, cuts:Span[]) {
  let pos=0
  const parts:string[]=[]
  for (const cut of [...cuts,{start:text.length,end:text.length}].sort((a,b)=>a.start-b.start)) {
    const part=clean(text.slice(pos,cut.start))
    if (part && !/^(?:或|或者|及)$/.test(part)) parts.push(part)
    pos=cut.end
  }
  return parts.join(' ')
}
type Review = { uncertainSurname:string }
type Candidate = { contact:Contact; review:Review|null }

// Only consider an unlabelled header of the form "name phone surname phone"
// followed by an address line. Never search or strip the resulting address.
function headerSurname(text:string, name:Hit, hits:Hit[]):Hit|null {
  if(hits.length!==2) return null
  const [first,second]=hits
  if(first.value!==second.value || text.slice(0,name.start).trim() ||
     name.end>=first.start || !/^[ \t]+$/.test(text.slice(name.end,first.start)) ||
     !/^[ \t]*\r?\n\s*\S/.test(text.slice(second.end))) return null
  const gap=text.slice(first.end,second.start)
  const match=/^[ \t]+(\p{Script=Han})[ \t]+$/u.exec(gap)
  return match && name.value.startsWith(match[1])
    ? {start:first.end,end:second.start,value:match[1]} : null
}

function joinRegion(region:string,detail:string) {
  const prefix=region.replace(/\s/g,'')
  const full=detail.replace(/\s/g,'')
  if(full.startsWith(prefix))return detail
  // Match a complete city/district suffix, without rewriting the street.
  for(let i=1;i<prefix.length-1;i++) {
    if(/[省市区县州盟]/.test(prefix[i-1])&&full.startsWith(prefix.slice(i)))
      return prefix.slice(0,i)+detail
  }
  return clean(region+' '+detail)
}

function parseBlock(line:string, budget:number):Candidate[] {
  const matches=Array.from(hideNotes(line).matchAll(labels))
  const base=blank()
  let rest=line.slice(0,matches[0]?.index ?? line.length)
  let regionOnly=false
  for (const [i,m] of matches.entries()) {
    const value=clean(line.slice(m.index!+m[0].length,matches[i+1]?.index ?? line.length))
    if (/地址|地区/.test(m[1])) {
      base.address=regionOnly ? joinRegion(base.address,value) : clean([base.address,value].join(' '))
      regionOnly=m[1]==='所在地区'
    } else if (/(?:人|姓名)$/.test(m[1])) {
      const first=phones(value)[0]
      base.name=first ? clean(value.slice(0,first.start)) : value
      if(first) rest+=' '+value.slice(first.start)
    } else if (phones(value).length) rest+=' '+value
    else base.phone=value
  }
  const hits=phones(rest)
  // A single Han character is a name only in an unambiguous contact header.
  // Slice the address from the original text, even when it contains the same character.
  if(!matches.length && hits.length===1) {
    const [hit]=hits
    const delimited=/^(\p{Script=Han})\s*[,，、;；]\s*$/u.exec(rest.slice(0,hit.start))
    const addressAfter=clean(rest.slice(hit.end))
    if(delimited && addressAfter) {
      base.name=delimited[1]
      base.address=addressAfter
    }
    const name=/^(\p{Script=Han})[ \t\u3000]+$/u.exec(rest.slice(0,hit.start))
    const tail=rest.slice(hit.end)
    const separator=/^[ \t\u3000]*\r?\n/.exec(tail)
    if(name && separator) {
      const address=tail.slice(separator[0].length)
      if(address.trim()) { base.name=name[1]; base.address=address }
    }
  }
  const numbers=hits.length ? [...new Set(hits.map(h=>h.value))] : [base.phone]
  // Mask recognised phone spans in place; never reassemble addresses from word tokens.
  const chars=hideNotes(rest).split('')
  for(const {start,end} of hits) chars.fill(' ',start,end)
  const names:Hit[]=[]
  if(!base.name) for (const m of chars.join('').matchAll(/[^\s，,;；|、/／]+/g)) {
    if(possibleName(m[0]) && !['或者','备用'].includes(m[0])) names.push({start:m.index!,end:m.index!+m[0].length,value:m[0]})
  }
  if(numbers.length*Math.max(1,names.length)>budget) throw new ParseLimitError('候选组合过多（上限 '+MAX_CANDIDATES+' 项）。请只保留一位收件人的信息，或手动填写。')
  return (names.length?names:[null]).flatMap(name=>{
    const surname=name && !matches.length ? headerSurname(rest,name,hits) : null
    const cuts=name ? [...hits,name] : hits
    if(surname) cuts.push(surname)
    const tail=remaining(rest,cuts)
    const address=regionOnly && tail ? joinRegion(base.address,tail) : base.address || tail
    return numbers.map(phone=>({
      contact:{name:name?.value || base.name,phone,address},
      review:surname ? {uncertainSurname:surname.value} : null
    }))
  })
}
function extractCandidates(raw:string):Candidate[] {
  if(raw.length>MAX_PARSE_LENGTH) throw new ParseLimitError('粘贴内容过长（上限 '+MAX_PARSE_LENGTH+'）。请缩短原文后再识别，或手动填写。')
  const text=raw.trim()
  if(!text)return []
  const blocks=text.split(/\n\s*\n|(?=(?:收件人|收货人|联系人|姓名)\s*[:：])/).map(clean).filter(Boolean)
  const groups=blocks.length>1 && blocks.every(b=>phones(b).length) ? blocks : [text]
  const rows:Candidate[]=[]
  for(const group of groups){
    const lines=group.split(/\n|[；;]/).map(clean).filter(Boolean)
    const headers=lines.flatMap((l,i)=>{
      const first=phones(l)[0]
      return first && possibleName(clean(l.slice(0,first.start)))?[i]:[]
    })
    const records=lines.length>1 && lines.every(l=>phones(l).length) ? lines :
      headers.length>1 && headers[0]===0 ? headers.map((start,i)=>lines.slice(start,headers[i+1]).join('\n')) : [group]
    for(const line of records) rows.push(...parseBlock(line,MAX_CANDIDATES-rows.length))
  }
  const unique=new Map<string,Candidate>()
  for(const row of rows){
    const key=JSON.stringify(row.contact)
    const prior=unique.get(key)
    if(!prior) unique.set(key,row)
    else if(prior.review?.uncertainSurname!==row.review?.uncertainSurname) prior.review=null
  }
  return [...unique.values()]
}
export function parseContacts(raw:string):Contact[] {
  return extractCandidates(raw).map(row=>row.contact)
}
export function parseContactReview(raw:string, parsedContact:Contact):Review|null {
  return extractCandidates(raw).find(({contact})=>
    contact.name===parsedContact.name && contact.phone===parsedContact.phone &&
    contact.address===parsedContact.address)?.review ?? null
}
