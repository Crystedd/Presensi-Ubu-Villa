'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { photoSrc } from '@/lib/utils'
import { Ikon, type NamaIkon } from './Ikon'

// ── Badge status ────────────────────────────────────────────────────────────

export type Tone = 'green' | 'amber' | 'red' | 'orange' | 'gray' | 'blue' | 'purple' | 'brand'

const TONE_BADGE: Record<Tone, string> = {
  green: 'bg-green-50 text-green-700 border-green-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-100',
  red: 'bg-red-50 text-red-600 border-red-100',
  orange: 'bg-orange-50 text-orange-700 border-orange-100',
  gray: 'bg-gray-100 text-gray-600 border-gray-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-100',
  purple: 'bg-purple-50 text-purple-700 border-purple-100',
  brand: 'bg-brand-light text-brand-dark border-brand/20',
}

const TONE_IKON: Record<Tone, string> = {
  green: '✅',
  amber: '⚠️',
  red: '❌',
  orange: '🟠',
  gray: '⬜',
  blue: '🔵',
  purple: '🟣',
  brand: '🔹',
}

export function BadgeStatus({
  status,
  label,
  tone,
}: {
  status: string
  label?: string
  tone?: Tone
}) {
  const t: Tone =
    tone ??
    (status === 'hadir'
      ? 'green'
      : status === 'terlambat'
        ? 'amber'
        : status === 'pulang_awal'
          ? 'orange'
          : status === 'alpha'
            ? 'red'
            : 'gray')
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${TONE_BADGE[t]}`}
    >
      <span aria-hidden>{TONE_IKON[t]}</span>
      {label ?? status}
    </span>
  )
}

// ── Kartu statistik ─────────────────────────────────────────────────────────

const TONE_NILAI: Record<Tone, string> = {
  green: 'text-green-600',
  amber: 'text-amber-600',
  red: 'text-red-600',
  orange: 'text-orange-600',
  gray: 'text-gray-500',
  blue: 'text-blue-600',
  purple: 'text-purple-600',
  brand: 'text-brand',
}

export function KartuStat({
  label,
  value,
  sub,
  tone = 'gray',
  onClick,
  aktif,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: Tone
  onClick?: () => void
  aktif?: boolean
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      onClick={onClick}
      className={`bg-white rounded-2xl p-3 sm:p-4 shadow-sm border text-center transition w-full ${
        aktif ? 'border-brand ring-2 ring-brand/20' : 'border-gray-100'
      } ${onClick ? 'cursor-pointer active:scale-[0.98]' : ''}`}
    >
      <p className={`text-2xl sm:text-3xl font-bold leading-none ${TONE_NILAI[tone]}`}>{value}</p>
      <p className="text-[11px] sm:text-xs text-gray-400 mt-1">{label}</p>
      {sub != null && <p className="text-[10px] text-gray-300 mt-0.5">{sub}</p>}
    </Tag>
  )
}

/** Kartu ringkasan bergaya artefak desain: ikon besar + sudut warna. */
export function KartuRingkasan({
  label,
  value,
  satuan,
  tone = 'brand',
  ikon,
  onClick,
  aktif,
}: {
  label: string
  value: ReactNode
  satuan?: string
  tone?: Tone
  ikon: NamaIkon
  onClick?: () => void
  aktif?: boolean
}) {
  const blob: Record<Tone, string> = {
    green: 'bg-green-500/10',
    amber: 'bg-amber-500/10',
    red: 'bg-red-500/10',
    orange: 'bg-orange-500/10',
    gray: 'bg-gray-100',
    blue: 'bg-blue-500/10',
    purple: 'bg-purple-500/10',
    brand: 'bg-brand/10',
  }
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      onClick={onClick}
      className={`relative overflow-hidden bg-white rounded-2xl shadow-sm border p-5 text-left transition ${
        aktif ? 'border-brand ring-2 ring-brand/20' : 'border-gray-100'
      } ${onClick ? 'cursor-pointer hover:shadow-md active:scale-[0.99]' : ''}`}
    >
      <span className={`absolute -top-4 -right-4 w-16 h-16 rounded-bl-full ${blob[tone]}`} aria-hidden />
      <p className="text-sm font-semibold text-gray-500 mb-1">{label}</p>
      <div className="flex items-end justify-between gap-2">
        <p className={`text-3xl font-bold leading-none ${TONE_NILAI[tone]}`}>
          {value}
          {satuan && <span className="text-sm font-medium text-gray-400 ml-1">{satuan}</span>}
        </p>
        <Ikon nama={ikon} className={`w-9 h-9 ${TONE_NILAI[tone]} opacity-25`} strokeWidth={1.4} />
      </div>
    </Tag>
  )
}

// ── Progress bar ────────────────────────────────────────────────────────────

export function ProgressBar({
  value,
  label,
  detail,
}: {
  value: number
  label?: string
  detail?: string
}) {
  const v = Math.max(0, Math.min(100, value))
  const warna = v >= 90 ? 'bg-green-500' : v >= 75 ? 'bg-amber-500' : 'bg-red-500'
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
      {label && <p className="text-xs font-medium text-gray-500 mb-2">{label}</p>}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${warna} transition-all`} style={{ width: `${v}%` }} />
        </div>
        <span className="text-sm font-bold text-gray-700 tabular-nums">{Math.round(v)}%</span>
      </div>
      {detail && <p className="text-[11px] text-gray-400 mt-1.5">{detail}</p>}
    </div>
  )
}

