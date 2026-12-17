/**
 * Tata letak watermark — dipakai bersama oleh gambar watermark di browser
 * (canvas, saat pengambilan foto) dan di server (SVG + sharp, saat foto
 * disimpan).
 *
 * Keduanya harus menghasilkan area pita yang sama persis, supaya watermark
 * otoritatif di server menimpa watermark yang sudah dibakar ke dalam foto —
 * bukan menumpuk dua-duanya.
 */

/** Jumlah baris watermark di server (kode bukti ditambahkan di baris ini). */
export const JUMLAH_BARIS_SERVER = 5

/** Warna pita watermark. */
export const WARNA_PITA = '#0b0b0b'
/** Warna teks watermark. */
export const WARNA_TEKS = '#ffffff'
/** Family font watermark di browser (canvas). */
export const FONT_WATERMARK = 'sans-serif'

export interface LayoutWatermark {
  /** Ukuran font (px). */
  fontSize: number
  /** Tinggi satu baris (px). */
  lineHeight: number
  /** Jarak teks dari tepi (px). */
  padding: number
  /** Tinggi seluruh pita (px). */
  bandHeight: number
}

/**
 * Hitung geometri pita watermark untuk lebar gambar tertentu.
 *
 * `jumlahBaris` boleh lebih sedikit dari jumlah baris server: pita yang lebih
 * pendek tetap tertimpa karena server menambal pita yang lebih tinggi di
 * bagian bawah gambar yang sama.
 */
export function layoutWatermark(width: number, jumlahBaris: number): LayoutWatermark {
  const fontSize = Math.max(9, Math.round(width / 44))
  const lineHeight = Math.round(fontSize * 1.42)
  const padding = Math.round(fontSize * 0.75)
  const bandHeight = jumlahBaris * lineHeight + padding * 2
  return { fontSize, lineHeight, padding, bandHeight }
}
