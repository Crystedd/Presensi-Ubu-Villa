/**
 * Google Sheets + Google Drive helper
 *
 * Struktur spreadsheet:
 *  Sheet "staff"    : id | nama | no_hp | pin_hash | role | villa | aktif |
 *                     tanggal_bergabung | jam_masuk | jam_pulang |
 *                     jadwal_mingguan_json
 *  Sheet "presensi" : id | staff_id | nama_staff | villa | tanggal |
 *                     waktu_masuk | waktu_pulang | foto_masuk | foto_pulang |
 *                     status | terlambat
 *  Sheet "settings" : key | value
 */

import { google } from 'googleapis'
import { parseJadwalMingguan, type JadwalMingguan } from '@/lib/work-schedule'

// ── Auth ────────────────────────────────────────────────────────────────────

export function makeAuth() {
  const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT!)
  return new google.auth.GoogleAuth({
    credentials: creds,
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive',
    ],
  })
}

export const SPREADSHEET_ID = () => process.env.SPREADSHEET_ID!

/** Pad a short row with empty strings up to `n` columns */
function norm(row: string[], n: number): string[] {
  const r = [...row]
  while (r.length < n) r.push('')
  return r
}

// ── Types ───────────────────────────────────────────────────────────────────

export interface Staff {
  id: string
  nama: string
  no_hp: string
  pin_hash: string
  role: 'staff' | 'pic' | 'admin'
  villa: string
  aktif: boolean
  /** Tanggal mulai bekerja (YYYY-MM-DD) — opsional, kolom H. */
  tanggal_bergabung?: string
  /** Batas jam masuk individual (HH:MM), kolom I. Kosong = pengaturan global. */
  jam_masuk?: string
  /** Batas jam pulang individual (HH:MM), kolom J. Kosong = pengaturan global. */
  jam_pulang?: string
  /** Jadwal Senin–Minggu dalam JSON, kolom K. */
  jadwal_mingguan?: JadwalMingguan
}

export interface Presensi {
  id: string
  staff_id: string
  nama_staff: string
  villa: string
  tanggal: string
  waktu_masuk: string
  waktu_pulang: string
  foto_masuk: string
  foto_pulang: string
  status: 'hadir' | 'terlambat' | 'pulang_awal' | ''
  terlambat: boolean
}

export type StatusIzin = 'menunggu' | 'disetujui' | 'ditolak'

export interface Izin {
  id: string
  staff_id: string
  nama_staff: string
  villa: string
  /** Tanggal izin dimulai (YYYY-MM-DD) */
  tanggal: string
  /** Tanggal izin berakhir (YYYY-MM-DD) */
  tanggal_selesai: string
  jenis: string
  keterangan: string
  status: StatusIzin
  /** Waktu pengajuan (ISO) */
  dibuat: string
}

// ── Staff ───────────────────────────────────────────────────────────────────

export async function getAllStaff(): Promise<Staff[]> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'staff!A:K',
  })
  return (res.data.values ?? [])
    .slice(1)
    .filter(r => r[0])
    .map(r => {
      const n = norm(r as string[], 11)
      return {
        id: n[0],
        nama: n[1],
        no_hp: n[2],
        pin_hash: n[3],
        role: (n[4] || 'staff') as Staff['role'],
        villa: n[5],
        aktif: n[6] !== 'FALSE',
        tanggal_bergabung: n[7] || undefined,
        jam_masuk: n[8] || undefined,
        jam_pulang: n[9] || undefined,
        jadwal_mingguan: parseJadwalMingguan(n[10]),
      }
    })
}

export async function getStaffByPhone(no_hp: string): Promise<Staff | null> {
  const all = await getAllStaff()
  return all.find(s => s.no_hp === no_hp) ?? null
}

export async function getStaffById(id: string): Promise<Staff | null> {
  const all = await getAllStaff()
  return all.find(s => s.id === id) ?? null
}

