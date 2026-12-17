# Spesifikasi Admin Dashboard — Sistem Presensi Villa Housekeeping

> **Konteks Sistem**
> - Stack: Google Apps Script (backend + frontend) + Google Sheets (database) + Google Drive (foto)
> - Skala: ~25 villa, ~30 staff, 2× presensi/hari (masuk & pulang)
> - Role: `admin` (akses penuh), `pic` (akses rekap villa & laporan), `staff` (hanya presensi sendiri)
> - Halaman admin dashboard diakses via bottom navigation tab **Admin** (ikon 📊), hanya tampil untuk role `admin` dan `pic`

---

## Arsitektur Halaman Admin Dashboard

Dashboard admin menggunakan **tab navigasi horizontal** di dalam halaman admin, terdiri dari 5 tab utama:

```
┌──────────────────────────────────────────────────────┐
│  📊 Dashboard Admin                                  │
│ ┌──────┬────────┬─────────┬──────────┬──────────┐    │
│ │Harian│Bulanan │Per Villa │Individu  │ Rincian  │    │
│ └──────┴────────┴─────────┴──────────┴──────────┘    │
│  [konten tab aktif di sini]                          │
└──────────────────────────────────────────────────────┘
```

---

## Tab 1 — Rekap Harian (`tab-harian`)

### Tujuan
Memberikan gambaran kehadiran seluruh staff pada hari ini (atau tanggal yang dipilih) secara cepat dan menyeluruh.

### Komponen UI

#### 1.1 Header & Pemilih Tanggal
```
Tanggal: [← ] [ Kamis, 6 November 2026 ] [ →]
                       ↑ tap untuk date picker
```
- Default: hari ini
- Navigasi panah kiri/kanan untuk hari sebelum/sesudah

#### 1.2 Kartu Ringkasan (Summary Cards) — 4 kartu sejajar
```
┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐
│  Hadir  │  │Terlambat│  │  Izin/  │  │  Belum  │
│   22    │  │    3    │  │  Alpha  │  │  Absen  │
│  staff  │  │  staff  │  │    2    │  │    3    │
└─────────┘  └─────────┘  └─────────┘  └─────────┘
   hijau        kuning        merah        abu-abu
```
- Warna: hijau (hadir), kuning (terlambat), merah (tidak hadir/alpha), abu-abu (belum absen)
- Tap kartu → filter tabel di bawah sesuai status

#### 1.3 Progress Bar Kehadiran
```
Tingkat Kehadiran Hari Ini
████████████████████░░░░  83% (25/30 staff)
```

#### 1.4 Tabel Daftar Kehadiran Harian
Kolom: **Nama** | **Villa** | **Jam Masuk** | **Jam Pulang** | **Status** | **Foto**

- Status badge: `Hadir` (hijau), `Terlambat` (kuning), `Alpha` (merah), `Belum Absen` (abu-abu), `Pulang Awal` (oranye)
- Kolom Foto: ikon 📷 → tap → modal preview foto masuk & pulang
- Sortable: klik header kolom untuk sort
- Filter dropdown: Semua Villa | Villa A | Villa B | ... (list villa dinamis dari data)
- Searchable: input cari nama staff

#### 1.5 Rekap Per Villa (Accordion)
Tiap villa ditampilkan sebagai accordion/expander:
```
▶ Villa Sunrise      5/5 hadir  ████████████████████ 100%
▼ Villa Moonlight    3/4 hadir  ███████████████░░░░░  75%
   ├ Budi       ✅ 07:45 / 17:03
   ├ Sari       ✅ 08:00 / 17:00
   ├ Roni       ✅ 07:55 / 17:10
   └ Wati       🔴 Belum absen
```

### Data yang Dibutuhkan dari Sheet `presensi`
```
Filter: tanggal = tanggal_dipilih
Fields: staff_id, nama_staff, villa, waktu_masuk, waktu_pulang, status, terlambat, foto_masuk, foto_pulang
```

### Fungsi Apps Script yang Diperlukan
```javascript
getRekapHarian(tanggal)
// Return: { ringkasan: {hadir, terlambat, alpha, belum_absen, total},
//           daftar: [{id, nama, villa, jam_masuk, jam_pulang, status, terlambat, foto_masuk, foto_pulang}],
//           per_villa: [{villa, total_staff, hadir, detail:[...]}] }
```

