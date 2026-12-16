export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
const statusMessages: Record<number,string> = {
  400:'请求内容有误，请检查填写的信息。', 401:'请先验证身份。', 403:'没有执行此操作的权限。',
  404:'未找到请求的内容，请刷新后重试。', 409:'数据状态已变化，请刷新后重试。',
  413:'提交的内容过长，请缩短后重试。', 422:'信息格式有误，请检查后重试。',
  429:'请求过于频繁，请稍后再试。'
}
export async function request(path: string, method = 'GET', data?: unknown, signal?: AbortSignal) {
  // Leave the deadline active while the caller reads the JSON or PNG body.
  if (!signal) {
    if (typeof AbortSignal.timeout === 'function') signal=AbortSignal.timeout(30_000)
    else {
      const controller=new AbortController()
      setTimeout(()=>controller.abort(),30_000)
      signal=controller.signal
    }
  }
  const response = await fetch(path, {
    method, signal, credentials: 'same-origin', cache: 'no-store',
    ...(data !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    const msg = [payload?.message, payload?.detail, payload?.error].find(x => typeof x === 'string' && /\p{Script=Han}/u.test(x) && !/[a-z]{4,}/i.test(x))
    throw new ApiError(response.status, msg || statusMessages[response.status] || (response.status>=500 ? '服务暂时不可用，请稍后重试。' : '请求失败，请稍后重试。'))
  }
  return response
}
export const message = (err: unknown) =>
  typeof err==='object' && err!==null && 'name' in err && (err.name==='TimeoutError' || err.name==='AbortError') ? '请求超时，请稍后重试。' :
  err instanceof TypeError ? '网络连接失败，请稍后重试。' : err instanceof Error ? err.message : '操作失败，请重试。'
export function filename(header: string | null) {
  const fallback = '退货地址卡.png'
  const utf = header?.match(/filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i)?.[1]
  let name = header?.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i)?.slice(1).find(Boolean)?.trim() || fallback
  try { if (utf) name = decodeURIComponent(utf.trim()) } catch { /* fall back to plain filename */ }
  return name.split(/[\\/]/).pop()?.replace(/[\x00-\x1f\x7f]/g, '').trim() || fallback
}
export function saveImage(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url; a.download = name; document.body.append(a)
  try { a.click() } finally { a.remove() }
}
