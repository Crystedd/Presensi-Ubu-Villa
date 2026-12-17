/**
 * Pindahkan foto yang tertinggal di tab "foto" spreadsheet ke folder Drive,
 * lalu ganti nilainya di sheet "presensi" dengan link Drive.
 *
 * Dipakai setelah token OAuth sempat mati: foto yang gagal terupload hanya
 * tersimpan sebagai id di kolom foto.
 *
 * Jalankan:
 *   node --env-file=.env.local scripts/backfill-drive.mjs          (uji dulu)
 *   node --env-file=.env.local scripts/backfill-drive.mjs --hapus  (benar-benar)
 */
import { google } from 'googleapis'
import { Readable } from 'node:stream'

const HAPUS = process.argv.includes('--hapus')

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN
const folderId = process.env.DRIVE_FOLDER_ID
const spreadsheetId = process.env.SPREADSHEET_ID

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DRIVE_URL = 'https://drive.google.com/uc?export=view&id='

const saAuth = new google.auth.GoogleAuth({
  credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT),
  scopes: [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive',
  ],
})
const sheets = google.sheets({ version: 'v4', auth: saAuth })

const userAuth = new google.auth.OAuth2(clientId, clientSecret)
userAuth.setCredentials({ refresh_token: refreshToken })
const drive = google.drive({ version: 'v3', auth: userAuth })

// ── Kumpulkan sel yang masih berisi id foto ─────────────────────────────────
const pres = await sheets.spreadsheets.values.get({
  spreadsheetId,
  range: 'presensi!A:K',
})
const rows = (pres.data.values ?? []).slice(1).filter(r => r[0])

/** kolom presensi (0-based) → huruf kolom */
const KOLOM = { 7: 'H', 8: 'I' }

const target = []
for (let i = 0; i < rows.length; i++) {
  for (const idx of [7, 8]) {
    const v = (rows[i][idx] ?? '').trim()
    if (v && !v.startsWith('http') && UUID_RE.test(v)) {
      target.push({ baris: i + 2, kolom: KOLOM[idx], fotoId: v, nama: rows[i][2], tanggal: rows[i][4] })
    }
  }
}

console.log(`Sel foto yang masih berupa id: ${target.length}`)
if (!target.length) process.exit(0)

// ── Ambil data foto dari tab "foto" ────────────────────────────────────────
const fotoTab = await sheets.spreadsheets.values.get({
  spreadsheetId,
  range: 'foto!A:F',
})
const fotoRows = (fotoTab.data.values ?? []).slice(1).filter(r => r[0])
const fotoById = new Map(fotoRows.map(r => [r[0], { filename: r[2], mime: r[3], data: r[4] }]))

const updates = []
const migratedFotoIds = []

for (const t of target) {
  const foto = fotoById.get(t.fotoId)
  if (!foto?.data) {
    console.warn(`LEWATI ${t.nama} ${t.tanggal} — data foto ${t.fotoId} tidak ada di tab "foto"`)
    continue
  }

  if (!HAPUS) {
    // Mode uji: jangan mengunggah apa pun — cukup pastikan folder bisa ditulis,
    // supaya tidak tercipta duplikat foto.
    try {
      await drive.files.get({
        fileId: folderId,
        fields: 'id,name',
        supportsAllDrives: true,
      })
      console.log(`AKAN dipindah: ${t.nama} ${t.tanggal} — ${foto.filename}`)
    } catch (err) {
      console.error(
        `GAGAL akses folder, tidak bisa lanjut:`,
        err?.response?.status,
        err?.response?.data?.error ?? err?.message,
      )
      process.exit(1)
    }
    continue
  }

  try {
    const res = await drive.files.create({
      requestBody: { name: foto.filename, parents: [folderId] },
      media: { mimeType: foto.mime || 'image/jpeg', body: Readable.from(Buffer.from(foto.data, 'base64')) },
      fields: 'id',
      supportsAllDrives: true,
    })
    const url = DRIVE_URL + res.data.id
    updates.push({ range: `presensi!${t.kolom}${t.baris}`, values: [[url]] })
    migratedFotoIds.push(t.fotoId)
    console.log(`OK ${t.nama} ${t.tanggal} → ${url}`)
  } catch (err) {
    console.error(
      `GAGAL ${t.nama} ${t.tanggal}:`,
      err?.response?.status,
      err?.response?.data?.error ?? err?.message,
    )
  }
}

if (!HAPUS) {
  console.log('\nMode uji — tidak ada file yang diunggah dan sel tidak diubah.')
  console.log('Jalankan ulang dengan --hapus untuk benar-benar memindahkan fotonya.')
  process.exit(0)
}

if (!updates.length) {
  console.log('Tidak ada yang berhasil diunggah.')
  process.exit(1)
}

await sheets.spreadsheets.values.batchUpdate({
  spreadsheetId,
  requestBody: {
    valueInputOption: 'RAW',
    data: updates,
  },
})
console.log(`\n${updates.length} sel di sheet "presensi" diganti dengan link Drive.`)

// Kosongkan baris di tab "foto" yang fotonya sudah ada di Drive.
const migrated = new Set(migratedFotoIds)
const rowsToClear = []
fotoRows.forEach((r, i) => {
  if (migrated.has(r[0])) rowsToClear.push({ range: `foto!A${i + 2}:F${i + 2}`, values: [['', '', '', '', '', '']] })
})
if (rowsToClear.length) {
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: { valueInputOption: 'RAW', data: rowsToClear },
  })
  console.log(`${rowsToClear.length} baris di tab "foto" dikosongkan.`)
}
console.log('Selesai.')
