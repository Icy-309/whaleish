let backoffUntil = 0
let lastCall = 0
const GAP_MS = 400

function sleep(ms: number, signal?: AbortSignal) {
 return new Promise<void>((resolve, reject) => {
  if (signal?.aborted) {
   reject(new DOMException('Aborted', 'AbortError'))
   return
  }
  const timer = window.setTimeout(resolve, ms)
  signal?.addEventListener(
   'abort',
   () => {
    window.clearTimeout(timer)
    reject(new DOMException('Aborted', 'AbortError'))
   },
   { once: true }
  )
 })
}

export function geckoInBackoff() {
 return Date.now() < backoffUntil
}

export async function geckoFetch(url: string, init?: RequestInit) {
 const signal = init?.signal ?? undefined

 while (Date.now() < backoffUntil) {
  await sleep(Math.min(2500, backoffUntil - Date.now()), signal)
 }

 const wait = GAP_MS - (Date.now() - lastCall)
 if (wait > 0) await sleep(wait, signal)

 lastCall = Date.now()

 const res = await fetch(url, {
  ...init,
  headers: {
   Accept: 'application/json',
   ...init?.headers
  }
 })

 if (res.status === 429) {
  backoffUntil = Date.now() + 45_000
 }

 return res
}