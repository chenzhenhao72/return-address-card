<script lang="ts">
export type CardStatus = 'unused'|'active'|'expired'|'revoked'
export type Card = {
  id:string|number; code:string|null; code_unavailable?:boolean; status:CardStatus
  duration_minutes:number; created_at:string; activated_at:string|null; expires_at:string|null; revoked_at:string|null
}
export type Batch = {cards:{id:Card['id'];status:CardStatus}[]} |
  {snapshot:string;unused:number[];active:number[]}
</script>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
const props=defineProps<{
  cards:Card[]; snapshot:string; busy:boolean; copied:string; copiedCount:number; skippedCount:number
  copyCodes:(value:string,key:string,total?:number)=>Promise<void>
}>()
const emit=defineEmits<{
  refresh:[]; revoke:[id:Card['id']]; batch:[body:Batch]
}>()
const labels:Record<CardStatus,string>={unused:'未使用',active:'生效中',expired:'已过期',revoked:'已撤销'}
const search=ref(''), status=ref<CardStatus|''>('')
const page=ref(1), size=ref(20), selected=ref(new Set<Card['id']>())
const confirmId=ref<Card['id']|null>(null), confirming=ref(false)
const tableBox=ref<HTMLDivElement>()
const normalized=(s:string)=>s.toLowerCase().replace(/[-\s]/g,'')
const filtered=computed(()=>{
  const q=normalized(search.value)
  return props.cards.filter(c=>(!status.value||status.value===c.status) &&
    (!q||normalized(String(c.id)).includes(q)||normalized(c.code||'').includes(q)))
})
const pages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/size.value)))
const rows=computed(()=>filtered.value.slice((page.value-1)*size.value,page.value*size.value))
const checked=computed(()=>rows.value.filter(c=>selected.value.has(c.id)).length)
const chosen=computed(()=>props.cards.filter(c=>selected.value.has(c.id)))
const codes=computed(()=>eligible.value.flatMap(c=>c.code?[c.code]:[]))
const revocable=(c:Card)=>c.status==='unused'||c.status==='active'
const eligible=computed(()=>chosen.value.filter(revocable))
const activeCount=computed(()=>eligible.value.filter(c=>c.status==='active').length)
function cancel(){confirming.value=false;confirmId.value=null}
function clear(){cancel();selected.value.clear()}
function togglePage(){
  cancel()
  const remove=checked.value===rows.value.length
  for(const c of rows.value) remove?selected.value.delete(c.id):selected.value.add(c.id)
}
watch([search,status],()=>{page.value=1;clear()})
watch(size,()=>{page.value=1;cancel()})
watch(()=>props.cards,()=>{
  cancel()
  selected.value=new Set(filtered.value.filter(c=>selected.value.has(c.id)&&revocable(c)).map(c=>c.id))
  page.value=Math.min(page.value,pages.value)
})
watch([page,search,status,size],()=>{
  cancel()
  if(tableBox.value) tableBox.value.scrollTop=0
})
function batch(){
  const list=eligible.value
  if(!confirming.value||props.busy||!list.length||list.length>1000)return
  cancel()
  // The public gateway accepts 16 KiB. Larger selections reference the full list by snapshot.
  if(list.length<=200) {
    emit('batch',{cards:list.map(({id,status})=>({id,status}))})
  } else {
    const unused:number[]=[], active:number[]=[]
    props.cards.forEach((c,i)=>{
      if(selected.value.has(c.id)&&revocable(c)) (c.status==='active'?active:unused).push(i)
    })
    emit('batch',{snapshot:props.snapshot,unused,active})
  }
}
const format=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
function date(s:string|null){return s&&Number.isFinite(Date.parse(s))?format.format(new Date(s)):'—'}
</script>
<template>
<section class="panel inventory">
  <div class="section-title">
    <span class="step">03</span><h2>卡密列表</h2><small>共 {{ cards.length }} 张</small>
    <button class="soft right" :disabled="busy" @click="emit('refresh')">刷新</button>
  </div>
  <div class="tools">
    <input type="search" v-model="search" aria-label="搜索卡密或编号" placeholder="搜索卡密或编号" autocomplete="off" :disabled="busy">
    <select class="status-filter" v-model="status" aria-label="卡密状态" :disabled="busy">
      <option value="">全部状态</option><option v-for="(text,key) in labels" :key="key" :value="key">{{ text }}</option>
    </select>
    <div class="actions">
      <button v-if="selected.size" class="clear" :disabled="busy" @click="clear">已选 {{selected.size}} 张 ×</button>
      <small v-else>已选 0 张</small>
      <button class="soft bulk-copy" :disabled="busy||!codes.length" @click="copyCodes(codes.join('\n'),'batch',selected.size)">批量复制</button>
      <button class="bulk-revoke" :disabled="busy||!eligible.length||eligible.length>1000" @click="confirmId=null;confirming=true">批量撤销</button>
    </div>
  </div>
  <p v-if="copied==='batch'" class="note" role="status">已复制 {{ copiedCount }} 张，跳过 {{ skippedCount }} 张无原文或已失效卡密。</p>
  <p v-else-if="selected.size>codes.length" class="caption">复制时将跳过 {{selected.size-codes.length}} 张无原文或已失效卡密。</p>
  <p v-if="eligible.length>1000" class="error">单次最多撤销 1000 张，请减少选择。</p>
  <div v-if="confirming" class="batch-confirm" role="alert">
    <strong>确认撤销 {{eligible.length}} 张卡密？</strong>
    <p>未使用 {{eligible.length-activeCount}} 张，生效中 {{activeCount}} 张。撤销后立即失效。另跳过 {{selected.size-eligible.length}} 张已过期或已撤销的卡密。</p>
    <div class="actions">
      <button class="soft" @click="cancel">取消</button>
      <button class="primary confirm-batch" :disabled="busy" @click="batch">确认撤销</button>
    </div>
  </div>
  <div class="table-box" ref="tableBox" tabindex="0" role="region" aria-label="卡密明细，可横向滚动">
    <table aria-label="卡密列表">
      <thead><tr>
        <th class="check"><input type="checkbox" aria-label="全选当前页" :disabled="busy||!rows.length"
          :checked="!!rows.length&&checked===rows.length" :indeterminate="checked>0&&checked<rows.length" @change="togglePage"></th>
        <th>卡密</th><th>状态</th><th>有效时长</th><th>生成时间 ↓</th><th>激活时间</th><th>到期时间</th><th>操作</th>
      </tr></thead>
      <tbody>
        <tr v-for="(card,i) in rows" :key="card.id" :data-card-id="card.id" :class="{picked:selected.has(card.id)}">
          <td class="check"><input type="checkbox" v-model="selected" :value="card.id" :disabled="busy" :aria-label="'选择第 '+(i+1)+' 行'" @change="cancel"></td>
          <td class="secret">
            <span v-if="card.status==='revoked'" class="caption">已隐藏</span>
            <code v-else-if="card.code">{{card.code}}</code>
            <span v-else class="caption">{{card.code_unavailable?'卡密读取失败，请检查加密配置':'历史卡密，未保存原文'}}</span>
            <details><summary>详情</summary>编号 {{card.id}}<div v-if="card.revoked_at">撤销时间 {{date(card.revoked_at)}}</div></details>
          </td>
          <td><span class="badge" :data-status="card.status">{{labels[card.status]}}</span></td>
          <td>{{card.duration_minutes}} 分钟</td>
          <td v-for="key in (['created_at','activated_at','expires_at'] as const)" :key="key" class="time">{{date(card[key])}}</td>
          <td>
            <div v-if="confirmId===card.id" class="row-actions">
              <button class="textbtn confirm-one" :disabled="busy" @click="emit('revoke',card.id)">确认撤销</button>
              <button class="textbtn" :disabled="busy" @click="cancel">取消</button>
            </div>
            <div v-else class="row-actions">
              <button v-if="revocable(card)&&card.code" class="copy-one" :disabled="busy" @click="copyCodes(card.code,'card:'+card.id)">{{copied==='card:'+card.id?'已复制':'复制'}}</button>
              <button v-if="revocable(card)" class="textbtn" aria-label="撤销卡密" :disabled="busy" @click="confirming=false;confirmId=card.id">撤销</button>
              <span v-if="!revocable(card)&&!card.code">—</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="!rows.length" class="empty caption">{{cards.length?'没有匹配的卡密':'暂无卡密，生成后将在这里显示。'}}</p>
  </div>
  <div class="pager">
    <small>共 {{filtered.length}} 条</small>
    <select aria-label="每页条数" v-model.number="size" :disabled="busy">
      <option v-for="n in [20,50,100]" :value="n" :key="n">{{n}} 条/页</option>
    </select>
    <button class="soft" :disabled="busy||page<=1" @click="page--">上一页</button>
    <span>{{page}} / {{pages}}</span>
    <button class="soft next-page" :disabled="busy||page>=pages" @click="page++">下一页</button>
  </div>
