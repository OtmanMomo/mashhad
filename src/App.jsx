import { useEffect, useState } from 'react'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import {
  AudioLines,
  Image as ImageIcon,
  FileText,
  Clapperboard,
  SlidersHorizontal,
  Sparkles,
  Mic2,
  LogOut,
} from 'lucide-react'
import { auth } from './lib/auth'
import Studio from './pages/Studio'
import AudioPage from './pages/Audio'
import ImagesPage from './pages/Images'
import TextsPage from './pages/Texts'
import VideoPage from './pages/Video'

const HERO = `${import.meta.env.BASE_URL}hero.webp`

document.documentElement.lang = 'ar'
document.documentElement.dir = 'rtl'

const NAV = [
  { to: '/', label: 'الاستوديو', icon: SlidersHorizontal },
  { to: '/audio', label: 'الصوت', icon: AudioLines },
  { to: '/images', label: 'الصور', icon: ImageIcon },
  { to: '/texts', label: 'النصوص', icon: FileText },
  { to: '/video', label: 'الفيديو', icon: Clapperboard },
]

function useAuthUser() {
  const [user, setUser] = useState(() => auth.getCurrentUser())
  const [ready, setReady] = useState(() => auth.isReady())
  useEffect(() => {
    auth.onReady(() => setReady(true))
    return auth.onAuthChange(setUser)
  }, [])
  return { user, ready }
}

function Brand({ compact }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary to-[#b8791f] flex items-center justify-center shadow-lg shadow-primary/20 shrink-0">
        <Sparkles size={19} className="text-black" />
      </div>
      <div className="min-w-0">
        <p className="font-display text-[19px] leading-none tracking-wide text-white">مَشهد</p>
        {!compact && <p className="text-[11px] text-white/40 mt-1.5">استوديو المونتاج الشخصي</p>}
      </div>
    </div>
  )
}

function SignIn() {
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    try {
      await auth.signIn(email.trim(), password)
    } catch (err) {
      setMsg('البريد أو كلمة المرور غير صحيحة')
    } finally {
      setBusy(false)
    }
  }
  async function forgot() {
    if (!email.trim()) return setMsg('اكتب بريدك أولاً ثم اضغط «نسيت كلمة المرور»')
    try {
      await auth.resetPassword(email.trim())
      setMsg('أُرسل رابط استعادة كلمة المرور إلى بريدك')
    } catch {
      setMsg('تعذر إرسال الرابط الآن، حاول بعد قليل')
    }
  }
  return (
    <div className="h-full overflow-y-auto bg-[#09090b]">
      <div className="relative min-h-full">
        <div className="absolute inset-0">
          <img src={HERO} alt="" className="w-full h-full object-cover opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#09090b]/40 via-[#09090b]/85 to-[#09090b]" />
        </div>
        <div className="relative flex flex-col items-center justify-center text-center px-6 py-16 min-h-full max-w-lg mx-auto">
          <div className="rise w-full">
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-primary to-[#b8791f] flex items-center justify-center mx-auto shadow-2xl shadow-primary/30">
              <Sparkles size={26} className="text-black" />
            </div>
            <h1 className="font-display text-5xl mt-6 text-white tracking-wide">مَشهد</h1>
            <p className="text-[15px] text-white/60 mt-3 leading-relaxed">
              مساحتك الشخصية للمونتاج — أصوات، تحويل نص إلى صوت، صور، نصوص، ومحرر زمني كامل.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-6">
              {[
                { icon: Mic2, t: 'تحويل نص إلى صوت' },
                { icon: ImageIcon, t: 'تعديل الصور' },
                { icon: SlidersHorizontal, t: 'محرر زمني' },
              ].map((f) => (
                <span
                  key={f.t}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/10 text-[12px] text-white/70"
                >
                  <f.icon size={13} className="text-primary" /> {f.t}
                </span>
              ))}
            </div>
            <form onSubmit={submit} className="mt-8 space-y-3 text-right">
              <input
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="البريد الإلكتروني"
                className="w-full px-4 py-3.5 rounded-2xl bg-white/[0.06] border border-white/10 text-white placeholder:text-white/35 outline-none focus:border-primary/50"
              />
              <input
                type="password"
                dir="ltr"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور"
                className="w-full px-4 py-3.5 rounded-2xl bg-white/[0.06] border border-white/10 text-white placeholder:text-white/35 outline-none focus:border-primary/50"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full px-6 py-4 rounded-2xl bg-primary text-black font-bold text-[15px] hover:brightness-110 transition disabled:opacity-50"
              >
                {busy ? 'جارٍ الدخول…' : 'ادخل إلى الاستوديو'}
              </button>
            </form>
            {msg && <p className="text-[13px] text-primary mt-3">{msg}</p>}
            <button onClick={forgot} className="text-[12px] text-white/45 mt-4 underline underline-offset-4">
              نسيت كلمة المرور
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Shell({ user }) {
  return (
    <div className="h-full flex bg-[#09090b]">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-l border-white/[0.07] bg-[#0b0b0e]">
        <div className="px-5 pt-[env(safe-area-inset-top,0px)] pb-5">
          <div className="pt-5">
            <Brand />
          </div>
        </div>
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-3 rounded-2xl text-[14px] transition ${
                  isActive
                    ? 'bg-primary/12 text-primary border border-primary/25'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.05] border border-transparent'
                }`
              }
            >
              <n.icon size={18} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-white/[0.07]">
          <button
            onClick={() => auth.signOut()}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl text-white/60 hover:text-white hover:bg-white/[0.05] transition"
          >
            <LogOut size={18} />
            <span className="text-[13px] truncate" dir="ltr">خروج · {user?.email}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="md:hidden shrink-0 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-3 border-b border-white/[0.06] bg-[#0b0b0e]">
          <Brand compact />
          <button
            onClick={() => auth.signOut()}
            className="p-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white/60"
          >
            <LogOut size={18} />
          </button>
        </header>

        <main className="flex-1 min-h-0 overflow-hidden">
          <Routes>
            <Route path="/" element={<Studio />} />
            <Route path="/audio" element={<AudioPage />} />
            <Route path="/images" element={<ImagesPage />} />
            <Route path="/texts" element={<TextsPage />} />
            <Route path="/video" element={<VideoPage />} />
            <Route path="*" element={<Studio />} />
          </Routes>
        </main>

        <nav className="md:hidden shrink-0 fixed bottom-0 left-0 right-0 z-30 bg-[#0b0b0e]/95 backdrop-blur-lg border-t border-white/[0.08] pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] transition ${
                    isActive ? 'text-primary' : 'text-white/45'
                  }`
                }
              >
                <n.icon size={20} />
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  )
}

export default function App() {
  const { user, ready } = useAuthUser()
  return (
    <HashRouter>
      <div className="h-full">
        {!ready ? (
          <div className="h-full flex items-center justify-center bg-[#09090b] text-white/50 text-[14px]">…</div>
        ) : user ? <Shell user={user} /> : <SignIn />}
      </div>
    </HashRouter>
  )
}