export async function addStaff(s: Omit<Staff, 'id'>): Promise<string> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const id = crypto.randomUUID()

  // Penting: append HANYA pada tabel utama A:G. Jika range diperluas sampai
  // A:K sementara H kosong dan I:K berisi jadwal, Google Sheets dapat
  // mendeteksi I:K sebagai tabel lain lalu menaruh seluruh baris mulai di I.
  const appended = await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'staff!A:G',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        id, s.nama, s.no_hp, s.pin_hash, s.role, s.villa, s.aktif ? 'TRUE' : 'FALSE',
      ]],
    },
  })

  // Ambil nomor baris aktual dari respons append, bukan menebak baris kosong.
  const updatedRange = appended.data.updates?.updatedRange ?? ''
  const match = updatedRange.match(/A(\d+):G\d+$/i)
  let rowNum = match ? Number(match[1]) : 0
  if (!rowNum) {
    const ids = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID(),
      range: 'staff!A:A',
    })
    rowNum = (ids.data.values ?? []).findIndex(r => r[0] === id) + 1
  }
  if (!rowNum) throw new Error('Baris staff yang baru ditambahkan tidak ditemukan')

  // Kolom tambahan ditulis eksplisit pada baris yang sama. Sekalian pastikan
  // header skema tambahan terlihat jelas di spreadsheet.
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: SPREADSHEET_ID(),
    requestBody: {
      valueInputOption: 'RAW',
      data: [
        {
          range: 'staff!H1:K1',
          values: [['tanggal_bergabung', 'jam_masuk', 'jam_pulang', 'jadwal_mingguan']],
        },
        {
          range: `staff!H${rowNum}:K${rowNum}`,
          values: [[
            s.tanggal_bergabung ?? '',
            s.jam_masuk ?? '',
            s.jam_pulang ?? '',
            JSON.stringify(s.jadwal_mingguan ?? {}),
          ]],
        },
      ],
    },
  })
  return id
}

export async function updateStaffPin(id: string, newPinHash: string): Promise<void> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'staff!A:A',
  })
  const ids = res.data.values ?? []
  const rowIdx = ids.findIndex(r => r[0] === id)
  if (rowIdx < 0) throw new Error('Staff not found')
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID(),
    range: `staff!D${rowIdx + 1}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[newPinHash]] },
  })
}

/** Ubah jam kerja individual. Nilai kosong memakai pengaturan global. */
export async function updateStaffSchedule(
  id: string,
  jamMasuk: string,
  jamPulang: string,
  jadwalMingguan: JadwalMingguan,
): Promise<void> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'staff!A:A',
  })
  const rowIdx = (res.data.values ?? []).findIndex(r => r[0] === id)
  if (rowIdx < 0) throw new Error('Staff not found')
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID(),
    range: `staff!I${rowIdx + 1}:K${rowIdx + 1}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[jamMasuk, jamPulang, JSON.stringify(jadwalMingguan)]] },
  })
}

// ── Presensi ────────────────────────────────────────────────────────────────

export async function getAllPresensi(): Promise<Presensi[]> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'log_presensi!A:K',
  })
  return (res.data.values ?? [])
    .slice(1)
    .filter(r => r[0])
    .map(r => {
      const n = norm(r as string[], 11)
      return {
        id: n[0],
        staff_id: n[1],
        nama_staff: n[2],
        villa: n[3],
        tanggal: n[4],
        waktu_masuk: n[5],
        waktu_pulang: n[6],
        foto_masuk: n[7],
        foto_pulang: n[8],
        status: n[9] as Presensi['status'],
        terlambat: n[10] === 'TRUE',
      }
    })
}

export async function getTodayPresensi(staff_id: string, tanggal: string): Promise<Presensi | null> {
  const all = await getAllPresensi()
  return all.find(p => p.staff_id === staff_id && p.tanggal === tanggal) ?? null
}

export async function createPresensiMasuk(data: {
  staff_id: string
  nama_staff: string
  villa: string
  tanggal: string
  waktu_masuk: string
  foto_masuk: string
  status: string
  terlambat: boolean
}): Promise<string> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const id = crypto.randomUUID()
  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'presensi!A:K',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        id, data.staff_id, data.nama_staff, data.villa, data.tanggal,
        data.waktu_masuk, '', data.foto_masuk, '', data.status,
        data.terlambat ? 'TRUE' : 'FALSE',
      ]],
    },
  })
  return id
}

export async function updatePresensiPulang(presensiId: string, data: {
  waktu_pulang: string
  foto_pulang: string
  status: string
}): Promise<void> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })

  // Find row number by ID
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'presensi!A:A',
  })
  const ids = res.data.values ?? []
  const rowIdx = ids.findIndex(r => r[0] === presensiId)
  if (rowIdx < 0) throw new Error('Presensi not found')
  const rowNum = rowIdx + 1

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: SPREADSHEET_ID(),
    requestBody: {
      valueInputOption: 'RAW',
      data: [
        { range: `presensi!G${rowNum}`, values: [[data.waktu_pulang]] },
        { range: `presensi!I${rowNum}`, values: [[data.foto_pulang]] },
        { range: `presensi!J${rowNum}`, values: [[data.status]] },
      ],
    },
  })
}

