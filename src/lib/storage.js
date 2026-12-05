import { supabase, BUCKET } from './supabase'
import { currentUserId } from './auth'

const MAX_MB = 50 // Supabase free plan caps a single file at 50 MB

function extOf(name = '', type = '') {
  const m = String(name).match(/\.([a-z0-9]{1,5})$/i)
  if (m) return m[1].toLowerCase()
  if (type.includes('wav')) return 'wav'
  if (type.includes('mpeg')) return 'mp3'
  if (type.includes('webm')) return 'webm'
  if (type.includes('png')) return 'png'
  if (type.includes('jpeg')) return 'jpg'
  return 'bin'
}

export const storage = {
  // Upload a Blob/File into the signed-in user's folder. Returns { url } (public, unguessable path).
  async upload(blob, filename = 'file.bin', _options = {}) {
    if (filename && typeof filename === 'object') filename = (blob && blob.name) || 'file.bin'
    if (blob.size > MAX_MB * 1024 * 1024) {
      const e = new Error('too large')
      e.code = 'PAYLOAD_TOO_LARGE'
      throw e
    }
    const rand = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).replace(/-/g, '')
    const path = `${currentUserId()}/${Date.now()}-${rand.slice(0, 12)}.${extOf(filename, blob.type)}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type || undefined,
      cacheControl: '31536000',
      upsert: false,
    })
    if (error) throw error
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
    return { url: data.publicUrl }
  },

  // Fetch a remote file and keep a copy in storage (used when a host blocks cross-origin reads).
  async fromUrl(url) {
    const res = await fetch(url)
    if (!res.ok) throw new Error('fetch failed')
    const blob = await res.blob()
    return storage.upload(blob, new URL(url).pathname.split('/').pop() || 'file.bin')
  },
}
