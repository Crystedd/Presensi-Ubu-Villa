# Panduan Setup Presensi Villa (Next.js + Google Sheets)

## Struktur Spreadsheet

Buat satu file Google Spreadsheet dengan 3 sheet:

### Sheet: `staff`
| A: id | B: nama | C: no_hp | D: pin_hash | E: role | F: villa | G: aktif | H: tanggal_bergabung | I: jam_masuk | J: jam_pulang | K: jadwal_mingguan |
|-------|---------|----------|-------------|---------|----------|----------|----------------------|--------------|---------------|--------------------|
| (uuid) | Budi | 081234 | $2b$10$... | staff | Villa A | TRUE | 2026-01-01 | 08:00 | 17:00 | JSON jadwal Senin–Minggu |

Kolom `jadwal_mingguan` menyimpan jam masuk/pulang dan status **Time Off** yang
berbeda untuk setiap hari Senin–Minggu dan setiap staf. Hari Time Off tidak
dihitung sebagai alpha atau belum absen. Jadwal bisa diubah dari
menu **Kelola Staff → Atur Jam**. Jika kolom lama masih kosong, aplikasi memakai
nilai global pada sheet `settings`.

### Sheet: `presensi`
| A: id | B: staff_id | C: nama_staff | D: villa | E: tanggal | F: waktu_masuk | G: waktu_pulang | H: foto_masuk | I: foto_pulang | J: status | K: terlambat |
|-------|-------------|---------------|----------|------------|----------------|-----------------|---------------|----------------|-----------|--------------|

### Sheet: `settings`
| A: key | B: value |
|--------|----------|
| jam_masuk_batas | 08:00 |
| jam_pulang_awal | 17:00 |

---

## Setup Google Service Account

