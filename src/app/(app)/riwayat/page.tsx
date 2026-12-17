'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { formatTanggal, photoSrc } from '@/lib/utils'

interface Presensi {
  id: string
  nama_staff: string
  villa: string
  tanggal: string
  waktu_masuk: string
  waktu_pulang: string
  status: string
  foto_masuk?: string
  foto_pulang?: string
}

const STATUS: Record<string, { label: string; cls: string }> = {
  hadir:       { label: 'Hadir',        cls: 'bg-green-100 text-green-700' },
  terlambat:   { label: 'Terlambat',    cls: 'bg-amber-100 text-amber-700' },
  pulang_awal: { label: 'Pulang Awal',  cls: 'bg-orange-100 text-orange-700' },
}

export default function RiwayatPage() {
  const [data, setData] = useState<Presensi[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/presensi/riwayat')
      .then(r => r.json())
      .then(d => {
        if (Array.isArray(d)) setData(d)
        else setError(d.error ?? 'Gagal memuat data')
      })
      .catch(() => setError('Gagal terhubung ke server'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <Link href="/dashboard" className="text-brand font-semibold" aria-label="Kembali ke dashboard">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="font-semibold text-gray-800">Riwayat Presensi</h1>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {loading && (
          <div className="text-center py-12 text-gray-400">
            <div className="animate-spin w-8 h-8 border-2 border-brand border-t-transparent rounded-full mx-auto mb-2" />
            Memuat data...
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {!loading && !error && data.length === 0 && (
          <div className="text-center py-12 text-gray-400">
            Belum ada riwayat presensi (30 hari terakhir).
          </div>
        )}

        <div className="space-y-3">
          {data.map(p => {
            const badge = STATUS[p.status]
            return (
              <div key={p.id} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-700">{formatTanggal(p.tanggal)}</p>
                    {p.villa && <p className="text-xs text-gray-400 mt-0.5">{p.villa}</p>}
                  </div>
                  {badge && (
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.cls}`}>
                      {badge.label}
                    </span>
                  )}
                </div>
                <div className="flex gap-4 mt-3">
                  <div>
                    <p className="text-xs text-gray-400">Masuk</p>
                    <p className={`text-base font-bold ${p.waktu_masuk ? 'text-gray-800' : 'text-gray-300'}`}>
                      {p.waktu_masuk || '--:--'}
                    </p>
                  </div>
                  <div className="border-l border-gray-100 pl-4">
                    <p className="text-xs text-gray-400">Pulang</p>
                    <p className={`text-base font-bold ${p.waktu_pulang ? 'text-gray-800' : 'text-gray-300'}`}>
                      {p.waktu_pulang || '--:--'}
                    </p>
                  </div>
                  {(p.foto_masuk || p.foto_pulang) && (
                    <div className="ml-auto flex gap-2">
                      {photoSrc(p.foto_masuk) && (
                        <a href={photoSrc(p.foto_masuk)!} target="_blank" rel="noreferrer">
                          <img
                            src={photoSrc(p.foto_masuk)!}
                            alt="Foto masuk"
                            className="w-14 h-14 rounded-xl object-cover border border-gray-100"
                          />
                        </a>
                      )}
                      {photoSrc(p.foto_pulang) && (
                        <a href={photoSrc(p.foto_pulang)!} target="_blank" rel="noreferrer">
                          <img
                            src={photoSrc(p.foto_pulang)!}
                            alt="Foto pulang"
                            className="w-14 h-14 rounded-xl object-cover border border-gray-100"
                          />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </main>
    </div>
  )
}
