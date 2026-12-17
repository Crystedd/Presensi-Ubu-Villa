/** Utilitas waktu WIB dan format */

const TZ = 'Asia/Jakarta'

/** Tanggal hari ini format YYYY-MM-DD di WIB */
export function todayWIB(): string {
  return formatTanggalWIB(new Date())
}

/** Jam sekarang format HH:MM di WIB */
export function nowTimeWIB(): string {
  return formatWaktuWIB(new Date())
}

/** Tanggal YYYY-MM-DD di WIB untuk sebuah momen */
export function formatTanggalWIB(d: Date): string {
  return d.toLocaleDateString('sv-SE', { timeZone: TZ })
}

/** Jam HH:MM di WIB untuk sebuah momen */
export function formatWaktuWIB(d: Date): string {
  // id-ID memakai pemisah "." (mis. "10.08") — pakai en-GB agar tetap "10:08"
  return d.toLocaleTimeString('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

/** Bandingkan dua string HH:MM — kembalikan true jika a > b */
export function timeAfter(a: string, b: string): boolean {
  const toMinutes = (t: string) => {
    const [h, m] = t.split(/[:.]/).map(Number)
    return h * 60 + (Number.isFinite(m) ? m : 0)
  }
  return toMinutes(a) > toMinutes(b)
}

/** Format tanggal "Jumat, 23 Oktober 2026" */
export function formatTanggal(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Ubah "HH:MM" menjadi jumlah menit sejak tengah malam. */
export function toMinutes(t?: string): number {
  const [h, m] = (t ?? '').split(/[:.]/).map(Number)
  if (!Number.isFinite(h)) return NaN
  return h * 60 + (Number.isFinite(m) ? m : 0)
}

/** Tanggal YYYY-MM-DD ditambah n hari. */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + n)
  return dt.toISOString().slice(0, 10)
}

/** Rentang tanggal satu bulan (YYYY-MM-DD). `bulan` 1–12. */
export function rentangBulan(bulan: number, tahun: number): { dari: string; sampai: string } {
  const mm = String(bulan).padStart(2, '0')
  const jumlahHari = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate()
  return {
    dari: `${tahun}-${mm}-01`,
    sampai: `${tahun}-${mm}-${String(jumlahHari).padStart(2, '0')}`,
  }
}

/** Nama bulan bahasa Indonesia (1–12). */
export function namaBulan(bulan: number): string {
  return (
    ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][
      bulan - 1
    ] ?? ''
  )
}

/** "8j 12m" dari jumlah menit. */
export function formatDurasi(menit?: number | null): string {
  if (menit == null || !Number.isFinite(menit) || menit <= 0) return '-'
  const jam = Math.floor(menit / 60)
  return `${jam}j ${menit % 60}m`
}

/** "6 Nov 2026" — tanggal pendek. */
export function formatTanggalPendek(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** Bulatkan ke 1 desimal untuk persentase. */
export function persen(n: number, desimal = 1): number {
  if (!Number.isFinite(n)) return 0
  const f = 10 ** desimal
  return Math.round(n * f) / f
}

/** Gabung class Tailwind dengan aman */
export function cn(...classes: (string | undefined | false)[]): string {
  return classes.filter(Boolean).join(' ')
}

/**
 * URL foto di aplikasi, dari nilai kolom foto di sheet `presensi`:
 * URL Drive (https://drive.google.com/uc?export=view&id=...) atau id foto di
 * tab "foto" (UUID).
 */
export function photoSrc(value?: string): string | null {
  if (!value) return null
  if (value.startsWith('http')) {
    const fileId = value.match(/[?&]id=([\w-]+)/)?.[1]
    return fileId ? `/api/foto/drive/${fileId}` : null
  }
  return `/api/foto/sheet/${value}`
}
