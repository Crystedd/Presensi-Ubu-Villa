/**
 * Utilitas geolokasi — dipakai di browser (untuk watermark) dan di server
 * (untuk validasi geofence).
 */

export interface GeoPoint {
  lat: number
  lng: number
}

export interface LokasiGPS extends GeoPoint {
  /** Radius akurasi dalam meter */
  accuracy: number
}

const R = 6371000 // jari-jari bumi dalam meter

/** Jarak dua titik koordinat dalam meter (haversine). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Format koordinat + akurasi untuk ditampilkan, mis. "-6.208763, 106.845614 (±15m)". */
export function formatLokasi(lokasi: LokasiGPS): string {
  const lat = lokasi.lat.toFixed(6)
  const lng = lokasi.lng.toFixed(6)
  const acc = Math.round(lokasi.accuracy)
  return `${lat}, ${lng} (±${acc}m)`
}

/** Normalisasi input lokasi dari client; null kalau tidak valid. */
export function parseLokasi(input: unknown): LokasiGPS | null {
  if (!input || typeof input !== 'object') return null
  const o = input as Record<string, unknown>
  const lat = Number(o.lat)
  const lng = Number(o.lng)
  const accuracy = Number(o.accuracy)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return {
    lat,
    lng,
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : 0,
  }
}

export interface Geofence {
  lat: number
  lng: number
  /** Radius yang diizinkan dalam meter */
  radius: number
}

export interface GeofenceResult {
  ok: boolean
  /** Jarak aktual dari titik villa dalam meter */
  distance: number
  /** Radius villa dalam meter */
  radius: number
  /** Villa tidak punya geofence → lokasi tidak divalidasi */
  tanpaGeofence: boolean
}

/**
 * Periksa apakah lokasi staff berada di dalam radius villa.
 *
 * Batas toleransi memakai akurasi GPS (dibatasi 30m) supaya penolakan tidak
 * terjadi karena noise GPS di dalam ruangan, tapi lokasi yang jelas di luar
 * radius tetap ditolak.
 */
export function checkGeofence(
  lokasi: LokasiGPS,
  villa: Geofence | null | undefined,
): GeofenceResult {
  if (!villa) {
    return { ok: true, distance: 0, radius: 0, tanpaGeofence: true }
  }
  const distance = distanceMeters(lokasi, villa)
  const toleransi = Math.min(lokasi.accuracy, 30)
  return {
    ok: distance <= villa.radius + toleransi,
    distance,
    radius: villa.radius,
    tanpaGeofence: false,
  }
}
