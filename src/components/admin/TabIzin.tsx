'use client'

import { useCallback, useEffect, useState } from 'react'
import { Kosong, Memuat, PanelJudul, PesanError } from './ui'
import { Ikon } from './Ikon'
import { formatTanggalPendek } from '@/lib/utils'

interface Izin {
  id: string
  staff_id: string
  nama_staff: string
  villa: string
  tanggal: string
  tanggal_selesai: string
  jenis: string
  keterangan: string
  status: 'menunggu' | 'disetujui' | 'ditolak'
  dibuat: string
}

const LABEL_JENIS: Record<string, { label: string; cls: string }> = {
  sakit: { label: 'Sakit', cls: 'bg-blue-50 text-blue-600 border-blue-100' },
  keperluan_keluarga: {
    label: 'Keperluan Keluarga',
    cls: 'bg-purple-50 text-purple-600 border-purple-100',
  },
  lainnya: { label: 'Lainnya', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
}

const FILTER: { key: Izin['status']; label: string }[] = [
  { key: 'menunggu', label: 'Menunggu' },
  { key: 'disetujui', label: 'Disetujui' },
  { key: 'ditolak', label: 'Ditolak' },
]

export default function TabIzin({
  onPerubahan,
}: {
  onPerubahan?: (jumlahMenunggu: number) => void
}) {
  const [status, setStatus] = useState<Izin['status']>('menunggu')
  const [data, setData] = useState<Izin[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [diproses, setDiproses] = useState<string | null>(null)

  const muat = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/izin?status=${status}`)
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error ?? 'Gagal memuat pengajuan izin')
      setData(Array.isArray(body) ? body : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengajuan izin')
      setData([])
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    muat()
  }, [muat])

  // Jumlah menunggu dipakai untuk badge di navigasi tab.
  useEffect(() => {
    if (!onPerubahan) return
    if (status === 'menunggu') {
      onPerubahan(data?.length ?? 0)
      return
    }
    fetch('/api/admin/izin?status=menunggu')
      .then(r => (r.ok ? r.json() : []))
      .then(d => onPerubahan(Array.isArray(d) ? d.length : 0))
      .catch(() => {})
  }, [status, data, onPerubahan])

  async function ubahStatus(id: string, baru: 'disetujui' | 'ditolak') {
    setDiproses(id)
    setError(null)
    try {
      const res = await fetch('/api/admin/izin', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: baru }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error ?? 'Gagal menyimpan keputusan')
      await muat()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan')
    } finally {
      setDiproses(null)
    }
  }

  const menunggu = data?.filter(i => i.status === 'menunggu').length ?? 0

  return (
    <div className="space-y-5">
      <PanelJudul
        judul="Pengajuan Izin"
        subjudul="Tinjau permohonan izin atau cuti dari staff."
        aksi={
          menunggu > 0 ? (
            <span className="bg-red-50 text-red-600 border border-red-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2">
              <Ikon nama="peringatan" className="w-3.5 h-3.5" />
              {menunggu} Permohonan Baru
            </span>
          ) : undefined
        }
      />

      {/* Filter status */}
      <div className="flex flex-wrap gap-2">
        {FILTER.map(f => {
          const aktif = status === f.key
          return (
            <button
              key={f.key}
              onClick={() => setStatus(f.key)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                aktif
                  ? 'bg-brand text-white border-brand shadow-sm'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-brand/40 hover:text-brand'
              }`}
            >
              {f.label}
            </button>
          )
        })}
      </div>

      {error && <PesanError pesan={error} />}
      {loading && !data && <Memuat />}

      {data && data.length === 0 && (
        <Kosong
          pesan={
            status === 'menunggu'
              ? 'Tidak ada pengajuan izin yang menunggu persetujuan.'
              : 'Tidak ada pengajuan izin pada kategori ini.'
          }
        />
      )}

      {data && data.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto scroll-halus">
            <table className="w-full text-left border-collapse text-sm min-w-[720px]">
              <thead className="bg-brand-light text-brand-dark text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4 font-bold">Staff &amp; Villa</th>
                  <th className="px-6 py-4 font-bold">Tanggal Izin</th>
                  <th className="px-6 py-4 font-bold">Jenis &amp; Keterangan</th>
                  <th className="px-6 py-4 font-bold text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.map(i => {
                  const jenis = LABEL_JENIS[i.jenis] ?? LABEL_JENIS.lainnya
                  const perluTindak = i.status === 'menunggu'
                  const sedang = diproses === i.id
                  return (
                    <tr key={i.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-800">{i.nama_staff}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{i.villa || '-'}</p>
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-700">
                        {formatTanggalPendek(i.tanggal)}
                        {i.tanggal_selesai && i.tanggal_selesai !== i.tanggal && (
                          <span className="text-gray-400">
                            {' '}s/d {formatTanggalPendek(i.tanggal_selesai)}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold mb-1.5 border ${jenis.cls}`}
                        >
                          {jenis.label}
                        </span>
                        <p className="text-gray-600 text-sm">{i.keterangan}</p>
                      </td>
                      <td className="px-6 py-4">
                        {perluTindak ? (
                          <div className="flex justify-center gap-2">
                            <button
                              onClick={() => ubahStatus(i.id, 'disetujui')}
                              disabled={sedang}
                              className="bg-brand hover:bg-brand-dark disabled:opacity-50 text-white px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                            >
                              <Ikon nama="cek" className="w-3 h-3" />
                              Setujui
                            </button>
                            <button
                              onClick={() => ubahStatus(i.id, 'ditolak')}
                              disabled={sedang}
                              className="bg-white border border-gray-200 text-gray-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 disabled:opacity-50 px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                            >
                              <Ikon nama="silang" className="w-3 h-3" />
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <div className="flex justify-center">
                            <span
                              className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                                i.status === 'disetujui'
                                  ? 'bg-green-50 text-green-700 border-green-100'
                                  : 'bg-gray-100 text-gray-600 border-gray-200'
                              }`}
                            >
                              {i.status === 'disetujui' ? 'Disetujui' : 'Ditolak'}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