---

## Tab 2 — Laporan Bulanan (`tab-bulanan`)

### Tujuan
Melihat tren kehadiran seluruh villa dan staff sepanjang satu bulan, dengan kemampuan export.

### Komponen UI

#### 2.1 Header & Pemilih Bulan
```
Bulan: [← ] [ November 2026 ] [ →]
```

#### 2.2 Kartu Statistik Bulanan — 5 kartu
```
┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│ Total    │ │ Rata-rata│ │ Ketepatan│ │  Hari    │ │  Alpha   │
│ Presensi │ │Kehadiran │ │ Waktu    │ │ Kerja    │ │ Terbanyak│
│  1.240   │ │  91,3%   │ │  87,5%   │ │   22 hr  │ │  3 staff │
└──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘
```

#### 2.3 Grafik Tren Kehadiran Harian (Line Chart)
- Sumbu X: tanggal (1–30/31)
- Sumbu Y: jumlah staff hadir (0–30)
- 3 garis: **Hadir** (hijau), **Terlambat** (kuning), **Alpha** (merah)
- Implementasi: Chart.js (CDN, inline di HTML)
- Tap titik data → tooltip detail hari tersebut

#### 2.4 Kalender Kehadiran Bulanan
```
     Sen Sel Rab Kam Jum Sab Min
                              1
  2   3   4   5   6   7   8
  9  10  11  ...
```
- Tiap sel menampilkan warna heat berdasarkan persentase kehadiran:
  - ≥95%: hijau tua
  - 85–94%: hijau muda
  - 70–84%: kuning
  - <70%: merah
  - Libur/hari tidak aktif: abu-abu

#### 2.5 Tabel Rekap Bulanan Per Staff
Kolom: **Nama** | **Villa** | **Hari Hadir** | **Terlambat** | **Alpha** | **% Kehadiran** | **Skor**

- Skor performa (0–100) dihitung: `(hadir×2 + terlambat×1) / (hari_kerja×2) × 100`
- Sortable semua kolom
- Filter: semua villa / per villa
- Color coding baris: merah jika kehadiran < 75%, kuning jika 75–84%

#### 2.6 Tombol Export
```
[ 📥 Export Excel ] [ 📄 Export PDF ]
```
- Export Excel: generate sheet rekap bulanan ke Google Sheets baru (via Apps Script)
- Export PDF: `window.print()` dengan CSS print-friendly

### Fungsi Apps Script yang Diperlukan
```javascript
getRekapBulanan(bulan, tahun)
// Return: { statistik: {total_presensi, rata_kehadiran, ketepatan_waktu, hari_kerja, alpha_terbanyak},
//           tren_harian: [{tanggal, hadir, terlambat, alpha}],
//           per_staff: [{id, nama, villa, hadir, terlambat, alpha, persen, skor}] }

exportRekapBulananToSheets(bulan, tahun)
// Return: URL Google Sheets baru berisi rekap
```

---

## Tab 3 — Rekap Per Villa (`tab-villa`)

### Tujuan
Melihat performa dan kehadiran terfokus per villa, berguna untuk PIC yang mengelola beberapa villa.

### Komponen UI

#### 3.1 Pemilih Villa & Periode
```
Villa: [ Semua Villa ▾ ]    Periode: [ Bulan Ini ▾ ]
        (dropdown list villa)          (Minggu Ini / Bulan Ini / 3 Bulan / Custom)
```

#### 3.2 Grid Kartu Villa
Jika "Semua Villa" dipilih, tampilkan grid kartu per villa:
```
┌─────────────────────┐  ┌─────────────────────┐
│ 🏡 Villa Sunrise    │  │ 🏡 Villa Moonlight   │
│ Staff: 5            │  │ Staff: 4             │
│ Kehadiran: 96%  🟢  │  │ Kehadiran: 78%  🟡  │
│ Terlambat: 2 hari   │  │ Terlambat: 5 hari   │
│ [Lihat Detail →]    │  │ [Lihat Detail →]    │
└─────────────────────┘  └─────────────────────┘
```

#### 3.3 Detail Villa (setelah tap "Lihat Detail" atau pilih villa spesifik)

