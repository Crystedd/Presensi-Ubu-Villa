/**
 * Watermark foto — digambar di SERVER.
 *
 * Kenapa di server, bukan di browser? Kalau watermark digambar client, yang
 * menentukan isi watermark adalah perangkat pengguna: koordinat GPS, jam, dan
 * nama bisa diketik manual sebelum upload. Dengan digambar server, isinya
 * berasal dari hal yang sudah diverifikasi server (nama & villa dari sesi
 * login, koordinat dari GPS yang lolos validasi, jam dari server), dan
 * pengguna tidak punya kendali atas isinya.
 *
 * Client memang menggambar watermark lebih dulu (supaya langsung terlihat di
 * foto saat pengambilan), tapi pita server dibuat buram penuh sehingga
 * watermark client tersebut tertutup rapi — yang tersimpan tetap watermark
 * otoritatif.
 *
 * Watermark juga memuat "kode bukti" singkat, hasil HMAC record absensi.
 * Kode yang sama tersimpan di spreadsheet, sehingga foto bisa dicocokkan dengan
 * baris datanya dan perubahan manual di sheet bisa terdeteksi.
 */

import sharp from 'sharp'
import {
  JUMLAH_BARIS_SERVER,
  WARNA_PITA,
  WARNA_TEKS,
  layoutWatermark,
} from '@/lib/watermark-layout'
import { NAMA_FONT_WATERMARK } from '@/lib/watermark-font'

export interface WatermarkServerInfo {
  nama: string
  villa: string
  /** YYYY-MM-DD (WIB) */
  tanggal: string
  /** HH:MM (WIB) */
  waktu: string
  lat: number
  lng: number
  accuracy: number
  /** Kode bukti singkat, mis. "A1B2C3D4" */
  kodeBukti: string
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Bangun overlay SVG berisi blok informasi absensi. */
function buildOverlay(width: number, info: WatermarkServerInfo): {
  svg: string
  bandHeight: number
} {
  const lines = [
    `Nama: ${info.nama || '-'}`,
    `Villa: ${info.villa || '-'}`,
    `${info.tanggal} ${info.waktu} WIB`,
    `GPS ${info.lat.toFixed(6)}, ${info.lng.toFixed(6)} (±${Math.round(info.accuracy)}m)`,
    `Bukti: ${info.kodeBukti}`,
  ]

  const { fontSize, lineHeight, padding, bandHeight } = layoutWatermark(
    width,
    JUMLAH_BARIS_SERVER,
  )

  // Koordinat teks relatif terhadap viewport SVG (yang tingginya setinggi
  // band), bukan terhadap gambar penuh — kalau tidak, teks tergambar di luar
  // area dan terpotong.
  const texts = lines
    .map(
      (line, i) =>
        `<text x="${padding}" y="${padding + i * lineHeight + fontSize}" fill="${WARNA_TEKS}" font-family="${NAMA_FONT_WATERMARK}, sans-serif" font-size="${fontSize}">${escapeXml(line)}</text>`,
    )
    .join('')

  // Pita dibuat buram penuh (bukan semi-transparan): foto yang sudah memuat
  // watermark client-side harus tertutup rapi, tanpa teks yang tembus dari
  // lapisan bawah.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${bandHeight}">
<rect x="0" y="0" width="${width}" height="${bandHeight}" fill="${WARNA_PITA}"/>
${texts}
</svg>`

  return { svg, bandHeight }
}

/**
 * Bakar watermark ke dalam foto (JPEG base64) dan kembalikan base64 baru.
 *
 * `maxBase64Len` dipakai supaya hasil akhir tetap muat di satu sel Sheets
 * (batas 50.000 karakter) — kualitas JPEG diturunkan bertahap bila perlu.
 */
export async function applyServerWatermark(
  base64: string,
  info: WatermarkServerInfo,
  maxBase64Len = 45_000,
): Promise<string> {
  const input = Buffer.from(base64, 'base64')
  const meta = await sharp(input).metadata()
  const width = meta.width ?? 480
  const height = meta.height ?? 360

  const { svg, bandHeight } = buildOverlay(width, info)
  const overlay = Buffer.from(svg)

  // sharp menerima kualitas JPEG sebagai integer 1..100.
  const qualities = [72, 60, 50, 40, 30]
  let output = ''
  for (const q of qualities) {
    const buf = await sharp(input)
      .composite([{ input: overlay, top: height - bandHeight, left: 0 }])
      .jpeg({ quality: q, mozjpeg: true })
      .toBuffer()
    output = buf.toString('base64')
    if (output.length <= maxBase64Len) return output
  }
  return output
}
