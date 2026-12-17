'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BadgeStatus,
  KartuRingkasan,
  KepalaKolom,
  KolomCari,
  Kosong,
  Memuat,
  Modal,
  ModalFoto,
  Pagination,
  PanelJudul,
  PesanError,
  Pilih,
  Tabel,
  type Kolom,
} from './ui'
import { Grafik } from './grafik'
import { Ikon } from './Ikon'
import { KalenderStatus, type SelStatus } from './kalender'
import {
  useRekap,
  type Meta,
  type PerformaIndividu,
  type RiwayatIndividu,
} from './useRekap'
import {
  formatDurasi,
  formatTanggal,
  formatTanggalPendek,
  namaBulan,
  photoSrc,
  toMinutes,
} from '@/lib/utils'

const LABEL: Record<string, string> = {
  hadir: 'Hadir',
  terlambat: 'Terlambat',
  pulang_awal: 'Pulang Awal',
  alpha: 'Alpha',
  belum_absen: 'Belum Absen',
}

function initials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

/** Tanggal bergabung bisa berupa ISO atau bebas — format hanya bila ISO. */
function tanggalBergabung(nilai: string): string {
  const iso = nilai.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? formatTanggalPendek(iso) : nilai || '-'
}

export default function TabIndividu({ staffIdAwal }: { staffIdAwal?: string }) {
  const now = new Date()
  const [staffId, setStaffId] = useState(staffIdAwal ?? '')
  const [cari, setCari] = useState('')
  const [bulan, setBulan] = useState(now.getMonth() + 1)
  const [tahun, setTahun] = useState(now.getFullYear())
  const [halaman, setHalaman] = useState(1)
  const [urut, setUrut] = useState<{ key: string; naik: boolean }>({
    key: 'tanggal',
    naik: false,
  })
  const [hariDipilih, setHariDipilih] = useState<RiwayatIndividu | null>(null)
  const [foto, setFoto] = useState<RiwayatIndividu | null>(null)

  const { data: meta } = useRekap<Meta>('/api/admin/rekap?tab=meta')
  const { data, loading, error } = useRekap<PerformaIndividu>(
    staffId
      ? `/api/admin/rekap?tab=individu&staff_id=${encodeURIComponent(
          staffId,
        )}&bulan=${bulan}&tahun=${tahun}`
      : null,
  )

  useEffect(() => {
    setHalaman(1)
  }, [staffId, bulan, tahun])

  const batasJam = meta?.pengaturan?.jam_masuk_batas ?? '08:00'

  const daftarStaff = useMemo(() => {
    const list = meta?.staff ?? []
    const s = cari.trim().toLowerCase()
    if (!s) return list
    return list.filter(
      x =>
        x.nama.toLowerCase().includes(s) ||
        (x.villa ?? '').toLowerCase().includes(s),
    )
  }, [meta, cari])

  const geserBulan = (n: number) => {
    let b = bulan + n
    let t = tahun
    if (b < 1) {
      b = 12
      t -= 1
    }
    if (b > 12) {
      b = 1
      t += 1
    }
    setBulan(b)
    setTahun(t)
  }

  const profil = data?.profil
  const stat = data?.statistik
  const riwayat = useMemo(() => data?.riwayat ?? [], [data])

  // ── Tabel riwayat ─────────────────────────────────────────────────────────
  const kolom: Kolom<RiwayatIndividu>[] = useMemo(
    () => [
      {
        key: 'tanggal',
        label: 'Tanggal',
        sort: r => r.tanggal,
        render: r => (
          <span className="font-medium text-gray-800 whitespace-nowrap">
            {formatTanggalPendek(r.tanggal)}
          </span>
        ),
      },
      {
        key: 'masuk',
        label: 'Jam Masuk',
        sort: r => r.jam_masuk || '99:99',
        render: r => (
          <span className="tabular-nums text-gray-700">{r.jam_masuk || '-'}</span>
        ),
      },
      {
        key: 'pulang',
        label: 'Jam Pulang',
        sort: r => r.jam_pulang || '99:99',
        render: r => (
          <span className="tabular-nums text-gray-700">{r.jam_pulang || '-'}</span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        sort: r => r.status,
        render: r => <BadgeStatus status={r.status} label={LABEL[r.status]} />,
      },
      {
        key: 'keterangan',
        label: 'Keterangan',
        sort: r => r.menit_terlambat,
        render: r =>
          r.menit_terlambat > 0 ? (
            <span className="text-amber-600 font-medium whitespace-nowrap">
              {r.menit_terlambat} menit
            </span>
          ) : (
            <span className="text-gray-400">-</span>
          ),
      },
      {
        key: 'foto',
        label: 'Foto',
        render: r => {
          const m = photoSrc(r.foto_masuk)
          const p = photoSrc(r.foto_pulang)
          if (!m && !p) return <span className="text-xs text-gray-300">-</span>
          return (
            <div className="flex gap-1.5">
              {m && (
                <button onClick={() => setFoto(r)} aria-label="Foto masuk">
                  <img
                    src={m}
                    alt="Foto masuk"
                    className="w-9 h-9 rounded-lg object-cover border border-gray-100"
                  />
                </button>
              )}
              {p && (
                <button onClick={() => setFoto(r)} aria-label="Foto pulang">
                  <img
                    src={p}
                    alt="Foto pulang"
                    className="w-9 h-9 rounded-lg object-cover border border-gray-100"
                  />
                </button>
              )}
            </div>
          )
        },
      },
    ],
    [],
  )

  const toggle = (key: string) =>
    setUrut(prev => (prev.key === key ? { key, naik: !prev.naik } : { key, naik: true }))

  const terurut = useMemo(() => {
    const k = kolom.find(c => c.key === urut.key)
    if (!k?.sort) return riwayat
    const f = k.sort
    return [...riwayat].sort((a, b) => {
      const va = f(a)
      const vb = f(b)
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'id')
      return urut.naik ? cmp : -cmp
    })
  }, [riwayat, urut, kolom])

  const perHalaman = 15
  const totalHalaman = Math.max(1, Math.ceil(terurut.length / perHalaman))
  const halamanAman = Math.min(halaman, totalHalaman)
  const barisHalaman = terurut.slice(
    (halamanAman - 1) * perHalaman,
    halamanAman * perHalaman,
  )

  // ── Kalender status ───────────────────────────────────────────────────────
  const selKalender = useMemo(() => {
    const m = new Map<string, SelStatus>()
    for (const r of riwayat) {
      m.set(r.tanggal, {
        tanggal: r.tanggal,
        status: r.status,
        detail: `${formatTanggal(r.tanggal)} — ${LABEL[r.status] ?? r.status}${
          r.jam_masuk ? ` · masuk ${r.jam_masuk}` : ''
        }`,
      })
    }
    return m
  }, [riwayat])

  const pilihHari = (s: SelStatus) => {
    const found = riwayat.find(r => r.tanggal === s.tanggal) ?? null
    setHariDipilih(found)
  }

  // ── Grafik jam masuk (scatter + garis batas) ─────────────────────────────
  const grafikMasuk = useMemo(() => {
    const batas = toMinutes(batasJam)
    const titik = riwayat
      .filter(r => Number.isFinite(toMinutes(r.jam_masuk)))
      .map(r => ({
        x: Number(r.tanggal.slice(-2)),
        y: toMinutes(r.jam_masuk),
      }))
    const nilai = [...titik.map(t => t.y), batas].filter(v => Number.isFinite(v))
    const minV = nilai.length ? Math.min(...nilai) : 6 * 60
    const maxV = nilai.length ? Math.max(...nilai) : 10 * 60
    const hariTerakhir = new Date(tahun, bulan, 0).getDate()

    return {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Jam masuk',
            data: titik,
            backgroundColor: titik.map(p => (p.y > batas ? '#ca8a04' : '#16a34a')),
            borderColor: titik.map(p => (p.y > batas ? '#ca8a04' : '#16a34a')),
            pointRadius: 5,
            pointHoverRadius: 7,
            showLine: false,
          },
          {
            label: `Batas masuk ${batasJam}`,
            type: 'line',
            data: [
              { x: 1, y: batas },
              { x: hariTerakhir, y: batas },
            ],
            borderColor: '#dc2626',
            borderDash: [6, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: true },
        plugins: {
          legend: { labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: {
            callbacks: {
              label: (ctx: {
                dataset: { label?: string }
                parsed: { x: number; y: number }
              }) => {
                const menit = Math.round(ctx.parsed.y)
                const jam = `${String(Math.floor(menit / 60)).padStart(2, '0')}:${String(
                  menit % 60,
                ).padStart(2, '0')}`
                return ctx.dataset.label === 'Jam masuk'
                  ? `Tanggal ${ctx.parsed.x} — ${jam}`
                  : (ctx.dataset.label ?? '')
              },
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: 1,
            max: hariTerakhir,
            ticks: { font: { size: 10 }, stepSize: 5 },
            title: { display: true, text: 'Tanggal', font: { size: 10 } },
          },
          y: {
            min: Math.floor((minV - 30) / 15) * 15,
            max: Math.ceil((maxV + 30) / 15) * 15,
            ticks: {
              font: { size: 10 },
              callback: (v: number) =>
                `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(
                  v % 60,
                ).padStart(2, '0')}`,
            },
          },
        },
      },
    }
  }, [riwayat, batasJam, bulan, tahun])

  // ── Grafik tren skor ──────────────────────────────────────────────────────
  const grafikSkor = useMemo(() => {
    const tren = data?.tren_skor ?? []
    return {
      type: 'bar',
      data: {
        labels: tren.map(t => t.label),
        datasets: [
          {
            label: 'Skor',
            data: tren.map(t => t.skor),
            backgroundColor: '#1A7B8B',
            borderRadius: 6,
            maxBarThickness: 46,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { bodyFont: { size: 11 }, titleFont: { size: 11 } },
        },
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
            ticks: { precision: 0, font: { size: 10 } },
          },
          x: { ticks: { font: { size: 10 } } },
        },
      },
    }
  }, [data])

  return (
    <div className="space-y-5">
      {/* Pemilih staff & periode */}
      <PanelJudul
        judul="Performa Individu"
        subjudul="Pilih staff untuk melihat profil dan riwayat kehadiran."
        aksi={
          <div className="flex items-center gap-2">
            <button
              onClick={() => geserBulan(-1)}
              className="w-9 h-9 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 flex items-center justify-center"
              aria-label="Bulan sebelumnya"
            >
              <Ikon nama="panahKiri" className="w-4 h-4" />
            </button>
            <div className="min-w-[120px] text-center text-sm font-semibold text-gray-700">
              {namaBulan(bulan)} {tahun}
            </div>
            <button
              onClick={() => geserBulan(1)}
              className="w-9 h-9 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 flex items-center justify-center"
              aria-label="Bulan berikutnya"
            >
              <Ikon nama="panahKanan" className="w-4 h-4" />
            </button>
          </div>
        }
      />

      <div className="flex flex-col sm:flex-row gap-2">
        <KolomCari
          nilai={cari}
          onGanti={setCari}
          placeholder="Cari nama staff..."
          className="flex-1"
        />
        <Pilih
          nilai={staffId}
          onGanti={v => setStaffId(v)}
          className="sm:w-72"
        >
          <option value="">— Pilih staff —</option>
          {daftarStaff.map(s => (
            <option key={s.id} value={s.id}>
              {s.nama} · {s.villa || '-'}
            </option>
          ))}
        </Pilih>
      </div>

      {!staffId && (
        <Kosong pesan="Belum ada staff yang dipilih. Gunakan kolom pencarian di atas untuk memilih staff dan melihat performa individu." />
      )}

      {error && <PesanError pesan={error} />}
      {loading && !data && <Memuat />}

      {staffId && profil && stat && (
        <>
          {/* Kartu profil */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-brand-light text-brand border border-brand/20 flex items-center justify-center font-bold text-xl shrink-0">
                {initials(profil.nama)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-gray-800">{profil.nama}</h3>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md border ${
                      profil.aktif
                        ? 'bg-green-50 text-green-700 border-green-100'
                        : 'bg-gray-100 text-gray-600 border-gray-200'
                    }`}
                  >
                    <span aria-hidden>{profil.aktif ? '✅' : '⬜'}</span>
                    {profil.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="text-sm text-brand font-medium mt-0.5">{profil.role}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 mt-2 text-xs text-gray-500">
                  <span className="flex items-center gap-1.5">
                    <Ikon nama="villa" className="w-3.5 h-3.5 text-brand/60" />
                    {profil.villa || '-'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Ikon nama="pengguna" className="w-3.5 h-3.5 text-brand/60" />
                    {profil.hp || '-'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Ikon nama="kalender" className="w-3.5 h-3.5 text-brand/60" />
                    Bergabung {tanggalBergabung(profil.bergabung)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Statistik periode */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <KartuRingkasan
              label="Hadir"
              value={stat.hadir}
              satuan="hr"
              tone="green"
              ikon="cekLingkar"
            />
            <KartuRingkasan
              label="Terlambat"
              value={stat.terlambat}
              satuan="hr"
              tone="amber"
              ikon="jam"
            />
            <KartuRingkasan
              label="Alpha"
              value={stat.alpha}
              satuan="hr"
              tone="red"
              ikon="silangLingkar"
            />
            <KartuRingkasan
              label="Pulang Awal"
              value={stat.pulang_awal}
              satuan="hr"
              tone="orange"
              ikon="panahMasuk"
            />
            <KartuRingkasan
              label="Rata-rata Jam Masuk"
              value={stat.rata_jam_masuk}
              tone="brand"
              ikon="jam"
            />
            <KartuRingkasan
              label="Skor"
              value={stat.skor}
              satuan="/100"
              tone="brand"
              ikon="bintang"
            />
          </div>

          {/* Grafik jam masuk */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="text-lg font-bold text-gray-800 mb-1">Grafik Jam Masuk</h2>
            <p className="text-xs text-gray-400 mb-4">
              Titik di atas garis merah = terlambat (batas {batasJam}). Sumbu Y
              menampilkan jam masuk.
            </p>
            <Grafik config={grafikMasuk} tinggi={260} />
          </div>

          {/* Kalender status */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="text-lg font-bold text-gray-800 mb-4">
              Kalender Kehadiran — {namaBulan(bulan)} {tahun}
            </h2>
            <KalenderStatus
              bulan={bulan}
              tahun={tahun}
              sel={selKalender}
              onPilih={pilihHari}
            />
          </div>

          {/* Riwayat lengkap */}
          <PanelJudul judul="Riwayat Lengkap" subjudul={`${riwayat.length} hari pada ${namaBulan(bulan)} ${tahun}`} />

          {barisHalaman.length === 0 ? (
            <Kosong pesan="Belum ada riwayat kehadiran pada periode ini." />
          ) : (
            <>
              <Tabel kolom={kolom as unknown as Kolom<unknown>[]}>
                <KepalaKolom kolom={kolom} toggle={toggle} urut={urut} />
                <tbody className="divide-y divide-gray-100">
                  {barisHalaman.map(r => (
                    <tr
                      key={r.tanggal}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-3 py-3">{kolom[0].render(r)}</td>
                      <td className="px-3 py-3">{kolom[1].render(r)}</td>
                      <td className="px-3 py-3">{kolom[2].render(r)}</td>
                      <td className="px-3 py-3">{kolom[3].render(r)}</td>
                      <td className="px-3 py-3">{kolom[4].render(r)}</td>
                      <td className="px-3 py-3">{kolom[5].render(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </Tabel>

              <Pagination
                halaman={halamanAman}
                totalHalaman={totalHalaman}
                onGanti={setHalaman}
                total={terurut.length}
              />
            </>
          )}

          {/* Tren skor */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="text-lg font-bold text-gray-800 mb-4">
              Tren Skor 6 Bulan Terakhir
            </h2>
            <Grafik config={grafikSkor} tinggi={240} />
          </div>
        </>
      )}

      {/* Detail satu hari */}
      <Modal
        buka={!!hariDipilih}
        onClose={() => setHariDipilih(null)}
        judul={hariDipilih ? formatTanggal(hariDipilih.tanggal) : ''}
      >
        {hariDipilih && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-[11px] text-gray-400 font-medium">Masuk</p>
                <p className="text-base font-bold text-gray-800 tabular-nums mt-0.5">
                  {hariDipilih.jam_masuk || '-'}
                </p>
              </div>
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-[11px] text-gray-400 font-medium">Pulang</p>
                <p className="text-base font-bold text-gray-800 tabular-nums mt-0.5">
                  {hariDipilih.jam_pulang || '-'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <BadgeStatus
                status={hariDipilih.status}
                label={LABEL[hariDipilih.status]}
              />
              <span className="text-xs text-gray-500">
                Durasi: {formatDurasi(hariDipilih.durasi)}
              </span>
              {hariDipilih.menit_terlambat > 0 && (
                <span className="text-xs text-amber-600 font-medium">
                  Terlambat {hariDipilih.menit_terlambat} menit
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Foto Masuk', src: photoSrc(hariDipilih.foto_masuk) },
                { label: 'Foto Pulang', src: photoSrc(hariDipilih.foto_pulang) },
              ].map(k => (
                <div key={k.label} className="text-center">
                  <p className="text-xs font-semibold text-gray-600 mb-1.5">
                    {k.label}
                  </p>
                  {k.src ? (
                    <a href={k.src} target="_blank" rel="noreferrer">
                      <img
                        src={k.src}
                        alt={k.label}
                        className="w-full aspect-[3/4] object-cover rounded-xl border border-gray-100"
                      />
                    </a>
                  ) : (
                    <div className="w-full aspect-[3/4] rounded-xl bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-xs text-gray-300">
                      Tidak ada
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <ModalFoto
        buka={!!foto}
        onClose={() => setFoto(null)}
        nama={profil?.nama ?? ''}
        tanggal={foto ? formatTanggal(foto.tanggal) : ''}
        fotoMasuk={foto?.foto_masuk}
        fotoPulang={foto?.foto_pulang}
        jamMasuk={foto?.jam_masuk}
        jamPulang={foto?.jam_pulang}
      />
    </div>
  )
}