1. Buka [Google Cloud Console](https://console.cloud.google.com)
2. Buat project baru (atau gunakan yang ada)
3. Aktifkan **Google Sheets API** dan **Google Drive API**
4. Buka **IAM & Admin → Service Accounts → Buat Service Account**
5. Download file JSON credentials
6. Buka spreadsheet → klik **Share** → tambahkan email service account sebagai **Editor**

---

## Penyimpanan Foto (Google Drive)

Foto disimpan di folder Drive `FOTO PRESENSI`, dan kolom `foto_masuk` /
`foto_pulang` pada sheet `presensi` berisi **link** ke file tersebut
(`https://drive.google.com/uc?export=view&id=...`) — linknya bisa langsung
diklik di dalam spreadsheet.

### Kenapa butuh OAuth

Service account **tidak punya storage quota** di Google Drive, sehingga upload
selalu gagal dengan:

```
403 storageQuotaExceeded — Service Accounts do not have storage quota.
```

Solusinya: upload dilakukan atas nama akun yang memiliki folder (akun
`cyborged30s@gmail.com`) memakai OAuth. Kuota Drive ikut akun itu.

### Setup (sekali saja)

1. Buka [Google Cloud Console](https://console.google.com/apis/credentials) →
   project **absensi-503011** → *Credentials* → *Create credentials* →
   **OAuth client ID** → Application type: **Desktop app** → Create.
   Catat **Client ID** dan **Client secret**.
2. Buka menu **Google Auth Platform** (kiri atas di Google Cloud Console, dulu
   bernama "OAuth consent screen"):
   - **Audience** → Publishing status: **In production**
   - **Test users** → tambahkan email yang akan dipakai otorisasi
     (`cyborged30s@gmail.com`)
   - **Data Access** → *Add or remove scopes* → pilih
     `https://www.googleapis.com/auth/drive` → Update
3. Taruh kredensialnya di `.env.local`:

   ```
   GOOGLE_OAUTH_CLIENT_ID=xxxxx.apps.googleusercontent.com
   GOOGLE_OAUTH_CLIENT_SECRET=xxxxx
   ```

4. Ambil refresh token (membuka browser, sekali saja):

   ```bash
   node --env-file=.env.local scripts/setup-google-oauth.mjs
   ```

   Setujui akses. Skrip menyimpan token ke `.env.local` lalu **menguji unggah**
   ke folder tujuan (file tes lalu dihapus). Kalau test-nya gagal, pesan
   error dari Google ditampilkan beserta cara memperbaikinya.
   (Kalau muncul "port 4567 sudah dipakai", jalankan dengan
   `OAUTH_PORT=4568 node --env-file=.env.local scripts/setup-google-oauth.mjs`.)
5. Pastikan `DRIVE_FOLDER_ID` menunjuk folder `FOTO PRESENSI` (sudah di-share
   ke service account sebagai Editor), lalu restart dev server.

Setelah `GOOGLE_REFRESH_TOKEN` terisi, foto otomatis masuk folder Drive. Kalau
Drive gagal (token kadaluwarsa), foto disimpan di tab `foto` spreadsheet sebagai
cadangan dan error dicatat di log server.

> **Kenapa scope `drive` penuh, bukan `drive.file`?** `drive.file` hanya memberi
> akses ke file yang dibuat oleh app itu sendiri — meng-upload ke folder milik
> user akan ditolak (404). Scope `drive` juga memberi izin ke folder milik
> akun yang mengotorisasi, sehingga foto bisa masuk folder `FOTO PRESENSI`.

### Mode Testing: refresh token hangus tiap 7 hari

Selama OAuth app berstatus **"Testing"**, Google **mencabut refresh token
otomatis setelah 7 hari** (atur ini berlaku untuk semua scope, termasuk
`drive.file`). Konsekuensinya: sekitar 7 hari setelah otorisasi, foto berhenti
masuk folder dan kolom foto di sheet kembali berisi id.

Gejalanya mudah dikenali: panel admin menampilkan "Folder Drive foto belum
siap", dan log server memuat:

```
[drive] BELUM SIAP — Refresh token Google sudah kedaluwarsa atau dicabut...
```

**Cara memperbaikinya** (memang butuh otorisasi ulang di browser):

```bash
node --env-file=.env.local scripts/exchange-code.mjs
```

Skrip mencetak URL consent → buka di browser → setujui → browser membuka
"localhost tidak bisa di reached" (**itu normal**, tidak ada server yang
dijalankan) → salin **seluruh alamat dari baris browser** (mengandung
`?code=...`) → tempel ke terminal → Enter. Token langsung tersimpan ke
`.env.local` dan diuji unggah ke folder.

Kalau tetap di mode Testing, ulangi langkah ini **setiap ±7 hari**. Supaya
tidak perlu bolak-balik, ubah Publishing status ke **"In production"** di
Google Auth Platform → Audience (token lalu tidak dicabut otomatis).

> **Kenapa tidak pakai service account?** Service account tidak punya storage
> quota di Drive (error `403 storageQuotaExceeded`) sehingga tidak bisa
> meng-upload sama sekali. Jalur ini hanya berhasil jika folder berada di
> *Shared Drive* milik organisation — sedangkan folder ini ada di My Drive
> akun pribadi, jadi harus lewat OAuth.

### Refresh token habis → foto tidak masuk folder

Tanda-tandanya: kolom `foto_masuk` di sheet `presensi` berisi **id (UUID)**
bukan link Drive, dan panel admin menampilkan peringatan "Folder Drive foto
belum siap". Perbaikannya:

```bash
node --env-file=.env.local scripts/exchange-code.mjs
```

Lalu pindahkan foto yang tertinggal di tab `foto` ke folder Drive:

```bash
node --env-file=.env.local scripts/backfill-drive.mjs          # uji dulu
node --env-file=.env.local scripts/backfill-drive.mjs --hapus  # terapkan
```

Script backfill meng-upload foto dari tab `foto`, mengganti nilainya di sheet
`presensi` dengan link Drive, lalu mengosongkan baris di tab `foto`. Mode uji
tidak mengunggah apa pun, jadi tidak menghasilkan foto duplikat.

Untuk deployment di Vercel, env `GOOGLE_REFRESH_TOKEN` juga harus diperbarui
setiap kali token disegarkan (`npx vercel env add GOOGLE_REFRESH_TOKEN
production --value "<token>" --force --yes`, lalu deploy ulang) — tokennya
berumur, jadi tidak otomatis ikut ke deploy berikutnya.

### Cadangan: tab `foto` di spreadsheet

Tab `foto` dibuat otomatis. Foto disimpan sebagai base64 — maksimal **50.000
karakter per sel**, jadi foto dikompres di sisi klien (JPEG, lebar maks 480px,
kualitas diturunkan bertahap). Foto kebesaran ditolak dengan pesan
"Foto terlalu besar". Kolom foto di sheet berisi id foto (UUID), bukan URL,
untuk foto yang disimpan lewat cara ini.

---

## Tambah Admin Pertama (via Script)

Karena PIN disimpan sebagai bcrypt hash, admin pertama perlu dibuat manual.
Jalankan script berikut sekali saja:

```bash
node -e "
const bcrypt = require('bcryptjs');
bcrypt.hash('123456', 10).then(h => console.log(h));
"
```

Lalu isi baris pertama di sheet `staff`:
- id: `admin-001`
- nama: `Admin`
- no_hp: `08xxxx`
- pin_hash: (hasil output script)
- role: `admin`
- villa: (kosong)
- aktif: `TRUE`

---

## Deploy ke Vercel

1. Push kode ke GitHub
2. Buka [vercel.com](https://vercel.com) → Import project
3. Di bagian **Environment Variables**, isi semua yang ada di `.env.example`
   - Untuk `GOOGLE_SERVICE_ACCOUNT`: paste seluruh isi JSON dalam satu baris
4. Deploy!

---

## Catatan

- **Foto** disimpan di folder Drive `FOTO PRESENSI`, kolom foto di sheet `presensi` berisi link ke file tersebut (lihat di atas)
- **Jika Drive tidak di-setup**, absen tetap bisa dilakukan tanpa foto
- **Jam masuk/pulang** bisa diubah langsung di sheet `settings`
- **PIN** di-hash dengan bcrypt — tidak bisa dibaca dari spreadsheet
