<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import { ApiError, message, request } from './api'
import CardTable, {type Card,type Batch} from './CardTable.vue'
const snapshot=ref('')
const signed = ref(false), busy = ref(false), username = ref(''), password = ref(''), error = ref(''), info = ref('')
const cards = ref<Card[]>([]), issued = ref<{code:string;id:Card['id']|null}[]>([]), count = ref(1), minutes = ref(60)
const issuedText = computed(()=>issued.value.map(row=>row.code).join('\n'))
const issuedKey=(row:{id:Card['id']|null;code:string})=>'issued:'+(row.id ?? 'code:'+row.code)
const retryIssueList=ref<'issued'|'conflict'|null>(null)
const conflictMessage='原发卡批次状态已变化，未重复生成。请核对列表。'
const pendingKey='returns:pending-issue'
let issueBlockedUntil=0
const copied = ref(''), copiedCount=ref(0), skippedCount=ref(0)
let feedbackTimer: ReturnType<typeof setTimeout> | undefined
function resetFeedback() { clearTimeout(feedbackTimer); copied.value='' }
onBeforeUnmount(resetFeedback)
const copy = reactive({title:'',hint:''}), readyCopy = ref(false)
const clear = () => { resetFeedback(); retryIssueList.value=null; signed.value = false; cards.value=[]; issued.value=[]; password.value=''; snapshot.value=''; readyCopy.value=false; Object.assign(copy,{title:'',hint:''}) }
let revision=0, polling=false
let pollTimer:ReturnType<typeof setInterval>
const syncWarning=ref('')
async function loadCards(quiet=false) {
  const ticket=++revision
  const data=await (await request('/api/admin/cards')).json()
  if(ticket!==revision)return
  const list:Card[]=data.cards
  const valid=new Set(list.filter(c=>c.status==='unused').map(c=>c.code))
  issued.value=issued.value.filter(r=>valid.has(r.code))
  if(!quiet || JSON.stringify(list)!==JSON.stringify(cards.value)) {
    snapshot.value=data.snapshot||''
    cards.value=list
    resetFeedback()
  }
  signed.value=true
  syncWarning.value=''
  // Only a current, successful list read can end recovery (including background polling).
  if(retryIssueList.value) {
    if(retryIssueList.value==='conflict') {
      sessionStorage.removeItem(pendingKey)
      error.value=conflictMessage
    } else info.value='列表已刷新，未重复发卡。'
    retryIssueList.value=null
    issueBlockedUntil=Date.now()+1500
  }
}
async function poll() {
  if(!signed.value||busy.value||polling||document.visibilityState==='hidden')return
  polling=true
  const ticket=revision+1
  try {await loadCards(true)}
  catch(e) {
    if(ticket!==revision)return
    if(e instanceof ApiError && e.status===401)clear()
    else syncWarning.value='自动刷新失败，当前状态可能已过时。'
  } finally {polling=false}
}
onMounted(()=>{
  pollTimer=setInterval(poll,15000)
  document.addEventListener('visibilitychange',poll)
})
onBeforeUnmount(()=>{
  ++revision
  clearInterval(pollTimer)
  document.removeEventListener('visibilitychange',poll)
})
async function loadCopy() {
  const data = await (await request('/api/copy')).json()
  Object.assign(copy,{title:data.title,hint:data.hint}); readyCopy.value = true
}
async function run(fn:()=>Promise<void>, quiet401=false) {
  if (busy.value) return
  ++revision; busy.value=true; error.value=''; info.value=''
  try { await fn() }
  catch(e) {
    if (e instanceof ApiError && e.status===401) { clear(); if(!quiet401) error.value='验证未通过，请重新登录。' }
    else error.value=message(e)
  } finally {busy.value=false}
}
const refresh = async () => {await loadCards(); await loadCopy()}
onMounted(() => run(refresh,true))
function login() {return run(async () => {
  await request('/api/admin/login','POST',{username:username.value,password:password.value}); password.value=''; await refresh()
})}
function logout() {return run(async()=>{await request('/api/admin/logout','POST');clear();info.value='已退出管理台。'})}
const maxMinutes=5256000
async function refreshIssuedList() {
  try { await loadCards() }
  catch(e) {
    if(e instanceof ApiError && e.status===401) throw e
    if(!retryIssueList.value) retryIssueList.value='issued'
    info.value=''
  }
  // A second click on the same button must not become a fresh issuance.
  issueBlockedUntil=Date.now()+1500
}
function generate() {
  if(!retryIssueList.value && Date.now()<issueBlockedUntil) return
  return run(submitIssue)
}
async function submitIssue() {
  if(retryIssueList.value) return refreshIssuedList()
  if (![count.value,minutes.value].every(n=>Number.isSafeInteger(n)&&n>0)) throw new Error('数量和时长须为正整数。')
  if(count.value>1000 || minutes.value>maxMinutes) throw new Error('单次最多生成 1000 张，有效时长最多 5256000 分钟。')
  const params={count:count.value,minutes:minutes.value}
  // Persist only the pending intent, never its returned codes. A timeout may follow a committed POST.
  const pending=sessionStorage.getItem(pendingKey)
  const prior=pending ? JSON.parse(pending) : null
  const same=prior?.count===params.count && prior?.minutes===params.minutes
  if(prior&&!same&&!window.confirm('上次发卡结果尚未确认。更改数量或时长将创建新批次，是否继续？')) return
  const intent=same ? prior : {...params,requestId:crypto.randomUUID()}
  issued.value=[]
  sessionStorage.setItem(pendingKey,JSON.stringify(intent))
  let data
  try { data=await (await request('/api/admin/cards','POST',intent)).json() }
  catch(e) {
    if(e instanceof ApiError && e.status===400) sessionStorage.removeItem(pendingKey)
    if(e instanceof ApiError && e.status===409){
      retryIssueList.value='conflict'
      return refreshIssuedList()
    }
    throw e
  }
  resetFeedback()
  // Only trust explicit server pairs. Older servers return codes but no identifiers.
  if (Array.isArray(data.issued) && data.issued.length && data.issued.every((r:{id?:unknown;code?:unknown}|null)=>
    r && (typeof r.id==='string' || typeof r.id==='number') && typeof r.code==='string')) {
    issued.value=data.issued
    info.value='卡密已生成，可直接复制发送。'
  } else if (Array.isArray(data.codes) && data.codes.length && data.codes.every((c:unknown)=>typeof c==='string')) {
    issued.value=data.codes.map((code:string)=>({code,id:null}))
    info.value='卡密已生成，可直接复制发送。'
  } else {
    issued.value=[]
    throw new Error('服务未返回有效的发卡结果。请先刷新卡密列表，避免重复生成。')
  }
  sessionStorage.removeItem(pendingKey)
  if(same) info.value='已取回上次请求的卡密，请先核对是否已发送。'
  await refreshIssuedList()
}
function revoke(id:Card['id']) {return run(async()=>{
  await request('/api/admin/cards/'+encodeURIComponent(String(id))+'/revoke','POST')
  issued.value=issued.value.filter(r=>r.id!==id)
  cards.value=cards.value.map(c=>c.id===id?{...c,status:'revoked',code:null}:c)
  info.value='卡密已撤销。';await loadCards()
})}
function saveCopy() {return run(async()=>{await request('/api/admin/copy','PUT',{title:copy.title,hint:copy.hint}); info.value='首页文案已保存。'})}
async function copyCodes(value:string,key:string,total=1) {
  let written=0
  await run(async()=>{
    // The list may be stale if another administrator revoked a card moments ago.
    const fresh=async()=>{
      await loadCards(true)
      const fromIssue=key==='all'||key.startsWith('issued:')
      const valid=new Set(cards.value.filter(c=>c.status==='unused'||(!fromIssue&&c.status==='active')).map(c=>c.code))
      const codes=value.split('\n').filter(c=>valid.has(c))
      written=codes.length
      if(!codes.length)throw new Error('卡密已失效，未复制。')
      return codes.join('\n')
    }
    try {
      // Safari needs the write gesture before awaiting the network.
      if(typeof ClipboardItem!=='undefined' && navigator.clipboard?.write) {
        const blob=fresh().then(text=>new Blob([text],{type:'text/plain'}))
        const write=navigator.clipboard.write([new ClipboardItem({'text/plain':blob})])
        await Promise.all([blob,write])
      } else {
        const text=await fresh()
        await navigator.clipboard.writeText(text)
      }
    } catch(e) {
      if(e instanceof ApiError)throw e
      if(e instanceof Error && e.message.includes('卡密已失效'))throw e
      throw new Error('复制失败，请刷新列表后手动复制有效卡密。')
    }
    copiedCount.value=written
    skippedCount.value=total-written
    copied.value=key
    feedbackTimer=setTimeout(resetFeedback,1800)
  })
}
function batchRevoke(payload:Batch) {return run(async()=>{
  try {
    const result=await (await request('/api/admin/cards/batch-revoke','POST',payload)).json()
    const selected='cards' in payload ? new Set(payload.cards.map(c=>c.id))
      : new Set([...payload.unused,...payload.active].map(i=>cards.value[i].id))
    issued.value=issued.value.filter(r=>r.id!==null && !selected.has(r.id))
    cards.value=cards.value.map(c=>selected.has(c.id)?{...c,status:'revoked',code:null}:c)
    info.value='已撤销 '+result.revoked+' 张卡密。'
  } catch(e) {
    if(!(e instanceof ApiError && e.status===409)) throw e
    await loadCards()
    error.value='卡密状态已变化，本次未撤销。列表已刷新，请重新确认。'
    return
  }
  await loadCards()
})}
</script>
<template>
<section class="hero"><div><p class="eyebrow"><i/> 退件工具箱 <b>/</b> 管理</p><h1>管理工作台</h1><p class="lead">管理访问卡密与地址制作台的首页文案。</p></div><button v-if="signed" class="soft" :disabled="busy" @click="logout">退出登录</button></section>
<p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="info" role="status" class="note">{{ info }}</p>
<form v-if="!signed" class="panel login" autocomplete="off" @submit.prevent="login"><div class="section-title"><span class="step">管</span><h2>管理员登录</h2></div><label>管理员账号<input v-model="username" autocomplete="username" required placeholder="输入管理员账号"></label><label>管理密码<input autocomplete="current-password" v-model="password" required type="password" placeholder="输入管理密码"></label><button class="primary full" :disabled="busy || !username || !password">{{busy?'正在验证…':'登录管理台'}}</button></form>
<div v-else class="stack">
<p v-if="!busy && retryIssueList==='conflict'" class="error" role="alert">{{conflictMessage}}列表刷新失败，请刷新卡密列表。</p>
<p v-else-if="!busy && retryIssueList==='issued'" class="note" role="status">卡密已生成，列表刷新失败。请刷新卡密列表，无需重新生成。</p>
<p v-else-if="syncWarning" class="error">{{syncWarning}}</p>
<div class="admin-grid"><form class="panel" @submit.prevent="generate"><div class="section-title"><span class="step">01</span><h2>生成卡密</h2></div><div class="pair"><label>数量（张）<input v-model.number="count" required type="number" min="1" max="1000" step="1"></label><label>有效时长（分钟）<input v-model.number="minutes" required type="number" min="1" :max="maxMinutes" step="1"></label></div><button class="primary full" :disabled="busy">{{retryIssueList?'刷新卡密列表':'生成卡密'}}</button>
<div v-if="issued.length" class="codebox">
  <strong>本次生成（{{ issued.length }} 张）</strong>
  <div class="issued-list">
    <div v-for="row in issued" :key="issuedKey(row)" class="code-line">
      <code>{{ row.code }}</code>
      <button type="button" class="soft copy-one" :disabled="busy" @click="copyCodes(row.code,issuedKey(row))">{{ copied===issuedKey(row) ? '已复制' : '复制' }}</button>
    </div>
  </div>
  <button v-if="issued.length>1" type="button" class="soft copy-all" :disabled="busy" @click="copyCodes(issuedText,'all')">{{ copied==='all' ? '已复制全部' : '复制全部卡密' }}</button>
