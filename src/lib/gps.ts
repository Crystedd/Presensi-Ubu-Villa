/**
 * Pemeriksaan bukti GPS di server — lapisan anti-fake-GPS.
 *
 * Prinsip: koordinat yang dikirim browser tidak pernah dipercaya apa adanya.
 * Client wajib mengirim beberapa titik lokasi (multi-sample) beserta cap waktu
 * perangkat, server menguji apakah bukti itu masuk akal (segar, cukupске,
 * kecepatan wajar, bukan lompatan antar-villa), lalu baru dipakai untuk
 * geofence dan watermark.
 *
 * Semua yang dihitung di sini murni (tanpa I/O) supaya bisa diuji.
 */

import { distanceMeters, type LokasiGPS } from './geo'

export interface GpsSample {
  lat: number
  lng: number
  /** Radius akurasi meter */
  accuracy: number
  /** Epoch ms saat fix GPS diambil (jam perangkat) */
  timestamp: number
  speed?: number | null
  heading?: number | null
}

export interface DeviceSignals {
  userAgent?: string
  webdriver?: boolean
  emulator?: boolean
  permission?: string
  accelerometer?: boolean
  timezone?: string
  languages?: string
  platform?: string
  touchpoints?: number
}

export type GpsStatus = 'ok' | 'perlu_ditinjau' | 'ditolak'

export interface GpsVerdict {
  status: GpsStatus
  /** 0..100, makin tinggi makin trusted */
  skor: number
  /** Alasan penolakan / catatan untuk Reviewed admin */
  alasan: string[]
  /** Lokasi utama = sample dengan akurasi terbaik */
  lokasi: LokasiGPS
  samples: GpsSample[]
  ipLat: number | null
  ipLng: number | null
  ipJarakM: number | null
}

/**
 * Selisih jam perangkat vs server yang masih diterima (ms).
 *
 * Ini adalah GERBANG KESEGARAN: `clientNow` (jam perangkat saat request
 * dibuat) harus dekat dengan jam server. Tanpa gerbang ini, penyerang bisa
 * membuat garis waktu perangkat yang palsu sendiri (mis. challenge发布时间
 * 3 jam lalu) dan bukti GPS lama tetap lolos.
 *
 * Batas 10 menit cukup lega untuk drift jam perangkat (biasanya < 1 detik
 * karena sinkron NTP) tapi tetap membatasi jendela replay.
 */
export const MAX_SKEW_MS = 10 * 60_000
/** Toleransi selisih pengukuran waktu server vs perangkat (ms). */
export const ELAPSED_TOLERANCE_MS = 60_000
/** Jendela waktu maksimum pengumpulan titik GPS setelah challenge (ms). */
export const MAX_COLLECT_WINDOW_MS = 90_000
/** Bukti dianggap basi setelah ini (ms). */
export const MAX_AGE_MS = 120_000
/** Jarak antar-sample minimum agar bukti tidak dianggap "ditempel". */
export const MIN_SPAN_MS = 1_500
/** Akurasi GPS maksimum yang masih diterima (m). */
export const MAX_SAMPLE_ACCURACY = 100
/** Kecepatan maksimum yang masih mungkin (m/s) — 180 km/h. */
export const MAX_SPEED_MPS = 50
/** Selisih GPS vs lokasi IP yang masih dianggap wajar (m). */
export const IP_MATCH_LIMIT_M = 50_000

/**
 * Titik representatif dari sekumpulan sample: median latitude/longitude dan
 * median akurasi. Median lebih tahan terhadap satu sample pencilan (mis.
 * satu koordinat palsu di antara sample yang benar).
 */
export function summarizeSamples(samples: GpsSample[]): LokasiGPS {
  if (samples.length === 0) return { lat: 0, lng: 0, accuracy: 0 }
  const median = (nums: number[]) => {
    const s = [...nums].sort((a, b) => a - b)
    const mid = Math.floor(s.length / 2)
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
  }
  return {
    lat: median(samples.map(s => s.lat)),
    lng: median(samples.map(s => s.lng)),
    accuracy: median(samples.map(s => s.accuracy)),
  }
}

/** Parse daftar sample dari payload client (tidak dipercaya, hanya dibersihkan). */
export function parseSamples(input: unknown): GpsSample[] {
  if (!Array.isArray(input)) return []
  const out: GpsSample[] = []
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue
    const o = raw as Record<string, unknown>
    const lat = Number(o.lat)
    const lng = Number(o.lng)
    const accuracy = Number(o.accuracy)
    const timestamp = Number(o.timestamp)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue
    if (!Number.isFinite(timestamp) || timestamp <= 0) continue
    const speed = Number(o.speed)
    const heading = Number(o.heading)
    out.push({
      lat,
      lng,
      accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : 0,
      timestamp,
      speed: Number.isFinite(speed) ? speed : null,
      heading: Number.isFinite(heading) ? heading : null,
    })
  }
  return out.sort((a, b) => a.timestamp - b.timestamp)
}

