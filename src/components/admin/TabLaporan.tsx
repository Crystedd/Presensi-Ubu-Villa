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
  PanelJudul,
  PesanError,
  Pilih,
  Tabel,
  TombolBrand,
  type Kolom,
} from './ui'
import { Ikon, type NamaIkon } from './Ikon'
import { useRekap, type BarisLaporan, type LaporanRincian, type Meta } from './useRekap'
import { formatDurasi, formatTanggalPendek, photoSrc, rentangBulan } from '@/lib/utils'

const LABEL: Record<string, string> = {
  hadir: 'Hadir',
  terlambat: 'Terlambat',
  pulang_awal: 'Pulang Awal',
  alpha: 'Alpha',
  belum_absen: 'Belum Absen',
}

const KATEGORI: { key: string; label: string; ikon: NamaIkon }[] = [
  { key: 'hadir', label: 'Hadir', ikon: 'cek' },
  { key: 'terlambat', label: 'Terlambat', ikon: 'jam' },
  { key: 'pulang_awal', label: 'Pulang Awal', ikon: 'panahMasuk' },
  { key: 'alpha', label: 'Alpha', ikon: 'silang' },
  { key: 'belum_absen', label: 'Belum Absen', ikon: 'tanyaLingkar' },
]

interface FilterLaporan {
  dari: string
  sampai: string
  villa: string
  staff_id: string
  status: string[]
}

