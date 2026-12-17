'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { formatTanggal, todayWIB } from '@/lib/utils'

type StatusIzin = 'menunggu' | 'disetujui' | 'ditolak'

interface Izin {
  id: string
  tanggal: string
  tanggal_selesai: string
  jenis: string
  keterangan: string
  status: StatusIzin
  dibuat: string
}

const JENIS_IZIN = [
  { value: 'sakit', label: 'Sakit' },
  { value: 'keperluan_keluarga', label: 'Keperluan keluarga' },
  { value: 'lainnya', label: 'Lainnya' },
]

const STATUS: Record<StatusIzin, { label: string; kelas: string }> = {
  menunggu: { label: 'Menunggu persetujuan', kelas: 'bg-amber-50 text-amber-700 border-amber-100' },
  disetujui: { label: 'Disetujui', kelas: 'bg-green-50 text-green-700 border-green-100' },
  ditolak: { label: 'Ditolak', kelas: 'bg-red-50 text-red-600 border-red-100' },
}

function formatRentang(tanggal: string, selesai: string) {
  if (!selesai || selesai === tanggal) return formatTanggal(tanggal)
  return `${formatTanggal(tanggal)} – ${formatTanggal(selesai)}`
}

export default function IzinPage() {
  const hariIni = todayWIB()
  const [tanggal, setTanggal] = useState(hariIni)
  const [tanggalSelesai, setTanggalSelesai] = useState(hariIni)
  const [jenis, setJenis] = useState('sakit')
  const [keterangan, setKeterangan] = useState('')
  const [data, setData] = useState<Izin[]>([])
  const [loading, setLoading] = useState(true)
  const [mengirim, setMengirim] = useState(false)
  const [pesan, setPesan] = useState<{ jenis: 'ok' | 'error'; isi: string } | null>(null)

  const muatIzin = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/izin')
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error ?? 'Gagal memuat pengajuan izin')
      setData(Array.isArray(body) ? body : [])
    } catch (error) {
      setPesan({ jenis: 'error', isi: error instanceof Error ? error.message : 'Gagal terhubung ke server' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    muatIzin()
  }, [muatIzin])

  async function kirimIzin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPesan(null)
    if (tanggalSelesai < tanggal) {
      setPesan({ jenis: 'error', isi: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' })
      return
    }

    setMengirim(true)
    try {
      const res = await fetch('/api/izin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tanggal, tanggal_selesai: tanggalSelesai, jenis, keterangan }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error ?? 'Pengajuan izin gagal dikirim')

      setKeterangan('')
      setPesan({ jenis: 'ok', isi: 'Pengajuan izin berhasil dikirim dan menunggu persetujuan admin.' })
      await muatIzin()
    } catch (error) {
      setPesan({ jenis: 'error', isi: error instanceof Error ? error.message : 'Gagal terhubung ke server' })
    } finally {
      setMengirim(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition" aria-label="Kembali ke dashboard">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <Link href="/dashboard" className="text-brand" aria-label="Kembali ke dashboard">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="font-semibold text-gray-800">Pengajuan Izin</h1>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-5">
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <div className="mb-4">
            <h2 className="font-semibold text-gray-800">Ajukan izin</h2>
            <p className="text-xs text-gray-500 mt-1">Pengajuan akan dikirim kepada admin untuk ditinjau.</p>
          </div>

          <form onSubmit={kirimIzin} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-gray-600">Tanggal mulai</span>
                <input
                  type="date"
                  value={tanggal}
                  onChange={event => {
                    const nilai = event.target.value
                    setTanggal(nilai)
                    if (tanggalSelesai < nilai) setTanggalSelesai(nilai)
                  }}
                  required
                  className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-gray-600">Tanggal selesai</span>
                <input
                  type="date"
                  value={tanggalSelesai}
                  min={tanggal}
                  onChange={event => setTanggalSelesai(event.target.value)}
                  required
                  className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-gray-600">Jenis izin</span>
              <select value={jenis} onChange={event => setJenis(event.target.value)} className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20">
                {JENIS_IZIN.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-gray-600">Keterangan</span>
              <textarea
                value={keterangan}
                onChange={event => setKeterangan(event.target.value)}
                placeholder="Jelaskan alasan pengajuan izin..."
                maxLength={500}
                rows={4}
                required
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none resize-y focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              <p className="text-right text-[11px] text-gray-400 mt-1">{keterangan.length}/500</p>
            </label>

            <button type="submit" disabled={mengirim} className="w-full py-3 bg-brand hover:bg-brand-dark disabled:bg-gray-300 text-white font-semibold rounded-xl shadow-sm transition active:scale-[0.98]">
              {mengirim ? 'Mengirim pengajuan...' : 'Kirim Pengajuan Izin'}
            </button>
          </form>
        </section>

        {pesan && (
          <div role="status" className={`rounded-xl px-4 py-3 text-sm ${pesan.jenis === 'ok' ? 'bg-green-50 border border-green-100 text-green-700' : 'bg-red-50 border border-red-200 text-red-600'}`}>
            {pesan.isi}
          </div>
        )}

        <section>
          <h2 className="font-semibold text-gray-800 mb-3">Riwayat pengajuan</h2>
          {loading ? (
            <div className="text-center py-8 text-sm text-gray-400">Memuat pengajuan...</div>
          ) : data.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center text-sm text-gray-400">Belum ada pengajuan izin.</div>
          ) : (
            <div className="space-y-3">
              {data.map(item => {
                const status = STATUS[item.status] ?? STATUS.menunggu
                const jenisLabel = JENIS_IZIN.find(j => j.value === item.jenis)?.label ?? item.jenis
                return (
                  <article key={item.id} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-gray-800">{jenisLabel}</p>
                        <p className="text-xs text-gray-500 mt-1">{formatRentang(item.tanggal, item.tanggal_selesai)}</p>
                      </div>
                      <span className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${status.kelas}`}>{status.label}</span>
                    </div>
                    <p className="mt-3 text-sm text-gray-600 whitespace-pre-wrap">{item.keterangan}</p>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
