import { useEffect, useRef, useState, useCallback } from 'react'
import { db } from './db'

// Loads a collection and re-reads it whenever a write happens (or the tab regains focus).
export function useLive(collection, opts = {}) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const optsRef = useRef(opts)
  optsRef.current = opts

  const run = useCallback(async () => {
    try {
      const rows = await db.select(collection, {}, optsRef.current)
      setData(rows)
      setError(null)
    } catch (e) {
      setError(e)
    } finally {
      setLoading(false)
    }
  }, [collection])

  useEffect(() => {
    run()
    const onDb = (e) => { if (!e.detail || e.detail.collection === collection) run() }
    const onVis = () => { if (document.visibilityState === 'visible') run() }
    window.addEventListener('mashhad:db', onDb)
    window.addEventListener('mashhad:identity', run)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('mashhad:db', onDb)
      window.removeEventListener('mashhad:identity', run)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [collection, run])

  return { data, loading, error, refetch: run }
}
