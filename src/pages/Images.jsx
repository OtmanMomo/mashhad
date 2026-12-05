import { useMemo, useRef, useState } from 'react'
import {
  Image as ImageIcon,
  Sparkles,
  Upload,
  Loader2,
  Download,
  Trash2,
  MoreVertical,
  Wand2,
  Eye,
  ScanText,
  Plus,
  Copy,
  FileText,
} from 'lucide-react'
import { ai } from '../lib/ai'
import { storage } from '../lib/storage'
import { db } from '../lib/db'
import { download } from '../lib/download'
import { useLive } from '../lib/useLive'
import { shortTitle } from '../hooks/media'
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

const RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4']

function Thumb({ src, alt, className = '', onClick }) {
  const [state, setState] = useState('load')
  return (
    <button onClick={onClick} className={`relative overflow-hidden bg-white/[0.04] ${className}`}>
      {state !== 'ok' && (
        <div className="absolute inset-0 flex items-center justify-center">
          {state === 'load' ? (
            <Loader2 size={18} className="animate-spin text-white/25" />
          ) : (
            <ImageIcon size={20} className="text-white/20" />
          )}
        </div>
      )}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setState('ok')}
        onError={() => setState('error')}
        className={`w-full h-full object-cover transition-opacity duration-500 ${state === 'ok' ? 'opacity-100' : 'opacity-0'}`}
      />
    </button>
  )
}

const FILTER_OPTS = [
  { id: 'gray', label: 'أبيض وأسود' },
  { id: 'sepia', label: 'قديم (سيبيا)' },
  { id: 'bright', label: 'سطوع +' },
  { id: 'dark', label: 'سطوع −' },
  { id: 'contrast', label: 'تباين +' },
  { id: 'sat', label: 'ألوان أقوى' },
  { id: 'blur', label: 'تمويه' },
  { id: 'rot', label: 'تدوير ٩٠°' },
  { id: 'flip', label: 'قلب أفقي' },
]

async function applyFilters(url, ids) {
  const img = await new Promise((ok, bad) => {
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => ok(i)
    i.onerror = bad
    i.src = url
  })
  const rot = ids.includes('rot')
  const c = document.createElement('canvas')
  c.width = rot ? img.height : img.width
  c.height = rot ? img.width : img.height
  const g = c.getContext('2d')
  const f = []
  if (ids.includes('gray')) f.push('grayscale(1)')
  if (ids.includes('sepia')) f.push('sepia(0.9)')
  if (ids.includes('bright')) f.push('brightness(1.25)')
  if (ids.includes('dark')) f.push('brightness(0.8)')
  if (ids.includes('contrast')) f.push('contrast(1.25)')
  if (ids.includes('sat')) f.push('saturate(1.5)')
  if (ids.includes('blur')) f.push('blur(3px)')
  g.filter = f.join(' ') || 'none'
  g.translate(c.width / 2, c.height / 2)
  if (rot) g.rotate(Math.PI / 2)
  if (ids.includes('flip')) g.scale(-1, 1)
  g.drawImage(img, -img.width / 2, -img.height / 2)
  return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('blob'))), 'image/jpeg', 0.92))
}

