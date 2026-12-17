'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * Ambil data dari /api/admin/rekap dengan status loading & error yang rapi.
 * `url` bernilai null berarti jangan memanggil API.
 */
export function useRekap<T>(url: string | null): {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
} {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(!!url)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  const reload = useCallback(() => setNonce(n => n + 1), [])

  useEffect(() => {
    if (!url) {
      setData(null)
      setLoading(false)
      return
    }
    let batal = false
    setLoading(true)
    setError(null)
    fetch(url)
      .then(async r => {
        const body = await r.json()
        if (!r.ok) throw new Error(body?.error ?? 'Gagal memuat data')
        return body
      })
      .then(body => {
        if (!batal) setData(body as T)
      })
      .catch(err => {
        if (!batal) setError(err.message ?? 'Gagal memuat data')
      })
      .finally(() => {
        if (!batal) setLoading(false)
      })
    return () => {
      batal = true
    }
  }, [url, nonce])

  return { data, loading, error, reload }
}

// ── Bentuk data dari API ───────────────────────────────────────────────────

export interface MetaVilla {
  nama_villa: string
  jumlah_staff: number
  pic: string
}

export interface MetaStaff {
  id: string
  nama: string
  villa: string
  role: string
}

export interface Meta {
  villa: MetaVilla[]
  staff: MetaStaff[]
  pengaturan: { jam_masuk_batas: string; jam_pulang_awal: string }
}

export interface BarisHarian {
  staff_id: string
  nama: string
  villa: string
  tanggal: string
  jam_masuk: string
  jam_pulang: string
  kategori: string
  menit_terlambat: number
  durasi: number | null
  foto_masuk: string
  foto_pulang: string
}

export interface Ringkasan {
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  belum_absen: number
  total: number
}

export interface DetailVilla {
  villa: string
  total_staff: number
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  belum_absen: number
  persen: number
  detail: BarisHarian[]
}

export interface RekapHarian {
  ringkasan: Ringkasan
  daftar: BarisHarian[]
  per_villa: DetailVilla[]
}

export interface StatistikStaffBulanan {
  id: string
  nama: string
  villa: string
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  persen: number
  skor: number
}

export interface RekapBulanan {
  statistik: {
    total_presensi: number
    rata_kehadiran: number
    ketepatan_waktu: number
    hari_kerja: number
    alpha_terbanyak: { nama: string; jumlah: number } | null
    total_staff: number
    hadir: number
    terlambat: number
    pulang_awal: number
    alpha: number
  }
  tren_harian: {
    tanggal: string
    hadir: number
    terlambat: number
    pulang_awal: number
    alpha: number
    persen: number
  }[]
  per_staff: StatistikStaffBulanan[]
}

export interface StaffVilla {
  id: string
  nama: string
  villa: string
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  persen: number
  skor: number
  rata_jam_masuk: string
  riwayat: { tanggal: string; kategori: string; jam_masuk: string; jam_pulang: string }[]
}

export interface RekapVilla {
  villa: string
  pic: string
  statistik: {
    hadir: number
    terlambat: number
    alpha: number
    pulang_awal: number
    belum_absen: number
    skor: number
    persen: number
    hari_kerja: number
    total_staff: number
  }
  per_staff: StaffVilla[]
  tren: { tanggal: string; hadir: number; terlambat: number }[]
}

export interface RiwayatIndividu {
  tanggal: string
  jam_masuk: string
  jam_pulang: string
  status: string
  menit_terlambat: number
  durasi: number | null
  foto_masuk: string
  foto_pulang: string
}

export interface PerformaIndividu {
  profil: {
    id: string
    nama: string
    villa: string
    role: string
    hp: string
    aktif: boolean
    bergabung: string
  }
  statistik: {
    hadir: number
    terlambat: number
    alpha: number
    belum_absen: number
    pulang_awal: number
    rata_jam_masuk: string
    skor: number
    hari_kerja: number
  }
  riwayat: RiwayatIndividu[]
  tren_skor: { bulan: number; tahun: number; label: string; skor: number }[]
}

export interface BarisLaporan {
  no: number
  tanggal: string
  staff_id: string
  nama: string
  villa: string
  jam_masuk: string
  jam_pulang: string
  durasi: number | null
  status: string
  menit_terlambat: number
  foto_masuk: string
  foto_pulang: string
}

export interface LaporanRincian {
  total: {
    hadir: number
    terlambat: number
    alpha: number
    pulang_awal: number
    belum_absen: number
    jumlah: number
  }
  rata_jam_masuk: string
  rata_durasi: number | null
  total_hadir: number
  data: BarisLaporan[]
}
