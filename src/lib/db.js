// Tiny document layer over one Supabase table (mashhad_records).
// Rows look like { id, ...fields, createdAt, updatedAt } so the pages stay simple.
import { supabase } from './supabase'
import { currentUserId } from './auth'

const TABLE = 'mashhad_records'

function fromRow(r) {
  return { ...(r.data || {}), id: r.id, createdAt: r.created_at, updatedAt: r.updated_at }
}

function changed(collection) {
  window.dispatchEvent(new CustomEvent('mashhad:db', { detail: { collection } }))
}

export const db = {
  async select(collection, _filters = {}, opts = {}) {
    const desc = typeof opts.order === 'string' && opts.order.startsWith('-')
    const field = (opts.order || '-createdAt').replace(/^-/, '')
    const col = field === 'updatedAt' ? 'updated_at' : 'created_at'
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('collection', collection)
      .order(col, { ascending: !desc })
      .limit(opts.limit || 500)
    if (error) throw error
    return (data || []).map(fromRow)
  },

  async get(collection, id) {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('collection', collection)
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data ? fromRow(data) : null
  },

  async insert(collection, fields) {
    const { data, error } = await supabase
      .from(TABLE)
      .insert({ user_id: currentUserId(), collection, data: fields })
      .select()
      .single()
    if (error) throw error
    changed(collection)
    return fromRow(data)
  },

  async update(collection, id, fields) {
    const { data: cur, error: e1 } = await supabase
      .from(TABLE).select('data').eq('collection', collection).eq('id', id).single()
    if (e1) throw e1
    const { data, error } = await supabase
      .from(TABLE)
      .update({ data: { ...(cur.data || {}), ...fields }, updated_at: new Date().toISOString() })
      .eq('collection', collection)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    changed(collection)
    return fromRow(data)
  },

  // upsert(collection, fields, id): create or replace the row with that id
  async upsert(collection, fields, id) {
    const { data, error } = await supabase
      .from(TABLE)
      .upsert(
        { user_id: currentUserId(), collection, id, data: fields, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,collection,id' },
      )
      .select()
      .single()
    if (error) throw error
    changed(collection)
    return fromRow(data)
  },

  async delete(collection, id) {
    const { error } = await supabase.from(TABLE).delete().eq('collection', collection).eq('id', id)
    if (error) throw error
    changed(collection)
  },
}