// ── Judul seksi ─────────────────────────────────────────────────────────────

export function PanelJudul({
  judul,
  subjudul,
  aksi,
}: {
  judul: string
  subjudul?: ReactNode
  aksi?: ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-gray-800">{judul}</h2>
        {subjudul && <p className="text-sm text-gray-500 mt-0.5">{subjudul}</p>}
      </div>
      {aksi && <div className="flex items-center gap-2 shrink-0">{aksi}</div>}
    </div>
  )
}

// ── Modal ───────────────────────────────────────────────────────────────────

export function Modal({
  buka,
  onClose,
  judul,
  children,
  lebar = 'max-w-2xl',
}: {
  buka: boolean
  onClose: () => void
  judul: string
  children: ReactNode
  lebar?: string
}) {
  useEffect(() => {
    if (!buka) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [buka, onClose])

  if (!buka) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`bg-white w-full ${lebar} rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto`}
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between gap-3">
          <h3 className="font-semibold text-gray-800 text-sm">{judul}</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200"
            aria-label="Tutup"
          >
            <Ikon nama="silang" className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  )
}

// ── Modal foto presensi ─────────────────────────────────────────────────────

export function ModalFoto({
  buka,
  onClose,
  nama,
  tanggal,
  fotoMasuk,
  fotoPulang,
  jamMasuk,
  jamPulang,
}: {
  buka: boolean
  onClose: () => void
  nama: string
  tanggal: string
  fotoMasuk?: string
  fotoPulang?: string
  jamMasuk?: string
  jamPulang?: string
}) {
  const m = photoSrc(fotoMasuk)
  const p = photoSrc(fotoPulang)

  return (
    <Modal buka={buka} onClose={onClose} judul={`Foto Presensi — ${nama}`}>
      <p className="text-xs text-gray-400 mb-3">{tanggal}</p>
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Masuk', jam: jamMasuk, src: m },
          { label: 'Pulang', jam: jamPulang, src: p },
        ].map(k => (
          <div key={k.label} className="text-center">
            <p className="text-xs font-semibold text-gray-600">{k.label}</p>
            <p className="text-xs text-gray-400 mb-1.5 tabular-nums">{k.jam || '-'}</p>
            {k.src ? (
              <a href={k.src} target="_blank" rel="noreferrer">
                <img
                  src={k.src}
                  alt={`Foto ${k.label.toLowerCase()}`}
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
      <button
        onClick={onClose}
        className="w-full mt-4 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm font-medium text-gray-600"
      >
        Tutup
      </button>
    </Modal>
  )
}

// ── Status kosong & loading ─────────────────────────────────────────────────

export function Memuat({ pesan = 'Memuat data...' }: { pesan?: string }) {
  return (
    <div className="text-center py-12 text-gray-400">
      <div className="animate-spin w-8 h-8 border-2 border-brand border-t-transparent rounded-full mx-auto mb-2" />
      <span className="text-sm">{pesan}</span>
    </div>
  )
}

export function Kosong({ pesan = 'Belum ada data.' }: { pesan?: string }) {
  return (
    <div className="bg-white rounded-2xl p-8 text-center text-gray-400 text-sm border border-gray-100">
      {pesan}
    </div>
  )
}

export function PesanError({ pesan }: { pesan: string }) {
  return (
    <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-2xl px-4 py-3">
      {pesan}
    </div>
  )
}

// ── Kontrol tanggal / bulan ─────────────────────────────────────────────────

export function PemilihTanggal({
  nilai,
  onGanti,
  label,
}: {
  nilai: string
  onGanti: (v: string) => void
  label?: string
}) {
  const geser = (n: number) => {
    const [y, m, d] = nilai.split('-').map(Number)
    const dt = new Date(Date.UTC(y, m - 1, d + n))
    onGanti(dt.toISOString().slice(0, 10))
  }
  return (
    <div className="flex items-center justify-between gap-2 bg-white rounded-2xl px-2 py-2 shadow-sm border border-gray-100">
      <button
        onClick={() => geser(-1)}
        className="w-9 h-9 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 flex items-center justify-center"
        aria-label="Hari sebelumnya"
      >
        <Ikon nama="panahKiri" className="w-4 h-4" />
      </button>
      <div className="flex-1 text-center">
        {label && <p className="text-[10px] text-gray-400">{label}</p>}
        <input
          type="date"
          value={nilai}
          onChange={e => e.target.value && onGanti(e.target.value)}
          className="w-full text-center text-sm font-semibold text-gray-700 bg-transparent outline-none"
        />
      </div>
      <button
        onClick={() => geser(1)}
        className="w-9 h-9 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 flex items-center justify-center"
        aria-label="Hari berikutnya"
      >
        <Ikon nama="panahKanan" className="w-4 h-4" />
      </button>
    </div>
  )
}

// ── Tabel dengan pengurutan ─────────────────────────────────────────────────

export interface Kolom<T> {
  key: string
  label: string
  render: (row: T) => ReactNode
  /** Nilai untuk pengurutan — undefined berarti kolom tidak bisa diurutkan. */
  sort?: (row: T) => string | number
  className?: string
  headerClass?: string
}

export function useUrut<T>(baris: T[], kolom: Kolom<T>[], defaultKey?: string) {
  const [urut, setUrut] = useState<{ key: string; naik: boolean } | null>(
    defaultKey ? { key: defaultKey, naik: true } : null,
  )

  const urutBaris = () => {
    if (!urut) return baris
    const k = kolom.find(c => c.key === urut.key)
    if (!k?.sort) return baris
    const f = k.sort
    return [...baris].sort((a, b) => {
      const va = f(a)
      const vb = f(b)
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'id')
      return urut.naik ? cmp : -cmp
    })
  }

  const toggle = (key: string) =>
    setUrut(prev =>
      prev?.key === key ? { key, naik: !prev.naik } : { key, naik: true },
    )

  return { urutBaris, toggle, urut }
}

export function KepalaKolom<T>({
  kolom,
  toggle,
  urut,
}: {
  kolom: Kolom<T>[]
  toggle: (key: string) => void
  urut: { key: string; naik: boolean } | null
}) {
  return (
    <thead className="bg-brand-light text-brand-dark text-xs uppercase tracking-wider">
      <tr>
        {kolom.map(c => (
          <th
            key={c.key}
            onClick={() => c.sort && toggle(c.key)}
            className={`px-3 py-3 text-left whitespace-nowrap font-bold ${c.headerClass ?? ''} ${
              c.sort ? 'cursor-pointer select-none hover:text-brand' : ''
            }`}
          >
            {c.label}
            {urut?.key === c.key && <span className="ml-1">{urut.naik ? '▲' : '▼'}</span>}
          </th>
        ))}
      </tr>
    </thead>
  )
}

export function Tabel<T>({
  kolom,
  children,
  className = '',
}: {
  kolom: Kolom<T>[]
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden ${className}`}>
      <div className="overflow-x-auto scroll-halus">
        <table className="w-full text-sm min-w-[520px]">
          {children}
        </table>
      </div>
    </div>
  )
}

// ── Pagination ──────────────────────────────────────────────────────────────

export function Pagination({
  halaman,
  totalHalaman,
  onGanti,
  total,
}: {
  halaman: number
  totalHalaman: number
  onGanti: (h: number) => void
  total: number
}) {
  if (totalHalaman <= 1) {
    return <p className="text-xs text-gray-400 text-right">Total {total} baris</p>
  }
  return (
    <div className="flex items-center justify-between text-xs text-gray-400">
      <span>
        Halaman {halaman} / {totalHalaman} · {total} baris
      </span>
      <div className="flex gap-1.5">
        <button
          onClick={() => onGanti(halaman - 1)}
          disabled={halaman <= 1}
          className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40"
          aria-label="Halaman sebelumnya"
        >
          <Ikon nama="panahKiri" className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onGanti(halaman + 1)}
          disabled={halaman >= totalHalaman}
          className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40"
          aria-label="Halaman berikutnya"
        >
          <Ikon nama="panahKanan" className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

// ── Input & tombol ──────────────────────────────────────────────────────────

export function KolomCari({
  nilai,
  onGanti,
  placeholder = 'Cari...',
  className = '',
}: {
  nilai: string
  onGanti: (v: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <Ikon
        nama="cari"
        className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
      />
      <input
        value={nilai}
        onChange={e => onGanti(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors"
      />
    </div>
  )
}

export function Pilih({
  nilai,
  onGanti,
  children,
  className = '',
}: {
  nilai: string
  onGanti: (v: string) => void
  children: ReactNode
  className?: string
}) {
  return (
    <select
      value={nilai}
      onChange={e => onGanti(e.target.value)}
      className={`px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors ${className}`}
    >
      {children}
    </select>
  )
}

export function TombolBrand({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark disabled:bg-gray-300 disabled:text-gray-400 text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow-sm transition-colors active:scale-[0.98] ${className}`}
    >
      {children}
    </button>
  )
}
