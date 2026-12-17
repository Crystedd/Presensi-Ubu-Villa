/**
 * Diagnosa upload Drive tanpa Next.js: cek refresh token, akses folder, dan
 * grandparent dari file yang dibuat.
 *
 * Jalankan: node --env-file=.env.local scripts/diag-drive.mjs
 */
import { google } from 'googleapis'
import { Readable } from 'node:stream'

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN
const folderId = process.env.DRIVE_FOLDER_ID

console.log('clientId ada?', !!clientId)
console.log('clientSecret ada?', !!clientSecret)
console.log('refreshToken ada?', !!refreshToken)
console.log('folderId:', folderId)

const auth = new google.auth.OAuth2(clientId, clientSecret)
auth.setCredentials({ refresh_token: refreshToken })

try {
  const token = await auth.getAccessToken()
  console.log('access token ok?', !!token.token)
} catch (err) {
  console.error('GAGAL refresh token:', err?.response?.data ?? err?.message ?? err)
  process.exit(1)
}

const drive = google.drive({ version: 'v3', auth })

try {
  const meta = await drive.files.get({
    fileId: folderId,
    fields: 'id,name,mimeType,driveId,parents,ownedByMe,shared',
    supportsAllDrives: true,
  })
  console.log('FOLDER:', JSON.stringify(meta.data, null, 2))
} catch (err) {
  console.error('GAGAL baca folder:', err?.response?.status, err?.response?.data ?? err?.message)
}

try {
  const list = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false`,
    fields: 'files(id,name,mimeType,size,parents)',
    pageSize: 10,
  })
  console.log('ISI FOLDER:', JSON.stringify(list.data.files, null, 2))
} catch (err) {
  console.error('GAGAL list isi folder:', err?.response?.status, err?.response?.data ?? err?.message)
}

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

try {
  const res = await drive.files.create({
    requestBody: { name: `diag-${Date.now()}.png`, parents: [folderId] },
    media: { mimeType: 'image/png', body: Readable.from(png) },
    fields: 'id,name,parents,webViewLink,webContentLink',
  })
  console.log('UPLOAD OK:', JSON.stringify(res.data, null, 2))
} catch (err) {
  console.error('GAGAL upload:', err?.response?.status, err?.response?.data ?? err?.message)
}
