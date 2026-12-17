/**
 * Audit trail anti-fake-GPS.
 *
 * Setiap absensi yang berhasil disimpan satu baris di tab "audit" berisi:
 * koordinat GPS yang sudah divalidasi, skor kepercayaan, alasan penanda,
 * sidik jari perangkat, dan signature HMAC. Signature ini membuat baris di
 * sheet "presensi" bisa dicek integritasnya — kalau ada yang mengedit
 * koordinat atau jam di spreadsheet secara manual, signature tidak akan cocok.
 */

import { google } from 'googleapis'
import { makeAuth, SPREADSHEET_ID } from '@/lib/sheets'

const AUDIT_SHEET = 'audit'
const AUDIT_HEADERS = [
  'id',
  'presensi_id',
  'staff_id',
  'nama_staff',
  'villa',
  'tanggal',
  'waktu',
  'jenis',
  'lat',
  'lng',
  'accuracy',
  'skor_gps',
  'status_gps',
  'alasan',
  'nonce',
  'signature',
  'device',
  'created_at',
]

export interface AuditRow {
  id: string
  presensi_id: string
  staff_id: string
  nama_staff: string
  villa: string
  tanggal: string
  waktu: string
  jenis: 'masuk' | 'pulang'
  lat: number
  lng: number
  accuracy: number
  skor_gps: number
  status_gps: 'ok' | 'perlu_ditinjau'
  alasan: string
  nonce: string
  signature: string
  device: string
  created_at: string
}

let auditSheetReady: Promise<void> | null = null

/** Pastikan tab "audit" ada dan punya header — idempotent. */
export function ensureAuditSheet(): Promise<void> {
  if (!auditSheetReady) {
    auditSheetReady = (async () => {
      const auth = makeAuth()
      const sheets = google.sheets({ version: 'v4', auth })

      const meta = await sheets.spreadsheets.get({
        spreadsheetId: SPREADSHEET_ID(),
        fields: 'sheets.properties(sheetId,title)',
      })
      const exists = meta.data.sheets?.some(s => s.properties?.title === AUDIT_SHEET)

      if (!exists) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID(),
          requestBody: {
            requests: [{ addSheet: { properties: { title: AUDIT_SHEET } } }],
          },
        })
      }

      const head = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID(),
        range: `${AUDIT_SHEET}!A1:R1`,
      })
      if (!head.data.values?.length) {
        await sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID(),
          range: `${AUDIT_SHEET}!A1:R1`,
          valueInputOption: 'RAW',
          requestBody: { values: [AUDIT_HEADERS] },
        })
      }
    })().catch(err => {
      auditSheetReady = null
      throw err
    })
  }
  return auditSheetReady
}

/** Tulis satu baris audit. */
export async function appendAudit(row: AuditRow): Promise<void> {
  await ensureAuditSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${AUDIT_SHEET}!A:R`,
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        row.id,
        row.presensi_id,
        row.staff_id,
        row.nama_staff,
        row.villa,
        row.tanggal,
        row.waktu,
        row.jenis,
        String(row.lat),
        String(row.lng),
        String(row.accuracy),
        String(row.skor_gps),
        row.status_gps,
        row.alasan,
        row.nonce,
        row.signature,
        row.device,
        row.created_at,
      ]],
    },
  })
}

/** Ambil baris audit terbaru (default 200). */
export async function getRecentAudit(limit = 200): Promise<AuditRow[]> {
  await ensureAuditSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${AUDIT_SHEET}!A:R`,
  })
  const rows = (res.data.values ?? []).slice(1).filter(r => r[0])
  return rows.slice(-limit).reverse().map(r => {
    const n = r as string[]
    const pad = (i: number) => n[i] ?? ''
    return {
      id: pad(0),
      presensi_id: pad(1),
      staff_id: pad(2),
      nama_staff: pad(3),
      villa: pad(4),
      tanggal: pad(5),
      waktu: pad(6),
      jenis: (pad(7) || 'masuk') as 'masuk' | 'pulang',
      lat: Number(pad(8)) || 0,
      lng: Number(pad(9)) || 0,
      accuracy: Number(pad(10)) || 0,
      skor_gps: Number(pad(11)) || 0,
      status_gps: (pad(12) || 'ok') as 'ok' | 'perlu_ditinjau',
      alasan: pad(13),
      nonce: pad(14),
      signature: pad(15),
      device: pad(16),
      created_at: pad(17),
    }
  })
}
