/**
 * Hook startup server.
 *
 * Dipakai untuk menyiapkan fontconfig SEBELUM modul `sharp` dimuat — kalau
 * tidak, teks watermark di server bisa keluar sebagai kotak-kotak kosong di
 * lingkungan tanpa font sistem. Sekaligus mengecek apakah akses folder Drive
 * untuk foto masih valid.
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { siapkanFontconfig } = await import('@/lib/watermark-font')
    siapkanFontconfig()

    // Periksa akses Drive sekali saat start. Kalau token OAuth sudah mati,
    // foto hanya akan mendarat di tab "foto" spreadsheet — jadi lebih baik
    // ketahuan di log server daripada diam-diam ketahuan weeks kemudian.
    try {
      const { cekAksesDrive } = await import('@/lib/drive')
      const status = await cekAksesDrive()
      if (status.ok) {
        console.log(`[drive] OK — folder "${status.folder}" siap menerima foto.`)
      } else {
        console.warn(`[drive] BELUM SIAP — ${status.pesan}`)
      }
    } catch (err) {
      console.warn('[drive] Pemeriksaan akses gagal:', err)
    }
  }
}