**Header Villa:**
```
← Semua Villa    🏡 Villa Sunrise
                 PIC: Budi Santoso
```

**4 Kartu Statistik:**
Hadir rata-rata | Terlambat total | Alpha total | Skor Villa

**Grafik Batang — Kehadiran Per Staff:**
```
Budi    ████████████████████ 100%
Sari    ██████████████████░░  92%
Roni    ████████████████░░░░  80%
Wati    ██████████░░░░░░░░░░  52%
```

**Tabel Staff Villa dengan Riwayat 30 Hari:**
Kolom: **Nama** | **Total Hadir** | **Terlambat** | **Alpha** | **Rata Jam Masuk** | **Skor** | **Aksi**
- Aksi: [Lihat Profil] → navigasi ke Tab Individu dengan staff tersebut terpilih

**Kalender Mini Kehadiran Per Staff:**
Miniatur 30 hari, tiap kotak = ikon status (✅ hadir, ⚠️ terlambat, ❌ alpha, ⬜ belum/libur)

### Fungsi Apps Script yang Diperlukan
```javascript
getRekapVilla(villa, periode)
// Return: { villa, pic, statistik, per_staff: [{id, nama, hadir, terlambat, alpha, rata_jam_masuk, skor}],
//           tren: [{tanggal, hadir, terlambat}] }

getDaftarVilla()
// Return: [{nama_villa, jumlah_staff, pic}]
```

---

## Tab 4 — Performa Individu (`tab-individu`)

### Tujuan
Melihat profil kehadiran lengkap seorang staff, berguna untuk evaluasi atau teguran.

### Komponen UI

#### 4.1 Pemilih Staff & Periode
```
Staff: [ Cari nama staff... ▾ ]    Periode: [ Bulan Ini ▾ ]
        (searchable dropdown)
```

#### 4.2 Kartu Profil Staff
```
┌─────────────────────────────────────────┐
│  [Foto Profil / Avatar Inisial]         │
│  Nama: Budi Santoso                     │
│  Villa: Villa Sunrise   Role: Staff     │
│  No. HP: 0812-xxxx-xxxx                 │
│  Bergabung: Maret 2024                  │
│  Status: 🟢 Aktif                       │
└─────────────────────────────────────────┘
```

#### 4.3 Kartu Statistik Periode — 6 kartu
```
┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐
│ Hadir  │ │Terlmbt │ │ Alpha  │ │ Pulang │ │Rata Jam│ │  Skor  │
│  20 hr │ │  2 hr  │ │  0 hr  │ │  Awal  │ │ Masuk  │ │  91/100│
│        │ │        │ │        │ │  1 hr  │ │ 07:52  │ │   🌟   │
└────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘
```

#### 4.4 Grafik Jam Masuk (Scatter/Dot Chart)
- Sumbu X: tanggal
- Sumbu Y: jam masuk (06:00–10:00)
- Garis merah horizontal: batas jam masuk (misal 08:00)
- Titik di atas garis = terlambat (merah), di bawah = tepat waktu (hijau)

#### 4.5 Kalender Riwayat Kehadiran
Kalender penuh 1 bulan, tiap tanggal berwarna sesuai status:
- 🟢 Hadir tepat waktu
- 🟡 Terlambat
- 🔴 Alpha / tidak hadir
- 🟠 Pulang awal
- ⬜ Libur / hari tidak aktif

Tap tanggal → pop-up detail:
```
Kamis, 6 November 2026
Masuk:  07:45 WIB  [Lihat Foto Masuk]
Pulang: 17:03 WIB  [Lihat Foto Pulang]
Status: Hadir Tepat Waktu
```

#### 4.6 Tabel Riwayat Lengkap
Kolom: **Tanggal** | **Jam Masuk** | **Jam Pulang** | **Status** | **Keterangan** | **Foto**
- Paginated: 15 baris per halaman
- Filter bulan

#### 4.7 Grafik Tren Skor Bulanan (3–6 bulan terakhir)
Bar chart sederhana: performa bulanan berturut-turut untuk melihat tren naik/turun.

