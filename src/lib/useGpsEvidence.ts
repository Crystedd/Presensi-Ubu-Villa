'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LokasiGPS } from '@/lib/geo'
import type { DeviceSignals, GpsSample } from '@/lib/gps'
import {
  cekIzinLokasi,
  geolocationTersedia,
  mintaIzinLokasi,
  pesanIzinLokasi,
  type StatusIzinLokasi,
} from '@/lib/locationPermission'

/** Jumlah titik GPS yang dikumpulkan untuk satu bukti absensi. */
const JUMLAH_SAMPLE = 3
/**
 * Rentang waktu minimum antar-sample (ms).
 *
 * Harus sama dengan MIN_SPAN_MS di server — kalau lebih pendek, bukti
 * ditolak sebagai "tidak menunjukkan perpindahan waktu yang wajar".
 */
const SPAN_MIN_MS = 1_500
/** Batas total menunggu titik GPS (ms). */
const BATAS_KUMPUL_MS = 15_000
/** Akurasi maksimum (m) yang masih diterima server sebagai bukti. */
const MAKS_AKURASI_M = 100
/** Kecepatan antar-sample yang dianggap lompatan GPS (m/s). */
const MAKS_KELEPACATAN_MPS = 45

export interface BuktiGps {
  kind: 'masuk' | 'pulang'
  /** Challenge yang diterbitkan server — GPS harus diambil setelah ini. */
  challenge: string
  /** Epoch ms challenge diterbitkan (jam server). */
  challengeIat: number
  /** Epoch ms perangkat saat challenge diterima (jam perangkat). */
  challengeAt: number
  samples: GpsSample[]
  /** Lokasi titik representatif (median sample). */
  lokasi: LokasiGPS
  device: DeviceSignals
}

const CACHE_PREFIX = 'presensi:gps:'
/** Sisakan waktu aman sebelum challenge server berumur 60 detik. */
const CACHE_SEGAR_MS = 40_000

