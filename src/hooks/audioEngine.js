// Web Audio based playback + offline mixdown for the timeline editor
import { storage } from '../lib/storage'

let ctx = null

export function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

const bufferCache = new Map()

async function decodeIn(url) {
  const res = await fetch(url, { mode: 'cors' })
  if (!res.ok) throw new Error(`fetch ${res.status}`)
  const arr = await res.arrayBuffer()
  const c = getCtx()
  return await new Promise((ok, bad) => {
    const p = c.decodeAudioData(arr, ok, bad)
    if (p && p.then) p.then(ok, bad)
  })
}

// Loads a decodable AudioBuffer for a clip URL. If the original host refuses a
// cross-origin read, the file is copied into project storage once and retried.
export function loadBuffer(url) {
  if (!url) return Promise.resolve(null)
  if (bufferCache.has(url)) return bufferCache.get(url)
  const job = (async () => {
    try {
      return await decodeIn(url)
    } catch (e) {
      try {
        const { url: local } = await storage.fromUrl(url)
        return await decodeIn(local)
      } catch (e2) {
        return null
      }
    }
  })()
  bufferCache.set(url, job)
  job.then((b) => { if (!b) bufferCache.delete(url) })
  return job
}

export function encodeWav(buffer) {
  const numCh = buffer.numberOfChannels
  const len = buffer.length
  const sampleRate = buffer.sampleRate
  const bytes = 44 + len * numCh * 2
  const ab = new ArrayBuffer(bytes)
  const view = new DataView(ab)
  const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)) }
  writeStr(0, 'RIFF')
  view.setUint32(4, bytes - 8, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numCh, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * numCh * 2, true)
  view.setUint16(32, numCh * 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, len * numCh * 2, true)

  const channels = []
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c))

  let offset = 44
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = Math.max(-1, Math.min(1, channels[c][i]))
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      offset += 2
    }
  }
  return new Blob([ab], { type: 'audio/wav' })
}

// Renders every clip into one stereo WAV at its timeline position.
// Returns { blob, mixed, skipped } — skipped counts clips whose audio could not be read.
export async function renderMix(clips, totalSec) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
  const rate = 44100
  const length = Math.max(1, Math.ceil(Math.max(0.5, totalSec) * rate))
  const off = new Offline(2, length, rate)
  let mixed = 0
  let skipped = 0

  for (const clip of clips) {
    const buf = await loadBuffer(clip.url)
    if (!buf) { skipped++; continue }
    const gainVal = typeof clip.gain === 'number' ? clip.gain : 1
    if (gainVal <= 0) { skipped++; continue }
    const trim = clip.trim || 0
    const dur = Math.min(clip.dur || buf.duration, Math.max(0, buf.duration - trim))
    if (dur <= 0.02) { skipped++; continue }
    const src = off.createBufferSource()
    src.buffer = buf
    const g = off.createGain()
    g.gain.value = gainVal
    src.connect(g)
    g.connect(off.destination)
    src.start(Math.max(0, clip.start), trim, dur)
    mixed++
  }

  if (!mixed) return { blob: null, mixed, skipped }
  const rendered = await off.startRendering()
  return { blob: encodeWav(rendered), mixed, skipped }
}

export function resetAudioEngine() {
  bufferCache.clear()
}
