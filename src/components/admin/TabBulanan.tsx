'use client'

import { useMemo, useState } from 'react'
import { KartuRingkasan, Kosong, Memuat, PesanError } from './ui'
import { Grafik } from './grafik'
import { KalenderBulan, type SelKalender } from './kalender'
import { useRekap, type RekapBulanan, type StatistikStaffBulanan } from './useRekap'
import { namaBulan } from '@/lib/utils'

export default function TabBulanan() {
  const now = new Date()
  const [bulan, setBulan] = useState(now.getMonth() + 1)
  const [tahun, setTahun] = useState(now.getFullYear())
  const [villa, setVilla] = useState('semua')
  const [urut, setUrut] = useState<{ key: string; naik: boolean }>({ key: 'nama', naik: true })

  const { data, loading, error } = useRekap<RekapBulanan>(
    `/api/admin/rekap?tab=bulanan&bulan=${bulan}&tahun=${tahun}`,
  )

  const geserBulan = (n: number) => {
    let b = bulan + n
    let t = tahun
    if (b < 1) { b = 12; t -= 1 }
    if (b > 12) { b = 1; t += 1 }
    setBulan(b); setTahun(t)
  }

  const perStaff = useMemo(() => {
    const list = (data?.per_staff ?? []).filter(s => villa === 'semua' || s.villa === villa)
    const key = urut.key
    const f = (s: StatistikStaffBulanan) => {
      switch (key) {
        case 'hadir': return s.hadir
        case 'terlambat': return s.terlambat
        case 'alpha': return s.alpha
        case 'persen': return s.persen
        case 'skor': return s.skor
        case 'villa': return s.villa
        default: return s.nama
      }
    }
    return [...list].sort((a, b) => {
      const va = f(a), vb = f(b)
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'id')
      return urut.naik ? cmp : -cmp
    })
  }, [data, villa, urut])

  const toggle = (key: string) =>
    setUrut(prev => (prev.key === key ? { key, naik: !prev.naik } : { key, naik: true }))

  const selKalender = useMemo(() => {
    const m = new Map<string, SelKalender>()
    for (const t of data?.tren_harian ?? []) {
      m.set(t.tanggal, {
        tanggal: t.tanggal,
        persen: t.persen,
        adaData: true,
        detail: `${t.tanggal} — hadir ${t.hadir}, terlambat ${t.terlambat}, alpha ${t.alpha}`,
      })
    }
    return m
  }, [data])

  const grafik = useMemo(() => {
    const tren = data?.tren_harian ?? []
    return {
      type: 'line',
      data: {
        labels: tren.map(t => t.tanggal.slice(8)),
        datasets: [
          {
            label: 'Hadir',
            data: tren.map(t => t.hadir),
            borderColor: '#1A7B8B',
            backgroundColor: 'rgba(26,123,139,0.12)',
            fill: true,
            tension: 0.35,
            pointRadius: 2,
            borderWidth: 2,
          },
          {
            label: 'Terlambat',
            data: tren.map(t => t.terlambat),
            borderColor: '#ca8a04',
            backgroundColor: 'rgba(202,138,4,0.10)',
            tension: 0.35,
            pointRadius: 2,
            borderWidth: 2,
          },
          {
            label: 'Pulang Awal',
            data: tren.map(t => t.pulang_awal),
            borderColor: '#ea580c',
            borderDash: [4, 3],
            tension: 0.35,
            pointRadius: 0,
            borderWidth: 1.5,
          },
          {
            label: 'Alpha',
            data: tren.map(t => t.alpha),
            borderColor: '#dc2626',
            backgroundColor: 'rgba(220,38,38,0.08)',
            tension: 0.35,
            pointRadius: 2,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { bodyFont: { size: 11 }, titleFont: { size: 11 } },
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0, font: { size: 10 } } },
          x: { ticks: { maxTicksLimit: 16, font: { size: 10 } } },
        },
      },
    }
  }, [data])

  async function ekspor(format: 'csv' | 'sheets') {
    const res = await fetch('/api/admin/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jenis: 'bulanan', bulan, tahun, format }),
    })
    if (format === 'csv') {
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `rekap_bulanan_${bulan}_${tahun}.csv`
      a.click()
      URL.revokeObjectURL(url)
      return
    }
    const body = await res.json()
    if (body.url) window.open(body.url, '_blank')
  }

  const s = data?.statistik

  return (
    <div className="space-y-5">
      {/* Pemilih bulan */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl px-2 py-2 shadow-sm border border-gray-100">
        <button
          onClick={() => geserBulan(-1)}
          className="w-9 h-9 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 flex items-center justify-center"
          aria-label="Bulan sebelumnya"
        >
          ‹
        </button>
        <div className="flex-1 text-center">
          <p className="text-sm font-semibold text-gray-700">
            {namaBulan(bulan)} {tahun}
          </p>
        </div>
        <button
          onClick={() => geserBulan(1)}
          className="w-9 h-9 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 flex items-center justify-center"
          aria-label="Bulan berikutnya"
        >
          ›
        </button>
      </div>

      {error && <PesanError pesan={error} />}
      {loading && !data && <Memuat />}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
            <KartuRingkasan label="Total Presensi" value={s.total_presensi} tone="brand" ikon="dokumen" />
            <KartuRingkasan label="Rata-rata Kehadiran" value={`${s.rata_kehadiran}%`} tone="green" ikon="grafik" />
            <KartuRingkasan label="Ketepatan Waktu" value={`${s.ketepatan_waktu}%`} tone="amber" ikon="jam" />
            <KartuRingkasan label="Hari Kerja" value={s.hari_kerja} satuan="hr" tone="gray" ikon="kalender" />
            <KartuRingkasan
              label="Alpha Terbanyak"
              value={s.alpha_terbanyak?.jumlah ?? 0}
              satuan="kali"
              tone="red"
              ikon="peringatan"
            />
          </div>

          {s.alpha_terbanyak && (
            <p className="text-xs text-gray-400 -mt-3">
              Alpha terbanyak:{' '}
              <strong className="text-gray-600">{s.alpha_terbanyak.nama}</strong> ({s.alpha_terbanyak.jumlah} kali)
            </p>
          )}

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="font-bold text-gray-800 mb-4 text-lg">Tren Kehadiran Harian</h2>
            <Grafik config={grafik} tinggi={260} />
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="font-bold text-gray-800 mb-4 text-lg">Kalender Kehadiran Bulanan</h2>
            <KalenderBulan bulan={bulan} tahun={tahun} sel={selKalender} />
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-bold text-gray-800 text-lg">Rekap Bulanan Per Staff</h2>
              <select
                value={villa}
                onChange={e => setVilla(e.target.value)}
                className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              >
                <option value="semua">Semua Villa</option>
                {[...new Set((data?.per_staff ?? []).map(s2 => s2.villa).filter(Boolean))].map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            {perStaff.length === 0 ? (
              <Kosong pesan="Belum ada data bulan ini." />
            ) : (
              <div className="overflow-x-auto scroll-halus -mx-5 px-5">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-brand-light text-brand-dark text-xs uppercase tracking-wider">
                    <tr>
                      {[
                        { k: 'nama', l: 'Nama' },
                        { k: 'villa', l: 'Villa' },
                        { k: 'hadir', l: 'Hadir' },
                        { k: 'terlambat', l: 'Terlambat' },
                        { k: 'alpha', l: 'Alpha' },
                        { k: 'persen', l: '% Kehadiran' },
                        { k: 'skor', l: 'Skor' },
                      ].map(c => (
                        <th
                          key={c.k}
                          onClick={() => toggle(c.k)}
                          className="px-3 py-3 text-left whitespace-nowrap font-bold cursor-pointer select-none hover:text-brand"
                        >
                          {c.l}
                          {urut.key === c.k && <span className="ml-1">{urut.naik ? '▲' : '▼'}</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {perStaff.map(st => (
                      <tr
                        key={st.id}
                        className={
                          st.persen < 75
                            ? 'bg-red-50/60 hover:bg-red-50'
                            : st.persen < 85
                              ? 'bg-amber-50/60 hover:bg-amber-50'
                              : 'hover:bg-gray-50'
                        }
                      >
                        <td className="px-3 py-3 font-medium text-gray-800">{st.nama}</td>
                        <td className="px-3 py-3 text-gray-500">{st.villa || '-'}</td>
                        <td className="px-3 py-3 text-gray-700 tabular-nums">{st.hadir}</td>
                        <td className="px-3 py-3 text-gray-700 tabular-nums">{st.terlambat}</td>
                        <td className="px-3 py-3 text-gray-700 tabular-nums">{st.alpha}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <span className="w-14 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                              <span
                                className={`block h-full ${st.persen >= 85 ? 'bg-green-500' : st.persen >= 75 ? 'bg-amber-500' : 'bg-red-500'}`}
                                style={{ width: `${Math.min(100, st.persen)}%` }}
                              />
                            </span>
                            <span className="text-xs tabular-nums text-gray-600">{st.persen}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              st.skor >= 85
                                ? 'bg-green-100 text-green-700'
                                : st.skor >= 70
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-red-100 text-red-600'
                            }`}
                          >
                            {st.skor}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 no-print">
            <button
              onClick={() => ekspor('csv')}
              className="flex-1 min-w-[140px] py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-sm font-semibold transition-colors"
            >
              Export Excel
            </button>
            <button
              onClick={() => window.print()}
              className="flex-1 min-w-[140px] py-2.5 border border-gray-200 bg-white text-gray-600 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors"
            >
              Export PDF
            </button>
            <button
              onClick={() => ekspor('sheets')}
              className="flex-1 min-w-[140px] py-2.5 border border-gray-200 bg-white text-gray-600 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors"
            >
              Google Sheets
            </button>
          </div>
        </>
      )}
    </div>
  )
}
