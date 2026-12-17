'use client'

import { formatTanggal } from '@/lib/utils'

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

/** Warna heat berdasarkan persentase kehadiran. */
export function warnaHeat(persen: number, adaData: boolean): string {
  if (!adaData) return 'bg-gray-100 text-gray-300'
  if (persen >= 95) return 'bg-green-600 text-white'
  if (persen >= 85) return 'bg-green-300 text-green-900'
  if (persen >= 70) return 'bg-amber-300 text-amber-900'
  return 'bg-red-400 text-white'
}

export interface SelKalender {
  tanggal: string
  persen: number
  adaData: boolean
  label?: string
  detail?: string
}

/**
 * Kalender satu bulan dengan warna heat kehadiran.
 * `onPilih` dipanggil saat sel ditekan.
 */
export function KalenderBulan({
  bulan,
  tahun,
  sel,
  onPilih,
}: {
  bulan: number
  tahun: number
  sel: Map<string, SelKalender>
  onPilih?: (s: SelKalender) => void
}) {
  const pertama = new Date(tahun, bulan - 1, 1)
  const jumlahHari = new Date(tahun, bulan, 0).getDate()
  const offset = pertama.getDay()

  const selArray: (SelKalender | null)[] = Array.from({ length: offset }, () => null)
  for (let d = 1; d <= jumlahHari; d++) {
    const iso = `${tahun}-${String(bulan).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    selArray.push(
      sel.get(iso) ?? { tanggal: iso, persen: 0, adaData: false },
    )
  }

  return (
    <div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {HARI.map(h => (
          <div key={h} className="text-center text-[10px] font-semibold text-gray-400">
            {h}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {selArray.map((s, i) => {
          if (!s) return <div key={`x${i}`} />
          const cls = warnaHeat(s.persen, s.adaData)
          return (
            <button
              key={s.tanggal}
              type="button"
              disabled={!onPilih}
              onClick={() => onPilih?.(s)}
              title={s.detail ?? `${s.tanggal} — ${s.persen}%`}
              className={`aspect-square rounded-lg text-[11px] font-semibold flex flex-col items-center justify-center transition ${cls} ${
                onPilih ? 'cursor-pointer hover:scale-105' : ''
              }`}
            >
              <span>{Number(s.tanggal.slice(-2))}</span>
              {s.adaData && (
                <span className="text-[8px] font-normal opacity-80">{s.persen}%</span>
              )}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-[10px] text-gray-400">
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-green-600 inline-block" /> ≥95%
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-green-300 inline-block" /> 85–94%
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-amber-300 inline-block" /> 70–84%
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-red-400 inline-block" /> &lt;70%
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-gray-100 inline-block" /> tidak ada data
        </span>
      </div>
    </div>
  )
}

// ── Kalender status per individu ─────────────────────────────────────────────

/** Warna sel kalender status mengikuti semantik kategori kehadiran. */
const WARNA_STATUS: Record<string, string> = {
  hadir: 'bg-green-500 text-white border-green-500',
  terlambat: 'bg-amber-400 text-amber-950 border-amber-400',
  pulang_awal: 'bg-orange-400 text-orange-950 border-orange-400',
  alpha: 'bg-red-500 text-white border-red-500',
  belum_absen: 'bg-gray-100 text-gray-400 border-gray-100',
}

export interface SelStatus {
  tanggal: string
  /** Kategori kehadiran pada tanggal tersebut; undefined = tanpa data. */
  status?: string
  detail?: string
}

/**
 * Kalender satu bulan dengan warna per status kehadiran (bukan heat map).
 * `onPilih` dipanggil saat sel ditekan.
 */
export function KalenderStatus({
  bulan,
  tahun,
  sel,
  onPilih,
}: {
  bulan: number
  tahun: number
  sel: Map<string, SelStatus>
  onPilih?: (s: SelStatus) => void
}) {
  const pertama = new Date(tahun, bulan - 1, 1)
  const jumlahHari = new Date(tahun, bulan, 0).getDate()
  const offset = pertama.getDay()

  const kotak: (SelStatus | null)[] = Array.from({ length: offset }, () => null)
  for (let d = 1; d <= jumlahHari; d++) {
    const iso = `${tahun}-${String(bulan).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    kotak.push(sel.get(iso) ?? { tanggal: iso })
  }

  return (
    <div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {HARI.map(h => (
          <div key={h} className="text-center text-[10px] font-semibold text-gray-400">
            {h}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {kotak.map((s, i) => {
          if (!s) return <div key={`x${i}`} />
          const cls = s.status
            ? (WARNA_STATUS[s.status] ?? WARNA_STATUS.belum_absen)
            : 'bg-gray-100 text-gray-400 border-gray-100'
          return (
            <button
              key={s.tanggal}
              type="button"
              disabled={!onPilih}
              onClick={() => onPilih?.(s)}
              title={s.detail ?? s.tanggal}
              className={`aspect-square rounded-lg text-[11px] font-semibold border flex items-center justify-center transition ${cls} ${
                onPilih ? 'cursor-pointer hover:scale-105' : ''
              }`}
            >
              {Number(s.tanggal.slice(-2))}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-[10px] text-gray-400">
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-green-500 inline-block" /> Hadir
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-amber-400 inline-block" /> Terlambat
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-orange-400 inline-block" /> Pulang Awal
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-red-500 inline-block" /> Alpha
        </span>
        <span className="flex items-center gap-1">
          <i className="w-2.5 h-2.5 rounded bg-gray-100 inline-block" /> tanpa data
        </span>
      </div>
    </div>
  )
}

/** Ikon status untuk kalender mini per staff. */
export function ikonKategori(kategori: string): string {
  switch (kategori) {
    case 'hadir':
      return '✅'
    case 'terlambat':
      return '⚠️'
    case 'pulang_awal':
      return '🟠'
    case 'alpha':
      return '❌'
    default:
      return '⬜'
  }
}

/** Kalender mini: satu kotak per hari. */
export function KalenderMini({
  hari,
  onPilih,
}: {
  hari: { tanggal: string; kategori: string }[]
  onPilih?: (tanggal: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {hari.map(h => (
        <button
          key={h.tanggal}
          type="button"
          disabled={!onPilih}
          onClick={() => onPilih?.(h.tanggal)}
          title={`${formatTanggal(h.tanggal)} — ${h.kategori}`}
          className={`w-6 h-6 rounded-md text-[11px] flex items-center justify-center border ${
            h.kategori === 'alpha'
              ? 'bg-red-50 border-red-200'
              : h.kategori === 'terlambat'
                ? 'bg-amber-50 border-amber-200'
                : h.kategori === 'pulang_awal'
                  ? 'bg-orange-50 border-orange-200'
                  : h.kategori === 'hadir'
                    ? 'bg-green-50 border-green-200'
                    : 'bg-gray-50 border-gray-100'
          } ${onPilih ? 'cursor-pointer hover:scale-110' : ''}`}
        >
          {ikonKategori(h.kategori)}
        </button>
      ))}
    </div>
  )
}
