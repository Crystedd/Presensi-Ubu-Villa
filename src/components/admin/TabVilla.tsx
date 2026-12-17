'use client'

import { useMemo, useState } from 'react'
import {
  KartuRingkasan,
  Kosong,
  Memuat,
  PanelJudul,
  PesanError,
  Pilih,
  TombolBrand,
} from './ui'
import { Grafik } from './grafik'
import { KalenderMini } from './kalender'
import { Ikon } from './Ikon'
import { useRekap } from './useRekap'
import { addDays, rentangBulan, todayWIB } from '@/lib/utils'

interface RingkasanVilla {
  villa: string
  pic: string
  total_staff: number
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  belum_absen: number
  persen: number
  skor: number
  hari_kerja: number
}

interface StaffVilla {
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

interface RekapVilla {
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

const PERIODE = [
  { key: 'minggu', label: 'Minggu Ini' },
  { key: 'bulan', label: 'Bulan Ini' },
  { key: '3bulan', label: '3 Bulan Terakhir' },
  { key: 'custom', label: 'Rentang Bebas' },
]

function badgePersen(persen: number): string {
  if (persen >= 90) return 'bg-brand text-white'
  if (persen >= 75) return 'bg-amber-500 text-white'
  return 'bg-red-500 text-white'
}

function hitungPeriode(
  periode: string,
  custom: { dari: string; sampai: string },
): { dari: string; sampai: string } {
  const hariIni = todayWIB()
  const [y, m] = hariIni.split('-').map(Number)
  if (periode === 'minggu') {
    const dt = new Date(Date.UTC(y, m - 1, Number(hariIni.slice(8))))
    const mundur = (dt.getUTCDay() + 6) % 7 // Senin sebagai awal minggu
    return { dari: addDays(hariIni, -mundur), sampai: hariIni }
  }
  if (periode === 'bulan') {
    return { dari: rentangBulan(m, y).dari, sampai: hariIni }
  }
  if (periode === '3bulan') {
    const dt = new Date(Date.UTC(y, m - 1 - 2, 1))
    return { dari: rentangBulan(dt.getUTCMonth() + 1, dt.getUTCFullYear()).dari, sampai: hariIni }
  }
  return custom
}

export default function TabVilla({
  onPilihStaff,
}: {
  onPilihStaff?: (staffId: string) => void
}) {
  const [periode, setPeriode] = useState('bulan')
  const [custom, setCustom] = useState({ dari: todayWIB(), sampai: todayWIB() })
  const [villaTerpilih, setVillaTerpilih] = useState<string | null>(null)

  const { dari, sampai } = useMemo(
    () => hitungPeriode(periode, custom),
    [periode, custom],
  )

  const {
    data: daftar,
    loading,
    error,
  } = useRekap<RingkasanVilla[]>(
    villaTerpilih
      ? null
      : `/api/admin/rekap?tab=villa-daftar&dari=${dari}&sampai=${sampai}`,
  )

  const {
    data: detail,
    loading: loadingDetail,
    error: errorDetail,
  } = useRekap<RekapVilla>(
    villaTerpilih
      ? `/api/admin/rekap?tab=villa&villa=${encodeURIComponent(villaTerpilih)}&dari=${dari}&sampai=${sampai}`
      : null,
  )

  const grafik = useMemo(() => {
    const staff = detail?.per_staff ?? []
    return {
      type: 'bar',
      data: {
        labels: staff.map(s => s.nama),
        datasets: [
          {
            label: '% Kehadiran',
            data: staff.map(s => s.persen),
            backgroundColor: staff.map(s =>
              s.persen >= 90 ? '#1A7B8B' : s.persen >= 75 ? '#ca8a04' : '#dc2626',
            ),
            borderRadius: 4,
            barThickness: 16,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { bodyFont: { size: 11 }, titleFont: { size: 11 } },
        },
        scales: {
          x: { beginAtZero: true, max: 100, ticks: { font: { size: 10 } } },
          y: { ticks: { font: { size: 10 } } },
        },
      },
    }
  }, [detail])

  return (
    <div className="space-y-5">
      {/* Filter villa & periode */}
      <PanelJudul
        judul="Rekap Performa Villa"
        subjudul="Pantau performa kehadiran staff per lokasi."
        aksi={
          <>
            <Pilih nilai={periode} onGanti={setPeriode} className="text-sm">
              {PERIODE.map(p => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </Pilih>
          </>
        }
      />

      {periode === 'custom' && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex flex-col sm:flex-row gap-3">
          <label className="flex-1">
            <span className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1.5">
              Dari tanggal
            </span>
            <input
              type="date"
              value={custom.dari}
              max={custom.sampai}
              onChange={e => setCustom(c => ({ ...c, dari: e.target.value }))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
          </label>
          <label className="flex-1">
            <span className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1.5">
              Sampai tanggal
            </span>
            <input
              type="date"
              value={custom.sampai}
              min={custom.dari}
              onChange={e => setCustom(c => ({ ...c, sampai: e.target.value }))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
          </label>
        </div>
      )}

      {error && <PesanError pesan={error} />}
      {loading && !daftar && <Memuat />}

      {/* Grid kartu villa */}
      {!villaTerpilih && (
        <>
          {daftar && daftar.length === 0 ? (
            <Kosong pesan="Belum ada data villa untuk periode ini." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {(daftar ?? []).map(v => (
                <div
                  key={v.villa}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
                >
                  <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-brand-light to-white flex items-center justify-between gap-2">
                    <h3 className="font-bold text-brand-dark text-lg flex items-center gap-2 min-w-0 truncate">
                      <Ikon nama="villa" className="w-5 h-5 text-brand shrink-0" />
                      {v.villa}
                    </h3>
                    <span className={`${badgePersen(v.persen)} text-xs px-2.5 py-1 rounded-md font-bold shadow-sm shrink-0`}>
                      {v.persen}% Hadir
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                      <span className="text-gray-500 font-medium">Jumlah Staff:</span>
                      <span className="font-bold text-gray-800">{v.total_staff} Orang</span>
                    </div>
                    <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                      <span className="text-gray-500 font-medium">Total Terlambat:</span>
                      <span className="font-bold text-amber-600">{v.terlambat} Hari</span>
                    </div>
                    <div className="flex justify-between items-center text-sm pb-2">
                      <span className="text-gray-500 font-medium">Total Alpha/Izin:</span>
                      <span className="font-bold text-gray-800">{v.alpha} Hari</span>
                    </div>
                    <button
                      onClick={() => setVillaTerpilih(v.villa)}
                      className="w-full mt-2 bg-gray-50 text-brand-dark border border-gray-200 py-2.5 rounded-xl text-sm font-bold hover:bg-brand hover:text-white hover:border-brand transition-colors flex justify-center items-center gap-2"
                    >
                      Lihat Detail
                      <Ikon nama="panahKanan" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Detail villa */}
      {villaTerpilih && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setVillaTerpilih(null)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-dark"
            >
              <Ikon nama="panahKiri" className="w-4 h-4" />
              Semua Villa
            </button>
            <span className="text-gray-300">/</span>
            <span className="inline-flex items-center gap-2 text-lg font-bold text-brand-dark">
              <Ikon nama="villa" className="w-5 h-5 text-brand" />
              {villaTerpilih}
            </span>
          </div>

          {errorDetail && <PesanError pesan={errorDetail} />}
          {loadingDetail && !detail && <Memuat />}

          {detail && (
            <>
              <p className="text-sm text-gray-500">
                PIC: <strong className="text-gray-700">{detail.pic}</strong> ·{' '}
                {detail.statistik.hari_kerja} hari kerja
              </p>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <KartuRingkasan
                  label="Tingkat Kehadiran"
                  value={`${detail.statistik.persen}%`}
                  tone="brand"
                  ikon="grafik"
                />
                <KartuRingkasan
                  label="Total Terlambat"
                  value={detail.statistik.terlambat}
                  satuan="kali"
                  tone="amber"
                  ikon="jam"
                />
                <KartuRingkasan
                  label="Total Alpha"
                  value={detail.statistik.alpha}
                  satuan="kali"
                  tone="red"
                  ikon="silangLingkar"
                />
                <KartuRingkasan
                  label="Skor Villa"
                  value={detail.statistik.skor}
                  satuan="/100"
                  tone="green"
                  ikon="bintang"
                />
              </div>

              <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
                <h3 className="font-bold text-gray-800 mb-4 text-lg">
                  Kehadiran Per Staff
                </h3>
                <Grafik config={grafik} tinggi={Math.max(180, detail.per_staff.length * 30)} />
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-5 border-b border-gray-100">
                  <h3 className="font-bold text-gray-800 text-lg">
                    Rincian Staff {villaTerpilih}
                  </h3>
                </div>
                <div className="overflow-x-auto scroll-halus">
                  <table className="w-full text-sm min-w-[720px]">
                    <thead className="bg-brand-light text-brand-dark text-xs uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3 text-left font-bold">Nama</th>
                        <th className="px-4 py-3 text-left font-bold">Hadir</th>
                        <th className="px-4 py-3 text-left font-bold">Terlambat</th>
                        <th className="px-4 py-3 text-left font-bold">Alpha</th>
                        <th className="px-4 py-3 text-left font-bold">Rata Jam Masuk</th>
                        <th className="px-4 py-3 text-left font-bold">Skor</th>
                        <th className="px-4 py-3 text-left font-bold">Riwayat</th>
                        <th className="px-4 py-3 text-left font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {detail.per_staff.map(s => (
                        <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3 font-semibold text-gray-800">{s.nama}</td>
                          <td className="px-4 py-3 text-gray-700 tabular-nums">{s.hadir}</td>
                          <td className="px-4 py-3 text-amber-600 tabular-nums">{s.terlambat}</td>
                          <td className="px-4 py-3 text-red-600 tabular-nums">{s.alpha}</td>
                          <td className="px-4 py-3 text-gray-700 tabular-nums">
                            {s.rata_jam_masuk || '-'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                s.skor >= 85
                                  ? 'bg-green-100 text-green-700'
                                  : s.skor >= 70
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-red-100 text-red-600'
                              }`}
                            >
                              {s.skor}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <KalenderMini hari={s.riwayat} />
                          </td>
                          <td className="px-4 py-3">
                            <TombolBrand
                              onClick={() => onPilihStaff?.(s.id)}
                              className="!px-3 !py-1.5 !text-xs"
                            >
                              Lihat Profil
                            </TombolBrand>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