/** Parse sinyal perangkat dari client (indikatif, bukan otoritatif). */
export function parseDevice(input: unknown): DeviceSignals {
  if (!input || typeof input !== 'object') return {}
  const o = input as Record<string, unknown>
  const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : undefined)
  return {
    userAgent: str('userAgent'),
    webdriver: o.webdriver === true,
    emulator: o.emulator === true,
    permission: str('permission'),
    accelerometer: o.accelerometer === true,
    timezone: str('timezone'),
    languages: str('languages'),
    platform: str('platform'),
    touchpoints: Number.isFinite(Number(o.touchpoints)) ? Number(o.touchpoints) : undefined,
  }
}

interface ValidateOptions {
  samples: GpsSample[]
  device: DeviceSignals
  /** Epoch ms server */
  serverNow: number
  /** Epoch ms perangkat saat request dibuat (jam perangkat) */
  clientNow: number
  /** Epoch ms challenge GPS diterbitkan (jam server) */
  challengeIat: number
  /** Epoch ms perangkat saat challenge diterima (jam perangkat) */
  challengeAt: number
  /** Lokasi kasar berdasarkan IP, kalau tersedia */
  ip?: { lat: number; lng: number } | null
}

/**
 * Nilai bukti GPS. Mengembalikan status + skor; `ditolak` berarti request
 * harus ditolak server.
 */
