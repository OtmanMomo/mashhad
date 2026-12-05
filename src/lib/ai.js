// Free, no-key replacements for the old Whacka AI endpoint.
//  - image generation: Pollinations anonymous tier (about 1 image / 45 s per IP; model "sana")
//  - reading text from images: Tesseract.js OCR running in the browser (Arabic + English)
import { storage } from './storage'

const SIZES = {
  '1:1': [768, 768],
  '16:9': [1024, 576],
  '9:16': [576, 1024],
  '4:3': [896, 672],
  '3:4': [672, 896],
  '3:2': [960, 640],
  '2:3': [640, 960],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function say(msg, code) {
  const e = new Error(msg)
  e.say = msg
  e.code = code
  return e
}

async function pollinations(prompt, ratio, onStatus) {
  const [w, h] = SIZES[ratio] || SIZES['1:1']
  const seed = Math.floor(Math.random() * 1e9)
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?model=sana&width=${w}&height=${h}&nologo=true&seed=${seed}`
  for (let attempt = 0; attempt < 4; attempt++) {
    let res
    try {
      res = await fetch(url)
    } catch {
      throw say('تعذر الوصول إلى خدمة الصور — تحقق من الاتصال', 'NETWORK')
    }
    if (res.ok) return res.blob()
    let wait = 0
    try {
      const j = await res.json()
      const m = String(j?.error?.message || '').match(/after (\d+)s/i)
      wait = m ? Number(m[1]) : 0
    } catch { /* not json */ }
    if ((res.status === 402 || res.status === 429 || res.status === 503) && attempt < 3) {
      const secs = Math.min(60, Math.max(wait, 8)) + 1
      if (onStatus) onStatus(`الخدمة المجانية تسمح بصورة كل ٤٥ ثانية تقريباً — انتظار ${secs} ث…`)
      await sleep(secs * 1000)
      continue
    }
    throw say('خدمة الصور المجانية مشغولة الآن — حاول بعد دقيقة', 'BUSY')
  }
  throw say('خدمة الصور المجانية مشغولة الآن — حاول بعد دقيقة', 'BUSY')
}

export const ai = {
  // ai.run(prompt, { image: true, aspectRatio }) -> { images: [url] }
  async run(prompt, opts = {}) {
    if (opts.image) {
      const blob = await pollinations(prompt, opts.aspectRatio, opts.onStatus)
      const { url } = await storage.upload(blob, 'gen.jpg')
      return { text: '', images: [url] }
    }
    if (opts.images && opts.images.length) {
      if (opts.mode === 'ocr') return { text: await ocr(opts.images[0]) }
      throw say('وصف الصور بالذكاء الاصطناعي غير متاح مجاناً بعد إغلاق Whacka. استخدم «استخراج النص».', 'UNSUPPORTED')
    }
    throw say('هذه الميزة غير متاحة', 'UNSUPPORTED')
  },
}

async function ocr(url) {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['ara', 'eng'])
  try {
    const { data } = await worker.recognize(url)
    return (data.text || '').trim() || 'لم يُعثر على نص في الصورة.'
  } finally {
    await worker.terminate()
  }
}