export default function TabLaporan() {
  const now = new Date()
  const awal = rentangBulan(now.getMonth() + 1, now.getFullYear())

  // Filter yang belum diterapkan (form) dan filter aktif (menggerakkan query).
  const [form, setForm] = useState<FilterLaporan>({
    dari: awal.dari,
    sampai: awal.sampai,
    villa: 'semua',
    staff_id: 'semua',
    status: [],
  })
  const [applied, setApplied] = useState<FilterLaporan>({
    dari: awal.dari,
    sampai: awal.sampai,
    villa: 'semua',
    staff_id: 'semua',
    status: [],
  })

  const [halaman, setHalaman] = useState(1)
  const [urut, setUrut] = useState<{ key: string; naik: boolean }>({
    key: 'tanggal',
    naik: false,
  })
  const [foto, setFoto] = useState<BarisLaporan | null>(null)
  const [sibuk, setSibuk] = useState<'sheets' | 'csv' | null>(null)
  const [errEkspor, setErrEkspor] = useState<string | null>(null)

  const { data: meta } = useRekap<Meta>('/api/admin/rekap?tab=meta')

  const { data, loading, error } = useRekap<LaporanRincian>(
    `/api/admin/rekap?tab=laporan&dari=${applied.dari}&sampai=${applied.sampai}` +
      `&villa=${encodeURIComponent(applied.villa)}` +
      `&staff_id=${encodeURIComponent(applied.staff_id)}` +
      `&status=${encodeURIComponent(applied.status.join(','))}`,
  )

  const daftarStaff = useMemo(() => {
    const list = meta?.staff ?? []
    if (form.villa === 'semua') return list
    return list.filter(s => s.villa === form.villa)
  }, [meta, form.villa])

  const toggleStatus = (key: string) =>
    setForm(f => ({
      ...f,
      status: f.status.includes(key)
        ? f.status.filter(s => s !== key)
        : [...f.status, key],
    }))

  const terapkan = () => {
    setApplied(form)
    setHalaman(1)
  }

  // ── Tabel ─────────────────────────────────────────────────────────────────
  const kolom: Kolom<BarisLaporan>[] = useMemo(
    () => [
      {
        key: 'no',
        label: 'No',
        sort: r => r.no,
        render: r => <span className="tabular-nums text-gray-400">{r.no}</span>,
      },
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
        key: 'nama',
        label: 'Nama Staff',
        sort: r => r.nama,
        render: r => <span className="font-medium text-gray-800">{r.nama}</span>,
      },
      {
        key: 'villa',
        label: 'Villa',
        sort: r => r.villa,
        render: r => <span className="text-gray-500">{r.villa || '-'}</span>,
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
        key: 'durasi',
        label: 'Durasi Kerja',
        sort: r => r.durasi ?? -1,
        render: r => (
          <span className="tabular-nums text-gray-700">{formatDurasi(r.durasi)}</span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        sort: r => r.status,
        render: r => <BadgeStatus status={r.status} label={LABEL[r.status]} />,
      },
      {
        key: 'terlambat',
        label: 'Terlambat (menit)',
        sort: r => r.menit_terlambat,
        render: r =>
          r.menit_terlambat > 0 ? (
            <span className="text-amber-600 font-medium tabular-nums">
              {r.menit_terlambat}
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
    const list = data?.data ?? []
    const k = kolom.find(c => c.key === urut.key)
    if (!k?.sort) return list
    const f = k.sort
    return [...list].sort((a, b) => {
      const va = f(a)
      const vb = f(b)
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'id')
      return urut.naik ? cmp : -cmp
    })
  }, [data, urut, kolom])

  const perHalaman = 20
  const totalHalaman = Math.max(1, Math.ceil(terurut.length / perHalaman))
  const halamanAman = Math.min(halaman, totalHalaman)
  const barisHalaman = terurut.slice(
    (halamanAman - 1) * perHalaman,
    halamanAman * perHalaman,
  )

  // ── Ekspor ────────────────────────────────────────────────────────────────
  async function ekspor(format: 'sheets' | 'csv') {
    setSibuk(format)
    setErrEkspor(null)
    try {
      const res = await fetch('/api/admin/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jenis: 'laporan',
          dari: applied.dari,
          sampai: applied.sampai,
          villa: applied.villa,
          staff_id: applied.staff_id,
          status: applied.status,
          format,
        }),
      })
      if (format === 'csv') {
        if (!res.ok) {
          const b = await res.json().catch(() => null)
          throw new Error(b?.error ?? 'Gagal mengekspor CSV')
        }
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `laporan_rincian_${applied.dari}_${applied.sampai}.csv`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
      } else {
        const body = await res.json().catch(() => null)
        if (!res.ok) throw new Error(body?.error ?? 'Gagal mengekspor ke Sheets')
        if (body?.url) window.open(body.url, '_blank')
        else throw new Error('Spreadsheet tidak berhasil dibuat')
      }
    } catch (e) {
      setErrEkspor(e instanceof Error ? e.message : 'Gagal mengekspor')
    } finally {
      setSibuk(null)
    }
  }

  const total = data?.total
  const deskripsiStatus =
    applied.status.length === 0
      ? 'Semua Status'
      : applied.status.map(s => LABEL[s] ?? s).join(', ')
  const deskripsiVilla =
    applied.villa === 'semua' ? 'Semua Villa' : applied.villa
  const namaStaffTerpilih =
    applied.staff_id === 'semua'
      ? 'Semua Staff'
      : (meta?.staff.find(s => s.id === applied.staff_id)?.nama ?? 'Staff terpilih')

  return (
    <div className="space-y-5">
      {/* Panel filter */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4">
          <Ikon nama="filter" className="w-4 h-4 text-brand" />
          Filter Laporan
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1.5">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={form.dari}
              onChange={e => setForm(f => ({ ...f, dari: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1.5">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={form.sampai}
              onChange={e => setForm(f => ({ ...f, sampai: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1.5">
              Villa
            </label>
            <Pilih
              nilai={form.villa}
              onGanti={v => setForm(f => ({ ...f, villa: v, staff_id: 'semua' }))}
              className="w-full"
            >
              <option value="semua">Semua Villa</option>
              {(meta?.villa ?? []).map(v => (
                <option key={v.nama_villa} value={v.nama_villa}>
                  {v.nama_villa}
                </option>
              ))}
            </Pilih>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1.5">
              Staff
            </label>
            <Pilih
              nilai={form.staff_id}
              onGanti={v => setForm(f => ({ ...f, staff_id: v }))}
              className="w-full"
            >
              <option value="semua">Semua Staff</option>
              {daftarStaff.map(s => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </Pilih>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-2">
            Status (bisa pilih beberapa)
          </p>
          <div className="flex flex-wrap gap-2">
            {KATEGORI.map(k => {
              const aktif = form.status.includes(k.key)
              return (
                <button
                  key={k.key}
                  type="button"
                  onClick={() => toggleStatus(k.key)}
                  aria-pressed={aktif}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    aktif
                      ? 'bg-brand text-white border-brand shadow-sm'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <Ikon nama={k.ikon} className="w-3.5 h-3.5" />
                  {k.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <TombolBrand onClick={terapkan} className="w-full sm:w-auto">
            <Ikon nama="filter" className="w-4 h-4" />
            Terapkan
          </TombolBrand>
        </div>
      </div>

      {errEkspor && <PesanError pesan={errEkspor} />}
      {error && <PesanError pesan={error} />}
      {loading && !data && <Memuat />}

      {/* Ringkasan hasil */}
      <PanelJudul
        judul={`Menampilkan ${data?.total.jumlah ?? 0} catatan presensi`}
        subjudul={`Periode: ${formatTanggalPendek(applied.dari)} – ${formatTanggalPendek(
          applied.sampai,
        )} | Villa: ${deskripsiVilla} | Staff: ${namaStaffTerpilih} | Status: ${deskripsiStatus}`}
      />

      {total && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <KartuRingkasan
            label="Hadir"
            value={total.hadir}
            satuan="catatan"
            tone="green"
            ikon="cekLingkar"
          />
          <KartuRingkasan
            label="Terlambat"
            value={total.terlambat}
            satuan="catatan"
            tone="amber"
            ikon="jam"
          />
          <KartuRingkasan
            label="Alpha"
            value={total.alpha}
            satuan="catatan"
            tone="red"
            ikon="silangLingkar"
          />
          <KartuRingkasan
            label="Pulang Awal"
            value={total.pulang_awal}
            satuan="catatan"
            tone="orange"
            ikon="panahMasuk"
          />
          <KartuRingkasan
            label="Belum Absen"
            value={total.belum_absen}
            satuan="catatan"
            tone="gray"
            ikon="tanyaLingkar"
          />
        </div>
      )}

      {/* Tabel detail */}
      <PanelJudul judul="Detail Presensi" subjudul={`${terurut.length} baris sesuai filter`} />

      {barisHalaman.length === 0 ? (
        <Kosong pesan="Tidak ada data untuk filter ini. Ubah filter lalu tekan Terapkan." />
      ) : (
        <>
          <Tabel kolom={kolom as unknown as Kolom<unknown>[]}>
            <KepalaKolom kolom={kolom} toggle={toggle} urut={urut} />
            <tbody className="divide-y divide-gray-100">
              {barisHalaman.map(r => (
                <tr
                  key={`${r.staff_id}-${r.tanggal}`}
                  className="hover:bg-gray-50 transition-colors"
                >
                  {kolom.map((c, i) => (
                    <td key={c.key} className="px-3 py-3">
                      {c.render(r)}
                    </td>
                  ))}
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

      {/* Statistik bawah tabel */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <p className="text-[11px] text-gray-400 font-medium">Total Catatan</p>
          <p className="text-lg font-bold text-gray-800 tabular-nums">
            {data?.total.jumlah ?? 0}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-400 font-medium">Total Hadir</p>
          <p className="text-lg font-bold text-green-600 tabular-nums">
            {data?.total_hadir ?? 0}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-400 font-medium">Rata-rata Jam Masuk</p>
          <p className="text-lg font-bold text-brand tabular-nums">
            {data?.rata_jam_masuk || '-'}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-400 font-medium">Rata-rata Durasi Kerja</p>
          <p className="text-lg font-bold text-gray-800 tabular-nums">
            {formatDurasi(data?.rata_durasi)}
          </p>
        </div>
      </div>

      {/* Aksi export */}
      <div className="flex flex-col sm:flex-row gap-2 no-print">
        <TombolBrand
          onClick={() => ekspor('sheets')}
          disabled={sibuk !== null}
          className="flex-1"
        >
          <Ikon nama="spreadsheet" className="w-4 h-4" />
          {sibuk === 'sheets' ? 'Membuat spreadsheet...' : 'Export ke Google Sheets'}
        </TombolBrand>
        <button
          onClick={() => ekspor('csv')}
          disabled={sibuk !== null}
          className="flex-1 inline-flex items-center justify-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2.5 rounded-xl font-semibold text-sm shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          <Ikon nama="unduh" className="w-4 h-4" />
          {sibuk === 'csv' ? 'Menyiapkan file...' : 'Unduh Excel (CSV)'}
        </button>
        <button
          onClick={() => window.print()}
          disabled={sibuk !== null}
          className="flex-1 inline-flex items-center justify-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2.5 rounded-xl font-semibold text-sm shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          <Ikon nama="cetak" className="w-4 h-4" />
          Cetak / PDF
        </button>
      </div>

      <ModalFoto
        buka={!!foto}
        onClose={() => setFoto(null)}
        nama={foto?.nama ?? ''}
        tanggal={foto ? formatTanggalPendek(foto.tanggal) : ''}
        fotoMasuk={foto?.foto_masuk}
        fotoPulang={foto?.foto_pulang}
        jamMasuk={foto?.jam_masuk}
        jamPulang={foto?.jam_pulang}
      />
    </div>
  )
}