</section>
</template>
<style scoped>
.inventory {min-width:0}
.tools,.pager,.row-actions {display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.tools {margin-bottom:14px}
.tools input {width:min(300px,100%);font-size:14px;height:42px}
.tools .actions {margin-left:auto}
select,.bulk-revoke {background:var(--paper);border:1px solid var(--line);color:inherit;border-radius:8px;font:inherit;font-size:14px;min-height:42px;padding:8px 11px}
.bulk-revoke,.clear {color:var(--red);font-weight:600}
.clear {background:none;padding:4px;font-size:13px}
.bulk-revoke:not(:disabled):hover {background:#fcf0ea}
.batch-confirm {background:#fdf2e8;padding:16px;border-radius:10px;color:#7b3928;font-size:14px}
.batch-confirm p {margin:6px 0 12px;line-height:1.6}
.table-box {overflow:auto;max-height:70vh;margin-top:12px;border:1px solid var(--line);border-radius:10px}
table {width:100%;min-width:885px;border-spacing:0;text-align:left;font-size:13px;font-variant-numeric:tabular-nums}
th {position:sticky;top:0;background:#f5f2eb;color:#645f55;white-space:nowrap;z-index:1}
td,th {padding:11px 9px;border-bottom:1px solid #ebe6dc}
tr:last-child td {border:0}
tbody tr:hover {background:#fbf8f0}
tr.picked {background:#fcf2ea}
.check {width:38px;text-align:center}
.check input {width:17px;height:17px;accent-color:var(--red);cursor:pointer;vertical-align:middle;margin:0}
.secret {width:238px;max-width:245px;overflow-wrap:anywhere}
code {font:600 14px/1.5 ui-monospace,monospace;user-select:all;-webkit-user-select:all}
details {color:var(--muted);font-size:12px;line-height:1.55}
summary {cursor:pointer;width:max-content}
.badge {white-space:nowrap}
.time {width:116px;line-height:1.6;color:#57534c}
.row-actions {flex-wrap:nowrap;gap:8px;white-space:nowrap;min-width:88px}
.row-actions button {background:none;font-size:13px;font-weight:600;padding:4px;min-height:34px}
.copy-one {color:#2c6662}
.empty {padding:30px;text-align:center}
.pager {justify-content:flex-end;font-size:13px;margin-top:16px}
.pager small {margin-right:auto}
.pager button,.pager select {font-size:13px;min-height:36px;padding:6px 10px}
@media(max-width:750px){
  .tools input {flex:1;width:0;font-size:16px}
  .tools .actions {width:100%;justify-content:space-between;gap:4px}
  .tools button {padding-inline:8px}
  .pager {gap:6px;justify-content:space-between}
  .pager small {width:100%}
  .pager select,.pager button {padding-inline:5px}
  .row-actions button {min-height:44px}
}
</style>
