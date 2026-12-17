/**
 * Tes watermark server di lingkungan TANPA font sistem (dev-only).
 *
 * Jalankan:
 *   npx tsx scripts/test-watermark-nofont.ts
 *
 * Mensimulasikan server/container yang tidak punya font terpasang: konfigurasi
 * fontconfig diarahkan ke direktori kosong, lalu font bawaan proyek
 * diaktifkan lewat siapkanFontconfig() — persis seperti yang dilakukan
 * `src/instrumentation.ts` saat server start.
 */
import { writeFileSync, mkdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

async function main() {
  const dirKosong = join(tmpdir(), 'wm-kosong')
  mkdirSync(join(dirKosong, 'cache'), { recursive: true })
  writeFileSync(
    join(dirKosong, 'fonts.conf'),
    `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${dirKosong}</dir>
  <cachedir>${join(dirKosong, 'cache')}</cachedir>
</fontconfig>`,
  )
  process.env.FONTCONFIG_FILE = join(dirKosong, 'fonts.conf')
  process.env.FONTCONFIG_PATH = dirKosong

  // PENTING: fontconfig disiapkan sebelum modul sharp dimuat.
  const { siapkanFontconfig } = await import('../src/lib/watermark-font.ts')
  siapkanFontconfig()

  const { applyServerWatermark } = await import('../src/lib/watermark-server.ts')
  const sharp = (await import('sharp')).default

  const width = 480
  const height = 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="${width}" height="${height}" fill="#1e3a8a"/>
  <circle cx="240" cy="150" r="70" fill="#ffffff" opacity="0.85"/>
</svg>`
  const input = await sharp(Buffer.from(svg)).jpeg().toBuffer()

  const out = await applyServerWatermark(input.toString('base64'), {
    nama: 'Budi Santoso',
    villa: 'Villa Melati 3',
    tanggal: '2026-11-04',
    waktu: '07:42',
    lat: -6.2087634,
    lng: 106.8456142,
    accuracy: 11.4,
    kodeBukti: 'A1B2C3D4',
  })

  mkdirSync('.tmp-check', { recursive: true })
  await sharp(Buffer.from(out, 'base64')).toFile('.tmp-check/watermark-nofont.jpg')
  console.log('disimpan ke .tmp-check/watermark-nofont.jpg')

  // Simulasi foto yang sudah membawa watermark client-side (4 baris, digambar
  // di canvas browser), lalu dilapisi watermark server (5 baris).
  const barisClient = [
    'Nama: Budi Santoso',
    'Villa: Villa Melati 3',
    '2026-11-04 07:42 WIB',
    'GPS -6.208763, 106.845614 (±11m)',
  ]
  const fontSize = Math.max(9, Math.round(width / 44))
  const lineHeight = Math.round(fontSize * 1.42)
  const padding = Math.round(fontSize * 0.75)
  const bandClient = barisClient.length * lineHeight + padding * 2
  const svgClient = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${bandClient}">
<rect x="0" y="0" width="${width}" height="${bandClient}" fill="#0b0b0b"/>
${barisClient
  .map(
    (l, i) =>
      `<text x="${padding}" y="${padding + i * lineHeight + fontSize}" fill="#ffffff" font-family="sans-serif" font-size="${fontSize}">${l}</text>`,
  )
  .join('')}
</svg>`
  const fotoClient = await sharp(Buffer.from(svg))
    .composite([{ input: Buffer.from(svgClient), top: height - bandClient, left: 0 }])
    .jpeg()
    .toBuffer()

  const akhir = await applyServerWatermark(fotoClient.toString('base64'), {
    nama: 'Budi Santoso',
    villa: 'Villa Melati 3',
    tanggal: '2026-11-04',
    waktu: '07:42',
    lat: -6.2087634,
    lng: 106.8456142,
    accuracy: 11.4,
    kodeBukti: 'A1B2C3D4',
  })
  await sharp(Buffer.from(akhir, 'base64')).toFile('.tmp-check/watermark-ganda.jpg')
  console.log('disimpan ke .tmp-check/watermark-ganda.jpg')
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
