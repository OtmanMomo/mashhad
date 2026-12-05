import { useRef, useState } from 'react'
import {
  Clapperboard,
  Plus,
  Upload,
  Loader2,
  Trash2,
  ExternalLink,
  Play,
  Info,
  Link2,
  Film,
  MoreVertical,
  Download,
  Copy,
} from 'lucide-react'
import { storage } from '../lib/storage'
import { db } from '../lib/db'
import { download } from '../lib/download'
import { useLive } from '../lib/useLive'
import { youtubeId, shortTitle } from '../hooks/media'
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

function VideoThumb({ item, onClick }) {
  const yt = youtubeId(item.url)
  const [failed, setFailed] = useState(false)
  return (
    <button onClick={onClick} className="w-full aspect-video relative overflow-hidden bg-gradient-to-br from-[#1a1a20] to-[#0e0e11] group">
      {yt && !failed ? (
        <img
          src={`https://img.youtube.com/vi/${yt}/hqdefault.jpg`}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <Film size={26} className="text-white/15" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="w-11 h-11 rounded-full bg-black/55 border border-white/20 flex items-center justify-center group-hover:bg-primary group-hover:text-black transition">
          <Play size={17} className="text-white group-hover:text-black" />
        </span>
      </span>
      {yt && (
        <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-full bg-red-600/90 text-white">YouTube</span>
      )}
    </button>
  )
}

export default function VideoPage() {
  const { data: videos, loading } = useLive('video_assets', { order: '-createdAt' })
  const { flash, node } = useFlash()
  const [mode, setMode] = useState('link')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const fileInput = useRef(null)

  async function addLink() {
    const u = url.trim()
    if (!u) return flash('ألصق رابط الفيديو')
    if (!/^https?:\/\//i.test(u)) return flash('الرابط يجب أن يبدأ بـ https://')
    setBusy('link')
    try {
      await db.insert('video_assets', {
        title: title.trim() || (youtubeId(u) ? 'فيديو يوتيوب' : shortTitle(u, 40)),
        url: u,
        note: note.trim(),
        kind: 'link',
      })
      setTitle('')
      setUrl('')
      setNote('')
      flash('أُضيف إلى مكتبة الفيديو')
    } catch (e) {
      flash('تعذر الحفظ')
    } finally {
      setBusy('')
    }
  }

  async function onUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return flash('الحجم الأقصى للرفع ٢٥ ميجابايت')
    setBusy('upload')
    try {
      const { url: stored } = await storage.upload(file, file.name, { private: true })
      await db.insert('video_assets', {
        title: title.trim() || file.name.replace(/\.[^.]+$/, ''),
        url: stored,
        note: note.trim(),
        kind: 'file',
        size: file.size,
      })
      setTitle('')
      setNote('')
      flash('تم رفع الفيديو')
    } catch (err) {
      flash(err?.code === 'PAYLOAD_TOO_LARGE' ? 'الملف أكبر من ٢٥ ميجابايت' : 'تعذر رفع الفيديو')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      {node}
      <div className="max-w-6xl mx-auto w-full px-4 md:px-8 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-10">
        <PageHead title="مكتبة الفيديو" subtitle="احفظ مقاطعك ومراجعك في مكان واحد، وافتحها متى شئت" />

        <Panel className="p-3.5 mb-5 border-primary/20 bg-primary/[0.05]">
          <div className="flex gap-3">
            <Info size={18} className="text-primary shrink-0 mt-0.5" />
            <p className="text-[12.5px] text-white/55 leading-relaxed">
              هذه مكتبة حفظ ومراجعة للفيديو. المونتاج والتصدير في مَشهد للصوت والصور والنصوص — تعديل ملفات
              الفيديو وقصّها غير متاح، وأي تعديل فيديو تحتاجه أنجزه في برنامج مخصص ثم احفظ الناتج هنا.
            </p>
          </div>
        </Panel>

        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'link', label: 'إضافة برابط' },
            { value: 'file', label: 'رفع ملف' },
          ]}
        />

        <Panel className="p-4 md:p-6 mt-4 rise space-y-3">
          <div>
            <Label>العنوان</Label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="اسم المقطع" className={inputCls} />
          </div>
          {mode === 'link' ? (
            <div>
              <Label>الرابط</Label>
              <div className="relative">
                <Link2 size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                  dir="ltr"
                  className={`${inputCls} pr-10 text-left`}
                />
              </div>
            </div>
          ) : (
            <>
              <input ref={fileInput} type="file" accept="video/*" onChange={onUpload} className="hidden" />
              <Btn variant="soft" onClick={() => fileInput.current?.click()} disabled={busy === 'upload'}>
                {busy === 'upload' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} اختر ملف فيديو (حتى ٢٥ م.ب)
              </Btn>
            </>
          )}
          <div>
            <Label>ملاحظة (اختياري)</Label>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ماذا يوجد في هذا المقطع؟" className={inputCls} />
          </div>
          {mode === 'link' && (
            <Btn onClick={addLink} disabled={busy === 'link'}>
              {busy === 'link' ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} أضف إلى المكتبة
            </Btn>
          )}
        </Panel>

        <h2 className="font-display text-lg text-white mt-8 mb-3">المكتبة</h2>
        {loading ? (
          <Spinner label="جارٍ التحميل…" className="py-10 justify-center w-full" />
        ) : (videos || []).length === 0 ? (
          <EmptyState
            icon={Clapperboard}
            title="لا مقاطع محفوظة"
            hint="أضف رابط فيديو (يوتيوب مثلاً) أو ارفع مقطعاً صغيراً ليبقى في مكتبتك."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(videos || []).map((v) => (
              <div key={v.id} className="rounded-2xl overflow-hidden border border-white/[0.07] bg-white/[0.03]">
                <VideoThumb item={v} onClick={() => setOpen(v)} />
                <div className="p-3">
                  <div className="flex items-start gap-2">
                    <p className="flex-1 text-[14px] text-white/90 leading-snug line-clamp-2">{v.title}</p>
                    <button onClick={() => setSheet(v)} className="p-1 -m-1 text-white/35 hover:text-white">
                      <MoreVertical size={16} />
                    </button>
                  </div>
                  {v.note && <p className="text-[12px] text-white/40 mt-1.5 line-clamp-2">{v.note}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title || ''} size="lg">
        {open && (
          <div className="space-y-4">
            {open.kind === 'file' ? (
              <video src={open.url} controls className="w-full rounded-2xl bg-black max-h-[55vh]" />
            ) : (
              <div className="rounded-2xl overflow-hidden bg-black">
                <VideoThumb item={open} onClick={() => window.open(open.url, '_blank', 'noopener')} />
              </div>
            )}
            {open.note && <p className="text-[13px] text-white/60 leading-relaxed">{open.note}</p>}
            <div className="flex flex-wrap gap-2">
              {open.kind !== 'file' && (
                <Btn size="sm" onClick={() => window.open(open.url, '_blank', 'noopener')}>
                  <ExternalLink size={14} /> افتح الرابط
                </Btn>
              )}
              <Btn
                size="sm"
                variant="soft"
                onClick={() => download.saveFile(open.url, `${open.title || 'video'}.mp4`)}
              >
                <Download size={14} /> تنزيل
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      <ActionSheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        title={sheet?.title}
        items={
          sheet
            ? [
                { label: 'فتح', icon: ExternalLink, onClick: () => setOpen(sheet) },
                {
                  label: 'نسخ الرابط',
                  icon: Copy,
                  onClick: () => { navigator.clipboard?.writeText(sheet.url); flash('تم نسخ الرابط') },
                },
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
            await db.delete('video_assets', confirm.id)
            flash('تم الحذف')
          } catch (e) {
            flash('تعذر الحذف')
          }
        }}
        title="حذف الفيديو"
        body={`سيُحذف «${confirm?.title || ''}» من المكتبة. الملف المرفوع يبقى في مساحة التخزين.`}
      />
    </div>
  )
}
