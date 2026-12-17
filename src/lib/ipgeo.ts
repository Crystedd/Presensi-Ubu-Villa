/**
 * Lokasi kasar berdasarkan IP — cross-check tambahan untuk GPS.
 *
 * Tujuannya bukan presisi (IP hanya akurat sampai level kota), tapi mendeteksi
 * kasus ekstrem: koordinat GPS jauh dari lokasi jaringan perangkat.
 *
 * Semua bersifat opsional: kalau layanan gagal atau IP tidak dipublikasikan
 * (server lokal/VPN), hasilnya null dan pengecekan dilewati.
 */

const TIMEOUT_MS = 1000
const CACHE_MS = 10 * 60_000
const cache = new Map<string, { value: { lat: number; lng: number } | null; expires: number }>()

/** Ambil IP klien dari header proxy. */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return headers.get('x-real-ip') ?? headers.get('cf-connecting-ip')
}

/**
 * Lokasi kasar dari IP. Mengembalikan null bila tidak bisa ditentukan.
 */
export async function lookupIpLocation(ip: string | null): Promise<{
  lat: number
  lng: number
} | null> {
  if (!ip) return null
  const cached = cache.get(ip)
  if (cached && cached.expires > Date.now()) return cached.value
  // IP privat/lokal tidak berguna.
  if (
    ip === '::1' ||
    ip.startsWith('127.') ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('172.16.') ||
    ip.startsWith('::ffff:127.')
  ) {
    return null
  }

  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    const res = await fetch(
      `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,latitude,longitude`,
      { signal: ctrl.signal, cache: 'no-store' },
    )
    clearTimeout(timer)
    if (!res.ok) return null
    const data = (await res.json()) as {
      success?: boolean
      latitude?: number
      longitude?: number
    }
    if (!data.success) return null
    const lat = Number(data.latitude)
    const lng = Number(data.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
    const value = { lat, lng }
    cache.set(ip, { value, expires: Date.now() + CACHE_MS })
    return value
  } catch {
    return null
  }
}
