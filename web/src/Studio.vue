<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { blank, normalizePhone, ParseLimitError, parseContactReview, parseContacts, type Contact } from './parser'
import FullImageViewer from './FullImageViewer.vue'
import { ApiError, filename, message, request, saveImage } from './api'
const copy = reactive({title:'',hint:''})
const fallbackCopy = {title:'退货地址',hint:'请输入收件信息'}
const raw = ref(''), candidates = ref<Contact[]>([]), note = ref(''), warning = ref('')
const parseError = ref('')
const fields = reactive(blank()), picked = ref(-1)
const dialog = ref<HTMLDialogElement>(), generateButton = ref<HTMLButtonElement>(), authMessage = ref('')
const code = ref(''), codeInput = ref<HTMLInputElement>(), busy = ref(false)
const result = shallowRef<{url:string;name:string;blob:Blob} | null>(null)
const preview = ref<HTMLElement>(), ready = computed(() => Object.values(fields).every(v => v.trim()))
const review = ref<ReturnType<typeof parseContactReview>>(null), confirmed = ref(false), restored = ref(false)
const phone = computed(()=>normalizePhone(fields.phone))
const allowed = computed(() => ready.value && !!phone.value && (!review.value || confirmed.value) && (candidates.value.length <= 1 || picked.value >= 0))
const viewer = ref<InstanceType<typeof FullImageViewer>>()
const imageUrl = computed(() => result.value?.url || '')
const imageLabel = '已生成的地址卡'
let revision = 0, alive = true
function invalidate() {
  revision++
  discardImage()
  warning.value = ''
}
function clearReview() {
  review.value = null; restored.value = false; confirmed.value = false
}
function restoreSurname() {
  if (!review.value || restored.value) return
  fields.address = [review.value.uncertainSurname,fields.address].filter(Boolean).join(' ')
  restored.value = true
}
onMounted(async () => {
  try {
    const data = await (await request('/api/copy')).json()
    copy.title = typeof data.title === 'string' && data.title.trim() ? data.title : fallbackCopy.title
    if (typeof data.hint === 'string') copy.hint = data.hint
  } catch { Object.assign(copy, fallbackCopy) }
})
function discardImage() {
  if (result.value) URL.revokeObjectURL(result.value.url)
  result.value = null
}
watch(fields, () => {
  invalidate()
  confirmed.value = false
}, {flush:'sync'})
watch(confirmed, invalidate, {flush:'sync'})
watch(raw, () => {
  invalidate(); clearReview(); Object.assign(fields, blank()); picked.value = -1
  code.value = ''; warning.value = ''; note.value = ''
  parse()
}, {flush:'sync'})
function paste(event:ClipboardEvent) {
  if (!event.clipboardData) return // native input event still triggers the watcher
  const input = event.currentTarget as HTMLTextAreaElement
  event.preventDefault()
  input.setRangeText(event.clipboardData.getData('text/plain'),input.selectionStart,input.selectionEnd,'end')
  if (raw.value !== input.value) raw.value = input.value
  else parse()
}
onBeforeUnmount(() => { alive = false; discardImage() })
function select(row:Contact,i:number) {
  invalidate(); clearReview(); review.value = parseContactReview(raw.value,row)
  Object.assign(fields,row); picked.value = i
  note.value = Object.values(row).every(Boolean) ? '已填入，请核对下方信息。' : '已填入识别到的信息，请补全空白项。'
}
function parse() {
  parseError.value = ''
  try { candidates.value = parseContacts(raw.value) }
  catch (err) {
    if (!(err instanceof ParseLimitError)) throw err
    candidates.value = []; picked.value = -1; note.value = ''; parseError.value = err.message
    return
  }
  if (candidates.value.length === 1) select(candidates.value[0],0)
  else if (candidates.value.length > 1) {
    invalidate(); clearReview(); Object.assign(fields,blank())
    picked.value = -1; note.value = '识别到多种结果，请选择要使用的一项。'
  }
  else note.value = ''
}
function reset() {
  invalidate(); clearReview(); raw.value = ''; Object.assign(fields,blank()); code.value = ''; authMessage.value = ''
  candidates.value = []; picked.value = -1; note.value = ''; warning.value = ''; discardImage()
}
function closeDialog() {
  dialog.value?.close()
  code.value = ''; authMessage.value = ''
}
async function render(withCode = false) {
  if (busy.value || !allowed.value) return
  const submitted = revision
  const current = () => alive && revision === submitted && allowed.value
  busy.value = true; warning.value = ''
  try {
    const res = await request('/api/render','POST',{
      name:fields.name.trim(),phone:phone.value,address:fields.address.trim(),
      ...(withCode ? {code:code.value.trim()} : {}),
    })
    const blob = await res.blob()
    if (blob.type.split(';')[0] !== 'image/png' || !blob.size) throw new Error('未收到 PNG 图片，请重新生成。')
    if (!current()) return
    discardImage()
    result.value = {url:URL.createObjectURL(blob),name:filename(res.headers.get('Content-Disposition')),blob}
    if (dialog.value?.open) closeDialog()
    try { download() } catch { warning.value = '自动下载未启动，请使用下方保存按钮。' }
    await nextTick(); preview.value?.focus()
  } catch (err) {
    if (!current()) return
    if (err instanceof ApiError && err.status === 401) {
      discardImage()
      authMessage.value = withCode ? '卡密未通过，请检查后重试。' : ''
      busy.value = false
      if (!dialog.value?.open) dialog.value?.showModal()
      await nextTick(); codeInput.value?.focus(); codeInput.value?.select()
    } else {
      if (dialog.value?.open) closeDialog()
      warning.value = message(err)
    }
  } finally { busy.value = false }
}
function download() { if (result.value) saveImage(result.value.url,result.value.name) }
async function share() {
  const r = result.value
  if (!r) return
  try {
    const files = [new File([r.blob],r.name,{type:'image/png'})]
    if (!navigator.canShare?.({files})) {warning.value = '此浏览器未支持图片分享，请先保存原图再发送。';return}
    await navigator.share({files})
  } catch (e) { if (result.value === r && !(e instanceof Error && e.name === 'AbortError')) warning.value = '分享未完成，请先保存原图。' }
}
</script>
<template>
<section class="hero">
  <div><p class="eyebrow"><i/> 退件工具箱 <b>/</b> 01</p><h1>{{ copy.title }}</h1><p class="lead">{{ copy.hint }}</p></div>
  <div class="stamp" aria-hidden="true"><span>寄</span><small>退 件 专 用</small></div>
