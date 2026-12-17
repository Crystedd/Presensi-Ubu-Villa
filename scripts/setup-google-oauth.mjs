/**
 * Mendapatkan refresh token Google Drive untuk akun pemilik folder foto.
 *
 * Jalankan sekali:
 *   node --env-file=.env.local scripts/setup-google-oauth.mjs
 *
 * Butuh GOOGLE_OAUTH_CLIENT_ID dan GOOGLE_OAUTH_CLIENT_SECRET (OAuth Client
 * type "Desktop app" di Google Cloud Console → project absensi-503011).
 * Browser akan terbuka; setelah menyetujui, salin 3 baris env ke .env.local.
 *
 * Supaya refresh token tidak mati tiap 7 hari: Google Auth Platform → Audience
 * → Publishing status = "In production".
 */

import http from 'http'
import { open, readFile, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { Readable } from 'node:stream'

const here = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(here, '..')
const envPath = resolve(projectRoot, '.env.local')

function readEnvFile() {
  try {
    const raw = readFileSync(resolve(projectRoot, '.env.local'), 'utf8')
    const out = {}
    for (const line of raw.split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m) out[m[1]] = m[2].trim()
    }
    return out
  } catch {
    return {}
  }
}

const env = { ...readEnvFile(), ...process.env }
const clientId = env.GOOGLE_OAUTH_CLIENT_ID
const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET

/** Tulis refresh token ke .env.local (mengganti nilai yang ada). */
async function writeRefreshToken(token) {
  let raw = await readFile(envPath, 'utf8').catch(() => '')
  const line = `GOOGLE_REFRESH_TOKEN=${token}`
  if (/^GOOGLE_REFRESH_TOKEN=.*$/m.test(raw)) {
    raw = raw.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, line)
  } else {
    raw = raw.trimEnd() + `\n${line}\n`
  }
  await writeFile(envPath, raw, 'utf8')
}

if (!clientId || !clientSecret) {
  console.error(
    'GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET belum diisi.\n' +
      'Buat OAuth Client ID (Desktop app) di Google Cloud Console, lalu taruk di .env.local.',
  )
  process.exit(1)
}

// Scope default: penuh (drive) — app harus bisa menulis ke folder milik user
// yang tidak dibuat oleh app ini. Scope `drive.file` hanya memberi akses ke
// file yang dibuat app, jadi upload ke folder milik user akan ditolak 404.
//
// CATATAN penting soal umur token: refresh token DIKEDALUWARSAKAN setelah 7
// hari selama OAuth app berstatus "Testing" (Google Auth Platform → Audience →
// Publishing status). Scope `drive.file` TIDAK kebal aturan ini. Supaya token
// tidak mati tiap minggu, set Publishing status ke "In production".
const scope =
  process.env.OAUTH_SCOPE ?? 'https://www.googleapis.com/auth/drive'
const PORT = Number(process.env.OAUTH_PORT) || 4567
const redirectUri = `http://localhost:${PORT}`

/**
 * Uji apakah token baru benar-benar bisa menulis ke folder tujuan.
 *
 * File uji dibuat lalu dihapus, jadi folder tetap bersih. Kalau gagal, error
 * Google-nya ditampilkan sebagai petunjuk perbaikan.
 */
async function verifikasiUpload(refreshToken) {
  const folderId = env.DRIVE_FOLDER_ID
  if (!folderId) {
    console.warn('DRIVE_FOLDER_ID belum diisi — uji unggah dilewati.')
    return
  }

  const { google } = await import('googleapis')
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
    console.log('Uji unggah OK — foto tes masuk folder lalu dihapus.')
  } catch (err) {
    const status = err?.response?.status
    const reason = err?.response?.data?.error ?? err?.message
    console.error(`\nUji unggah GAGAL (${status ?? '?'}): ${reason}`)
    if (status === 404) {
      console.error(
        '→ Folder tidak bisa diakses oleh akun ini. Pastikan DRIVE_FOLDER_ID benar dan\n' +
          '  folder di-share ke akun yang baru saja mengotorisasi.',
      )
    } else if (status === 403) {
      console.error(
        '→ Scope kurang. Jalankan ulang dengan:\n' +
          '  OAUTH_SCOPE="https://www.googleapis.com/auth/drive" node --env-file=.env.local scripts/setup-google-oauth.mjs',
      )
    } else if (reason === 'invalid_grant') {
      console.error('→ Token langsung ditolak. Coba jalankan ulang skrip ini.')
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, redirectUri)
  const error = url.searchParams.get('error')

  if (error) {
    const desc = url.searchParams.get('error_description') ?? error
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(`<h1>Gagal: ${error}</h1><p>${desc}</p>`)
    console.error(`\nOtorisasi ditolak: ${error} — ${desc}`)
    if (error === 'access_denied') {
      console.error(
        '\nJika muncul "Access blocked / app not verified":\n' +
          '  1. Google Cloud Console → "Google Auth Platform" (kiri atas)\n' +
          '  2. Audience → Publishing status: In production\n' +
          '  3. Test users → tambahkan email yang dipakai otorisasi\n' +
          '  4. Data Access → tambahkan scope ' + scope + '\n' +
          '  5. Jalankan ulang skrip ini',
      )
    }
    server.close()
    return
  }

  const code = url.searchParams.get('code')
  if (!code) {
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<h1>Tidak ada kode. Jalankan ulang skrip.</h1>')
    server.close()
    return
  }

  try {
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

    if (!tokens.refresh_token) {
      throw new Error(`Tidak ada refresh_token: ${JSON.stringify(tokens)}`)
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(
      '<h1>Selesai! Refresh token sudah disimpan ke .env.local.</h1>' +
        '<p>Memverifikasi akses folder…</p>',
    )
    console.log('\nRefresh token tersimpan ke .env.local.\n')
    await writeRefreshToken(tokens.refresh_token)
    await verifikasiUpload(tokens.refresh_token)
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<h1>Gagal. Lihat terminal.</h1>')
    console.error('Gagal:', err)
  } finally {
    server.close()
  }
})

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${PORT} sudah dipakai. Skrip lain mungkin masih berjalan.\n` +
        `Tutup yang lain, atau jalankan dengan port lain:\n` +
        `  OAUTH_PORT=4568 node scripts/setup-google-oauth.mjs`,
    )
    process.exit(1)
  }
  throw err
})

server.listen(PORT, () => {
  const authUrl =
    'https://accounts.google.com/o/oauth2/v2/auth' +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent(scope)}` +
    '&access_type=offline' +
    '&prompt=consent'

  console.log('Membuka browser untuk otorisasi...')
  console.log(authUrl)
  console.log(`\nMenunggu di ${redirectUri} (Ctrl+C untuk batal)\n`)
  open(authUrl).catch(() => {})
})
