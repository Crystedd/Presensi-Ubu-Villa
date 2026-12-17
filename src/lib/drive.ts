/**
 * Akses Google Drive memakai kredensial user (OAuth), bukan service account.
 *
 * Service account tidak punya storage quota di Drive, jadi upload foto hanya
 * bisa dilakukan atas nama akun pemilik folder. Setelah otorisasi sekali,
 * refresh token dipakai untuk seterusnya.
 *
 * Setting env: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET,
 * GOOGLE_REFRESH_TOKEN.
 *
 * Perhatian: refresh token berumur. Selama OAuth app berstatus "Testing",
 * Google mencabutnya otomatis setelah 7 hari. Publishing status harus "In
 * production" supaya token bertahan.
 */

import { Readable } from 'stream'
import { google } from 'googleapis'
import { makeAuth } from '@/lib/sheets'

function userAuth() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN
  if (!clientId || !clientSecret || !refreshToken) return null

  const auth = new google.auth.OAuth2(clientId, clientSecret)
  auth.setCredentials({ refresh_token: refreshToken })
  return auth
}

/** Drive API yang dipakai user (bukan service account). */
function userDrive() {
  const auth = userAuth()
  if (!auth) return null
  return google.drive({ version: 'v3', auth })
}

/**
 * Terjemahkan error Google API jadi penyebab yang bisa ditindaklanjuti.
 *
 * `invalid_grant` berarti refresh token kedaluwarsa atau dicabut — penyebab
 * paling sering: OAuth client masih berstatus "Testing" (token expires after
 * 7 days), token dicabut manual, atau password akun diganti.
 */
export function jelaskanDriveError(err: unknown): string {
  const e = err as {
    response?: { status?: number; data?: { error?: string; error_description?: string } }
    message?: string
  }
  const status = e?.response?.status
  const reason = e?.response?.data?.error
  const desc = e?.response?.data?.error_description ?? ''

  if (reason === 'invalid_grant' || /invalid_grant/.test(desc)) {
    return (
      'Refresh token Google sudah kedaluwarsa atau dicabut. ' +
      'Jalankan ulang `node --env-file=.env.local scripts/setup-google-oauth.mjs` ' +
      'dan set publishing status OAuth app ke "In production" di Google Cloud Console ' +
      '(status "Testing" membuat refresh token mati otomatis setelah 7 hari).'
    )
  }
  if (status === 404 || reason === 'notFound') {
    return (
      'Folder Drive tidak ditemukan atau tidak bisa diakses oleh akun yang mengotorisasi. ' +
      'Pastikan DRIVE_FOLDER_ID menunjuk folder "FOTO PRESENSI" dan akun itu sama dengan ' +
      'pemilik folder.'
    )
  }
  if (status === 403) {
    return (
      'Akses ke folder Drive ditolak. Scope OAuth yang dipakai tidak cukup untuk ' +
      'menulis ke folder tersebut — jalankan ulang skrip setup OAuth dengan scope ' +
      '`https://www.googleapis.com/auth/drive`.'
    )
  }
  if (status === 429) {
    return 'Kuota API Google habis sementara. Coba lagi beberapa saat lagi.'
  }
  return (
    'Upload ke Drive gagal' +
    (status ? ` (HTTP ${status})` : '') +
    (desc ? `: ${desc}` : e?.message ? `: ${e.message}` : '.')
  )
}

/** Hasil pemeriksaan kesehatan akses Drive. */
export interface StatusDrive {
  ok: boolean
  /** Alasan kalau tidak ok — sudah dalam bahasa user. */
  pesan?: string
  /** Nama folder tujuan, kalau terbaca. */
  folder?: string
}

/**
 * Periksa apakah token OAuth masih hidup dan folder tujuan bisa ditulisi.
 *
 * Dipakai untuk memberi tahu masalah jauh sebelum foto pertama hilang, karena
 * kegagalan upload diam-diam hanya berarti foto tidak masuk folder.
 */
export async function cekAksesDrive(): Promise<StatusDrive> {
  if (!process.env.GOOGLE_REFRESH_TOKEN) {
    return {
      ok: false,
      pesan:
        'GOOGLE_REFRESH_TOKEN belum diisi — foto akan disimpan di tab "foto" spreadsheet, ' +
        'bukan di folder Drive. Jalankan `node --env-file=.env.local scripts/setup-google-oauth.mjs`.',
    }
  }
  if (!process.env.DRIVE_FOLDER_ID) {
    return { ok: false, pesan: 'DRIVE_FOLDER_ID belum diisi.' }
  }

  const drive = userDrive()
  try {
    const res = await drive!.files.get({
      fileId: process.env.DRIVE_FOLDER_ID,
      fields: 'id,name',
      supportsAllDrives: true,
    })
    return { ok: true, folder: res.data.name ?? undefined }
  } catch (err) {
    return { ok: false, pesan: jelaskanDriveError(err) }
  }
}

/** Upload foto ke Drive — butuh kredensial user. */
export async function uploadToDrive(
  buffer: Buffer,
  filename: string,
  mimeType = 'image/jpeg',
): Promise<string> {
  const drive = userDrive()
  if (!drive) throw new Error('Upload ke Drive belum dikonfigurasi')

  const folderId = process.env.DRIVE_FOLDER_ID
  if (!folderId) throw new Error('DRIVE_FOLDER_ID belum diisi')

  const res = await drive.files.create({
    requestBody: { name: filename, parents: [folderId] },
    media: { mimeType, body: Readable.from(buffer) },
    fields: 'id',
    supportsAllDrives: true,
  })
  return res.data.id!
}

/** Ambil isi file dari Drive memakai service account (folder di-share ke SA). */
export async function downloadFromDrive(
  fileId: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const drive = google.drive({ version: 'v3', auth: makeAuth() })

  try {
    const meta = await drive.files.get({
      fileId,
      fields: 'mimeType',
      supportsAllDrives: true,
    })

    const res = await drive.files.get(
      { fileId, alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer' },
    )

    return {
      buffer: Buffer.from(res.data as ArrayBuffer),
      mimeType: meta.data.mimeType ?? 'image/jpeg',
    }
  } catch (err) {
    if ((err as { code?: number }).code === 404) return null
    throw err
  }
}