// ── Pengajuan izin ──────────────────────────────────────────────────────────
//
// Sheet "izin": id | staff_id | nama_staff | villa | tanggal | tanggal_selesai |
//                jenis | keterangan | status | dibuat
//
// Tab sheet dibuat otomatis saat pertama kali dibutuhkan supaya spreadsheet
// lama tidak perlu dimodifikasi manual.

const IZIN_HEADERS = [
  'id',
  'staff_id',
  'nama_staff',
  'villa',
  'tanggal',
  'tanggal_selesai',
  'jenis',
  'keterangan',
  'status',
  'dibuat',
]

let izinSheetPromise: Promise<void> | null = null

/** Pastikan tab "izin" ada, lengkap dengan baris header. */
export function ensureIzinSheet(): Promise<void> {
  if (!izinSheetPromise) {
    izinSheetPromise = (async () => {
      const auth = makeAuth()
      const sheets = google.sheets({ version: 'v4', auth })
      const spreadsheetId = SPREADSHEET_ID()

      const meta = await sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'sheets.properties(sheetId,title)',
      })
      const ada = meta.data.sheets?.some(s => s.properties?.title === 'izin')
      if (!ada) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: {
            requests: [{ addSheet: { properties: { title: 'izin' } } }],
          },
        })
      }
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: 'izin!A1:J1',
        valueInputOption: 'RAW',
        requestBody: { values: [IZIN_HEADERS] },
      })
    })().catch(err => {
      izinSheetPromise = null
      throw err
    })
  }
  return izinSheetPromise
}

/** Semua pengajuan izin, terbaru di atas. */
export async function getAllIzin(): Promise<Izin[]> {
  await ensureIzinSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'izin!A:J',
  })
  return (res.data.values ?? [])
    .slice(1)
    .filter(r => r[0])
    .map(r => {
      const n = norm(r as string[], 10)
      return {
        id: n[0],
        staff_id: n[1],
        nama_staff: n[2],
        villa: n[3],
        tanggal: n[4],
        tanggal_selesai: n[5] || n[4],
        jenis: n[6] || 'lainnya',
        keterangan: n[7],
        status: (n[8] || 'menunggu') as StatusIzin,
        dibuat: n[9],
      }
    })
    .sort((a, b) => (b.dibuat ?? '').localeCompare(a.dibuat ?? ''))
}

/** Simpan pengajuan izin baru, kembalikan id-nya. */
export async function addIzin(data: {
  staff_id: string
  nama_staff: string
  villa: string
  tanggal: string
  tanggal_selesai: string
  jenis: string
  keterangan: string
}): Promise<string> {
  await ensureIzinSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const id = crypto.randomUUID()
  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'izin!A:J',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        id, data.staff_id, data.nama_staff, data.villa, data.tanggal,
        data.tanggal_selesai || data.tanggal, data.jenis, data.keterangan,
        'menunggu', new Date().toISOString(),
      ]],
    },
  })
  return id
}

/** Ubah status satu pengajuan izin (disetujui / ditolak). */
export async function updateIzinStatus(id: string, status: StatusIzin): Promise<void> {
  await ensureIzinSheet()
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'izin!A:A',
  })
  const rowIdx = (res.data.values ?? []).findIndex(r => r[0] === id)
  if (rowIdx < 0) throw new Error('Pengajuan izin tidak ditemukan')
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID(),
    range: `izin!I${rowIdx + 1}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[status]] },
  })
}

// ── Settings ────────────────────────────────────────────────────────────────

export async function getSettings(): Promise<Record<string, string>> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'settings!A:B',
  })
  const result: Record<string, string> = {
    jam_masuk_batas: '08:00',
    jam_pulang_awal: '17:00',
  }
  ;(res.data.values ?? []).slice(1).forEach(r => {
    if (r[0]) result[r[0] as string] = (r[1] as string) ?? ''
  })
  return result
}

export async function updateSetting(key: string, value: string): Promise<void> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'settings!A:A',
  })
  const keys = res.data.values ?? []
  const rowIdx = keys.findIndex(r => r[0] === key)
  if (rowIdx < 0) {
    // Append new
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID(),
      range: 'settings!A:B',
      valueInputOption: 'RAW',
      requestBody: { values: [[key, value]] },
    })
  } else {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID(),
      range: `settings!B${rowIdx + 1}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[value]] },
    })
  }
}

