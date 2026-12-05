import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Mic,
  Music2,
  Waves,
  Sparkles,
  Play,
  Pause,
  Download,
  Trash2,
  MoreVertical,
  Upload,
  Volume2,
  Loader2,
  Wand2,
  Plus,
  MicVocal,
} from 'lucide-react'
import { audio } from '../lib/audio'
import { VOICES, SAMPLE, SAMPLE_EN } from '../lib/voices'
import { storage } from '../lib/storage'
import { db } from '../lib/db'
import { download } from '../lib/download'
import { useLive } from '../lib/useLive'
import { addClipToProject } from '../hooks/project'
import { getDuration, fmtClock, shortTitle } from '../hooks/media'
import {
  Btn,
  Panel,
  Segmented,
  Modal,
  ActionSheet,
  Confirm,
  EmptyState,
  Spinner,
  inputCls,
  Label,
  useFlash,
  PageHead,
} from '../components/ui'

const KIND_LABEL = {
  tts: 'نطق',
  music: 'موسيقى',
  sfx: 'مؤثر صوتي',
  recording: 'تسجيل',
  upload: 'ملف مرفوع',
  mix: 'مزيج الاستوديو',
}

const KIND_ICON = { tts: Mic, music: Music2, sfx: Waves, recording: MicVocal, upload: Upload, mix: Sparkles }

function extOf(url = '') {
  const m = url.match(/\.(mp3|wav|m4a|ogg|webm|aac)(?:\?|$)/i)
  return m ? m[1].toLowerCase() : 'mp3'
}

