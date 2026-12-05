// Small built-in generators (no network, no key): simple music beds and sound effects,
// rendered offline with the Web Audio API and returned as WAV blobs.
import { encodeWav } from '../hooks/audioEngine'

const RATE = 44100
const mk = (sec) => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.ceil(sec * RATE), RATE)
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)

function noiseBuffer(ctx, sec) {
  const b = ctx.createBuffer(1, Math.ceil(sec * ctx.sampleRate), ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
}

// ---------- music ----------
const MOODS = {
  calm: { bpm: 70, root: 57, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], arp: true, wave: 'sine' },
  sad: { bpm: 62, root: 57, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], arp: true, wave: 'triangle' },
  dramatic: { bpm: 88, root: 50, prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -2, 2]], arp: false, wave: 'sawtooth', pulse: true },
  happy: { bpm: 108, root: 60, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], arp: true, wave: 'triangle' },
}

function pickMood(prompt) {
  const p = (prompt || '').toLowerCase()
  if (/(حزين|حزن|sad|melanchol|شجن)/.test(p)) return 'sad'
  if (/(درام|ملحم|توتر|dramatic|epic|tense|cinematic|سينمائ)/.test(p)) return 'dramatic'
  if (/(سعيد|مرح|فرح|happy|upbeat|fun|حماس)/.test(p)) return 'happy'
  return 'calm'
}

export async function makeMusic(prompt, seconds = 20) {
  const mood = MOODS[pickMood(prompt)]
  const ctx = mk(seconds)
  const beat = 60 / mood.bpm
  const bar = beat * 4
  const master = ctx.createGain()
  master.gain.value = 0.55
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = mood.wave === 'sawtooth' ? 1400 : 3200
  master.connect(lp)
  lp.connect(ctx.destination)
  const bars = Math.ceil(seconds / bar)
  for (let i = 0; i < bars; i++) {
    const t0 = i * bar
    const chord = mood.prog[i % mood.prog.length]
    chord.forEach((semi, k) => {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator()
        o.type = mood.wave
        o.frequency.value = mtof(mood.root + semi + (k === 0 ? -12 : 0))
        o.detune.value = det
        const g = ctx.createGain()
        env(g, t0, bar * 0.35, 0.09, bar * 0.65)
        o.connect(g); g.connect(master)
        o.start(t0); o.stop(t0 + bar + 0.1)
      }
    })
    if (mood.arp) {
      for (let s = 0; s < 8; s++) {
        const t = t0 + s * (beat / 2)
        const o = ctx.createOscillator()
        o.type = 'sine'
        o.frequency.value = mtof(mood.root + 12 + chord[s % chord.length])
        const g = ctx.createGain()
        env(g, t, 0.01, 0.12, beat * 0.9)
        o.connect(g); g.connect(master)
        o.start(t); o.stop(t + beat)
      }
    }
    if (mood.pulse) {
      for (let s = 0; s < 4; s++) {
        const t = t0 + s * beat
        const o = ctx.createOscillator()
        o.type = 'sine'
        o.frequency.setValueAtTime(110, t)
        o.frequency.exponentialRampToValueAtTime(45, t + 0.18)
        const g = ctx.createGain()
        env(g, t, 0.005, 0.5, 0.25)
        o.connect(g); g.connect(master)
        o.start(t); o.stop(t + 0.35)
      }
    }
  }
  // fade out
  master.gain.setValueAtTime(0.55, Math.max(0, seconds - 1.5))
  master.gain.linearRampToValueAtTime(0.0001, seconds)
  return encodeWav(await ctx.startRendering())
}

// ---------- sound effects ----------
function burst(ctx, { t = 0, dur = 0.3, type = 'lowpass', freq = 800, q = 1, peak = 0.8, sweepTo, attack = 0.005 }) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx, dur + 0.1)
  const f = ctx.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(freq, t)
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur)
  const g = ctx.createGain()
  env(g, t, attack, peak, dur)
  src.connect(f); f.connect(g); g.connect(ctx.destination)
  src.start(t)
}

function tone(ctx, { t = 0, f0, f1, dur = 0.4, peak = 0.6, type = 'sine' }) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = ctx.createGain()
  env(g, t, 0.004, peak, dur)
  o.connect(g); g.connect(ctx.destination)
  o.start(t); o.stop(t + dur + 0.05)
}

const FX = [
  [/(باب|door|slam|يغلق)/i, (c, s) => { tone(c, { f0: 140, f1: 45, dur: 0.35, peak: 0.9 }); burst(c, { dur: 0.25, freq: 600, peak: 0.6 }) }],
  [/(طرق|knock|نقر على)/i, (c) => { [0, 0.22, 0.44].forEach((t) => { tone(c, { t, f0: 190, f1: 80, dur: 0.12, peak: 0.9 }); burst(c, { t, dur: 0.08, freq: 900, peak: 0.4 }) }) }],
  [/(مطر|rain)/i, (c, s) => burst(c, { dur: s, type: 'highpass', freq: 3000, peak: 0.25, attack: 0.5 })],
  [/(رياح|ريح|wind|هواء)/i, (c, s) => burst(c, { dur: s, type: 'bandpass', freq: 350, sweepTo: 900, q: 2, peak: 0.6, attack: s * 0.4 })],
  [/(بحر|موج|wave|ocean|sea)/i, (c, s) => burst(c, { dur: s, type: 'lowpass', freq: 300, sweepTo: 1400, peak: 0.7, attack: s * 0.5 })],
  [/(رعد|thunder)/i, (c, s) => { burst(c, { dur: Math.max(2, s), freq: 220, sweepTo: 60, peak: 1, attack: 0.05 }) }],
  [/(انفجار|boom|explos)/i, (c) => { tone(c, { f0: 120, f1: 30, dur: 1.2, peak: 1 }); burst(c, { dur: 1.2, freq: 1200, sweepTo: 80, peak: 0.9 }) }],
  [/(جرس|رنين|bell|ding|ping|تنبيه)/i, (c) => { [1, 2.4, 3.7].forEach((m, i) => tone(c, { f0: 660 * m, dur: 1.8 / (i + 1), peak: 0.4 / (i + 1) })) }],
  [/(نقرة|click|زر)/i, (c) => { burst(c, { dur: 0.03, type: 'highpass', freq: 2500, peak: 0.8 }) }],
  [/(خطوات|steps|footstep|مشي)/i, (c) => { [0, 0.45, 0.9, 1.35].forEach((t) => burst(c, { t, dur: 0.12, freq: 500, peak: 0.7 })) }],
  [/(صفير|whistle)/i, (c) => tone(c, { f0: 1800, f1: 2400, dur: 0.8, peak: 0.4 })],
]

export async function makeSfx(prompt, seconds = 4) {
  const hit = FX.find(([re]) => re.test(prompt || ''))
  const dur = Math.max(1, Math.min(30, seconds))
  const ctx = mk(dur + 0.2)
  if (hit) hit[1](ctx, dur)
  else burst(ctx, { dur: Math.min(dur, 1.4), type: 'bandpass', freq: 300, sweepTo: 4000, q: 1.5, peak: 0.8, attack: 0.5 }) // whoosh
  return encodeWav(await ctx.startRendering())
}
