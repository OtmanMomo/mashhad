import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2 } from 'lucide-react'

export const inputCls =
  'w-full rounded-2xl bg-white/[0.05] border border-white/10 px-4 py-3 text-[15px] text-white placeholder-white/30 outline-none focus:border-primary/60 focus:bg-white/[0.07] transition'

const VARIANTS = {
  solid: 'bg-primary text-black hover:brightness-110',
  soft: 'bg-white/[0.07] text-white border border-white/10 hover:bg-white/[0.12]',
  ghost: 'text-white/65 hover:text-white hover:bg-white/[0.07]',
  line: 'border border-primary/40 text-primary hover:bg-primary/10',
  danger: 'bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25',
}

const SIZES = {
  sm: 'px-3 py-1.5 text-[13px] rounded-xl',
  md: 'px-4 py-2.5 text-sm rounded-2xl',
  lg: 'px-5 py-3 text-[15px] rounded-2xl',
  icon: 'p-2.5 rounded-xl',
}

export function Btn({ variant = 'solid', size = 'md', className = '', type = 'button', ...rest }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-medium transition select-none disabled:opacity-40 disabled:pointer-events-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  )
}

export function Panel({ className = '', children, ...rest }) {
  return (
    <div className={`rounded-3xl bg-white/[0.03] border border-white/[0.07] ${className}`} {...rest}>
      {children}
    </div>
  )
}

export function Spinner({ label, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 text-white/55 text-sm ${className}`}>
      <Loader2 size={16} className="animate-spin" />
      {label}
    </span>
  )
}

export function EmptyState({ icon: Icon, title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-3xl border border-dashed border-white/10 bg-white/[0.015]">
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
          <Icon size={24} className="text-primary" />
        </div>
      )}
      <p className="font-display text-base text-white/85">{title}</p>
      {hint && <p className="text-[13px] text-white/45 mt-2 max-w-sm leading-relaxed">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

function host() {
  return document.getElementById('app-shell') || document.body
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  if (!open) return null
  const maxW = size === 'xl' ? 'md:max-w-4xl' : size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-md'
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm md:p-6"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxW} bg-[#121215] border border-white/10 rounded-t-3xl md:rounded-3xl overflow-hidden rise shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h3 className="font-display text-[17px] text-white">{title}</h3>
          <button onClick={onClose} className="p-2 -m-2 text-white/45 hover:text-white transition">
            <X size={18} />
          </button>
        </div>
        <div
          className="p-5 overflow-y-auto"
          style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 9rem)' }}
        >
          {children}
        </div>
        {footer && <div className="px-5 py-3 border-t border-white/[0.08] flex gap-2 justify-end">{footer}</div>}
      </div>
    </div>,
    host(),
  )
}

export function ActionSheet({ open, onClose, title, items = [] }) {
  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm md:p-6"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-sm bg-[#121215] border border-white/10 rounded-t-3xl md:rounded-3xl overflow-hidden rise pb-[env(safe-area-inset-bottom,0px)] md:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <p className="px-5 pt-4 pb-2 text-[13px] text-white/40 truncate border-b border-white/[0.08]">{title}</p>
        )}
        <div className="p-2">
          {items.map((it, i) => (
            <button
              key={i}
              onClick={() => { onClose(); it.onClick && it.onClick() }}
              className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-right text-[15px] transition hover:bg-white/[0.06] ${
                it.danger ? 'text-red-300' : 'text-white/85'
              }`}
            >
              {it.icon && <it.icon size={18} className={it.danger ? 'text-red-300' : 'text-white/45'} />}
              {it.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    host(),
  )
}

export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel = 'حذف' }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title || 'تأكيد'}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>إلغاء</Btn>
          <Btn variant="danger" onClick={() => { onClose(); onConfirm && onConfirm() }}>{confirmLabel}</Btn>
        </>
      }
    >
      <p className="text-[14px] text-white/65 leading-relaxed">{body}</p>
    </Modal>
  )
}

export function Segmented({ value, onChange, options = [] }) {
  return (
    <div className="flex gap-1 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.07] overflow-x-auto">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={`whitespace-nowrap px-3.5 py-2 rounded-xl text-[13px] font-medium transition ${
              active ? 'bg-primary text-black' : 'text-white/60 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Label({ children }) {
  return <span className="block text-[12px] text-white/45 mb-1.5 font-medium">{children}</span>
}

export function useFlash() {
  const [msg, setMsg] = useState('')
  const timer = useRef(null)
  const flash = (m) => {
    setMsg(m)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(''), 2800)
  }
  const node = msg
    ? createPortal(
        <div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 z-[60] px-4 py-2.5 rounded-full bg-[#1c1c22] border border-white/[0.12] text-[13px] text-white shadow-2xl rise max-w-[85vw] text-center">
          {msg}
        </div>,
        host(),
      )
    : null
  return { flash, node }
}

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="font-display text-2xl md:text-3xl text-white">{title}</h1>
        {subtitle && <p className="text-[13px] text-white/45 mt-1.5">{subtitle}</p>}
      </div>
      {children && <div className="flex gap-2 flex-wrap">{children}</div>}
    </div>
  )
}