export default function AudioPage() {
  const { data: assets, loading } = useLive('audio_assets', { order: '-createdAt' })
  const { flash, node } = useFlash()
  const playerRef = useRef(null)
  const [playingId, setPlayingId] = useState(null)
  const [tab, setTab] = useState('tts')
  const [busy, setBusy] = useState('')
  const [sheet, setSheet] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [query, setQuery] = useState('')

  // TTS
  const [ttsText, setTtsText] = useState('')
  const [voice, setVoice] = useState('kareem')
  const [ttsNote, setTtsNote] = useState('')

  // music
  const [musicPrompt, setMusicPrompt] = useState('')
  const [musicSec, setMusicSec] = useState(30)

  // sfx
  const [fxPrompt, setFxPrompt] = useState('')
  const [fxSec, setFxSec] = useState(4)

  // recorder
  const [rec, setRec] = useState(null)
  const [recSec, setRecSec] = useState(0)

  const fileInput = useRef(null)

  useEffect(() => {
    audio.onTtsProgress((p) => {
      if (p.model && p.model < 100) setTtsNote(`تحميل نموذج الصوت لأول مرة… ${p.model}٪`)
      else setTtsNote(p.parts > 1 ? `توليد الجزء ${p.part} من ${p.parts}…` : 'جارٍ توليد الصوت…')
    })
    return () => audio.onTtsProgress(null)
  }, [])

  useEffect(() => {
    if (!rec) return
    const t = setInterval(() => setRecSec((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [rec])

  const filtered = useMemo(() => {
    const q = query.trim()
    if (!q) return assets || []
    return (assets || []).filter((a) => (a.title || '').includes(q) || (KIND_LABEL[a.kind] || '').includes(q))
  }, [assets, query])

  function play(a) {
    const el = playerRef.current
    if (!el) return
    if (playingId === a.id) {
      el.pause()
      setPlayingId(null)
      return
    }
    el.src = a.url
    el.play().then(() => setPlayingId(a.id)).catch(() => flash('تعذر التشغيل — الملف قد يحتاج اتصالاً'))
  }

  async function saveAsset(row, note) {
    await db.insert('audio_assets', row)
    flash(note)
  }

  async function genTTS() {
    const text = ttsText.trim()
    if (!text) return flash('اكتب النص أولاً')
    if (text.length > 5000) return flash('النص أطول من ٥٠٠٠ حرف — قسّمه إلى أجزاء')
    setBusy('tts')
    setTtsNote('جارٍ توليد الصوت…')
    try {
      const { url } = await audio.speak(text, { voice })
      const duration = await getDuration(url)
      await saveAsset(
        { title: shortTitle(text), kind: 'tts', url, voice, duration: duration || 0, chars: text.length },
        'تم توليد الصوت وحفظه في المكتبة',
      )
    } catch (e) {
      flash(e?.say || 'تعذر توليد الصوت الآن')
    } finally {
      setBusy('')
      setTtsNote('')
    }
  }

  async function genMusic() {
    const p = musicPrompt.trim()
    if (!p) return flash('اكتب وصف الموسيقى')
    setBusy('music')
    try {
      const { url } = await audio.music(p, { duration: musicSec * 1000 })
      const duration = await getDuration(url)
      await saveAsset(
        { title: shortTitle(p), kind: 'music', url, prompt: p, duration: duration || musicSec },
        'تم توليد المقطع الموسيقي',
      )
    } catch (e) {
      flash(e?.say || 'تعذر توليد الموسيقى الآن')
    } finally {
      setBusy('')
    }
  }

  async function genFx() {
    const p = fxPrompt.trim()
    if (!p) return flash('اكتب وصف المؤثر')
    setBusy('fx')
    try {
      const { url } = await audio.soundEffect(p, { duration: fxSec })
      const duration = await getDuration(url)
      await saveAsset({ title: shortTitle(p), kind: 'sfx', url, prompt: p, duration: duration || fxSec }, 'تم توليد المؤثر')
    } catch (e) {
      flash(e?.say || 'تعذر توليد المؤثر الآن')
    } finally {
      setBusy('')
    }
  }

  async function startRec() {
    if (!audio.isSupported) return flash('المتصفح لا يدعم التسجيل من الميكروفون')
    try {
      const r = await audio.record()
      setRecSec(0)
      setRec(r)
    } catch (e) {
      flash('لم يتم السماح باستخدام الميكروفون')
    }
  }

  async function stopRec(save) {
    const r = rec
    setRec(null)
    if (!r) return
    if (!save) {
      r.cancel()
      return
    }
    setBusy('rec')
    try {
      const { url } = await r.save()
      const duration = await getDuration(url)
      await saveAsset(
        { title: `تسجيل ${new Date().toLocaleDateString('ar-EG-u-nu-latn')}`, kind: 'recording', url, duration: duration || recSec },
        'تم حفظ التسجيل في المكتبة',
      )
    } catch (e) {
      flash(e?.say || 'تعذر حفظ التسجيل')
    } finally {
      setBusy('')
    }
  }

  async function onUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy('upload')
    try {
      const { url } = await storage.upload(file, file.name, { private: true })
      const duration = await getDuration(url)
      await saveAsset(
        { title: file.name.replace(/\.[^.]+$/, ''), kind: 'upload', url, duration: duration || 0, size: file.size },
        'تم رفع الملف إلى المكتبة',
      )
    } catch (err) {
      flash(err?.code === 'PAYLOAD_TOO_LARGE' ? 'الملف أكبر من ٢٥ ميجابايت' : 'تعذر رفع الملف')
    } finally {
      setBusy('')
    }
  }

  async function tryVoice(id) {
    setBusy('try')
    setTtsNote('جارٍ تجهيز الصوت…')
    try {
      const { url } = await audio.speak(id === 'kareem' ? SAMPLE.kareem : SAMPLE_EN, { voice: id })
      const el = playerRef.current
      el.src = url
      await el.play()
    } catch (e) {
      flash(e?.say || 'تعذر تشغيل التجربة')
    } finally {
      setBusy('')
      setTtsNote('')
    }
  }

  async function toTimeline(a) {
    try {
      await addClipToProject(a)
      flash('أُضيف المقطع إلى المحرر الزمني')
    } catch (e) {
      flash('تعذر الإضافة إلى المحرر')
    }
  }

  const allVoiceOptions = VOICES

  return (
    <div className="h-full overflow-y-auto">
      <audio ref={playerRef} onEnded={() => setPlayingId(null)} className="hidden" />
      {node}
      <div className="max-w-6xl mx-auto w-full px-4 md:px-8 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-10">
        <PageHead title="الاستوديو الصوتي" subtitle="نطق، موسيقى، مؤثرات، تسجيل — كل صوتياتك في مكان واحد">
          <Btn variant="soft" onClick={() => fileInput.current?.click()} disabled={busy === 'upload'}>
            {busy === 'upload' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} رفع ملف
          </Btn>
          <input ref={fileInput} type="file" accept="audio/*" onChange={onUpload} className="hidden" />
        </PageHead>

        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'tts', label: 'نص إلى صوت' },
            { value: 'music', label: 'موسيقى' },
            { value: 'fx', label: 'مؤثرات' },
            { value: 'record', label: 'تسجيل' },
            { value: 'voice', label: 'الأصوات' },
          ]}
        />

        <div className="mt-4">
          {tab === 'tts' && (
            <Panel className="p-4 md:p-6 rise">
              <Label>النص المراد نطقه</Label>
              <textarea
                value={ttsText}
                onChange={(e) => setTtsText(e.target.value)}
                rows={6}
                placeholder="اكتب هنا ما تريد سماعه بصوت بشري واضح…"
                className={`${inputCls} resize-none leading-relaxed`}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                <span className="text-[12px] text-white/35">{ttsNote || `${ttsText.length} / 5000 حرف`}</span>
                <div className="flex items-center gap-2">
                  <select value={voice} onChange={(e) => setVoice(e.target.value)} className={`${inputCls} w-auto py-2.5 text-[13px]`}>
                    {allVoiceOptions.map((g) => (
                      <optgroup key={g.group} label={g.group}>
                        {g.items.map((v) => (
                          <option key={v.id} value={v.id} className="bg-[#121215]">
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <Btn onClick={genTTS} disabled={busy === 'tts'}>
                    {busy === 'tts' ? <Loader2 size={16} className="animate-spin" /> : <Volume2 size={16} />} توليد
                  </Btn>
                </div>
              </div>
            </Panel>
          )}

          {tab === 'music' && (
            <Panel className="p-4 md:p-6 rise space-y-4">
              <div>
                <Label>وصف الموسيقى</Label>
                <textarea
                  value={musicPrompt}
                  onChange={(e) => setMusicPrompt(e.target.value)}
                  rows={3}
                  placeholder="مثال: موسيقى تصويرية هادئة، بيانو ووتريات، إحساس درامي"
                  className={`${inputCls} resize-none`}
                />
              </div>
              <div className="grid gap-4">
                <div>
                  <Label>المدة</Label>
                  <div className="flex gap-1.5 flex-wrap">
                    {[10, 20, 30, 45, 60].map((s) => (
                      <button
                        key={s}
                        onClick={() => setMusicSec(s)}
                        className={`px-3 py-2 rounded-xl text-[13px] border transition ${
                          musicSec === s ? 'bg-primary/15 border-primary/40 text-primary' : 'border-white/10 text-white/55 hover:text-white'
                        }`}
                      >
                        {s}ث
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <Btn onClick={genMusic} disabled={busy === 'music'}>
                {busy === 'music' ? <Loader2 size={16} className="animate-spin" /> : <Music2 size={16} />} توليد الموسيقى
              </Btn>
              <p className="text-[12px] text-white/35 leading-relaxed">
                مولّد موسيقى مدمج ومجاني: يختار الأجواء من وصفك (هادئ، حزين، درامي، مرح) ويؤلف خلفية موسيقية بسيطة. ليس بجودة نماذج الذكاء الاصطناعي المدفوعة.
              </p>
            </Panel>
          )}

          {tab === 'fx' && (
            <Panel className="p-4 md:p-6 rise space-y-4">
              <div>
                <Label>وصف المؤثر الصوتي</Label>
                <input
                  value={fxPrompt}
                  onChange={(e) => setFxPrompt(e.target.value)}
                  placeholder="كلمات يفهمها المولّد: باب، طرق، مطر، رياح، موج، رعد، انفجار، جرس، نقرة، خطوات، صفير"
                  className={inputCls}
                />
              </div>
              <div>
                <Label>المدة ({fxSec}ث)</Label>
                <input
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  value={fxSec}
                  onChange={(e) => setFxSec(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <Btn onClick={genFx} disabled={busy === 'fx'}>
                {busy === 'fx' ? <Loader2 size={16} className="animate-spin" /> : <Waves size={16} />} توليد المؤثر
              </Btn>
            </Panel>
          )}

          {tab === 'record' && (
            <Panel className="p-6 rise text-center">
              <div
                className={`w-24 h-24 rounded-full mx-auto flex items-center justify-center transition ${
                  rec ? 'bg-red-500/20 border border-red-400/40 pulse-glow' : 'bg-white/[0.04] border border-white/10'
                }`}
              >
                <Mic size={34} className={rec ? 'text-red-300' : 'text-white/40'} />
              </div>
              <p className="font-display text-xl mt-5 text-white">{rec ? fmtClock(recSec) : 'تسجيل من الميكروفون'}</p>
              <p className="text-[13px] text-white/40 mt-1.5">
                {rec ? 'جارٍ التسجيل — أوقف للحفظ في المكتبة' : 'سجّل فكرة صوتية أو تعليقاً مباشرة'}
              </p>
              <div className="flex gap-2 justify-center mt-6">
                {!rec ? (
                  <Btn onClick={startRec} disabled={busy === 'rec'}>
                    <Mic size={16} /> ابدأ التسجيل
                  </Btn>
                ) : (
                  <>
                    <Btn variant="soft" onClick={() => stopRec(false)}>إلغاء</Btn>
                    <Btn onClick={() => stopRec(true)} disabled={busy === 'rec'}>
                      {busy === 'rec' ? <Loader2 size={16} className="animate-spin" /> : null} إيقاف وحفظ
                    </Btn>
                  </>
                )}
              </div>
            </Panel>
          )}

          {tab === 'voice' && (
            <div className="space-y-4 rise">
              <Panel className="p-4 md:p-6">
                <p className="font-display text-[15px] mb-1">الأصوات المتاحة</p>
                <p className="text-[12px] text-white/40 mb-4 leading-relaxed">
                  النطق يعمل داخل متصفحك بدون مفاتيح أو اشتراك. أول مرة تستخدم صوتاً يُحمَّل نموذجه (نحو ٦٠ ميجابايت) ثم يُحفظ في المتصفح.
                </p>
                <div className="space-y-2">
                  {VOICES.flatMap((g) => g.items).map((v) => (
                    <div key={v.id} className="flex items-center gap-2 p-2.5 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                      <Sparkles size={16} className="text-primary" />
                      <span className="flex-1 text-[13px] text-white/75 truncate">{v.label}</span>
                      <Btn size="sm" variant="soft" onClick={() => tryVoice(v.id)} disabled={busy === 'try' || busy === 'tts'}>
                        <Play size={14} /> جرّب
                      </Btn>
                      <Btn size="sm" variant="ghost" onClick={() => { setVoice(v.id); setTab('tts'); flash('تم اختيار الصوت للنطق') }}>
                        استخدمه
                      </Btn>
                    </div>
                  ))}
                </div>
                {ttsNote && <p className="text-[12px] text-primary mt-3">{ttsNote}</p>}
              </Panel>
              <Panel className="p-4 md:p-6">
                <p className="text-[12px] text-white/40 leading-relaxed">
                  تصميم الأصوات المخصصة واستنساخ الصوت كانا يعتمدان على خدمة مدفوعة في Whacka، ولا يوجد بديل مجاني موثوق لهما حالياً.
                </p>
              </Panel>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-8 mb-3">
          <h2 className="font-display text-lg text-white">مكتبة الأصوات</h2>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث…"
            className={`${inputCls} w-auto min-w-[160px] py-2 text-[13px]`}
          />
        </div>

        {loading ? (
          <Spinner label="جارٍ تحميل المكتبة…" className="py-10 justify-center w-full" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Volume2}
            title="المكتبة فارغة"
            hint="ولّد صوتاً من النص، أو ارفع ملفاً، أو سجّل من الميكروفون — كل ما تصنعه يُحفظ هنا."
            action={<Btn onClick={() => setTab('tts')}><Plus size={16} /> ابدأ بصوت من نص</Btn>}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filtered.map((a) => {
              const Icon = KIND_ICON[a.kind] || Volume2
              const isPlaying = playingId === a.id
              return (
                <div key={a.id} className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 hover:border-white/[0.14] transition">
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => play(a)}
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition ${
                        isPlaying ? 'bg-primary text-black' : 'bg-primary/12 text-primary hover:bg-primary/20'
                      }`}
                    >
                      {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] text-white/90 leading-snug line-clamp-2">{a.title}</p>
                      <p className="text-[11px] text-white/35 mt-1 flex items-center gap-1.5">
                        <Icon size={11} /> {KIND_LABEL[a.kind] || 'صوت'}
                        {a.duration ? ` · ${fmtClock(a.duration)}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => setSheet(a)}
                      className="p-1.5 -m-1 rounded-lg text-white/35 hover:text-white transition"
                    >
                      <MoreVertical size={16} />
                    </button>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <Btn size="sm" variant="soft" className="flex-1" onClick={() => toTimeline(a)}>
                      <Plus size={14} /> إلى المحرر
                    </Btn>
                    <Btn
                      size="sm"
                      variant="line"
                      onClick={() => download.saveFile(a.url, `${a.title || 'audio'}.${extOf(a.url)}`)}
                    >
                      <Download size={14} />
                    </Btn>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <ActionSheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        title={sheet?.title}
        items={
          sheet
            ? [
                {
                  label: 'تنزيل الملف',
                  icon: Download,
                  onClick: () => download.saveFile(sheet.url, `${sheet.title || 'audio'}.${extOf(sheet.url)}`),
                },
                { label: 'إضافة إلى المحرر الزمني', icon: Plus, onClick: () => toTimeline(sheet) },
                { label: 'حذف من المكتبة', icon: Trash2, danger: true, onClick: () => setConfirm(sheet) },
              ]
            : []
        }
      />

      <Confirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            await db.delete('audio_assets', confirm.id)
            setConfirm(null)
            flash('تم الحذف')
          } catch (e) {
            flash('تعذر الحذف')
          }
        }}
        title="حذف الملف الصوتي"
        body={`سيُحذف «${confirm?.title || ''}» من مكتبتك نهائياً. المقاطع المضافة إلى المحرر تبقى كما هي.`}
      />
    </div>
  )
}
