import { db } from '../lib/db'
import { getDuration, uid } from './media'

export const PROJECT_ID = 'timeline'
export const TRACK_COUNT = 4

export function normalizeProject(row) {
  const clips = Array.isArray(row?.clips)
    ? row.clips
        .filter((c) => c && c.url && Number.isFinite(Number(c.start)))
        .map((c) => ({
          id: c.id || uid(),
          title: c.title || 'مقطع',
          url: c.url,
          start: Math.max(0, Number(c.start) || 0),
          dur: Math.max(0.2, Number(c.dur) || 3),
          srcDur: Math.max(0.2, Number(c.srcDur) || Number(c.dur) || 3),
          trim: Math.max(0, Number(c.trim) || 0),
          gain: typeof c.gain === 'number' ? c.gain : 1,
          track: Number(c.track) || 0,
        }))
    : []
  return {
    name: row?.name || 'مشروعي',
    tracks: Math.max(2, Number(row?.tracks) || TRACK_COUNT),
    clips,
  }
}

export async function loadProject() {
  try {
    const row = await db.get('projects', PROJECT_ID)
    return normalizeProject(row)
  } catch (e) {
    return normalizeProject(null)
  }
}

export async function saveProject(p) {
  await db.upsert(
    'projects',
    {
      name: p.name,
      tracks: p.tracks,
      clips: p.clips.map((c) => ({
        id: c.id,
        title: c.title,
        url: c.url,
        start: Math.round(c.start * 100) / 100,
        dur: Math.round(c.dur * 100) / 100,
        srcDur: c.srcDur,
        trim: c.trim || 0,
        gain: c.gain,
        track: c.track,
      })),
    },
    PROJECT_ID,
  )
}

export function projectEnd(p) {
  return p.clips.reduce((m, c) => Math.max(m, (c.start || 0) + (c.dur || 0)), 0)
}

export async function addClipToProject(asset, track = 0) {
  const p = await loadProject()
  const dur = Number(asset.duration) || (await getDuration(asset.url)) || 8
  const start = p.clips.filter((c) => c.track === track).reduce((m, c) => Math.max(m, c.start + c.dur), 0)
  p.clips.push({
    id: uid(),
    title: asset.title || 'مقطع',
    url: asset.url,
    start: Math.round(start * 100) / 100,
    dur,
    srcDur: dur,
    trim: 0,
    gain: 1,
    track,
  })
  await saveProject(p)
  return p
}
