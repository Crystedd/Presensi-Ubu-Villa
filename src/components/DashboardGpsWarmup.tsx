'use client'

import { useEffect, useRef } from 'react'
import { useGpsEvidence } from '@/lib/useGpsEvidence'

export default function DashboardGpsWarmup({ kind }: { kind: 'masuk' | 'pulang' }) {
  const { bukti, error, loading, progress, izin, cacheChecked, collect, mintaIzin } =
    useGpsEvidence(kind)
  const started = useRef(false)

  useEffect(() => {
    if (!cacheChecked || bukti || loading || started.current) return
    started.current = true
    collect(kind)
  }, [bukti, cacheChecked, collect, kind, loading])

  if (bukti) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-xs text-green-700">
        <span className="h-2 w-2 rounded-full bg-green-500" />
        Lokasi siap — presensi dapat dilakukan tanpa menunggu GPS.
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <p>{error}</p>
        {izin !== 'insecure' && izin !== 'unsupported' && (
          <button onClick={() => mintaIzin().then(status => {
            if (status === 'granted') return collect(kind)
            return null
          })}
            className="mt-2 font-semibold underline underline-offset-2">
            Coba lagi
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-700">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
      Menyiapkan lokasi di latar belakang ({Math.min(progress, 3)}/3)…
    </div>
  )
}
