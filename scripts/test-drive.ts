/**
 * Tes unggah foto ke Drive (dev-only).
 * Jalankan: npx tsx --env-file=.env.local scripts/test-drive.ts
 */
import sharp from 'sharp'

async function main() {
  const { uploadToDrive } = await import('../src/lib/drive.ts')
  const buf = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#336699' },
  })
    .jpeg()
    .toBuffer()

  console.log('folder:', process.env.DRIVE_FOLDER_ID)
  try {
    const id = await uploadToDrive(buf, 'tes-watermark.jpg', 'image/jpeg')
    console.log('OK fileId:', id)
    console.log('link:', `https://drive.google.com/uc?export=view&id=${id}`)
  } catch (err) {
    console.error('GAGAL:', err)
  }
}

main()