function bacaCache(kind: 'masuk' | 'pulang'): BuktiGps | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${kind}`)
    if (!raw) return null
    const value = JSON.parse(raw) as BuktiGps
    const segar =
      value?.kind === kind &&
      typeof value.challengeAt === 'number' &&
      Date.now() - value.challengeAt >= 0 &&
      Date.now() - value.challengeAt < CACHE_SEGAR_MS &&
      Array.isArray(value.samples) &&
      value.samples.length >= JUMLAH_SAMPLE
    if (segar) return value
    sessionStorage.removeItem(`${CACHE_PREFIX}${kind}`)
  } catch {
    sessionStorage.removeItem(`${CACHE_PREFIX}${kind}`)
  }
  return null
}

/** Kumpulkan sinyal perangkat untuk deteksi emulator/otomasi. */
function collectDeviceSignals(): DeviceSignals {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const isEmulator = /emulator|android sdk|google_sdk|genymotion|bluestacks|simulator/i.test(ua)
  return {
    userAgent: ua,
    webdriver: typeof navigator !== 'undefined' && navigator.webdriver === true,
    emulator: isEmulator,
    permission: '',
    accelerometer: typeof DeviceMotionEvent !== 'undefined',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    languages: navigator.languages?.join(',') ?? navigator.language,
    platform: navigator.platform,
    touchpoints: navigator.maxTouchPoints,
  }
}

interface OpsiWatch {
  /** Berapa titik yang dibutuhkan. */
  jumlahSample: number
  /** Rentang waktu minimum antar-sample (ms). */
  spanMinMs: number
  /** Batas total menunggu (ms). */
  batasMs: number
  /** Dipanggil tiap kali sample baru diterima. */
  onProgress: (jumlah: number) => void
  /** Kalau true, watch dihentikan dan promise menolak. */
  shouldStop: () => boolean
}

class GagalWatch extends Error {
  constructor(readonly kode: 'timeout' | 'denied' | 'batal' | 'lainnya') {
    super(kode)
  }
}

/**
 * Kumpulkan titik-titik GPS lewat `watchPosition`.
 *
 * `watchPosition` jauh lebih cepat daripada memanggil `getCurrentPosition`
 * berulang kali: perangkat mengirim fix baru ~1 detik sekali, sedangkan
 * `getCurrentPosition` harus menunggu fix yang benar-benar baru dan itu bisa
 * memakan 3-10 detik per panggilan. Tiga sample biasanya selesai sekitar
 * 1,5–3 detik dengan cara ini.
 *
 * Sample yang tidak layak dipakai (akurasi terlalu buruk, atau lompatan
 * posisi yang mustahil) dilewati, bukan dikirim ke server — server akan
 * menolak seluruh bukti kalau salah satu sample jelek.
 */
function kumpulkanTitikGps(opts: OpsiWatch): Promise<GpsSample[]> {
  return new Promise((resolve, reject) => {
    const samples: GpsSample[] = []
    let watchId: number | null = null
    let selesai = false

    const stop = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId)
        watchId = null
      }
    }

    const timer = setTimeout(() => {
      akhir(() => reject(new GagalWatch('timeout')))
    }, opts.batasMs)

    function akhir(fn: () => void) {
      if (selesai) return
      selesai = true
      clearTimeout(timer)
      stop()
      fn()
    }

    watchId = navigator.geolocation.watchPosition(
      pos => {
        if (opts.shouldStop()) {
          akhir(() => reject(new GagalWatch('batal')))
          return
        }

        const t = pos.timestamp || Date.now()
        const terakhir = samples[samples.length - 1]

        // Pengulangan fix yang sama — browser bisa mengirim callback lebih
        // dari sekali untuk satu fix, dan itu tidak menambah bukti apa pun.
        if (terakhir && t === terakhir.timestamp) return

        const sample: GpsSample = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: t,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
        }

        // Akurasi terlalu buruk — server akan menolak bukti ini.
        if (sample.accuracy > MAKS_AKURASI_M) return

        // Lompatan posisi mustahil — glitch GPS, bukan pergerakan nyata.
        if (terakhir) {
          const dt = (t - terakhir.timestamp) / 1000
          if (dt > 0) {
            const d = jarakMeter(terakhir, sample)
            if (d / dt > MAKS_KELEPACATAN_MPS) return
          }
        }

        samples.push(sample)
        opts.onProgress(samples.length)

        const span = t - samples[0].timestamp
        if (samples.length >= opts.jumlahSample && span >= opts.spanMinMs) {
          akhir(() => resolve(samples))
        }
      },
      err => {
        const kode = err.code === err.PERMISSION_DENIED ? 'denied' : 'lainnya'
        akhir(() => reject(new GagalWatch(kode)))
      },
      { enableHighAccuracy: true, timeout: opts.batasMs, maximumAge: 0 },
    )
  })
}

/** Jarak dua titik koordinat (meter), versi lokal untuk filter client. */
function jarakMeter(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Ambil bukti GPS untuk absensi.
 *
 * Berbeda dari pengambilan lokasi biasa, di sini dikumpulkan beberapa titik
 * GPS berturut-turut dengan jeda waktu nyata. Server memakai titik-titik ini
 * untuk memeriksa apakah bukti masuk akal — rekaman GPS yang direkam lalu
 * diputar ulang akan terlihat sebagai titik-titik identik tanpa perpindahan
 * waktu.
 *
 * Challenge dari server diambil lebih dulu, sehingga bukti lama yang dikirim
 * ulang akan ditolak.
 */
export function useGpsEvidence(expectedKind?: 'masuk' | 'pulang') {
  const [bukti, setBukti] = useState<BuktiGps | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [izin, setIzin] = useState<StatusIzinLokasi | null>(null)
  const [cacheChecked, setCacheChecked] = useState(!expectedKind)
  const abortRef = useRef(false)

  useEffect(() => () => {
    abortRef.current = true
  }, [])

  useEffect(() => {
    if (!expectedKind) return
    const cached = bacaCache(expectedKind)
    if (cached) {
      setBukti(cached)
      setProgress(cached.samples.length)
      setIzin('granted')
    }
    setCacheChecked(true)
  }, [expectedKind])

  /** Minta izin lokasi ke browser (dialog izin) dan simpan statusnya. */
  const mintaIzin = useCallback(async (): Promise<StatusIzinLokasi> => {
    const status = await mintaIzinLokasi()
    setIzin(status)
    if (status !== 'granted') {
      setError(pesanIzinLokasi(status))
    } else {
      setError('')
    }
    return status
  }, [])

  const collect = useCallback(
    async (kind: 'masuk' | 'pulang' = 'masuk'): Promise<BuktiGps | null> => {
      if (!geolocationTersedia()) {
        const status: StatusIzinLokasi =
          typeof window !== 'undefined' && window.isSecureContext === false
            ? 'insecure'
            : 'unsupported'
        setIzin(status)
        setError(pesanIzinLokasi(status))
        return null
      }

      setLoading(true)
      setError('')
      setProgress(0)
      abortRef.current = false

      // 0. Pastikan izin lokasi benar-benar diminta dan diberikan. Tanpa ini
      //    dialog izin browser tidak pernah tampil dan getCurrentPosition
      //    berikutnya gagal dengan PERMISSION_DENIED.
      const statusIzin = await mintaIzin()
      if (statusIzin !== 'granted') {
        setLoading(false)
        return null
      }

      // 1. Minta challenge ke server — semua GPS setelah titik ini.
      let challenge = ''
      let challengeIat = Date.now()
      let challengeAt = Date.now()
      try {
        const res = await fetch('/api/gps/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind }),
        })
        const data = await res.json()
        if (!res.ok || !data?.challenge) {
          setError(data?.error ?? 'Gagal menyiapkan sesi GPS')
          setLoading(false)
          return null
        }
        challenge = data.challenge
        challengeIat = Number(data.issuedAt) || Date.now()
        // Dicatat di jam perangkat: jadi titik awal pengukuran "sejak challenge".
        challengeAt = Date.now()
      } catch {
        setError('Gagal terhubung ke server')
        setLoading(false)
        return null
      }

      // 2. Kumpulkan titik-titik GPS.
      let samples: GpsSample[]
      try {
        samples = await kumpulkanTitikGps({
          jumlahSample: JUMLAH_SAMPLE,
          spanMinMs: SPAN_MIN_MS,
          batasMs: BATAS_KUMPUL_MS,
          onProgress: n => setProgress(n),
          shouldStop: () => abortRef.current,
        })
      } catch (err) {
        if (err instanceof GagalWatch) {
          if (err.kode === 'denied') {
            setIzin('denied')
            setError(
              'Izin lokasi ditolak. Aktifkan akses lokasi untuk browser ini lalu coba lagi.',
            )
          } else if (err.kode === 'timeout') {
            setError(
              'Gagal mendapatkan lokasi GPS (timeout). Pastikan GPS perangkat aktif lalu coba di area terbuka.',
            )
          } else if (err.kode !== 'batal') {
            setError('Gagal mendapatkan lokasi GPS.')
          }
        }
        setLoading(false)
        return null
      }

      if (samples.length < JUMLAH_SAMPLE) {
        setError('Sinyal GPS tidak lengkap — coba lagi di area terbuka.')
        setLoading(false)
        return null
      }

      // 3. Lokasi titik representatif = median sample (tahan terhadap satu
      //    koordinat pencilan).
      const median = (nums: number[]) => {
        const s = [...nums].sort((a, b) => a - b)
        const mid = Math.floor(s.length / 2)
        return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
      }
      const lokasi: LokasiGPS = {
        lat: median(samples.map(s => s.lat)),
        lng: median(samples.map(s => s.lng)),
        accuracy: median(samples.map(s => s.accuracy)),
      }

      const device = collectDeviceSignals()
      // Hanya diisi kalau browser benar-benar melaporkan status izinnya —
      // kalau Permissions API tidak mendukung geolocation, biarkan kosong.
      const statusIzinPerangkat = await cekIzinLokasi()
      if (statusIzinPerangkat !== 'prompt') device.permission = statusIzinPerangkat

      const result: BuktiGps = {
        kind,
        challenge,
        challengeIat,
        challengeAt,
        samples,
        lokasi,
        device,
      }
      setBukti(result)
      sessionStorage.setItem(`${CACHE_PREFIX}${kind}`, JSON.stringify(result))
      setLoading(false)
      return result
    },
    [mintaIzin],
  )

  const reset = useCallback(() => {
    abortRef.current = true
    setBukti(null)
    setError('')
    setProgress(0)
    if (expectedKind) sessionStorage.removeItem(`${CACHE_PREFIX}${expectedKind}`)
  }, [expectedKind])

  // Selama dashboard/halaman presensi masih terbuka, perbarui bukti sebelum
  // challenge kedaluwarsa. Watch hanya aktif singkat saat refresh.
  useEffect(() => {
    if (!expectedKind || !bukti || loading) return
    const sisa = Math.max(1_000, bukti.challengeAt + 35_000 - Date.now())
    const timer = window.setTimeout(async () => {
      const refreshed = await collect(expectedKind)
      if (!refreshed) {
        setBukti(null)
        sessionStorage.removeItem(`${CACHE_PREFIX}${expectedKind}`)
      }
    }, sisa)
    return () => window.clearTimeout(timer)
  }, [bukti, collect, expectedKind, loading])

  return { bukti, error, loading, progress, izin, cacheChecked, collect, reset, mintaIzin }
}
