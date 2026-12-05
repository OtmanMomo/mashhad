import { supabase } from './supabase'

let current = null
const listeners = new Set()
let ready = false
const readyWaiters = []

function shape(u) {
  if (!u) return null
  return { id: u.id, email: u.email, displayName: u.user_metadata?.name || '' }
}

function emit() {
  listeners.forEach((fn) => fn(current))
}

supabase.auth.getSession().then(({ data }) => {
  current = shape(data?.session?.user)
  ready = true
  readyWaiters.splice(0).forEach((r) => r())
  emit()
})

supabase.auth.onAuthStateChange((_evt, session) => {
  const next = shape(session?.user)
  if ((next && next.id) !== (current && current.id)) {
    current = next
    emit()
    window.dispatchEvent(new Event('mashhad:identity'))
  }
})

export const auth = {
  getCurrentUser: () => current,
  isReady: () => ready,
  onReady: (fn) => (ready ? fn() : readyWaiters.push(fn)),
  onAuthChange(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  },
  async resetPassword(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname,
    })
    if (error) throw error
  },
  async signOut() {
    await supabase.auth.signOut()
  },
}

export function currentUserId() {
  if (!current) throw new Error('not signed in')
  return current.id
}