</section>
<button type="button" class="soft viewer-link" v-if="imageUrl" aria-haspopup="dialog" @click="viewer?.open($event)">查看整图</button>
<p class="caption privacy-before-edit">粘贴和核对在本机完成。点击生成后才会发送收件信息，不保存这些字段。</p>
<div class="layout">
<div class="stack">
<section class="panel"><div class="section-title"><span class="step">01</span><h2>粘贴退货信息</h2><span class="tag">通用模板</span></div>
<label class="sr" for="paste">卖家发来的退货信息</label>
<textarea id="paste" :aria-invalid="!!parseError" :aria-describedby="parseError ? 'parse-error' : undefined" v-model="raw" @paste="paste" rows="4" :disabled="busy" placeholder="在这里粘贴收件人、联系电话和详细地址…" autocomplete="off" spellcheck="false"/>
<div class="actions spread"><small>粘贴后自动识别，也可手动填写</small><button class="soft" type="button" :disabled="busy || !raw.trim()" @click="parse">重新识别 ↓</button></div>
<p v-if="parseError" id="parse-error" role="alert" class="error">{{ parseError }}</p>
<p v-if="note" role="status" class="note">{{ note }}</p>
<div v-if="candidates.length>1" class="choices" aria-label="识别候选"><button v-for="(row,i) in candidates" :key="i" :disabled="busy" :aria-pressed="picked===i" @click="select(row,i)"><b>{{ row.name || '待补姓名' }} · {{ row.phone || '待补电话' }}</b><span>{{ row.address || '待补地址' }}</span></button></div>
</section>
<form class="panel" autocomplete="off" @submit.prevent="render(false)"><div class="section-title"><span class="step">02</span><h2>核对收件信息</h2></div>
<fieldset :disabled="busy"><div class="pair"><label>收件人<input v-model="fields.name" required placeholder="收件人姓名"></label><label>联系电话<input v-model="fields.phone" type="tel" required placeholder="收件人电话"></label></div>
<small v-if="fields.phone.trim() && !phone" class="error" role="alert">请输入完整手机号或带区号的座机号码，可含分机。</small>
<label>详细地址<textarea v-model="fields.address" required rows="2" placeholder="省、市、区、街道及门牌号"/></label>
<div v-if="review" class="review">
  <p>原文两次相同电话之间的单字「{{ review.uncertainSurname }}」可能是姓氏，识别时已从地址移除。请对照原文核对。</p>
  <button type="button" class="textbtn restore" :disabled="restored" @click="restoreSurname">{{ restored ? '已恢复到地址开头' : '恢复「'+review.uncertainSurname+'」到地址开头' }}</button>
  <label><input type="checkbox" v-model="confirmed">我已核对并确认当前地址</label>
