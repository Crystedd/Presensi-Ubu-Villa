const TILE_SIZE = 256

export interface MapPoint {
  lat: number
  lng: number
}

export interface MapTile {
  url: string
  left: number
  top: number
}

function clampLatitude(lat: number): number {
  return Math.max(-85.05112878, Math.min(85.05112878, lat))
}

/** Posisi piksel global pada proyeksi Web Mercator yang dipakai OpenStreetMap. */
export function worldPixel({ lat, lng }: MapPoint, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom
  const sin = Math.sin((clampLatitude(lat) * Math.PI) / 180)
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  }
}

/**
 * Tile yang diperlukan untuk membuat peta berpusat tepat pada koordinat.
 * Posisi `left`/`top` relatif terhadap kotak peta.
 */
export function visibleMapTiles(
  point: MapPoint,
  width: number,
  height: number,
  zoom = 16,
): MapTile[] {
  const center = worldPixel(point, zoom)
  const originX = center.x - width / 2
  const originY = center.y - height / 2
  const firstX = Math.floor(originX / TILE_SIZE)
  const lastX = Math.floor((originX + width) / TILE_SIZE)
  const firstY = Math.floor(originY / TILE_SIZE)
  const lastY = Math.floor((originY + height) / TILE_SIZE)
  const count = 2 ** zoom
  const tiles: MapTile[] = []

  for (let y = firstY; y <= lastY; y += 1) {
    if (y < 0 || y >= count) continue
    for (let x = firstX; x <= lastX; x += 1) {
      const wrappedX = ((x % count) + count) % count
      tiles.push({
        url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`,
        left: x * TILE_SIZE - originX,
        top: y * TILE_SIZE - originY,
      })
    }
  }
  return tiles
}

export { TILE_SIZE }
