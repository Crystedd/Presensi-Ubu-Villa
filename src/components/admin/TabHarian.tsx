'use client'

import { useMemo, useState } from 'react'
import {
  BadgeStatus,
  KartuRingkasan,
  KepalaKolom,
  Kosong,
  Memuat,
  ModalFoto,
  Pagination,
  PemilihTanggal,
  ProgressBar,
  PesanError,
  Tabel,
  type Kolom,
} from './ui'
import { useRekap, type BarisHarian, type RekapHarian } from './useRekap'
import { formatTanggal, photoSrc, todayWIB } from '@/lib/utils'
import type { AuditRow } from './AdminDashboard'

const LABEL: Record<string, string> = {
  hadir: 'Hadir',
  terlambat: 'Terlambat',
  pulang_awal: 'Pulang Awal',
  alpha: 'Alpha',
  belum_absen: 'Belum Absen',
}

export default function TabHarian({ audit }: { audit: AuditRow[] }) {
  const [tanggal, setTanggal] = useState(todayWIB())
  const [villa, setVilla] = useState('semua')
  const [cari, setCari] = useState('')
  const [kategori, setKategori] = useState<string | null>(null)
  const [halaman, setHalaman] = useState(1)
  const [bukaVilla, setBukaVilla] = useState<string | null>(null)
  const [foto, setFoto] = useState<BarisHarian | null>(null)

  const { data, loading, error } = useRekap<RekapHarian>(
    `/api/admin/rekap?tab=harian&tanggal=${tanggal}`,
  )

  const kolom: Kolom<BarisHarian>[] = useMemo(
    () => [
      {
        key: 'nama',
        label: 'Nama',
        sort: r => r.nama,
        render: r => <span className="font-medium text-gray-800">{r.nama}</span>,
      },
      { key: 'villa', label: 'Villa', sort: r => r.villa, render: r => r.villa || '-' },
      {
        key: 'masuk',
        label: 'Jam Masuk',
        sort: r => r.jam_masuk || '99:99',
        render: r => (
          <span className="tabular-nums">
            {r.jam_masuk || '-'}
            {r.menit_terlambat > 0 && (
              <span className="text-[10px] text-amber-600"> +{r.menit_terlambat}m</span>
            )}
          </span>
        ),
      },
      {
        key: 'pulang',
        label: 'Jam Pulang',
        sort: r => r.jam_pulang || '99:99',
        render: r => <span className="tabular-nums">{r.jam_pulang || '-'}</span>,
      },
      {
        key: 'status',
        label: 'Status',
        sort: r => r.kategori,
        render: r => <BadgeStatus status={r.kategori} label={LABEL[r.kategori]} />,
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

  const [urut, setUrut] = useState<{ key: string; naik: boolean }>({
    key: 'nama',
    naik: true,
  })
  const toggle = (key: string) =>
    setUrut(prev => (prev.key === key ? { key, naik: !prev.naik } : { key, naik: true }))

  const daftar = useMemo(() => {
    const semua = data?.daftar ?? []
    const s = cari.trim().toLowerCase()
    const filtered = semua.filter(r => {
      if (villa !== 'semua' && r.villa !== villa) return false
      if (kategori && r.kategori !== kategori) return false
      if (s && !r.nama.toLowerCase().includes(s) && !r.villa.toLowerCase().includes(s))
        return false
      return true
    })
    const k = kolom.find(c => c.key === urut.key)
    if (!k?.sort) return filtered
    const f = k.sort
    return [...filtered].sort((a, b) => {
      const va = f(a)
      const vb = f(b)
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'id')
      return urut.naik ? cmp : -cmp
    })
  }, [data, villa, cari, kategori, urut, kolom])

  const perHalaman = 20
  const totalHalaman = Math.max(1, Math.ceil(daftar.length / perHalaman))
  const halamanAman = Math.min(halaman, totalHalaman)
  const barisHalaman = daftar.slice(
    (halamanAman - 1) * perHalaman,
    halamanAman * perHalaman,
  )

  const daftarVilla = useMemo(
    () => [...new Set((data?.daftar ?? []).map(r => r.villa || '—'))].sort(),
    [data],
  )

  const r = data?.ringkasan
  const hadirTotal = r ? r.hadir + r.terlambat + r.pulang_awal : 0
  const persenHadir = r && r.total ? Math.round((hadirTotal / r.total) * 100) : 0

  const setFilterKategori = (k: string | null) => {
    setKategori(prev => (prev === k ? null : k))
    setHalaman(1)
  }

  return (
    <div className="space-y-5">
      <PemilihTanggal nilai={tanggal} onGanti={v => { setTanggal(v); setHalaman(1) }} label={formatTanggal(tanggal)} />

      {error && <PesanError pesan={error} />}
      {loading && !data && <Memuat />}

      {r && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KartuRingkasan
              label="Hadir"
              value={r.hadir}
              satuan="staff"
              tone="green"
              ikon="cekLingkar"
              aktif={kategori === 'hadir'}
              onClick={() => setFilterKategori('hadir')}
            />
            <KartuRingkasan
              label="Terlambat"
              value={r.terlambat}
              satuan="staff"
              tone="amber"
              ikon="jam"
              aktif={kategori === 'terlambat'}
              onClick={() => setFilterKategori('terlambat')}
            />
            <KartuRingkasan
              label="Izin / Alpha"
              value={r.alpha}
              satuan="staff"
              tone="red"
              ikon="silangLingkar"
              aktif={kategori === 'alpha'}
              onClick={() => setFilterKategori('alpha')}
            />
            <KartuRingkasan
              label="Belum Absen"
              value={r.belum_absen}
              satuan="staff"
              tone="gray"
              ikon="tanyaLingkar"
              aktif={kategori === 'belum_absen'}
              onClick={() => setFilterKategori('belum_absen')}
            />
          </div>

          <ProgressBar
            label="Tingkat Kehadiran"
            value={persenHadir}
            detail={`${hadirTotal} dari ${r.total} staff (${r.pulang_awal} pulang awal)`}
          />

          {/* Filter bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={cari}
              onChange={e => { setCari(e.target.value); setHalaman(1) }}
              placeholder="Cari nama staff..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors"
            />
            <select
              value={villa}
              onChange={e => { setVilla(e.target.value); setHalaman(1) }}
              className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 sm:max-w-[220px]"
            >
              <option value="semua">Semua Villa</option>
              {daftarVilla.map(v => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {kategori && (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>Filter: <strong>{LABEL[kategori]}</strong></span>
              <button onClick={() => setKategori(null)} className="text-brand hover:underline">
                reset
              </button>
            </div>
          )}

          {barisHalaman.length === 0 ? (
            <Kosong pesan="Tidak ada data untuk filter ini." />
          ) : (
            <>
              <Tabel kolom={kolom}>
                <KepalaKolom kolom={kolom} toggle={toggle} urut={urut} />
                <tbody className="divide-y divide-gray-100">
                  {barisHalaman.map(r2 => (
                    <tr key={`${r2.staff_id}-${r2.tanggal}`} className="hover:bg-gray-50 transition-colors">
                      <td className="px-3 py-3">{kolom[0].render(r2)}</td>
                      <td className="px-3 py-3 text-gray-500">{r2.villa || '-'}</td>
                      <td className="px-3 py-3 text-gray-700">
                        {r2.jam_masuk || '-'}
                        {r2.menit_terlambat > 0 && (
                          <span className="text-[10px] text-amber-600"> +{r2.menit_terlambat}m</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-gray-700 tabular-nums">{r2.jam_pulang || '-'}</td>
                      <td className="px-3 py-3">
                        <BadgeStatus status={r2.kategori} label={LABEL[r2.kategori]} />
                      </td>
                      <td className="px-3 py-3">{kolom[5].render(r2)}</td>
                    </tr>
                  ))}
                </tbody>
              </Tabel>

              <Pagination
                halaman={halamanAman}
                totalHalaman={totalHalaman}
                onGanti={setHalaman}
                total={daftar.length}
              />
            </>
          )}

          {/* Rekap per villa (accordion) */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-800">Rekap Per Villa</h2>
            </div>
            <div className="divide-y divide-gray-100">
              {(data?.per_villa ?? []).map(v => (
                <div key={v.villa}>
                  <button
                    onClick={() => setBukaVilla(prev => (prev === v.villa ? null : v.villa))}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-50"
                  >
                    <span className="text-gray-400 text-xs w-3">
                      {bukaVilla === v.villa ? '▼' : '▶'}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-gray-800 truncate">
                        {v.villa}
                      </span>
                      <span className="block text-[11px] text-gray-400">
                        {v.hadir}/{v.total_staff} hadir
                      </span>
                    </span>
                    <span className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden shrink-0">
                      <span
                        className={`block h-full rounded-full ${
                          v.persen >= 90 ? 'bg-green-500' : v.persen >= 75 ? 'bg-amber-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${v.persen}%` }}
                      />
                    </span>
                    <span className="text-xs font-semibold text-gray-500 w-9 text-right">
                      {v.persen}%
                    </span>
                  </button>
                  {bukaVilla === v.villa && (
                    <div className="px-4 pb-3 pt-1 bg-gray-50/50 space-y-1.5">
                      {v.detail.map(d => (
                        <div key={d.staff_id} className="flex items-center gap-2 text-xs">
                          <span className="flex-1 truncate text-gray-700">{d.nama}</span>
                          <span className="text-gray-400 tabular-nums">
                            {d.jam_masuk || '--:--'} / {d.jam_pulang || '--:--'}
                          </span>
                          <BadgeStatus status={d.kategori} label={LABEL[d.kategori]} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Jejak audit GPS */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-800">Jejak Audit GPS</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Skor &lt; 70 berarti bukti GPS tidak wajar dan perlu diperiksa manual.
          </p>
        </div>
        {audit.length === 0 ? (
          <p className="px-4 py-6 text-center text-gray-400 text-sm">Belum ada jejak audit.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {audit.slice(0, 20).map(a => (
              <div key={a.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-700 truncate">
                      {a.nama_staff} — {a.jenis}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5 truncate">
                      {a.tanggal} {a.waktu} · {a.villa || '-'} · {a.lat.toFixed(5)},{' '}
                      {a.lng.toFixed(5)} (±{Math.round(a.accuracy)}m)
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold px-2 py-1 rounded-full ${
                      a.status_gps === 'ok'
                        ? 'bg-green-50 text-green-700 border border-green-100'
                        : 'bg-amber-50 text-amber-700 border border-amber-100'
                    }`}
                  >
                    Skor {a.skor_gps}
                  </span>
                </div>
                {a.alasan && <p className="text-xs text-amber-700 mt-1.5">{a.alasan}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <ModalFoto
        buka={!!foto}
        onClose={() => setFoto(null)}
        nama={foto?.nama ?? ''}
        tanggal={foto ? formatTanggal(foto.tanggal) : ''}
        fotoMasuk={foto?.foto_masuk}
        fotoPulang={foto?.foto_pulang}
        jamMasuk={foto?.jam_masuk}
        jamPulang={foto?.jam_pulang}
      />
    </div>
  )
}
