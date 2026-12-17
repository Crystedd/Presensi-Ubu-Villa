/**
 * Lihat isi sheet "presensi" dan tab "foto": berapa baris yang kolom fotonya
 * masih berupa id (fallback tab "foto") vs link Drive.
 *
 * Jalankan: node --env-file=.env.local scripts/diag-sheet.mjs
 */
import { google } from 'googleapis'

const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT)
const auth = new google.auth.GoogleAuth({
  credentials: creds,
  scopes: [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive',
  ],
})
const sheets = google.sheets({ version: 'v4', auth })
const id = process.env.SPREADSHEET_ID

const meta = await sheets.spreadsheets.get({
  spreadsheetId: id,
  fields: 'sheets.properties(sheetId,title)',
})
console.log('TABS:', meta.data.sheets?.map(s => s.properties?.title))

const pres = await sheets.spreadsheets.values.get({
  spreadsheetId: id,
  range: 'presensi!A:K',
})
const rows = (pres.data.values ?? []).slice(1).filter(r => r[0])
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
let fallback = 0
let driveLink = 0
let kosong = 0
const contoh = []
for (const r of rows) {
  const m = r[7] ?? ''
  const p = r[8] ?? ''
  for (const [col, v] of [['H', m], ['I', p]]) {
    if (!v) continue
    if (v.startsWith('https://drive.google.com')) driveLink++
    else if (uuidRe.test(v)) {
      fallback++
      if (contoh.length < 5) contoh.push({ baris: r[0], kolom: col, nilai: v, tanggal: r[4], nama: r[2] })
    } else kosong++
  }
}
console.log({ totalBaris: rows.length, driveLink, fallbackId: fallback, lain: kosong })
console.log('CONTOH FALLBACK:', JSON.stringify(contoh, null, 2))

const foto = await sheets.spreadsheets.values.get({
  spreadsheetId: id,
  range: 'foto!A:F',
})
const fotoRows = (foto.data.values ?? []).slice(1).filter(r => r[0])
console.log('baris tab "foto":', fotoRows.length)
console.log(
  'CONTOH TAB FOTO:',
  JSON.stringify(
    fotoRows.slice(0, 3).map(r => ({ id: r[0], staff: r[1], filename: r[2], len: (r[4] ?? '').length })),
    null,
    2,
  ),
)