</div>
</fieldset>
<div v-if="warning" class="error" role="alert">{{ warning }}</div>
<button ref="generateButton" class="primary full" :disabled="busy || !allowed">{{ busy ? '正在生成…' : '生成并保存' }} <span aria-hidden="true">→</span></button>
<button type="button" class="textbtn reset" :disabled="busy" @click="reset">清空本次信息</button>
</form></div>
<section ref="preview" class="panel proof" tabindex="-1" aria-label="图片预览"><div class="section-title"><span class="dot" :class="{done:result}"/><h2>图片预览</h2><span class="format">{{ result ? 'PNG' : '待生成' }}</span></div>
<button v-if="imageUrl" type="button" class="image-trigger" :aria-label="'放大'+imageLabel+'整图'" aria-haspopup="dialog" @click="viewer?.open($event)">
  <img class="actual" :src="imageUrl" :alt="imageLabel + '整图'">
</button>
<p v-if="imageUrl" class="image-caption">{{ imageLabel }}</p>
<template v-if="result"><p class="note">地址卡已生成。若未自动下载，请点保存原图，或长按上方图片保存。</p><div class="actions"><button class="primary" @click="download">保存原图</button><button class="soft share-image" @click="share">分享图片</button></div></template>
<p v-else class="caption" role="status">验证卡密后显示整图。</p>
<button v-if="imageUrl" class="textbtn proof-viewer" type="button" aria-haspopup="dialog" @click="viewer?.open($event)">打开大图预览</button>
<div class="privacy"><span aria-hidden="true">◇</span> 预览、下载和分享使用同一份 PNG</div>
</section></div>
<dialog ref="dialog" class="auth-dialog" aria-labelledby="auth-title" aria-describedby="auth-help" @cancel="busy && $event.preventDefault()" @close="code=''; authMessage=''; !result && generateButton?.focus()">
<form autocomplete="off" @submit.prevent="render(true)">
<p class="eyebrow"><i/> 制作台验证</p><h2 id="auth-title">输入卡密</h2>
<p id="auth-help" class="caption">生成这张地址卡需要卡密。取消后，已填写的信息仍会保留。</p>
<label>访问卡密<input ref="codeInput" v-model="code" type="password" autofocus required :disabled="busy" :aria-invalid="Boolean(authMessage)" placeholder="请输入卡密"></label>
<p v-if="authMessage" role="alert" class="error">{{ authMessage }}</p>
<div class="actions"><button class="primary" :disabled="busy || !code.trim()">{{busy?'验证中…':'验证并生成'}}</button><button type="button" class="soft" :disabled="busy" @click="closeDialog">取消</button></div>
</form></dialog>
<FullImageViewer v-if="imageUrl" ref="viewer" :src="imageUrl" :label="imageLabel" :final-image="!!result"  />
</template>

<style scoped>
.hero h1 { min-height: 1.16em; }
.hero .lead { min-height: 1.7em; }
</style>
