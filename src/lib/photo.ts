/**
 * Pembacaan payload absensi dari request.
 *
 * Body memuat foto (base64), bukti GPS (beberapa titik + challenge), dan
 * sinyal perangkat. Tidak ada satu pun yang dipercaya apa adanya — semuanya
 * hanya "bukti mentah" yang nanti dinilai server.
 */

import { google } from 'googleapis'
import type { NextRequest } from 'next/server'
import { makeAuth, SPREADSHEET_ID } from '@/lib/sheets'
import { uploadToDrive, jelaskanDriveError } from '@/lib/drive'
import { parseDevice, parseSamples, type DeviceSignals, type GpsSample } from '@/lib/gps'

const PHOTO_SHEET = 'foto'
const PHOTO_HEADERS = ['id', 'staff_id', 'filename', 'mime', 'data', 'created_at']

/** Batas panjang string per sel Google Sheets adalah 50.000 karakter. */
export const PHOTO_MAX_BASE64 = 45_000

export class PhotoTooLargeError extends Error {}

export interface StoredPhoto {
  id: string
  staff_id: string
  filename: string
  mime: string
  data: string
}

/** Hasil penyimpanan foto: nilai yang ditulis ke sheet + lokasi penyimpanannya. */
export interface HasilSimpanFoto {
  /** Nilai untuk kolom foto: URL Drive, atau id foto di tab "foto". */
  nilai: string
  /** Di mana foto sebenarnya tersimpan. */
  di: 'drive' | 'sheet'
  /** Peringatan kalau foto tidak berhasil masuk folder Drive. */
  pesan?: string
}

export interface PresensiPayload {
  foto: string | null
  samples: GpsSample[]
  device: DeviceSignals
  challenge: string
  /** Epoch ms perangkat saat challenge diterima */
  challengeAt: number
  /** Epoch ms perangkat saat request dibuat */
  clientNow: number
}

let photoSheetReady: Promise<void> | null = null

/** Pastikan tab "foto" ada dan punya header — idempotent. */
export function ensurePhotoSheet(): Promise<void> {
  if (!photoSheetReady) {
    photoSheetReady = (async () => {
      const auth = makeAuth()
      const sheets = google.sheets({ version: 'v4', auth })

      const meta = await sheets.spreadsheets.get({
        spreadsheetId: SPREADSHEET_ID(),
        fields: 'sheets.properties(sheetId,title)',
      })
      const exists = meta.data.sheets?.some(s => s.properties?.title === PHOTO_SHEET)

      if (!exists) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID(),
          requestBody: {
            requests: [{ addSheet: { properties: { title: PHOTO_SHEET } } }],
          },
        })
      }

      const head = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID(),
        range: `${PHOTO_SHEET}!A1:F1`,
      })
      if (!head.data.values?.length) {
        await sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID(),
          range: `${PHOTO_SHEET}!A1:F1`,
          valueInputOption: 'RAW',
          requestBody: { values: [PHOTO_HEADERS] },
        })
      }
    })().catch(err => {
      photoSheetReady = null
      throw err
    })
  }
  return photoSheetReady
}

/** Baca payload absensi dari body request — JSON atau multipart. */
export async function readPresensiPayload(req: NextRequest): Promise<PresensiPayload> {
  const contentType = req.headers.get('content-type') ?? ''

  let base64: string | null = null
  let samples: GpsSample[] = []
  let device: DeviceSignals = {}
  let challenge = ''
  let challengeAt = 0
  let clientNow = Date.now()

  if (contentType.includes('multipart/form-data')) {
    const formData = await req.formData()
    const file = formData.get('foto')
    if (file instanceof File) {
      base64 = Buffer.from(await file.arrayBuffer()).toString('base64')
    }
    samples = parseSamples(safeJson(formData.get('samples')))
    device = parseDevice(safeJson(formData.get('device')))
    challenge = String(formData.get('challenge') ?? '')
    challengeAt = Number(formData.get('challengeAt')) || 0
    clientNow = Number(formData.get('clientNow')) || Date.now()
  } else {
    const body = await req.json().catch(() => ({}))
    if (typeof body?.foto === 'string' && body.foto) base64 = body.foto
    samples = parseSamples(body?.samples)
    device = parseDevice(body?.device)
    challenge = typeof body?.challenge === 'string' ? body.challenge : ''
    challengeAt = Number(body?.challengeAt) || 0
    clientNow = Number(body?.clientNow) || Date.now()
  }

  if (base64 && base64.length > PHOTO_MAX_BASE64) {
    throw new PhotoTooLargeError('Foto terlalu besar, ambil ulang dengan resolusi lebih kecil')
  }
  return { foto: base64, samples, device, challenge, challengeAt, clientNow }
}

/** Parse nilai form yang mungkin berupa JSON string. */
function safeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

/**
 * Simpan foto dan kembalikan nilai yang ditulis ke kolom foto di sheet
 * `presensi`: URL Drive (jika OAuth sudah dikonfigurasi) atau id foto di tab
 * `foto` sebagai cadangan.
 *
 * Kalau Drive gagal (mis. refresh token dicabut), foto tetap disimpan di tab
 * `foto` supaya tidak hilang — tapi hasilnya dikembalikan beserta peringatan,
 * supaya pengguna tahu fotonya belum masuk folder Drive.
 */
export async function storePhoto(
  base64: string,
  staff_id: string,
  filename: string,
  mime = 'image/jpeg',
): Promise<HasilSimpanFoto> {
  let pesan: string | undefined

  if (process.env.GOOGLE_REFRESH_TOKEN) {
    try {
      const fileId = await uploadToDrive(Buffer.from(base64, 'base64'), filename, mime)
      return {
        nilai: `https://drive.google.com/uc?export=view&id=${fileId}`,
        di: 'drive',
      }
    } catch (err) {
      console.error('Upload ke Drive gagal, disimpan di tab "foto":', err)
      pesan =
        'Foto belum berhasil masuk folder Drive. ' +
        jelaskanDriveError(err) +
        ' Sementara ini foto disimpan sebagai cadangan di tab "foto" spreadsheet.'
    }
  } else {
    pesan =
      'GOOGLE_REFRESH_TOKEN belum diisi, jadi foto disimpan sebagai cadangan di tab "foto" spreadsheet. ' +
      'Jalankan `node --env-file=.env.local scripts/setup-google-oauth.mjs` agar foto masuk folder Drive.'
  }

  await ensurePhotoSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })

  const id = crypto.randomUUID()
  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${PHOTO_SHEET}!A:F`,
    valueInputOption: 'RAW',
    requestBody: {
      values: [[id, staff_id, filename, mime, base64, new Date().toISOString()]],
    },
  })
  return { nilai: id, di: 'sheet', pesan }
}

/** Ambil foto berdasarkan id — kolom A dibaca dulu agar tidak menarik seluruh sheet. */
export async function getPhotoBlob(id: string): Promise<StoredPhoto | null> {
  await ensurePhotoSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })

  const index = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${PHOTO_SHEET}!A:A`,
  })
  const ids = index.data.values ?? []
  const rowIdx = ids.findIndex(r => r[0] === id)
  if (rowIdx < 0) return null

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${PHOTO_SHEET}!A${rowIdx + 1}:F${rowIdx + 1}`,
  })
  const row = res.data.values?.[0]
  if (!row) return null

  return {
    id: row[0] ?? '',
    staff_id: row[1] ?? '',
    filename: row[2] ?? '',
    mime: row[3] ?? 'image/jpeg',
    data: row[4] ?? '',
  }
}