### Fungsi Apps Script yang Diperlukan
```javascript
getPerformaIndividu(staff_id, bulan, tahun)
// Return: { profil: {nama, villa, role, hp, aktif, bergabung},
//           statistik: {hadir, terlambat, alpha, pulang_awal, rata_jam_masuk, skor},
//           riwayat: [{tanggal, jam_masuk, jam_pulang, status, foto_masuk, foto_pulang}],
//           tren_skor: [{bulan, tahun, skor}] }

getDaftarStaff()
// Return: [{id, nama, villa, role, aktif}]
```

---

## Tab 5 — Laporan Rincian (`tab-laporan`)

### Tujuan
Laporan detail dengan filter fleksibel untuk keperluan rekap formal, audit, atau arsip. Fokus pada kemampuan filter dan export.

### Komponen UI

#### 5.1 Panel Filter
```
┌────────────────────────────────────────────────────┐
│ FILTER LAPORAN                                     │
│ Periode:  [ 01/11/2026 ] s/d [ 30/11/2026 ]       │
│ Villa:    [ Semua Villa              ▾ ]           │
│ Staff:    [ Semua Staff              ▾ ]           │
│ Status:   [ ✅ Hadir ][ ⚠️ Terlambat ][ ❌ Alpha ] │
│           [ 🟠 Pulang Awal ] (multi-select toggle) │
│                                    [ Terapkan ]    │
└────────────────────────────────────────────────────┘
```

#### 5.2 Ringkasan Hasil Filter
```
Menampilkan 847 catatan presensi
Periode: 1–30 November 2026 | Villa: Semua | Status: Semua
```

#### 5.3 Tabel Laporan Detail
Kolom: **No** | **Tanggal** | **Nama Staff** | **Villa** | **Jam Masuk** | **Jam Pulang** | **Durasi Kerja** | **Status** | **Terlambat (menit)** | **Foto**

- Sortable semua kolom
- Paginated: 20 baris per halaman
- Kolom Durasi Kerja: dihitung otomatis (jam_pulang - jam_masuk), "-" jika belum pulang
- Kolom Terlambat: angka menit keterlambatan, "-" jika tepat waktu

#### 5.4 Ringkasan Statistik Bawah Tabel
```
Total Hadir: 780  |  Terlambat: 45  |  Alpha: 22  |  Pulang Awal: 15
Rata-rata jam masuk: 07:51  |  Rata-rata durasi kerja: 8j 12m
```

#### 5.5 Tombol Aksi Export
```
[ 📥 Export ke Google Sheets ]  [ 📄 Cetak / PDF ]
```

**Export ke Google Sheets:**
1. Apps Script buat spreadsheet baru di Drive akun admin
2. Sheet 1: Rekap ringkasan (statistik umum)
3. Sheet 2: Detail presensi (semua baris sesuai filter)
4. Sheet 3: Rekap per staff (satu baris per staff)
5. Return URL spreadsheet baru → buka di tab baru

### Fungsi Apps Script yang Diperlukan
```javascript
getLaporanRincian(dari_tanggal, sampai_tanggal, villa, staff_id, status_filter)
// Return: { total: {hadir, terlambat, alpha, pulang_awal},
//           rata_jam_masuk, rata_durasi,
//           data: [{tanggal, nama, villa, jam_masuk, jam_pulang, durasi, status, menit_terlambat, foto_masuk, foto_pulang}] }

exportLaporanToSheets(dari_tanggal, sampai_tanggal, villa, staff_id, status_filter)
// Return: { url: "https://docs.google.com/spreadsheets/d/..." }
```

---

## Struktur Data Tambahan di Google Sheets

### Sheet `staff` (sudah ada, tambah kolom)
| id | nama | no_hp | pin_hash | role | villa | aktif | tanggal_bergabung |
|---|---|---|---|---|---|---|---|

### Sheet `presensi` (sudah ada, sudah lengkap)
| id | staff_id | nama_staff | villa | tanggal | waktu_masuk | waktu_pulang | foto_masuk | foto_pulang | status | terlambat |

---

## Komponen Shared / Reusable

### Modal Foto Presensi
Dapat dipanggil dari mana saja di dashboard:
```javascript
showFotoModal(nama_staff, tanggal, foto_masuk_url, foto_pulang_url)
```
Tampilan:
```
┌─────────────────────────────────┐
│ Foto Presensi — Budi Santoso    │
│ Kamis, 6 November 2026          │
│ ┌──────────┐  ┌──────────┐     │
│ │ Masuk    │  │ Pulang   │     │
│ │ 07:45    │  │ 17:03    │     │
│ │  [foto]  │  │  [foto]  │     │
│ └──────────┘  └──────────┘     │
│               [ ✕ Tutup ]      │
└─────────────────────────────────┘
```

