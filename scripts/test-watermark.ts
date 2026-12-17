/**
 * Tes watermark server-side (dev-only).
 * Jalankan: npx tsx scripts/test-watermark.ts
 */
import sharp from 'sharp'
import { applyServerWatermark } from '../src/lib/watermark-server.ts'

// Foto uji: gradien + kotak, supaya watermark jelas terbaca.
async function main() {
  const width = 480
  const height = 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#0f766e"/>
  </linearGradient></defs>
  <rect width="${width}" height="${height}" fill="url(#g)"/>
  <circle cx="240" cy="150" r="70" fill="#ffffff" opacity="0.85"/>
  </svg>`
  const input = await sharp(Buffer.from(svg)).jpeg().toBuffer()

  const out = await applyServerWatermark(input.toString('base64'), {
    nama: 'Budi Santoso',
    villa: 'Villa Melati 3',
    tanggal: '2026-11-02',
    waktu: '07:42',
    lat: -6.2087634,
    lng: 106.8456142,
    accuracy: 11.4,
    kodeBukti: 'A1B2C3D4',
  })

  console.log('base64 masuk :', input.toString('base64').length)
  console.log('base64 keluar:', out.length, '(batas sel Sheets 50.000)')

  const buf = Buffer.from(out, 'base64')
  const meta = await sharp(buf).metadata()
  console.log('dimensi keluar:', meta.width + 'x' + meta.height, meta.format)

  // Cek band bawah benar-benar berisi teks (bukan bidang kosong).
  const band = await sharp(buf)
    .extract({ left: 0, top: Math.floor(height * 0.72), width, height: Math.floor(height * 0.28) })
    .greyscale()
    .stats()
  console.log('kontras band watermark:', Math.round(band.channels[0].stdev), '(semakin tinggi, makin jelas teksnya)')

  await sharp(buf).toFile('.tmp-check/watermark-hasil.jpg')
  console.log('disimpan ke .tmp-check/watermark-hasil.jpg')

}

main().catch(e => { console.error(e); process.exit(1) })