// ── Geofence per villa ──────────────────────────────────────────────────────
//
// Disimpan di sheet "settings" dengan key "geofence:<nama villa>" dan value
// JSON: {"lat":..,"lng":..,"radius":<meter>}.
//
const GEOFENCE_PREFIX = 'geofence:'

export interface VillaGeofence {
  lat: number
  lng: number
  /** Radius yang diizinkan dalam meter */
  radius: number
}

/** Semua geofence villa yang sudah dikonfigurasi, keyed by nama villa. */
export async function getGeofences(): Promise<Record<string, VillaGeofence>> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'settings!A:B',
  })
  const out: Record<string, VillaGeofence> = {}
  for (const r of (res.data.values ?? []).slice(1)) {
    const key = (r[0] ?? '').trim()
    if (!key.startsWith(GEOFENCE_PREFIX)) continue
    const villa = key.slice(GEOFENCE_PREFIX.length)
    try {
      const g = JSON.parse(r[1] ?? '') as Partial<VillaGeofence>
      if (
        Number.isFinite(g.lat) &&
        Number.isFinite(g.lng) &&
        Number.isFinite(g.radius)
      ) {
        out[villa] = {
          lat: Number(g.lat),
          lng: Number(g.lng),
          radius: Number(g.radius),
        }
      }
    } catch {
      // Abaikan value yang tidak bisa dibaca
    }
  }
  return out
}

/** Simpan geofence satu villa (menimpa yang lama). */
export async function setGeofence(
  villa: string,
  g: VillaGeofence,
): Promise<void> {
  await updateSetting(
    `${GEOFENCE_PREFIX}${villa}`,
    JSON.stringify({ lat: g.lat, lng: g.lng, radius: g.radius }),
  )
}

/** Hapus geofence satu villa. */
export async function deleteGeofence(villa: string): Promise<void> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: 'settings!A:A',
  })
  const rowIdx = (res.data.values ?? []).findIndex(r => r[0] === `${GEOFENCE_PREFIX}${villa}`)
  if (rowIdx < 0) return
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID(),
    range: `settings!A${rowIdx + 1}:B${rowIdx + 1}`,
    valueInputOption: 'RAW',
    requestBody: { values: [['', '']] },
  })
}

/** Daftar nama villa yang dipakai staff. */
export async function getVillas(): Promise<string[]> {
  const staff = await getAllStaff()
  const villas = new Set<string>()
  for (const s of staff) {
    const v = (s.villa ?? '').trim()
    if (v) villas.add(v)
  }
  return [...villas].sort()
}

// ── Export laporan ke tab baru ──────────────────────────────────────────────
//
// Service account tidak bisa membuat spreadsheet baru di Drive akun admin
// (Drive miliknya sendiri, tanpa kuota). Jadi laporan ditulis sebagai tab
// baru di spreadsheet yang sudah ada — file itu sudah di-share ke admin, jadi
// linknya langsung bisa dibuka.

/** Buat tab baru (atau timpa isi tab yang sama) lalu isi dengan `rows`. */
export async function upsertSheetTab(
  title: string,
  rows: (string | number)[][],
): Promise<{ gid: number; url: string }> {
  const auth = makeAuth()
  const sheets = google.sheets({ version: 'v4', auth })
  const spreadsheetId = SPREADSHEET_ID()

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties(sheetId,title)',
  })
  const found = meta.data.sheets?.find(s => s.properties?.title === title)

  let gid: number
  if (found?.properties?.sheetId != null) {
    gid = found.properties.sheetId
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: `${title}!A:Z`,
    })
  } else {
    const res = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title } } }],
      },
    })
    gid = res.data.replies?.[0]?.addSheet?.properties?.sheetId ?? 0
  }

  if (rows.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${title}!A1`,
      valueInputOption: 'RAW',
      requestBody: { values: rows },
    })
  }

  return {
    gid,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${gid}`,
  }
}

// ── Penyimpanan foto di dalam spreadsheet ───────────────────────────────────
//
// Service account TIDAK punya storage quota di Google Drive, jadi upload ke
// Drive akan selalu gagal dengan 403 "storageQuotaExceeded". Foto disimpan
// sebagai base64 di tab "foto" dan disajikan lewat API route.
//
// Helper-nya ada di lib/photo.ts.