### Komponen Badge Status
```javascript
// Status → warna + label
'hadir'       → badge hijau   "✅ Hadir"
'terlambat'   → badge kuning  "⚠️ Terlambat"
'alpha'       → badge merah   "❌ Alpha"
'pulang_awal' → badge oranye  "🟠 Pulang Awal"
'belum_absen' → badge abu     "⬜ Belum Absen"
```

---

## Panduan Implementasi untuk Claude Code

### Prioritas Pengerjaan
1. **Tab 1 (Harian)** — paling sering dipakai, kerjakan pertama
2. **Tab 5 (Laporan Rincian)** — paling penting untuk rekap formal
3. **Tab 2 (Bulanan)** — tampilan tren dan grafik
4. **Tab 3 (Per Villa)** — drill-down villa
5. **Tab 4 (Individu)** — profil per orang

### Catatan Teknis Penting
- Semua halaman adalah bagian dari **SPA satu file** (`Index.html`) — gunakan show/hide CSS, bukan navigasi halaman baru
- Gunakan **Chart.js v4** via CDN untuk semua grafik: `<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>`
- Semua fungsi backend dipanggil via `google.script.run` yang sudah dibungkus Promise (`call(fn, ...args)`)
- **Jangan pakai fetch/axios** — tidak ada REST API, semua lewat `google.script.run`
- Tanggal selalu dalam format **WIB (UTC+7)**, simpan sebagai string `DD/MM/YYYY` di sheet
- Waktu simpan sebagai string `HH:MM` (24 jam)
- Loading state: tampilkan skeleton/spinner saat menunggu data dari `google.script.run`
- Error handling: semua `call()` harus ada `.catch()` dengan pesan error yang ramah pengguna

### Konvensi Penamaan
- Fungsi backend (Code.gs): camelCase, contoh: `getRekapHarian`
- ID elemen HTML tab: `tab-harian`, `tab-bulanan`, `tab-villa`, `tab-individu`, `tab-laporan`
- ID konten tab: `content-harian`, `content-bulanan`, dll.
- CSS class: BEM ringan, contoh: `.card-statistik`, `.badge-status`, `.tabel-presensi`

### Skema Warna (CSS Variables yang sudah ada)
```css
--green: #16a34a    /* hijau utama (hadir, positif) */
--yellow: #ca8a04   /* kuning (terlambat, peringatan) */
--red: #dc2626      /* merah (alpha, negatif) */
--orange: #ea580c   /* oranye (pulang awal) */
--gray: #6b7280     /* abu-abu (belum absen, netral) */
--bg: #f9fafb       /* background halaman */
--white: #ffffff    /* background kartu */
--border: #e5e7eb   /* border kartu */
```

---

## Contoh Alur Pengguna (User Flow)

### Admin cek kehadiran pagi
1. Buka dashboard → otomatis masuk Tab Harian
2. Lihat 4 kartu: 25 hadir / 2 terlambat / 1 alpha / 2 belum absen
3. Tap kartu "Belum Absen" → tabel filter hanya yang belum absen
4. Hubungi staff yang belum absen

### Admin buat laporan akhir bulan
1. Tab Laporan Rincian
2. Set periode: 1–30 November 2026
3. Biarkan filter villa & staff = Semua
4. Tap "Export ke Google Sheets"
5. Buka URL spreadsheet yang ter-generate
6. Bagikan ke pemilik villa

### PIC evaluasi staff bermasalah
1. Tab Individu → cari nama staff
2. Lihat kalender kehadiran → banyak kotak merah
3. Scroll ke tabel riwayat → lihat detail setiap ketidakhadiran
4. Tap foto presensi untuk verifikasi
5. Lihat tren skor 6 bulan → konsisten menurun

---

*Dokumen ini adalah spesifikasi teknis lengkap untuk implementasi admin dashboard. Semua fungsi Apps Script yang disebutkan perlu ditambahkan ke `Code.gs`, dan semua UI perlu ditambahkan ke halaman admin di `Index.html`.*