export function validateGps(opts: ValidateOptions): GpsVerdict {
  const { samples, device, serverNow, clientNow, challengeIat, challengeAt } = opts
  const alasan: string[] = []
  let skor = 100

  const fallbackLokasi: LokasiGPS = samples[0]
    ? { lat: samples[0].lat, lng: samples[0].lng, accuracy: samples[0].accuracy }
    : { lat: 0, lng: 0, accuracy: 0 }

  const tolak = (alasan_: string): GpsVerdict => ({
    status: 'ditolak',
    skor: 0,
    alasan: [alasan_],
    lokasi: fallbackLokasi,
    samples,
    ipLat: opts.ip?.lat ?? null,
    ipLng: opts.ip?.lng ?? null,
    ipJarakM: null,
  })

  if (samples.length < 3) {
    return tolak('Bukti GPS tidak lengkap — butuh minimal 3 titik lokasi.')
  }

  // ── Anchoring ke challenge (anti-replay, kebal jam perangkat salah setel)
  //
  // Server mengukur sendiri selang waktu sejak challenge diterbitkan:
  //   elapsedServer = serverNow - challenge.iat        (jam server)
  // Client mengukur selang yang sama di jamnya sendiri:
  //   elapsedClient = clientNow - challengeAt          (jam perangkat)
  //
  // Keduanya diukur dari EVENT YANG SAMA (penerbitan challenge), jadi
  // selisih jam perangkat otomatis hilang — tidak perlu dikoreksi dan tidak
  // bisa dimipulasikan. Yang diperiksa: apakah kedua selang itu cocok.
  //
  // Efeknya: rekaman GPS lama yang dikirim ulang tidak akan cocok, karena
  // client akan mengklaim "saya mengambil GPS 3 jam lalu" sementara server
  // tahu challenge baru saja diterbitkan.
  const elapsedServer = serverNow - challengeIat
  const elapsedClient = clientNow - challengeAt

  // Gerbang kesegaran: jam perangkat saat request dibuat harus dekat dengan
  // jam server. Tanpa ini, penyerang bisa mengarang garis waktu perangkat
  // sendiri dan bukti GPS lama tetap lolos.
  if (clientNow > 0) {
    const skew = Math.abs(serverNow - clientNow)
    if (skew > MAX_SKEW_MS) {
      return tolak('Jam perangkat berbeda jauh dari jam server — setel jam HP lalu coba lagi.')
    }
  }

  if (challengeAt > 0 && clientNow > 0) {
    if (Math.abs(elapsedClient - elapsedServer) > ELAPSED_TOLERANCE_MS) {
      return tolak('Selang waktu bukti GPS tidak konsisten dengan sesi absen — bukti tidak valid.')
    }
  }

  // Sample harus diambil SESUDAH challenge diterima — inilah penutup utama
  // terhadap rekaman yang dikirim ulang.
  const tAwal = Math.min(...samples.map(s => s.timestamp))
  const tAkhir = Math.max(...samples.map(s => s.timestamp))
  if (challengeAt > 0 && tAwal < challengeAt - 5_000) {
    return tolak('Bukti GPS diambil sebelum sesi absen dimulai — bukti tidak valid.')
  }

  // Sample harus diambil dalam jendela pengumpulan yang wajar (challenge
  // diikuti ～6 detik pengambilan titik), bukan dari waktu yang jauh berbeda.
  if (challengeAt > 0 && tAkhir > challengeAt + MAX_COLLECT_WINDOW_MS) {
    return tolak('Bukti GPS tidak berasal dari sesi pengambilan ini — bukti tidak valid.')
  }

  // Sample tidak boleh bertanggal masa depan.
  if (clientNow > 0 && tAkhir > clientNow + 10_000) {
    return tolak('Cap waktu GPS berada di masa depan — bukti tidak valid.')
  }

  // Challenge terlalu lama dipakai — sesi terlalu lama, minta ulang.
  if (elapsedServer > MAX_COLLECT_WINDOW_MS) {
    return tolak('Sesi GPS terlalu lama — muat ulang halaman lalu coba lagi.')
  }

  const normalized = samples.map(s => ({ ...s, t: s.timestamp }))

  // Bukti harus menunjukkan rentang waktu nyata, bukan beberapa salinan
  // momentary dari koordinat yang sama.
  const tMin = Math.min(...normalized.map(s => s.t))
  const tMax = Math.max(...normalized.map(s => s.t))
  if (tMax - tMin < MIN_SPAN_MS) {
    return tolak('Bukti GPS tidak menunjukkan perpindahan waktu yang wajar.')
  }

  // Kecepatan antar-sample: lompatan besar = teleportasi antar-villa.
  for (let i = 1; i < normalized.length; i++) {
    const dt = (normalized[i].t - normalized[i - 1].t) / 1000
    if (dt <= 0) continue
    const d = distanceMeters(normalized[i - 1], normalized[i])
    if (d / dt > MAX_SPEED_MPS) {
      return tolak('Perpindahan lokasi tidak wajar — indikasi GPS palsu.')
    }
  }

  // Akurasi: terlalu buruk = tidak bisa membuktikan kehadiran.
  const maxAccuracy = Math.max(...normalized.map(s => s.accuracy))
  if (maxAccuracy > MAX_SAMPLE_ACCURACY) {
    return tolak(
      `Akurasi GPS terlalu rendah (${Math.round(maxAccuracy)}m) — pindah ke area terbuka lalu coba lagi.`,
    )
  }
  if (normalized.every(s => s.accuracy === 0)) {
    skor -= 20
    alasan.push('Akurasi GPS dilaporkan 0 meter (tidak wajar).')
  }

  // Koordinat yang benar-benar tidak bergerak di semua sample mencurigakan.
  const titikAwal = normalized[0]
  const semuaSama = normalized.every(
    s => distanceMeters(titikAwal, s) < 0.01 && s.accuracy === titikAwal.accuracy,
  )
  if (semuaSama) {
    skor -= 35
    alasan.push('Seluruh titik GPS identik dan akurasinya sama persis (tidak wajar).')
  }

  // Sinyal perangkat.
  if (device.webdriver) {
    return tolak('Browser terdeteksi berjalan otomatis (emulasi) — absen ditolak.')
  }
  if (device.emulator) {
    return tolak('Perangkat terdeteksi emulator — absen ditolak.')
  }
  if (device.permission && device.permission !== 'granted') {
    skor -= 10
    alasan.push('Izin lokasi perangkat bukan "granted".')
  }
  if (device.accelerometer === false) {
    skor -= 10
    alasan.push('Sensor gerak tidak terdeteksi.')
  }
  if (samples.length < 3) {
    skor -= 10
    alasan.push('Jumlah titik GPS kurang dari ideal (minimal 3).')
  }

  // Cross-check kasar dengan lokasi IP. Selisih besar → perlu ditinjau admin
  // (bukan ditolak outright, karena lokasi IP seluler bisa menyimpang).
  let ipJarakM: number | null = null
  const ip = opts.ip
  if (ip && Number.isFinite(ip.lat) && Number.isFinite(ip.lng)) {
    ipJarakM = distanceMeters(fallbackLokasi, ip)
    if (ipJarakM > IP_MATCH_LIMIT_M) {
      skor -= 40
      alasan.push(
        `Lokasi berdasarkan IP berbeda ${Math.round(ipJarakM / 1000)}km dari koordinat GPS.`,
      )
    }
  }

  // Titik representatif = median seluruh sample (tahan terhadap satu
  // koordinat pencilan di antara sample yang benar).
  const lokasi = summarizeSamples(normalized)

  const status: GpsStatus = skor < 70 ? 'perlu_ditinjau' : 'ok'
  return {
    status,
    skor: Math.max(0, Math.min(100, skor)),
    alasan,
    lokasi,
    samples: normalized,
    ipLat: ip?.lat ?? null,
    ipLng: ip?.lng ?? null,
    ipJarakM,
  }
}
