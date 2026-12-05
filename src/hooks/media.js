// small shared media helpers
const durCache = new Map()

export function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

export function fmtClockMs(sec) {
  const v = Math.max(0, sec || 0)
  const m = Math.floor(v / 60)
  const s = Math.floor(v % 60)
  const t = Math.floor((v % 1) * 10)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`
}

export function getDuration(url) {
  if (!url) return Promise.resolve(null)
  if (durCache.has(url)) return Promise.resolve(durCache.get(url))
  return new Promise((resolve) => {
    const el = document.createElement('audio')
    let done = false
    const finish = (v) => {
      if (done) return
      done = true
      el.onloadedmetadata = null
      el.onerror = null
      try { el.src = '' } catch (e) { /* ignore */ }
      if (v) durCache.set(url, v)
      resolve(v)
    }
    el.preload = 'metadata'
    el.onloadedmetadata = () => finish(isFinite(el.duration) && el.duration > 0 ? el.duration : null)
    el.onerror = () => finish(null)
    el.src = url
    setTimeout(() => finish(null), 9000)
  })
}

export function youtubeId(url = '') {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/)
  return m ? m[1] : null
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

export function uid() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function shortTitle(text, n = 42) {
  const t = (text || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t || 'بدون عنوان'
}
