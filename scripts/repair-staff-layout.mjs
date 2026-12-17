/**
 * Perbaiki baris staff yang salah bergeser dari A:K menjadi I:S akibat
 * values.append pada range A:K. Default hanya audit; tambahkan --apply untuk
 * memindahkan baris yang terdeteksi secara atomik.
 *
 *   node --env-file=.env.local scripts/repair-staff-layout.mjs
 *   node --env-file=.env.local scripts/repair-staff-layout.mjs --apply
 */
import { google } from 'googleapis'

const apply = process.argv.includes('--apply')
const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT)
const auth = new google.auth.GoogleAuth({
  credentials: creds,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
})
const sheets = google.sheets({ version: 'v4', auth })
const spreadsheetId = process.env.SPREADSHEET_ID

const meta = await sheets.spreadsheets.get({
  spreadsheetId,
  fields: 'sheets.properties(sheetId,title)',
})
const staffSheet = meta.data.sheets?.find(s => s.properties?.title === 'staff')
const sheetId = staffSheet?.properties?.sheetId
if (sheetId == null) throw new Error('Sheet "staff" tidak ditemukan')

const response = await sheets.spreadsheets.values.get({
  spreadsheetId,
  range: 'staff!A:S',
  valueRenderOption: 'UNFORMATTED_VALUE',
})
const rows = response.data.values ?? []
const baseRecords = []
const shiftedRecords = []

const normalize = value => String(value ?? '').trim().toLowerCase()
const isShiftedStaff = values => {
  const [id, nama, noHp, pinHash, role] = values.map(v => String(v ?? '').trim())
  return (
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) &&
    nama.length > 0 &&
    noHp.length > 0 &&
    pinHash.startsWith('$2') &&
    ['staff', 'pic', 'admin'].includes(role)
  )
}

for (let i = 1; i < rows.length; i++) {
  const row = rows[i] ?? []
  const baseId = String(row[0] ?? '').trim()
  if (baseId) {
    baseRecords.push({
      rowNumber: i + 1,
      id: baseId,
      nama: String(row[1] ?? '').trim(),
      noHp: String(row[2] ?? '').trim(),
      values: Array.from({ length: 11 }, (_, n) => row[n] ?? ''),
    })
  }

  const shifted = Array.from({ length: 11 }, (_, n) => row[8 + n] ?? '')
  if (isShiftedStaff(shifted)) {
    const [id, nama, noHp, , role] = shifted.map(v => String(v ?? '').trim())
    shiftedRecords.push({ rowNumber: i + 1, values: shifted, id, nama, noHp, role })
  }
}

const duplicates = []
const unique = []
for (const shifted of shiftedRecords) {
  const exact = baseRecords.find(base => base.id === shifted.id)
  const samePerson = baseRecords.find(base =>
    normalize(base.nama) === normalize(shifted.nama) &&
    normalize(base.noHp) === normalize(shifted.noHp),
  )
  const existing = exact ?? samePerson
  if (existing) duplicates.push({ ...shifted, existing, exactId: !!exact })
  else unique.push(shifted)
}

console.log(`Ditemukan ${shiftedRecords.length} record staff yang bergeser.`)
for (const c of shiftedRecords) {
  const duplicate = duplicates.find(d => d.rowNumber === c.rowNumber)
  const note = duplicate
    ? `duplikat baris ${duplicate.existing.rowNumber}${duplicate.exactId ? ' (ID sama)' : ' (nama/HP sama)'}`
    : 'staf unik, perlu dipindahkan'
  console.log(`- sumber baris ${c.rowNumber}: ${c.nama} (${c.noHp}, ${c.role}) — ${note}`)
}

if (!apply || shiftedRecords.length === 0) {
  console.log(apply ? 'Tidak ada perubahan yang diperlukan.' : 'Mode audit: belum ada data yang diubah.')
  process.exit(0)
}

const cell = value => ({
  userEnteredValue: typeof value === 'number'
    ? { numberValue: value }
    : { stringValue: String(value ?? '') },
})

const requests = [
  {
    updateCells: {
      range: {
        sheetId,
        startRowIndex: 0,
        endRowIndex: 1,
        startColumnIndex: 7,
        endColumnIndex: 11,
      },
      rows: [{
        values: ['tanggal_bergabung', 'jam_masuk', 'jam_pulang', 'jadwal_mingguan'].map(cell),
      }],
      fields: 'userEnteredValue',
    },
  },
]

// Bersihkan semua sumber I:S terlebih dahulu. Penulisan tujuan dilakukan
// sesudahnya karena tujuan H:K beririsan dengan sebagian sumber I:K.
for (const c of shiftedRecords) {
  const sourceRowIndex = c.rowNumber - 1
  requests.push({
    updateCells: {
      range: {
        sheetId,
        startRowIndex: sourceRowIndex,
        endRowIndex: sourceRowIndex + 1,
        startColumnIndex: 8,
        endColumnIndex: 19,
      },
      rows: [{ values: Array.from({ length: 11 }, () => ({})) }],
      fields: 'userEnteredValue',
    },
  })
}

// Untuk duplikat, pertahankan record A:G yang sudah valid. Pulihkan H:K dari
// sumber dengan ID yang sama; jika tidak ada, gunakan sumber nama/HP sama.
const duplicateByBase = new Map()
for (const d of duplicates) {
  const current = duplicateByBase.get(d.existing.rowNumber)
  if (!current || d.exactId) duplicateByBase.set(d.existing.rowNumber, d)
}
for (const [baseRowNumber, d] of duplicateByBase) {
  const existing = d.existing.values
  const extra = d.values.slice(7, 11)
  const normalizedExtra = [
    extra[0] || existing[7] || '',
    extra[1] || existing[8] || '',
    extra[2] || existing[9] || '',
    extra[3] || existing[10] || '',
  ]
  requests.push({
    updateCells: {
      range: {
        sheetId,
        startRowIndex: baseRowNumber - 1,
        endRowIndex: baseRowNumber,
        startColumnIndex: 7,
        endColumnIndex: 11,
      },
      rows: [{ values: normalizedExtra.map(cell) }],
      fields: 'userEnteredValue',
    },
  })
}

// Tempatkan staf unik ke baris A kosong paling awal agar tabel A:G kembali
// kontigu. Baris sumbernya boleh sama dengan tujuan karena sumber sudah
// dibersihkan pada request sebelumnya.
const occupied = new Set(baseRecords.map(r => r.rowNumber))
let nextRow = 2
for (const c of unique) {
  while (occupied.has(nextRow)) nextRow++
  occupied.add(nextRow)
  requests.push({
    updateCells: {
      range: {
        sheetId,
        startRowIndex: nextRow - 1,
        endRowIndex: nextRow,
        startColumnIndex: 0,
        endColumnIndex: 11,
      },
      rows: [{ values: c.values.map(cell) }],
      fields: 'userEnteredValue',
    },
  })
  console.log(`  tujuan: ${c.nama} dipindahkan ke baris ${nextRow}`)
}

await sheets.spreadsheets.batchUpdate({
  spreadsheetId,
  requestBody: { requests },
})
console.log(
  `Berhasil menormalisasi ${shiftedRecords.length} record: ` +
  `${duplicates.length} duplikat dibersihkan, ${unique.length} staf unik dipindahkan.`,
)
