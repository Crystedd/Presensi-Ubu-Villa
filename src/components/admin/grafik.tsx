'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Grafik memakai Chart.js v4 dari CDN (dimuat sekali, dipakai bersama).
 */
let chartPromise: Promise<any> | null = null

export function loadChartJs(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'))
  const w = window as any
  if (w.Chart) return Promise.resolve(w.Chart)
  if (!chartPromise) {
    chartPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js'
      s.async = true
      s.onload = () => resolve((window as any).Chart)
      s.onerror = () => {
        chartPromise = null
        reject(new Error('Gagal memuat pustaka grafik'))
      }
      document.head.appendChild(s)
    })
  }
  return chartPromise
}

export function Grafik({
  config,
  tinggi = 220,
}: {
  config: Record<string, unknown>
  tinggi?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [gagal, setGagal] = useState(false)
  const key = JSON.stringify(config)

  useEffect(() => {
    let chart: any
    let batal = false
    loadChartJs()
      .then(C => {
        if (batal || !ref.current) return
        chart = new C(ref.current, JSON.parse(key))
      })
      .catch(() => {
        if (!batal) setGagal(true)
      })
    return () => {
      batal = true
      chart?.destroy()
    }
  }, [key])

  if (gagal) {
    return (
      <div
        className="flex items-center justify-center rounded-xl bg-gray-50 text-xs text-gray-400 text-center px-4"
        style={{ height: tinggi }}
      >
        Grafik tidak dapat dimuat (koneksi ke CDN terputus).
      </div>
    )
  }

  return (
    <div className="relative" style={{ height: tinggi }}>
      <canvas ref={ref} />
    </div>
  )
}
