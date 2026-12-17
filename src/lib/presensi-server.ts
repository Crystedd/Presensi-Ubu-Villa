/**
 * Pipeline verifikasi absensi di server.
 *
 * Urutannya penting:
 *  1. Challenge GPS didekode (memastikan bukti benar-benar dibuat untuk sesi
 *     ini, bukan rekaman lama).
 *  2. Bukti GPS dinilai (segar, cukup titik, kecepatan wajar, bukan emulator).
 *  3. Geofence dicek terhadap lokasi yang sudah divalidasi.
 *  4. Watermark digambar server (bukan client) dengan data otoritatif.
 *  5. Signature HMAC dihitung untuk jejak audit.
 *
 * Client tidak pernah menentukan isi watermark maupun lokasi yang dipakai
 * geofence — keduanya berasal dari server.
 */

import { NextRequest } from 'next/server'
import { decodeChallenge } from '@/lib/attest'
import { checkGeofence, type LokasiGPS } from '@/lib/geo'
import { validateGps, type GpsVerdict } from '@/lib/gps'
import { clientIp, lookupIpLocation } from '@/lib/ipgeo'
import { applyServerWatermark } from '@/lib/watermark-server'
import { formatTanggalWIB, formatWaktuWIB } from '@/lib/utils'
import type { PresensiPayload } from '@/lib/photo'

export interface VerifikasiGps {
  ok: boolean
  error?: string
  status: number
  verdict: GpsVerdict | null
  lokasi: LokasiGPS | null
  nonce: string
}

/**
 * Nilai bukti GPS dari payload dan terapkan aturan geofence villa.
 */
export async function verifikasiGps(
  req: NextRequest,
  payload: PresensiPayload,
  villa: string,
  fence: { lat: number; lng: number; radius: number } | null | undefined,
  staffId: string,
  kind: 'masuk' | 'pulang',
): Promise<VerifikasiGps> {
  const gagal = (
    error: string,
    status = 403,
    verdict: GpsVerdict | null = null,
    nonce = '',
  ): VerifikasiGps => ({ ok: false, error, status, verdict, lokasi: null, nonce })

  // 1. Challenge — harus sah dan milik staff ini.
  const challenge = decodeChallenge(payload.challenge)
  if (!challenge) {
    return gagal(
      'Sesi GPS tidak valid atau sudah kedaluwarsa. Muat ulang halaman lalu coba lagi.',
      400,
    )
  }
  if (challenge.staff_id !== staffId) {
    return gagal('Sesi GPS tidak cocok dengan pengguna yang sedang login.', 403)
  }
  if (challenge.kind !== kind) {
    return gagal('Sesi GPS tidak cocok dengan jenis absen.', 403)
  }

  // 2. Penilaian bukti GPS.
  const ip = await lookupIpLocation(clientIp(req.headers))
  const verdict = validateGps({
    samples: payload.samples,
    device: payload.device,
    serverNow: Date.now(),
    clientNow: payload.clientNow,
    challengeIat: challenge.iat,
    challengeAt: payload.challengeAt,
    ip,
  })

  if (verdict.status === 'ditolak') {
    return gagal(verdict.alasan[0] ?? 'Bukti GPS tidak valid.', 403, verdict, challenge.nonce)
  }

  // 3. Geofence villa — memakai lokasi yang sudah divalidasi server.
  if (fence) {
    const result = checkGeofence(verdict.lokasi, fence)
    if (!result.ok) {
      return gagal(
        `Lokasi kamu di luar area ${villa} (${Math.round(result.distance)}m dari titik villa, batas ${result.radius}m).`,
        403,
        verdict,
        challenge.nonce,
      )
    }
  }

  return { ok: true, status: 200, verdict, lokasi: verdict.lokasi, nonce: challenge.nonce }
}

/**
 * Bakar watermark server ke foto: nama & villa dari sesi login, jam dari
 * server, koordinat dari GPS yang sudah divalidasi.
 */
export async function watermarkFoto(
  base64: string,
  opts: { nama: string; villa: string; lokasi: LokasiGPS; kodeBukti: string },
): Promise<string> {
  const now = new Date()
  return applyServerWatermark(base64, {
    nama: opts.nama,
    villa: opts.villa,
    tanggal: formatTanggalWIB(now),
    waktu: formatWaktuWIB(now),
    lat: opts.lokasi.lat,
    lng: opts.lokasi.lng,
    accuracy: opts.lokasi.accuracy,
    kodeBukti: opts.kodeBukti,
  })
}