export default function ImagesPage() {
  const { data: images, loading } = useLive('image_assets', { order: '-createdAt' })
  const { flash, node } = useFlash()
  const [mode, setMode] = useState('gen')
  const [prompt, setPrompt] = useState('')
  const [ratio, setRatio] = useState('1:1')
  const [quality, setQuality] = useState('fast')
  const [source, setSource] = useState(null)
  const [filters, setFilters] = useState([])
  const [busy, setBusy] = useState('')
  const [sheet, setSheet] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [lightbox, setLightbox] = useState(null)
  const [readResult, setReadResult] = useState(null)
  const [readBusy, setReadBusy] = useState('')
  const fileInput = useRef(null)
  const editFile = useRef(null)

  const recent = useMemo(() => (images || []).slice(0, 24), [images])

  async function generate() {
    const p = prompt.trim()
    if (!p) return flash('اكتب وصف الصورة أولاً')
    setBusy('gen')
    try {
      const res = await ai.run(p, { image: true, aspectRatio: ratio, quality, onStatus: (m) => flash(m) })
      const url = res.images?.[0]
      if (!url) throw new Error('no image')
      await db.insert('image_assets', { title: shortTitle(p), url, prompt: p, kind: 'ai', ratio })
      flash('تم توليد الصورة وحفظها')
      setPrompt('')
    } catch (e) {
      flash(e?.say || 'تعذر توليد الصورة الآن')
    } finally {
      setBusy('')
    }
  }

  async function editImage() {
    if (!source) return flash('اختر صورة لتعديلها')
    if (!filters.length) return flash('اختر تعديلاً واحداً على الأقل')
    setBusy('edit')
    try {
      const blob = await applyFilters(source.url, filters)
      const { url } = await storage.upload(blob, 'edit.jpg')
      await db.insert('image_assets', { title: shortTitle(`${source.title || 'صورة'} — معدّلة`), url, kind: 'edit', sourceUrl: source.url })
      flash('تم حفظ النسخة المعدّلة في المكتبة')
      setFilters([])
    } catch (e) {
      flash('تعذر تعديل الصورة')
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
      await db.insert('image_assets', { title: file.name.replace(/\.[^.]+$/, ''), url, kind: 'upload' })
      flash('تم رفع الصورة إلى المكتبة')
    } catch (err) {
      flash(err?.code === 'PAYLOAD_TOO_LARGE' ? 'الملف أكبر من ٢٥ ميجابايت' : 'تعذر رفع الصورة')
    } finally {
      setBusy('')
    }
  }

  async function onPickForEdit(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy('upload')
    try {
      const { url } = await storage.upload(file, file.name, { private: true })
      setSource({ id: 'tmp', url, title: file.name })
    } catch (err) {
      flash('تعذر رفع الصورة')
    } finally {
      setBusy('')
    }
  }

  async function readImage(img, kind) {
    setReadBusy(kind)
    setReadResult({ title: kind === 'ocr' ? 'النص المستخرج' : 'وصف الصورة', text: '', img })
    try {
      const p =
        kind === 'ocr'
          ? 'ocr'
          : 'صف هذه الصورة بالعربية وصفاً مفيداً في فقرة قصيرة: الموضوع، الأسلوب، الألوان، والاستخدام المناسب.'
      const res = await ai.run(p, { images: [img.url], mode: kind })
      setReadResult({ title: kind === 'ocr' ? 'النص المستخرج' : 'وصف الصورة', text: res.text || '', img })
    } catch (e) {
      setReadResult({ title: 'تعذر القراءة', text: e?.say || 'حدث خطأ أثناء قراءة الصورة.', img })
    } finally {
      setReadBusy('')
    }
  }

  async function saveAsNote() {
    if (!readResult?.text) return
    try {
      await db.insert('texts', { title: readResult.title, body: readResult.text })
      flash('تم الحفظ في مكتبة النصوص')
    } catch (e) {
      flash('تعذر الحفظ')
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      {node}
      <div className="max-w-6xl mx-auto w-full px-4 md:px-8 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-10">
        <PageHead title="الاستوديو البصري" subtitle="توليد الصور وتعديلها وقراءتها — مكتبتك البصرية">
          <Btn variant="soft" onClick={() => fileInput.current?.click()} disabled={busy === 'upload'}>
            {busy === 'upload' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} رفع صورة
          </Btn>
          <input ref={fileInput} type="file" accept="image/*" onChange={onUpload} className="hidden" />
        </PageHead>

        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'gen', label: 'توليد' },
            { value: 'edit', label: 'تعديل صورة' },
          ]}
        />

        <Panel className="p-4 md:p-6 mt-4 rise space-y-4">
          {mode === 'edit' && (
            <div>
              <Label>الصورة المصدر</Label>
              <div className="flex items-center gap-3">
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-white/[0.04] border border-white/10 shrink-0 flex items-center justify-center">
                  {source ? (
                    <img src={source.url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon size={20} className="text-white/25" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] text-white/60 truncate">{source ? source.title : 'اختر من المكتبة أو ارفع صورة'}</p>
                  <div className="flex gap-2 mt-2">
                    <Btn size="sm" variant="soft" onClick={() => editFile.current?.click()}>
                      <Upload size={14} /> رفع
                    </Btn>
                  </div>
                  <input ref={editFile} type="file" accept="image/*" onChange={onPickForEdit} className="hidden" />
                </div>
              </div>
            </div>
          )}

          {mode === 'edit' ? (
            <div>
              <Label>التعديلات (تُطبَّق على جهازك مباشرة)</Label>
              <div className="flex gap-1.5 flex-wrap">
                {FILTER_OPTS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilters((cur) => (cur.includes(f.id) ? cur.filter((x) => x !== f.id) : [...cur, f.id]))}
                    className={`px-3 py-2 rounded-xl text-[13px] border transition ${
                      filters.includes(f.id) ? 'bg-primary/15 border-primary/40 text-primary' : 'border-white/10 text-white/55 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
          <div>
            <Label>وصف الصورة</Label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="مثال: صورة أفقية لمدينة قديمة عند الغروب، إضاءة دافئة وإحساس سينمائي"
              className={`${inputCls} resize-none`}
            />
            <p className="text-[11px] text-white/30 mt-1.5">التوليد المجاني: صورة كل ٤٥ ثانية تقريباً، والوصف الإنجليزي يعطي نتائج أفضل.</p>
          </div>
          )}

          {mode === 'gen' && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>الأبعاد</Label>
              <div className="flex gap-1.5 flex-wrap">
                {RATIOS.map((r) => (
                  <button
                    key={r}
                    onClick={() => setRatio(r)}
                    dir="ltr"
                    className={`px-3 py-2 rounded-xl text-[13px] border transition ${
                      ratio === r ? 'bg-primary/15 border-primary/40 text-primary' : 'border-white/10 text-white/55 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>الجودة</Label>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setQuality('fast')}
                  className={`px-3 py-2 rounded-xl text-[13px] border transition ${
                    quality === 'fast' ? 'bg-primary/15 border-primary/40 text-primary' : 'border-white/10 text-white/55'
                  }`}
                >
                  سريعة
                </button>
                <button
                  onClick={() => setQuality('high')}
                  className={`px-3 py-2 rounded-xl text-[13px] border transition ${
                    quality === 'high' ? 'bg-primary/15 border-primary/40 text-primary' : 'border-white/10 text-white/55'
                  }`}
                >
                  عالية التفاصيل
                </button>
              </div>
            </div>
          </div>
          )}

          <Btn onClick={mode === 'edit' ? editImage : generate} disabled={busy === 'gen' || busy === 'edit'}>
            {busy === 'gen' || busy === 'edit' ? <Loader2 size={16} className="animate-spin" /> : mode === 'edit' ? <Wand2 size={16} /> : <Sparkles size={16} />}
            {mode === 'edit' ? 'عدّل الصورة' : 'ولّد الصورة'}
          </Btn>
        </Panel>

        <h2 className="font-display text-lg text-white mt-8 mb-3">المكتبة البصرية</h2>
        {loading ? (
          <Spinner label="جارٍ التحميل…" className="py-10 justify-center w-full" />
        ) : (images || []).length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title="لا صور بعد"
            hint="ولّد صورة بالوصف أو ارفع صورة من جهازك، ثم عدّلها أو اقرأ ما فيها."
          />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            <button
              onClick={() => fileInput.current?.click()}
              className="aspect-square rounded-2xl border border-dashed border-white/12 flex flex-col items-center justify-center gap-2 text-white/35 hover:text-primary hover:border-primary/40 transition"
            >
              <Plus size={22} />
              <span className="text-[12px]">رفع صورة</span>
            </button>
            {(images || []).map((img) => (
              <div key={img.id} className="group relative rounded-2xl overflow-hidden border border-white/[0.07] bg-white/[0.03]">
                <Thumb src={img.url} alt={img.title} className="w-full aspect-square" onClick={() => setLightbox(img)} />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2.5 flex items-end gap-1">
                  <p className="flex-1 text-[11px] text-white/80 truncate">{img.title}</p>
                  <button
                    onClick={() => setSheet(img)}
                    className="p-1.5 rounded-lg bg-black/40 text-white/70 hover:text-white"
                  >
                    <MoreVertical size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {mode === 'edit' && recent.length > 0 && (
          <Panel className="p-3 mt-5">
            <p className="text-[12px] text-white/40 px-1 pb-2">اختر صورة مصدر من المكتبة</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {recent.map((img) => (
                <button
                  key={img.id}
                  onClick={() => setSource(img)}
                  className={`w-16 h-16 rounded-xl overflow-hidden shrink-0 border-2 transition ${
                    source?.url === img.url ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </Panel>
        )}
      </div>

      <Modal open={!!lightbox} onClose={() => setLightbox(null)} title={lightbox?.title || 'صورة'} size="xl">
        {lightbox && (
          <div className="space-y-4">
            <img src={lightbox.url} alt={lightbox.title} className="w-full max-h-[60vh] object-contain rounded-2xl bg-black" />
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => download.saveImage(lightbox.url, `${lightbox.title || 'image'}.png`)}>
                <Download size={14} /> تنزيل
              </Btn>
              <Btn size="sm" variant="soft" onClick={() => { setLightbox(null); setSource(lightbox); setMode('edit'); setPrompt('') }}>
                <Wand2 size={14} /> عدّل هذه
              </Btn>
              <Btn size="sm" variant="soft" onClick={() => readImage(lightbox, 'ocr')}>
                <ScanText size={14} /> استخرج النص
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!readResult}
        onClose={() => setReadResult(null)}
        title={readResult?.title || ''}
        footer={
          readResult?.text ? (
            <>
              <Btn variant="ghost" onClick={() => { navigator.clipboard?.writeText(readResult.text); flash('تم النسخ') }}>
                <Copy size={14} /> نسخ
              </Btn>
              <Btn onClick={saveAsNote}>
                <FileText size={14} /> حفظ في النصوص
              </Btn>
            </>
          ) : null
        }
      >
        {readBusy && !readResult?.text ? (
          <Spinner label="جارٍ قراءة الصورة…" />
        ) : (
          <p className="text-[14px] text-white/75 leading-relaxed whitespace-pre-wrap select-text">{readResult?.text}</p>
        )}
      </Modal>

      <ActionSheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        title={sheet?.title}
        items={
          sheet
            ? [
                { label: 'تنزيل الصورة', icon: Download, onClick: () => download.saveImage(sheet.url, `${sheet.title || 'image'}.png`) },
                { label: 'تعديل هذه الصورة', icon: Wand2, onClick: () => { setSource(sheet); setMode('edit'); setPrompt('') } },
                { label: 'استخراج النص', icon: ScanText, onClick: () => readImage(sheet, 'ocr') },
                { label: 'حذف', icon: Trash2, danger: true, onClick: () => setConfirm(sheet) },
              ]
            : []
        }
      />

      <Confirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            await db.delete('image_assets', confirm.id)
            flash('تم الحذف')
          } catch (e) {
            flash('تعذر الحذف')
          }
        }}
        title="حذف الصورة"
        body={`سيُحذف «${confirm?.title || ''}» من مكتبتك نهائياً.`}
      />
    </div>
  )
}
