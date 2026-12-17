/**
 * Tukar kode otorisasi Google menjadi refresh token, simpan ke .env.local,
 * lalu uji unggah ke folder Drive.
 *
 * Dipakai kalau flow loopback (browser → localhost) tidak bisa dipakai,
 * misalnya karena tidak ada server lokal yang hidup. Setelah menyetujui di
 * browser, browser akan membuka "localhost tidak bisa di reached" — itu
 * NORMAL: alamat di baris browser tetap memuat "?code=...", dan kode itulah
 * yang dipakai di sini.
 *
 * Cara pakai:
 *   node --env-file=.env.local scripts/exchange-code.mjs            (mode tempel)
 *   node --env-file=.env.local scripts/exchange-code.mjs "<kode atau URL>"
 *
 * Contoh: "4/0AVMBsJi..." atau seluruh URL
 * "http://localhost:4567/?iss=...&code=4/0AVMBsJi...&scope=..."
 */
import { writeFile, readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { google } from 'googleapis'

const here = dirname(fileURLToPath(import.meta.url))
const envPath = resolve(here, '..', '.env.local')

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET
const folderId = process.env.DRIVE_FOLDER_ID
const redirectUri = `http://localhost:${Number(process.env.OAUTH_PORT) || 4567}`

if (!clientId || !clientSecret) {
  console.error('GOOGLE_OAUTH_CLIENT_ID / CLIENT_SECRET belum diisi di .env.local')
  process.exit(1)
}

const arg = (process.argv[2] ?? '').trim()
let code = arg.includes('code=') ? new URL(arg).searchParams.get('code') : arg

if (!code) {
  // Mode tempel: cetak URL consent, tunggu pengguna menempel kode dari
  // address bar browser (halaman "localhost tidak bisa di reached" itu normal).
  const consentUrl =
    'https://accounts.google.com/o/oauth2/v2/auth' +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    '&response_type=code' +
    `&scope=${encodeURIComponent('https://www.googleapis.com/auth/drive')}` +
    '&access_type=offline' +
    '&prompt=consent'

  console.log('1. Buka URL ini di browser:\n')
  console.log(consentUrl + '\n')
  console.log('2. Setujui aksesnya.')
  console.log('3. Browser akan membuka "localhost tidak bisa di reached" — itu normal.')
  console.log('4. Salin SELURUH alamat dari baris browser (mengandung ?code=...),')
  console.log('   lalu tempel di bawah dan tekan Enter.\n')

  const rl = await import('node:readline/promises').then(m => m.createInterface({
    input: process.stdin,
    output: process.stdout,
  }))
  const pasted = (await rl.question('Alamat dari browser: ')).trim()
  rl.close()
  code = pasted.includes('code=') ? new URL(pasted).searchParams.get('code') : pasted
}

if (!code) {
  console.error('Kode otorisasi belum diberikan.')
  process.exit(1)
}

const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  }),
})
const tokens = await tokenRes.json()

if (!tokenRes.ok || !tokens.refresh_token) {
  console.error('Gagal menukar kode:', tokens)
  process.exit(1)
}

const refreshToken = tokens.refresh_token

// Simpan ke .env.local
let raw = await readFile(envPath, 'utf8').catch(() => '')
const line = `GOOGLE_REFRESH_TOKEN=${refreshToken}`
if (/^GOOGLE_REFRESH_TOKEN=.*$/m.test(raw)) {
  raw = raw.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, line)
} else {
  raw = raw.trimEnd() + `\n${line}\n`
}
await writeFile(envPath, raw, 'utf8')
console.log('Refresh token tersimpan ke .env.local')

// Uji unggah ke folder tujuan
if (!folderId) {
  console.warn('DRIVE_FOLDER_ID belum diisi — uji unggah dilewati.')
  process.exit(0)
}

const auth = new google.auth.OAuth2(clientId, clientSecret)
auth.setCredentials({ refresh_token: refreshToken })
const drive = google.drive({ version: 'v3', auth })

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

try {
  const res = await drive.files.create({
    requestBody: { name: `tes-ootorisasi-${Date.now()}.png`, parents: [folderId] },
    media: { mimeType: 'image/png', body: Readable.from(png) },
    fields: 'id',
    supportsAllDrives: true,
  })
  await drive.files.delete({ fileId: res.data.id })
  console.log('Uji unggah OK — file tes masuk folder lalu dihapus.')
} catch (err) {
  console.error(
    `Uji unggah GAGAL (${err?.response?.status ?? '?'}):`,
    err?.response?.data?.error ?? err?.message,
  )
  process.exit(1)
}
