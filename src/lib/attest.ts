/**
 * Token challenge & tanda tangan audit.
 *
 * Challenge: server menerbitkan token bertanda tangan berisi nonce + waktu
 * terbit. Client WAJIB mengambil lokasi GPS *setelah* Challenge ini terbit,
 * lalu mengirimkannya balik bersama request absen. Ini menutup celah
 * "replay": payload GPS lama yang direkam sebelumnya tidak akan cocok karena
 * timestamp-nya lebih lama dari challenge.
 *
 * Signature: HMAC dari isi record absensi. Disimpan di spreadsheet sebagai
 * bukti bahwa baris itu tidak diubah manual setelah dibuat — kalau ada yang
 * men edit koordinat/timestamp di sheet, signature tidak akan cocok lagi.
 */

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

/** Kunci turunan dari JWT_SECRET supaya tidak ada kunci tambahan di .env. */
function secret(): Buffer {
  return createHmac('sha256', 'presensi-attest-v1')
    .update(process.env.JWT_SECRET ?? 'dev-secret')
    .digest()
}

export interface ChallengePayload {
  /** Nonce acak, unik per sesi absen */
  nonce: string
  /** Epoch ms penerbitan challenge */
  iat: number
  /** staff_id yang meminta challenge */
  staff_id: string
  /** jenis absen: 'masuk' | 'pulang' */
  kind: 'masuk' | 'pulang'
}

/** Terbitkan challenge baru untuk staff + jenis absen tertentu. */
export function issueChallenge(staff_id: string, kind: 'masuk' | 'pulang'): ChallengePayload {
  return {
    nonce: randomUUID(),
    iat: Date.now(),
    staff_id,
    kind,
  }
}

/** Serialisasi challenge menjadi string yang bisa dikirim ke client. */
export function encodeChallenge(c: ChallengePayload): string {
  const body = Buffer.from(JSON.stringify(c), 'utf8').toString('base64url')
  const mac = createHmac('sha256', secret()).update(body).digest('base64url')
  return `${body}.${mac}`
}

/**
 * Verifikasi challenge dari client: signature harus cocok (challenge benar
 *-benar diterbitkan server, bukan direkayasa client) dan masih dalam masa
 * berlaku (60 detik).
 */
export function decodeChallenge(encoded: string): ChallengePayload | null {
  try {
    const [body, mac] = encoded.split('.')
    if (!body || !mac) return null
    const expected = createHmac('sha256', secret()).update(body).digest('base64url')
    const a = Buffer.from(expected)
    const b = Buffer.from(mac)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null

    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ChallengePayload
    if (!c?.nonce || !c?.staff_id || !c?.kind) return null
    if (typeof c.iat !== 'number' || !Number.isFinite(c.iat)) return null
    if (Date.now() - c.iat > 60_000) return null
    if (Date.now() - c.iat < -10_000) return null
    return c
  } catch {
    return null
  }
}

/** Hitung signature HMAC atas sebuah record absensi. */
export function signRecord(fields: Record<string, string | number | boolean>): string {
  const canonical = Object.keys(fields)
    .sort()
    .map(k => `${k}=${String(fields[k])}`)
    .join('&')
  return createHmac('sha256', secret()).update(canonical).digest('hex').slice(0, 32)
}

/** Bandingkan signature secara timing-safe. */
export function verifyRecordSignature(
  fields: Record<string, string | number | boolean>,
  signature: string,
): boolean {
  const expected = signRecord(fields)
  const a = Buffer.from(expected)
  const b = Buffer.from(signature ?? '')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
