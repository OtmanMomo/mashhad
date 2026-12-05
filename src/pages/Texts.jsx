import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FileText,
  Plus,
  Search,
  Save,
  Trash2,
  Volume2,
  FileDown,
  Copy,
  ArrowRight,
  Loader2,
  Check,
} from 'lucide-react'
import { audio } from '../lib/audio'
import { docs } from '../lib/docs'
import { VOICES as VOICE_GROUPS } from '../lib/voices'
import { db } from '../lib/db'
import { useLive } from '../lib/useLive'
import { addClipToProject } from '../hooks/project'
import { getDuration, shortTitle } from '../hooks/media'
import { Btn, Panel, EmptyState, Spinner, inputCls, useFlash, PageHead, Confirm } from '../components/ui'

const VOICES = VOICE_GROUPS.flatMap((g) => g.items)

export default function TextsPage() {
  const { data: texts, loading } = useLive('texts', { order: '-updatedAt' })
  const { flash, node } = useFlash()
  const [selectedId, setSelectedId] = useState(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState('')
  const [voice, setVoice] = useState('kareem')
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState(null)
  const saveTimer = useRef(null)

  const list = useMemo(() => {
    const q = query.trim()
    const rows = texts || []
    if (!q) return rows
    return rows.filter((t) => (t.title || '').includes(q) || (t.body || '').includes(q))
  }, [texts, query])

  const selected = (texts || []).find((t) => t.id === selectedId) || null

  useEffect(() => {
    if (!selectedId) return
    if (!dirty) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => { save(true) }, 1200)
    return () => clearTimeout(saveTimer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body])

  function openDoc(d) {
    setSelectedId(d.id)
    setTitle(d.title || '')
    setBody(d.body || '')
    setDirty(false)
  }

  async function save(silent) {
    if (!selectedId) return
    setBusy('save')
    try {
      await db.update('texts', selectedId, { title: title.trim() || 'بدون عنوان', body })
      setDirty(false)
      if (!silent) flash('تم الحفظ')
    } catch (e) {
      flash('تعذر الحفظ')
    } finally {
      setBusy('')
    }
  }

  async function createDoc() {
    try {
      const row = await db.insert('texts', { title: 'نص جديد', body: '' })
      setSelectedId(row.id)
      setTitle('نص جديد')
      setBody('')
      setDirty(false)
    } catch (e) {
      flash('تعذر إنشاء نص')
    }
  }

  async function removeDoc(d) {
    try {
      await db.delete('texts', d.id)
      if (selectedId === d.id) {
        setSelectedId(null)
        setTitle('')
        setBody('')
      }
      flash('تم الحذف')
    } catch (e) {
      flash('تعذر الحذف')
    }
  }

  async function toSpeech() {
    const text = body.trim()
    if (!text) return flash('لا يوجد نص لتحويله')
    if (text.length > 5000) return flash('النص أطول من ٥٠٠٠ حرف — قسّمه')
    setBusy('tts')
    try {
      const { url } = await audio.speak(text, { voice })
      const duration = await getDuration(url)
      await db.insert('audio_assets', {
        title: shortTitle(title || text),
        kind: 'tts',
        url,
        voice,
        duration: duration || 0,
        chars: text.length,
      })
      await addClipToProject({ title: shortTitle(title || text), url, duration: duration || 8 })
      flash('تم توليد الصوت وحفظه وإضافته إلى المحرر')
    } catch (e) {
      flash(e?.say || 'تعذر توليد الصوت')
    } finally {
      setBusy('')
    }
  }

  async function toPdf() {
    if (!body.trim()) return flash('لا يوجد نص لتصديره')
    setBusy('pdf')
    try {
      await docs.pdf({ title: title || 'نص', body })
      flash('اختر «حفظ كـ PDF» من نافذة الطباعة')
    } catch (e) {
      flash('تعذر إنشاء الملف')
    } finally {
      setBusy('')
    }
  }

  const words = body.trim() ? body.trim().split(/\s+/).length : 0

  return (
    <div className="h-full overflow-y-auto md:overflow-hidden">
      {node}
      <div className="md:h-full max-w-6xl mx-auto w-full px-4 md:px-8 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-6 md:flex md:flex-col">
        <PageHead title="مكتبة النصوص" subtitle="اكتب واحفظ، ثم حوّل النص إلى صوت أو إلى ملف PDF">
          <Btn onClick={createDoc}>
            <Plus size={16} /> نص جديد
          </Btn>
        </PageHead>

        <div className="md:flex-1 md:min-h-0 md:grid md:grid-cols-[300px_1fr] md:gap-5">
          {/* list */}
          <div className={`${selectedId ? 'hidden md:block' : 'block'} md:min-h-0 md:flex md:flex-col`}>
            <div className="relative mb-3">
              <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/30" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث في نصوصي…"
                className={`${inputCls} pr-10 py-2.5 text-[13px]`}
              />
            </div>
            <div className="md:flex-1 md:min-h-0 md:overflow-y-auto space-y-2 pb-2">
              {loading ? (
                <Spinner label="جارٍ التحميل…" className="py-8 justify-center w-full" />
              ) : list.length === 0 ? (
                <EmptyState icon={FileText} title="لا نصوص بعد" hint="أنشئ نصاً جديداً لتبدأ — سكربت، فكرة، أو وصف مشهد." />
              ) : (
                list.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => openDoc(d)}
                    className={`w-full text-right p-3.5 rounded-2xl border transition ${
                      selectedId === d.id
                        ? 'bg-primary/10 border-primary/30'
                        : 'bg-white/[0.03] border-white/[0.07] hover:border-white/[0.14]'
                    }`}
                  >
                    <p className="text-[14px] text-white/90 truncate">{d.title || 'بدون عنوان'}</p>
                    <p className="text-[12px] text-white/35 mt-1 line-clamp-2 leading-relaxed">
                      {(d.body || 'فارغ').slice(0, 90)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* editor */}
          <div className={`${selectedId ? 'block' : 'hidden md:block'} md:min-h-0`}>
            {!selected ? (
              <Panel className="h-full min-h-[260px] flex items-center justify-center">
                <div className="text-center px-6">
                  <FileText size={26} className="text-white/20 mx-auto" />
                  <p className="text-[14px] text-white/45 mt-3">اختر نصاً من القائمة أو أنشئ نصاً جديداً</p>
                </div>
              </Panel>
            ) : (
              <Panel className="h-full md:min-h-0 flex flex-col overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/[0.07]">
                  <button onClick={() => setSelectedId(null)} className="md:hidden p-2 text-white/50 hover:text-white">
                    <ArrowRight size={18} />
                  </button>
                  <input
                    value={title}
                    onChange={(e) => { setTitle(e.target.value); setDirty(true) }}
                    placeholder="عنوان النص"
                    className="flex-1 bg-transparent outline-none text-[15px] font-display text-white placeholder-white/25 px-1"
                  />
                  <span className="text-[11px] text-white/30 flex items-center gap-1">
                    {dirty ? 'غير محفوظ' : <><Check size={12} /> محفوظ</>}
                  </span>
                  <Btn size="sm" variant="soft" onClick={() => save(false)} disabled={busy === 'save' || !dirty}>
                    <Save size={14} /> حفظ
                  </Btn>
                </div>

                <textarea
                  value={body}
                  onChange={(e) => { setBody(e.target.value); setDirty(true) }}
                  placeholder="ابدأ الكتابة…"
                  className="flex-1 min-h-[240px] md:min-h-0 w-full bg-transparent outline-none resize-none px-4 py-4 text-[15px] leading-loose text-white/85 placeholder-white/25 select-text"
                />

                <div className="px-3 py-2.5 border-t border-white/[0.07] flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-white/30 ml-1">{words} كلمة · {body.length} حرف</span>
                  <div className="flex-1" />
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className={`${inputCls} w-auto py-2 text-[12px]`}
                  >
                    {VOICES.map((v) => (
                      <option key={v.id} value={v.id} className="bg-[#121215]">{v.label}</option>
                    ))}
                  </select>
                  <Btn size="sm" onClick={toSpeech} disabled={busy === 'tts'}>
                    {busy === 'tts' ? <Loader2 size={14} className="animate-spin" /> : <Volume2 size={14} />} إلى صوت
                  </Btn>
                  <Btn size="sm" variant="soft" onClick={toPdf} disabled={busy === 'pdf'}>
                    {busy === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} PDF
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => { navigator.clipboard?.writeText(body); flash('تم نسخ النص') }}>
                    <Copy size={14} />
                  </Btn>
                  <Btn size="sm" variant="ghost" className="text-red-300/80" onClick={() => setConfirm(selected)}>
                    <Trash2 size={14} />
                  </Btn>
                </div>
              </Panel>
            )}
          </div>
        </div>
      </div>

      <Confirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => removeDoc(confirm)}
        title="حذف النص"
        body={`سيُحذف «${confirm?.title || ''}» نهائياً من مكتبتك.`}
      />
    </div>
  )
}
