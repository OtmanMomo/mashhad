import { useEffect, useRef, useState } from 'react'
import {
  Play,
  Pause,
  Square,
  Plus,
  ZoomIn,
  ZoomOut,
  Trash2,
  Copy,
  Download,
  Loader2,
  SlidersHorizontal,
  Music2,
  VolumeX,
  Scissors,
} from 'lucide-react'
import { db } from '../lib/db'
import { storage } from '../lib/storage'
import { download } from '../lib/download'
import { loadProject, saveProject, projectEnd } from '../hooks/project'
import { getCtx, loadBuffer, renderMix } from '../hooks/audioEngine'
import { fmtClock, fmtClockMs, getDuration, uid, clamp } from '../hooks/media'
import { Btn, Modal, EmptyState, Spinner, inputCls, useFlash, Confirm } from '../components/ui'

const TRACK_STYLE = [
  { bar: 'bg-primary/80 border-primary', text: 'text-black' },
  { bar: 'bg-secondary/80 border-secondary', text: 'text-black' },
  { bar: 'bg-[#a78bfa]/80 border-[#a78bfa]', text: 'text-black' },
  { bar: 'bg-[#fb7185]/80 border-[#fb7185]', text: 'text-black' },
]

export default function Studio() {
  const { flash, node } = useFlash()
  const [project, setProject] = useState(null)
  const [zoom, setZoom] = useState(44)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [selId, setSelId] = useState(null)
  const [busy, setBusy] = useState('')
  const [mixUrl, setMixUrl] = useState('')
  const [picker, setPicker] = useState(false)
  const [assets, setAssets] = useState([])
  const [pickerTrack, setPickerTrack] = useState(0)
  const [confirmClip, setConfirmClip] = useState(null)
  const [failedUrls, setFailedUrls] = useState({})

  const projectRef = useRef(null)
  const saveTimer = useRef(null)
  const buffersRef = useRef(new Map())
  const playbackRef = useRef(null)
  const playheadRef = useRef(null)
  const timeLabelRef = useRef(null)
  const rulerRef = useRef(null)
  const zoomRef = useRef(zoom)

  zoomRef.current = zoom

  useEffect(() => {
    let alive = true
    loadProject().then((p) => {
      if (!alive) return
      projectRef.current = p
      setProject(p)
    })
    return () => {
      alive = false
      stopPlayback(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const total = project ? Math.max(projectEnd(project), 0) : 0
  const span = Math.max(total + 12, 30)
  const urlKey = project ? [...new Set(project.clips.map((c) => c.url))].join('|') : ''

  useEffect(() => {
    if (!urlKey) return
    urlKey.split('|').forEach((u) => {
      if (!u || buffersRef.current.has(u)) return
      loadBuffer(u).then((b) => {
        if (b) buffersRef.current.set(u, b)
        else setFailedUrls((f) => ({ ...f, [u]: true }))
      })
    })
  }, [urlKey])

  function update(updater) {
    const prev = projectRef.current
    const next = typeof updater === 'function' ? updater(prev) : updater
    projectRef.current = next
    setProject(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveProject(projectRef.current).catch(() => {})
    }, 600)
  }

  function setClip(id, patch) {
    update((p) => ({ ...p, clips: p.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }))
  }

  function stopPlayback(reset) {
    const pb = playbackRef.current
    if (pb) {
      pb.sources.forEach((s) => { try { s.stop() } catch (e) { /* ignore */ } })
      pb.timers.forEach((t) => clearTimeout(t))
      pb.els.forEach((el) => { try { el.pause() } catch (e) { /* ignore */ } })
      cancelAnimationFrame(pb.raf)
      playbackRef.current = null
    }
    setPlaying(false)
    if (reset) setPos(0)
  }

  async function play(from) {
    if (!project) return
    if (playing) { stopPlayback(false); return }
    if (total <= 0.1) return flash('لا توجد مقاطع لتشغيلها')
    const startAt = pos >= total - 0.05 ? 0 : pos
    const ctx = getCtx()
    try { await ctx.resume() } catch (e) { /* ignore */ }
    stopPlayback(false)

    const ctxStart = ctx.currentTime + 0.12
    const pb = { ctxStart, base: startAt, sources: [], timers: [], els: [], raf: 0 }
    playbackRef.current = pb
    setPlaying(true)

    project.clips.forEach((clip) => {
      const clipEnd = clip.start + clip.dur
      if (clipEnd <= startAt + 0.01) return
      const delay = Math.max(0, clip.start - startAt)
      const into = Math.max(0, startAt - clip.start)
      const buf = buffersRef.current.get(clip.url)
      const gainVal = typeof clip.gain === 'number' ? clip.gain : 1
      if (gainVal <= 0) return
      if (buf) {
        const src = ctx.createBufferSource()
        src.buffer = buf
        const g = ctx.createGain()
        g.gain.value = gainVal
        src.connect(g)
        g.connect(ctx.destination)
        const offset = (clip.trim || 0) + into
        const dur = Math.min(clip.dur - into, Math.max(0, buf.duration - offset))
        if (dur > 0.02) {
          src.start(ctxStart + delay, offset, dur)
          pb.sources.push(src)
        }
      } else {
        const el = new Audio(clip.url)
        el.preload = 'auto'
        pb.els.push(el)
        const t = setTimeout(() => {
          try {
            el.currentTime = (clip.trim || 0) + into
            el.play().catch(() => {})
          } catch (e) { /* ignore */ }
        }, Math.max(0, (ctxStart + delay - ctx.currentTime) * 1000))
        pb.timers.push(t)
      }
    })

    const tick = () => {
      const p = playbackRef.current
      if (!p) return
      const t = p.base + (ctx.currentTime - p.ctxStart)
      if (t >= total) {
        setPos(total)
        stopPlayback(false)
        return
      }
      if (playheadRef.current) playheadRef.current.style.transform = `translateX(${Math.max(0, t) * zoomRef.current}px)`
      if (timeLabelRef.current) timeLabelRef.current.textContent = fmtClockMs(Math.max(0, t))
      p.raf = requestAnimationFrame(tick)
    }
    pb.raf = requestAnimationFrame(tick)
    setPos(startAt)
  }

  function seek(e) {
    if (!rulerRef.current) return
    const rect = rulerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const t = clamp(x / zoom, 0, span)
    if (playbackRef.current) stopPlayback(false)
    setPos(t)
    if (playheadRef.current) playheadRef.current.style.transform = `translateX(${t * zoom}px)`
    if (timeLabelRef.current) timeLabelRef.current.textContent = fmtClockMs(t)
  }

  function dragClip(e, clip, mode) {
    e.preventDefault()
    e.stopPropagation()
    setSelId(clip.id)
    const startX = e.clientX
    const orig = { start: clip.start, dur: clip.dur }
    let changed = false
    const move = (ev) => {
      const dx = (ev.clientX - startX) / zoom
      changed = true
      if (mode === 'move') {
        const next = Math.max(0, Math.round((orig.start + dx) * 20) / 20)
        setClip(clip.id, { start: next })
      } else {
        const maxDur = Math.max(0.3, (clip.srcDur || orig.dur) - (clip.trim || 0))
        const next = clamp(Math.round((orig.dur + dx) * 20) / 20, 0.3, maxDur)
        setClip(clip.id, { dur: next })
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (changed) update((p) => ({ ...p }))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  async function openPicker() {
    setPicker(true)
    try {
      const rows = await db.select('audio_assets', {}, { order: '-createdAt', limit: 60 })
      setAssets(rows || [])
    } catch (e) {
      setAssets([])
    }
  }

  async function addAsset(a) {
    if (!projectRef.current) return
    setPicker(false)
    setBusy('add')
    try {
      const dur = Number(a.duration) || (await getDuration(a.url)) || 8
      const p = projectRef.current
      const start = p.clips.filter((c) => c.track === pickerTrack).reduce((m, c) => Math.max(m, c.start + c.dur), 0)
      const clip = {
        id: uid(),
        title: a.title || 'مقطع',
        url: a.url,
        start: Math.round(start * 100) / 100,
        dur,
        srcDur: dur,
        trim: 0,
        gain: 1,
        track: pickerTrack,
      }
      update((prev) => ({ ...prev, clips: [...prev.clips, clip] }))
      setSelId(clip.id)
      loadBuffer(a.url).then((b) => { if (b) buffersRef.current.set(a.url, b) })
      flash('أُضيف المقطع إلى المسار')
    } catch (e) {
      flash('تعذر إضافة المقطع')
    } finally {
      setBusy('')
    }
  }

  function duplicateClip(clip) {
    const copy = { ...clip, id: uid(), start: clip.start + clip.dur }
    update((p) => ({ ...p, clips: [...p.clips, copy] }))
    setSelId(copy.id)
  }

  async function exportMix() {
    if (!project || !project.clips.length) return flash('لا توجد مقاطع للمزج')
    setBusy('mix')
    try {
      const { blob, mixed, skipped } = await renderMix(project.clips, total)
      if (!blob) {
        flash('تعذر قراءة ملفات المقاطع — أضفها من المكتبة مرة أخرى')
        return
      }
      const { url } = await storage.upload(blob, `mashhad-mix-${Date.now()}.wav`)
      await db.insert('audio_assets', {
        title: `${project.name} — مزيج`,
        kind: 'mix',
        url,
        duration: Math.round(total),
      })
      setMixUrl(url)
      flash(skipped ? `تم المزج (${mixed} مقاطع، تعذر ${skipped})` : 'تم المزج وحفظه في مكتبة الأصوات')
    } catch (e) {
      flash('تعذر تنفيذ المزج')
    } finally {
      setBusy('')
    }
  }

  const sec = project ? project.clips.find((c) => c.id === selId) : null
  const missing = project ? project.clips.filter((c) => failedUrls[c.url]).length : 0

  if (!project) {
    return (
      <div className="h-full flex items-center justify-center">
        <Spinner label="جارٍ تحميل المشروع…" />
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-[#09090b]">
      {node}
      {/* header */}
      <div className="shrink-0 px-4 md:px-8 pt-4 pb-3 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto w-full flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <input
              value={project.name}
              onChange={(e) => update((p) => ({ ...p, name: e.target.value }))}
              className="font-display text-xl md:text-2xl bg-transparent outline-none text-white w-full truncate"
            />
            <p className="text-[12px] text-white/35 mt-0.5">
              محرر زمني · {project.clips.length} مقطع · {fmtClock(total)}
            </p>
          </div>
          <Btn variant="soft" onClick={openPicker}>
            <Plus size={16} /> إضافة مقطع
          </Btn>
          {mixUrl && (
            <Btn variant="line" onClick={() => download.saveFile(mixUrl, `${project.name || 'mix'}.wav`)}>
              <Download size={16} /> المزيج
            </Btn>
          )}
          <Btn onClick={exportMix} disabled={busy === 'mix'}>
            {busy === 'mix' ? <Loader2 size={16} className="animate-spin" /> : <Music2 size={16} />} مزج وتصدير
          </Btn>
        </div>
      </div>

      {/* transport */}
      <div className="shrink-0 px-4 md:px-8 py-2.5 border-b border-white/[0.06] bg-white/[0.015]">
        <div className="max-w-6xl mx-auto w-full flex items-center gap-2">
          <Btn size="icon" onClick={() => play()} className="!rounded-full">
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </Btn>
          <Btn size="icon" variant="soft" onClick={() => stopPlayback(true)} className="!rounded-full">
            <Square size={15} />
          </Btn>
          <span
            ref={timeLabelRef}
            className="font-mono text-[13px] text-primary tabular-nums tracking-tight"
            dir="ltr"
          >
            {fmtClockMs(pos)}
          </span>
          <span className="text-[12px] text-white/25 font-mono" dir="ltr">
            / {fmtClock(total)}
          </span>
          <div className="flex-1" />
          {missing > 0 && (
            <span className="text-[11px] text-amber-300/70 hidden sm:inline">{missing} مقطع تعذر تحميله</span>
          )}
          <Btn size="icon" variant="ghost" onClick={() => setZoom((z) => clamp(z - 12, 16, 140))}>
            <ZoomOut size={16} />
          </Btn>
          <Btn size="icon" variant="ghost" onClick={() => setZoom((z) => clamp(z + 12, 16, 140))}>
            <ZoomIn size={16} />
          </Btn>
        </div>
      </div>

      {/* timeline */}
      <div className="flex-1 min-h-0 flex bg-[#08080a] relative">
        <div className="w-14 md:w-20 shrink-0 border-l border-white/[0.07] bg-[#0b0b0e] flex flex-col">
          <div className="h-8 shrink-0 border-b border-white/[0.08]" />
          {Array.from({ length: project.tracks }).map((_, i) => (
            <div
              key={i}
              className="h-16 shrink-0 border-b border-white/[0.05] flex items-center justify-center text-[11px] text-white/35"
            >
              مسار {i + 1}
            </div>
          ))}
        </div>

        <div className="flex-1 min-w-0 overflow-auto" dir="ltr">
          <div className="relative" style={{ width: span * zoom + 120 }}>
            {/* ruler */}
            <div
              ref={rulerRef}
              onClick={seek}
              className="relative h-8 sticky top-0 z-20 bg-[#0b0b0e]/95 backdrop-blur border-b border-white/[0.08] cursor-pointer overflow-hidden"
            >
              {Array.from({ length: Math.ceil(span) + 1 }).map((_, i) => {
                const isMajor = i % 5 === 0
                return (
                  <div key={i} className="absolute top-0 bottom-0" style={{ left: i * zoom }}>
                    <div className={`w-px ${isMajor ? 'h-3 bg-white/25' : 'h-1.5 bg-white/12'}`} />
                    {isMajor && (
                      <span className="absolute top-1 left-1 text-[9px] text-white/30 font-mono whitespace-nowrap">
                        {fmtClock(i)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>

            {/* tracks */}
            {Array.from({ length: project.tracks }).map((_, t) => (
              <div
                key={t}
                className="relative h-16 border-b border-white/[0.05] timeline-grid"
                style={{ backgroundSize: `${zoom * 5}px 100%` }}
              >
                {project.clips
                  .filter((c) => c.track === t)
                  .map((c) => {
                    const st = TRACK_STYLE[t % TRACK_STYLE.length]
                    const active = c.id === selId
                    return (
                      <div
                        key={c.id}
                        onPointerDown={(e) => dragClip(e, c, 'move')}
                        className={`absolute top-2 bottom-2 rounded-lg ${st.bar} border ${
                          active ? 'ring-2 ring-white/80' : ''
                        } cursor-grab active:cursor-grabbing overflow-hidden select-none`}
                        style={{ left: c.start * zoom, width: Math.max(18, c.dur * zoom) }}
                      >
                        <div className="px-2 pt-1.5 flex items-center gap-1">
                          <Scissors size={10} className={st.text} />
                          <span className={`text-[11px] font-semibold truncate ${st.text}`}>{c.title}</span>
                        </div>
                        <span className={`block px-2 text-[10px] font-mono ${st.text} opacity-70`} dir="ltr">
                          {c.dur.toFixed(1)}s
                        </span>
                        <div
                          onPointerDown={(e) => dragClip(e, c, 'resize')}
                          className="absolute top-0 bottom-0 right-0 w-3 cursor-ew-resize flex items-center justify-center"
                        >
                          <div className="w-0.5 h-5 rounded bg-black/40" />
                        </div>
                      </div>
                    )
                  })}
              </div>
            ))}

            {/* playhead */}
            <div
              ref={playheadRef}
              className="absolute top-0 bottom-0 w-px bg-primary pointer-events-none z-30"
              style={{ transform: `translateX(${pos * zoom}px)` }}
            >
              <div className="w-2.5 h-2.5 -ml-[5px] rotate-45 bg-primary rounded-sm" />
            </div>
          </div>

        </div>

        {project.clips.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-6 z-10">
            <div className="text-center max-w-xs">
              <SlidersHorizontal size={26} className="text-white/15 mx-auto" />
              <p className="text-[13px] text-white/40 mt-3 leading-relaxed">
                المحرر فارغ — أضف مقطعاً صوتياً من مكتبتك لتبدأ الترتيب على المسارات
              </p>
              <div className="mt-4 pointer-events-auto inline-block">
                <Btn size="sm" onClick={openPicker}>
                  <Plus size={14} /> أضف مقطعاً
                </Btn>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* inspector */}
      <div className="shrink-0 border-t border-white/[0.07] bg-[#0b0b0e] overflow-y-auto">
        <div className="max-w-6xl mx-auto w-full px-4 md:px-8 py-3 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-3">
          {sec ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-white/85 truncate">{sec.title}</p>
                <p className="text-[11px] text-white/35 mt-0.5" dir="rtl">
                  يبدأ عند {fmtClockMs(sec.start)} · المدة {sec.dur.toFixed(1)} ث
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-white/40">المسار</span>
                <select
                  value={sec.track}
                  onChange={(e) => setClip(sec.id, { track: Number(e.target.value) })}
                  className={`${inputCls} w-auto py-1.5 text-[12px]`}
                >
                  {Array.from({ length: project.tracks }).map((_, i) => (
                    <option key={i} value={i} className="bg-[#121215]">
                      {i + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 min-w-[140px]">
                {sec.gain > 0 ? <SlidersHorizontal size={14} className="text-white/35" /> : <VolumeX size={14} className="text-red-300" />}
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={sec.gain}
                  onChange={(e) => setClip(sec.id, { gain: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="text-[11px] text-white/40 font-mono w-8" dir="ltr">
                  {Math.round(sec.gain * 100)}
                </span>
              </div>
              <Btn size="sm" variant="soft" onClick={() => duplicateClip(sec)}>
                <Copy size={14} /> تكرار
              </Btn>
              <Btn size="sm" variant="ghost" className="text-red-300/80" onClick={() => setConfirmClip(sec)}>
                <Trash2 size={14} /> حذف
              </Btn>
            </div>
          ) : (
            <p className="text-[12px] text-white/35">
              اضغط على مقطع لتعديل مساره ومستواه — اسحب المقطع لتغيير موضعه، واسحب حافته اليمنى لتغيير مدته.
            </p>
          )}
        </div>
      </div>

      {/* picker */}
      <Modal open={picker} onClose={() => setPicker(false)} title="إضافة من مكتبة الأصوات" size="lg">
        <div className="mb-3 flex items-center gap-2">
          <span className="text-[12px] text-white/45">أضف إلى</span>
          <select
            value={pickerTrack}
            onChange={(e) => setPickerTrack(Number(e.target.value))}
            className={`${inputCls} w-auto py-2 text-[12px]`}
          >
            {Array.from({ length: project.tracks }).map((_, i) => (
              <option key={i} value={i} className="bg-[#121215]">
                المسار {i + 1}
              </option>
            ))}
          </select>
          {busy === 'add' && <Spinner label="جارٍ الإضافة…" />}
        </div>
        {assets.length === 0 ? (
          <EmptyState icon={Music2} title="المكتبة فارغة" hint="ولّد صوتاً من صفحة الصوت أولاً، ثم أضفه هنا." />
        ) : (
          <div className="space-y-2">
            {assets.map((a) => (
              <button
                key={a.id}
                onClick={() => addAsset(a)}
                className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07] hover:border-primary/40 transition text-right"
              >
                <Music2 size={16} className="text-primary shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] text-white/85 truncate">{a.title}</span>
                  <span className="block text-[11px] text-white/35">{a.duration ? fmtClock(a.duration) : '—'}</span>
                </span>
                <Plus size={16} className="text-white/30" />
              </button>
            ))}
          </div>
        )}
      </Modal>

      <Confirm
        open={!!confirmClip}
        onClose={() => setConfirmClip(null)}
        onConfirm={() => {
          update((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== confirmClip.id) }))
          setSelId(null)
          flash('تم حذف المقطع من المحرر')
        }}
        title="حذف المقطع"
        body="سيُزال المقطع من المسار. الملف الأصلي يبقى محفوظاً في مكتبة الأصوات."
      />
    </div>
  )
}