</div></form>
<form class="panel" @submit.prevent="saveCopy"><div class="section-title"><span class="step">02</span><h2>首页文案</h2></div><label>标题<input v-model="copy.title" required :disabled="!readyCopy"></label><label>提示语<textarea v-model="copy.hint" rows="2" :disabled="!readyCopy"/></label><button v-if="readyCopy" class="soft" :disabled="busy">保存文案</button><button v-else type="button" class="soft" :disabled="busy" @click="run(loadCopy)">重新加载文案</button></form></div>
<CardTable :cards="cards" :snapshot="snapshot" :busy="busy" :copied="copied" :copied-count="copiedCount" :skipped-count="skippedCount" :copy-codes="copyCodes"
  @refresh="run(retryIssueList ? refreshIssuedList : loadCards)" @revoke="revoke" @batch="batchRevoke"/>
</div>
</template>

<style scoped>
.codebox { grid-template-columns:minmax(0,1fr);gap:10px;font-size:14px }
.issued-list { max-height:320px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:10px;background:#fbfaf6 }
.code-line { display:flex;align-items:center;gap:12px;min-width:0 }
.issued-list .code-line { padding:10px 12px }
.issued-list .code-line + .code-line { border-top:1px solid var(--line) }
.code-line code { min-width:0;overflow-wrap:anywhere;white-space:pre-wrap;user-select:all;-webkit-user-select:all;font:600 15px/1.6 ui-monospace,monospace }
.copy-one { flex:none;padding-inline:13px;min-width:72px }
.issued-list .copy-one {margin-left:auto}
@media(max-width:550px){.code-line code {font-size:14px}}
</style>
