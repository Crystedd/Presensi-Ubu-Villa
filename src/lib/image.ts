/**
 * Kompresi frame kamera menjadi JPEG + base64 yang muat dalam satu sel Sheets.
 *
 * Watermark digambar langsung di canvas, jadi foto yang diambil sudah langsung
 * membawa nama, villa, waktu, dan koordinat GPS — tidak perlu menunggu
 * diproses server. Saat foto disimpan, server menimpa pita watermark dengan
 * versi otoritatif (pita buram penuh, geometri sama).
 */

import {
  FONT_WATERMARK,
  WARNA_PITA,
  WARNA_TEKS,
  layoutWatermark,
} from '@/lib/watermark-layout'
import { TILE_SIZE, visibleMapTiles } from '@/lib/map'

export interface CapturedPhoto {
  blob: Blob
  base64: string
}

/** Isi watermark yang digambar di atas foto. */
export interface OpsiWatermark {
  /** Baris-baris teks watermark, sudah diformat. */
  baris: string[]
  /** Mini-map lokasi yang ikut dibakar ke dalam foto. */
  peta?: { lat: number; lng: number; accuracy: number }
  /** Label aksi pada badge foto. */
  jenis?: 'MASUK' | 'PULANG'
  /** Jam singkat untuk badge, mis. 09:30. */
  waktu?: string
}

const WIDTHS = [480, 400, 320, 240]
const QUALITIES = [0.6, 0.45, 0.3]

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Gagal membaca foto'))
    reader.readAsDataURL(blob)
  })
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      b => (b ? resolve(b) : reject(new Error('Gagal membuat JPEG'))),
      'image/jpeg',
      quality,
    )
  })
}

/** Gambar pita watermark di bagian bawah canvas. */
function gambarWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  baris: string[],
): void {
  const { fontSize, lineHeight, padding, bandHeight } = layoutWatermark(width, baris.length)
  const top = height - bandHeight

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = WARNA_PITA
  ctx.fillRect(0, top, width, bandHeight)
  ctx.fillStyle = WARNA_TEKS
  ctx.font = `${fontSize}px ${FONT_WATERMARK}`
  ctx.textBaseline = 'alphabetic'
  baris.forEach((line, i) => {
    ctx.fillText(line, padding, top + padding + i * lineHeight + fontSize)
  })
  ctx.restore()
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timeout = window.setTimeout(() => {
      image.src = ''
      reject(new Error('Tile peta terlalu lama dimuat'))
    }, 4000)
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      window.clearTimeout(timeout)
      resolve(image)
    }
    image.onerror = () => {
      window.clearTimeout(timeout)
      reject(new Error('Tile peta gagal dimuat'))
    }
    image.src = url
  })
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Gambar mini-map dan badge waktu. Tetap menggambar fallback bila tile sedang offline. */
async function gambarBuktiVisual(
  ctx: CanvasRenderingContext2D,
  width: number,
  watermark: OpsiWatermark,
): Promise<void> {
  if (!watermark.peta) return
  const margin = Math.max(8, Math.round(width * 0.025))
  const mapWidth = Math.round(width * 0.36)
  const mapHeight = Math.round(mapWidth * 0.62)
  const radius = Math.max(7, Math.round(width * 0.02))

  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.28)'
  ctx.shadowBlur = Math.round(width * 0.025)
  roundedRect(ctx, margin, margin, mapWidth, mapHeight, radius)
  ctx.fillStyle = '#dbeafe'
  ctx.fill()
  ctx.clip()

  const tiles = visibleMapTiles(watermark.peta, mapWidth, mapHeight)
  const loaded = await Promise.allSettled(tiles.map(async tile => ({ tile, image: await loadImage(tile.url) })))
  let mapLoaded = false
  loaded.forEach(result => {
    if (result.status !== 'fulfilled') return
    mapLoaded = true
    ctx.drawImage(result.value.image, margin + result.value.tile.left, margin + result.value.tile.top, TILE_SIZE, TILE_SIZE)
  })
  if (!mapLoaded) {
    ctx.strokeStyle = '#93c5fd'
    ctx.lineWidth = 1
    for (let n = -mapHeight; n < mapWidth + mapHeight; n += 24) {
      ctx.beginPath(); ctx.moveTo(margin + n, margin); ctx.lineTo(margin + n + mapHeight, margin + mapHeight); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(margin + n, margin + mapHeight); ctx.lineTo(margin + n + mapHeight, margin); ctx.stroke()
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,.86)'
  ctx.fillRect(margin + mapWidth - 69, margin + mapHeight - 13, 69, 13)
  ctx.fillStyle = '#475569'
  ctx.font = `7px ${FONT_WATERMARK}`
  ctx.textBaseline = 'middle'
  ctx.fillText('© OpenStreetMap', margin + mapWidth - 66, margin + mapHeight - 6.5)
  ctx.restore()

  // Pin biru tepat di pusat koordinat.
  const pinX = margin + mapWidth / 2
  const pinY = margin + mapHeight / 2
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.35)'
  ctx.shadowBlur = 4
  ctx.fillStyle = '#2563eb'
  ctx.beginPath(); ctx.arc(pinX, pinY - 4, 8, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke()
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pinX, pinY - 4, 2.5, 0, Math.PI * 2); ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.font = `bold ${Math.max(10, Math.round(width / 38))}px ${FONT_WATERMARK}`
  const label = watermark.jenis ?? 'GPS'
  const time = watermark.waktu ? `  ${watermark.waktu}` : ''
  const text = `${label}${time}`
  const badgeW = Math.ceil(ctx.measureText(text).width + margin * 1.5)
  const badgeH = Math.max(24, Math.round(width * 0.075))
  roundedRect(ctx, width - margin - badgeW, margin, badgeW, badgeH, badgeH / 2)
  ctx.fillStyle = watermark.jenis === 'PULANG' ? '#2563eb' : '#16a34a'
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width - margin - badgeW + margin * 0.75, margin + badgeH / 2)
  ctx.restore()
}

/** Ambil frame dari video, perkecil, dan gambar watermark sampai base64-nya muat di sel Sheets. */
export async function compressFrame(
  video: HTMLVideoElement,
  maxBase64Len = 45000,
  watermark?: OpsiWatermark,
): Promise<CapturedPhoto> {
  const srcW = video.videoWidth
  const srcH = video.videoHeight
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!

  for (const maxW of WIDTHS) {
    const scale = Math.min(1, maxW / srcW)
    const w = Math.max(1, Math.round(srcW * scale))
    const h = Math.max(1, Math.round(srcH * scale))

    canvas.width = w
    canvas.height = h
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    // Mirror horizontal (selfie)
    ctx.save()
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, w, h)
    ctx.restore()

    // Bukti visual dan watermark digambar setelah mirror, dalam koordinat biasa — kalau tidak,
    // teksnya ikut terbalik.
    if (watermark?.baris.length) {
      await gambarBuktiVisual(ctx, w, watermark)
      gambarWatermark(ctx, w, h, watermark.baris)
    }

    for (const quality of QUALITIES) {
      const blob = await toBlob(canvas, quality)
      const base64 = await blobToBase64(blob)
      if (base64.length <= maxBase64Len) return { blob, base64 }
    }
  }

  throw new Error('Foto tidak bisa diperkecil')
}
