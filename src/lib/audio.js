import { storage } from './storage'
import { encodeWav } from '../hooks/audioEngine'
import { makeMusic, makeSfx } from './synth'

// Text-to-speech runs fully in the browser with Piper voices (downloaded once from Hugging Face,
// then cached by the browser). Arabic has one free Piper voice (Kareem, male).
export const VOICE_MAP = {
  kareem: 'ar_JO-kareem-medium',
  amy: 'en_US-amy-medium',
  kristin: 'en_US-kristin-medium',
  ryan: 'en_US-ryan-medium',
  joe: 'en_US-joe-medium',
  alan: 'en_GB-alan-medium',
  jenny: 'en_GB-jenny_dioco-medium',
}

function say(msg, code) {
  const e = new Error(msg)
  e.say = msg
  e.code = code
  return e
}

function splitText(text, max = 280) {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?؟۔\n]+[.!?؟۔]*/g) || [text]
  const out = []
  let cur = ''
  for (const p of parts) {
    if ((cur + p).length > max && cur) { out.push(cur.trim()); cur = '' }
    cur += p + ' '
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

async function concatWavs(blobs) {
  if (blobs.length === 1) return blobs[0]
  const ctx = new (window.AudioContext || window.webkitAudioContext)()
  const bufs = []
  for (const b of blobs) bufs.push(await ctx.decodeAudioData(await b.arrayBuffer()))
  const gap = Math.round(bufs[0].sampleRate * 0.25)
  const total = bufs.reduce((n, b) => n + b.length + gap, 0)
  const out = ctx.createBuffer(1, total, bufs[0].sampleRate)
  const ch = out.getChannelData(0)
  let off = 0
  for (const b of bufs) { ch.set(b.getChannelData(0), off); off += b.length + gap }
  ctx.close()
  return encodeWav(out)
}

let onProgress = null

export const audio = {
  isSupported: typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof MediaRecorder !== 'undefined',
  onTtsProgress(fn) { onProgress = fn },

  async speak(text, { voice = 'kareem' } = {}) {
    const voiceId = VOICE_MAP[voice] || VOICE_MAP.kareem
    let tts
    try {
      tts = await import('@diffusionstudio/vits-web')
    } catch {
      throw say('تعذر تحميل محرك النطق', 'LOAD')
    }
    const chunks = splitText(text)
    const wavs = []
    try {
      for (let i = 0; i < chunks.length; i++) {
        if (onProgress) onProgress({ part: i + 1, parts: chunks.length })
        wavs.push(await Promise.race([new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 120000)), tts.predict({ text: chunks[i], voiceId }, (p) => {
          if (onProgress && p && p.total) onProgress({ part: i + 1, parts: chunks.length, model: Math.round((p.loaded / p.total) * 100) })
        })]))
      }
    } catch (e) {
      console.error(e)
      throw say('تعذر توليد الصوت — أول استخدام يحمّل نموذج الصوت (نحو ٦٠ ميجابايت)، تأكد من الاتصال وحاول مجدداً', 'TTS')
    }
    const blob = await concatWavs(wavs)
    return storage.upload(blob, 'speech.wav')
  },

  async music(prompt, { duration = 20000 } = {}) {
    const blob = await makeMusic(prompt, Math.max(5, Math.min(60, duration / 1000)))
    return storage.upload(blob, 'music.wav')
  },

  async soundEffect(prompt, { duration = 4 } = {}) {
    const blob = await makeSfx(prompt, duration)
    return storage.upload(blob, 'sfx.wav')
  },

  async record() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const rec = new MediaRecorder(stream)
    const parts = []
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    rec.start()
    const stop = () => new Promise((r) => { rec.onstop = r; rec.stop(); stream.getTracks().forEach((t) => t.stop()) })
    return {
      cancel() { stop() },
      async save() {
        await stop()
        const type = rec.mimeType || 'audio/webm'
        return storage.upload(new Blob(parts, { type }), `rec.${type.includes('mp4') ? 'm4a' : 'webm'}`)
      },
    }
  },
}
