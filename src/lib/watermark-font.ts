/**
 * Konfigurasi font untuk watermark server.
 *
 * Teks SVG yang dirender sharp (libvips + librsvg) diambil dari font sistem
 * lewat fontconfig. Di server tanpa font terpasang (container Linux, Vercel),
 * teksnya keluar sebagai kotak-kotak kosong. Supaya hasilnya sama di mana
 * pun, font Noto Sans ikut dikemas di proyek dan fontconfig diarahkan ke sana.
 *
 * PENTING: fontconfig membaca konfigurasi saat pertama kali dipakai, jadi
 * env var harus disetel sebelum modul `sharp` dimuat. Karena itu pemanggilnya
 * ada di `src/instrumentation.ts` yang jalan sebelum route handler.
 *
 * Font: Noto Sans (Google LLC), lisensi SIL Open Font License 1.1 —
 * lihat assets/fonts/OFL.txt.
 */

import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

/** Nama keluarga font yang dipakai di dalam SVG. */
export const NAMA_FONT_WATERMARK = 'Noto Sans'

/** Kandidat direktori yang berisi file font. */
const DIREKTORI_FONT = [
  join(process.cwd(), 'assets/fonts'),
  // Cadangan: font yang dibundel Next.js (dipakai next/og).
  join(process.cwd(), 'node_modules/next/dist/compiled/@vercel/og'),
]

const NAMA_FILE_FONT = ['NotoSans-Regular.ttf', 'noto-sans-v27-latin-regular.ttf']

let sudahDisiapkan = false

/**
 * Arahkan fontconfig ke font bawaan proyek.
 *
 * Dipanggil sekali saat server start (lihat `src/instrumentation.ts`).
 * Kalau font tidak ditemukan, konfigurasi dibiarkan apa adanya — teksnya
 * akan dirender dengan font sistem.
 */
export function siapkanFontconfig(): void {
  if (sudahDisiapkan) return
  sudahDisiapkan = true

  const dirFont = DIREKTORI_FONT.find(d =>
    NAMA_FILE_FONT.some(f => existsSync(join(d, f))),
  )
  if (!dirFont) return

  try {
    const dirCache = join(tmpdir(), 'presensi-fontconfig')
    mkdirSync(join(dirCache, 'cache'), { recursive: true })

    const conf = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${dirFont}</dir>
  <cachedir>${join(dirCache, 'cache')}</cachedir>
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong"><string>${NAMA_FONT_WATERMARK}</string></edit>
  </match>
</fontconfig>`

    const fileConf = join(dirCache, 'fonts.conf')
    writeFileSync(fileConf, conf)

    process.env.FONTCONFIG_FILE = fileConf
    process.env.FONTCONFIG_PATH = dirCache
  } catch {
    /* Tidak bisa menulis konfigurasi — andalkan font sistem. */
  }
}
