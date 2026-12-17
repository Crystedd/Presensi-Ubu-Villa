/**
 * Agregasi data presensi untuk dashboard admin.
 *
 * Semua perhitungannya murni (fungsi tanpa I/O) supaya bisa dipakai ulang di
 * route handler maupun diuji terpisah. Sumber data: sheet `presensi` dan
 * sheet `staff`.
 *
 * Konsep inti:
 *  - Satu baris = satu staff pada satu tanggal.
 *  - `kategori` mutually exclusive: hadir | terlambat | pulang_awal | alpha |
 *    belum_absen. Jumlah kategori = jumlah baris, jadi tidak ada tumpang tindih.
 *  - "Alpha" = tidak ada catatan sama sekali pada tanggal yang sudah lewat.
 *    "Belum absen" = masih hari ini (belum jam pulang) atau tanggal ke depan.
 */

import type { Presensi, Staff } from '@/lib/sheets'
import { addDays, persen, rentangBulan, toMinutes } from '@/lib/utils'
import { jamKerjaPada } from '@/lib/work-schedule'

export type Kategori = 'hadir' | 'terlambat' | 'pulang_awal' | 'alpha' | 'belum_absen'

export const LABEL_STATUS: Record<Kategori, string> = {
  hadir: 'Hadir',
  terlambat: 'Terlambat',
  pulang_awal: 'Pulang Awal',
  alpha: 'Alpha',
  belum_absen: 'Belum Absen',
}

export const SEMUA_KATEGORI: Kategori[] = [
  'hadir',
  'terlambat',
  'pulang_awal',
  'alpha',
  'belum_absen',
]

/** Konteks perhitungan (batas jam kerja + hari ini). */
export interface Opsi {
  jamMasukBatas: string
  jamPulangAwal: string
  hariIni: string
  /** Jam sekarang dalam menit — dipakai membedakan alpha vs belum absen. */
  menitSekarang: number
}

export function buatOpsi(
  settings: Record<string, string>,
  hariIni: string,
  menitSekarang: number,
): Opsi {
  return {
    jamMasukBatas: settings.jam_masuk_batas ?? '08:00',
    jamPulangAwal: settings.jam_pulang_awal ?? '17:00',
    hariIni,
    menitSekarang,
  }
}

/** Satu baris rekap: satu staff pada satu tanggal. */
export interface Baris {
  staff_id: string
  nama: string
  villa: string
  tanggal: string
  jam_masuk: string
  jam_pulang: string
  kategori: Kategori
  /** Menit keterlambatan (0 bila tidak terlambat / tidak absen). */
  menit_terlambat: number
  /** Durasi kerja dalam menit, null bila belum pulang. */
  durasi: number | null
  foto_masuk: string
  foto_pulang: string
}

export interface Ringkasan {
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  belum_absen: number
  total: number
}

// ── Helper ──────────────────────────────────────────────────────────────────

/** Staff yang dihitung kehadirannya: aktif, dan admin hanya jika pernah absen. */
export function staffPartisipan(
  staff: Staff[],
  presensi: Presensi[],
  dari: string,
  sampai: string,
): Staff[] {
  const pernahAbsen = new Set(
    presensi.filter(p => p.tanggal >= dari && p.tanggal <= sampai).map(p => p.staff_id),
  )
  return staff.filter(s => s.aktif && (s.role !== 'admin' || pernahAbsen.has(s.id)))
}

/** Jumlah hari kerja pada rentang — dihitung dari data, bukan asumsi kalender. */
export function hitungHariKerja(
  presensi: Presensi[],
  dari: string,
  sampai: string,
): number {
  const hari = new Set<string>()
  for (const p of presensi) {
    if (p.tanggal >= dari && p.tanggal <= sampai) hari.add(p.tanggal)
  }
  if (hari.size) return hari.size
  // Cadangan: Senin–Sabtu
  let n = 0
  for (let d = dari; d <= sampai; d = addDays(d, 1)) {
    if (new Date(d + 'T00:00:00Z').getUTCDay() !== 0) n++
  }
  return n
}

function bangunBaris(
  s: Staff,
  tanggal: string,
  p: Presensi | undefined,
  o: Opsi,
): Baris {
  const jamKerja = jamKerjaPada(
    tanggal,
    s.jadwal_mingguan,
    s.jam_masuk || o.jamMasukBatas,
    s.jam_pulang || o.jamPulangAwal,
  )
  let kategori: Kategori
  if (!p || !p.waktu_masuk) {
    if (tanggal < o.hariIni) kategori = 'alpha'
    else if (tanggal === o.hariIni && o.menitSekarang > toMinutes(jamKerja.pulang))
      kategori = 'alpha'
    else kategori = 'belum_absen'
  } else if (p.status === 'pulang_awal') {
    kategori = 'pulang_awal'
  } else if (p.status === 'terlambat' || p.terlambat) {
    kategori = 'terlambat'
  } else {
    kategori = 'hadir'
  }

  const menitMasuk = toMinutes(p?.waktu_masuk)
  const batas = toMinutes(jamKerja.masuk)
  const menitTerlambat =
    !Number.isFinite(menitMasuk) || !Number.isFinite(batas)
      ? 0
      : Math.max(0, menitMasuk - batas)

  const menitKeluar = toMinutes(p?.waktu_pulang)
  const durasi =
    p?.waktu_pulang && Number.isFinite(menitMasuk) && Number.isFinite(menitKeluar)
      ? menitKeluar - menitMasuk
      : null

  return {
    staff_id: s.id,
    nama: s.nama,
    villa: s.villa ?? '',
    tanggal,
    jam_masuk: p?.waktu_masuk ?? '',
    jam_pulang: p?.waktu_pulang ?? '',
    kategori,
    menit_terlambat: menitTerlambat,
    durasi,
    foto_masuk: p?.foto_masuk ?? '',
    foto_pulang: p?.foto_pulang ?? '',
  }
}

/** Susun baris untuk seluruh staff pada rentang tanggal. */
export function susunBaris(
  staff: Staff[],
  presensi: Presensi[],
  dari: string,
  sampai: string,
  o: Opsi,
): Baris[] {
  const idx = new Map<string, Presensi>()
  for (const p of presensi) {
    if (p.tanggal < dari || p.tanggal > sampai) continue
    idx.set(`${p.staff_id}|${p.tanggal}`, p)
  }

  const out: Baris[] = []
  for (const s of staff) {
    const mulai = (s.tanggal_bergabung ?? '').trim()
    for (let d = dari; d <= sampai; d = addDays(d, 1)) {
      if (mulai && d < mulai) continue
      const p = idx.get(`${s.id}|${d}`)
      const jamKerja = jamKerjaPada(
        d,
        s.jadwal_mingguan,
        s.jam_masuk || o.jamMasukBatas,
        s.jam_pulang || o.jamPulangAwal,
      )
      // Time Off bukan alpha. Namun catatan yang sudah terlanjur ada tetap
      // ditampilkan agar riwayat presensi tidak menghilang.
      if (jamKerja.time_off && !p) continue
      out.push(bangunBaris(s, d, p, o))
    }
  }
  return out
}

export function hitungRingkasan(baris: Baris[]): Ringkasan {
  const c: Ringkasan = {
    hadir: 0,
    terlambat: 0,
    pulang_awal: 0,
    alpha: 0,
    belum_absen: 0,
    total: baris.length,
  }
  for (const b of baris) c[b.kategori]++
  return c
}

/** Rata-rata jam masuk (menit sejak tengah malam) dari baris yang absen. */
export function rataJamMasuk(baris: Baris[]): number | null {
  const vals = baris
    .map(b => toMinutes(b.jam_masuk))
    .filter(v => Number.isFinite(v) && v > 0)
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

/** Ubah menit menjadi string "HH:MM" (untuk rata-rata jam). */
export function menitKeJam(menit: number | null): string {
  if (menit == null || !Number.isFinite(menit)) return '-'
  const total = Math.round(menit)
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function hitungSkor(hadir: number, terlambat: number, hariKerja: number): number {
  if (!hariKerja) return 0
  return Math.min(100, Math.round(((hadir * 2 + terlambat * 1) / (hariKerja * 2)) * 100))
}

/**
 * Skor performa dari baris asli: tepat waktu bernilai 2, terlambat 1, tidak
 * absen 0 — dinormalisasi terhadap jumlah hari kerja.
 */
export function hitungSkorBaris(rows: Baris[], hariKerja: number): number {
  const hariDinilai = rows.filter(b => b.kategori !== 'belum_absen').length
  if (!hariDinilai && !hariKerja) return 0
  let poin = 0
  for (const b of rows) {
    if (b.kategori === 'alpha' || b.kategori === 'belum_absen') continue
    poin += b.menit_terlambat > 0 ? 1 : 2
  }
  const pembagi = hariDinilai || hariKerja
  return Math.min(100, Math.round((poin / (pembagi * 2)) * 100))
}

// ── Tab 1 — Harian ──────────────────────────────────────────────────────────

export interface DetailVilla {
  villa: string
  total_staff: number
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  belum_absen: number
  persen: number
  detail: Baris[]
}

export function rekapHarian(
  staff: Staff[],
  presensi: Presensi[],
  tanggal: string,
  o: Opsi,
) {
  const peserta = staffPartisipan(staff, presensi, tanggal, tanggal)
  const baris = susunBaris(peserta, presensi, tanggal, tanggal, o)
  const ringkasan = hitungRingkasan(baris)

  const grup = new Map<string, Baris[]>()
  for (const b of baris) {
    const key = b.villa || '—'
    const arr = grup.get(key)
    if (arr) arr.push(b)
    else grup.set(key, [b])
  }

  const per_villa: DetailVilla[] = [...grup.entries()]
    .map(([villa, detail]) => {
      const r = hitungRingkasan(detail)
      const hadir = r.hadir + r.terlambat + r.pulang_awal
      return {
        villa,
        total_staff: detail.length,
        hadir,
        terlambat: r.terlambat,
        pulang_awal: r.pulang_awal,
        alpha: r.alpha,
        belum_absen: r.belum_absen,
        persen: detail.length ? Math.round((hadir / detail.length) * 100) : 0,
        detail,
      }
    })
    .sort((a, b) => a.villa.localeCompare(b.villa))

  return { ringkasan, daftar: baris, per_villa }
}

// ── Tab 2 — Bulanan ─────────────────────────────────────────────────────────

export interface StatistikStaff {
  id: string
  nama: string
  villa: string
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  persen: number
  skor: number
}

export interface TrenHarian {
  tanggal: string
  hadir: number
  terlambat: number
  pulang_awal: number
  alpha: number
  persen: number
}

export function rekapBulanan(
  staff: Staff[],
  presensi: Presensi[],
  bulan: number,
  tahun: number,
  o: Opsi,
) {
  const { dari, sampai } = rentangBulan(bulan, tahun)
  const peserta = staffPartisipan(staff, presensi, dari, sampai)
  const baris = susunBaris(peserta, presensi, dari, sampai, o)
  const hariKerja = hitungHariKerja(presensi, dari, sampai)

  const ringkasan = hitungRingkasan(baris)
  const totalHadir = ringkasan.hadir + ringkasan.terlambat + ringkasan.pulang_awal
  const tepatWaktu = baris.filter(
    b => b.kategori !== 'alpha' && b.kategori !== 'belum_absen' && b.menit_terlambat === 0,
  ).length

  const expected = baris.filter(b => b.kategori !== 'belum_absen').length

  // Tren harian
  const perTanggal = new Map<string, Baris[]>()
  for (const b of baris) {
    const arr = perTanggal.get(b.tanggal)
    if (arr) arr.push(b)
    else perTanggal.set(b.tanggal, [b])
  }
  const tren_harian: TrenHarian[] = [...perTanggal.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([tanggal, rows]) => {
      const r = hitungRingkasan(rows)
      const hadir = r.hadir + r.terlambat + r.pulang_awal
      return {
        tanggal,
        hadir,
        terlambat: r.terlambat,
        pulang_awal: r.pulang_awal,
        alpha: r.alpha,
        persen: rows.length ? Math.round((hadir / rows.length) * 100) : 0,
      }
    })

  // Rekap per staff
  const perStaffMap = new Map<string, Baris[]>()
  for (const b of baris) {
    const arr = perStaffMap.get(b.staff_id)
    if (arr) arr.push(b)
    else perStaffMap.set(b.staff_id, [b])
  }
  const per_staff: StatistikStaff[] = [...perStaffMap.entries()].map(([id, rows]) => {
    const r = hitungRingkasan(rows)
    const hadirTotal = r.hadir + r.terlambat + r.pulang_awal
    const hariDinilai = rows.filter(b => b.kategori !== 'belum_absen').length
    return {
      id,
      nama: rows[0].nama,
      villa: rows[0].villa,
      hadir: r.hadir,
      terlambat: r.terlambat,
      pulang_awal: r.pulang_awal,
      alpha: r.alpha,
      persen: hariDinilai ? Math.round((hadirTotal / hariDinilai) * 100) : 0,
      skor: hitungSkorBaris(rows, hariKerja),
    }
  })

  const alphaTerbanyak = per_staff
    .slice()
    .sort((a, b) => b.alpha - a.alpha)
    .find(s => s.alpha > 0)

  return {
    statistik: {
      total_presensi: totalHadir,
      rata_kehadiran: expected ? persen((totalHadir / expected) * 100) : 0,
      ketepatan_waktu: totalHadir ? persen((tepatWaktu / totalHadir) * 100) : 0,
      hari_kerja: hariKerja,
      alpha_terbanyak: alphaTerbanyak
        ? { nama: alphaTerbanyak.nama, jumlah: alphaTerbanyak.alpha }
        : null,
      total_staff: peserta.length,
      pulang_awal: ringkasan.pulang_awal,
      alpha: ringkasan.alpha,
      terlambat: ringkasan.terlambat,
      hadir: ringkasan.hadir,
    },
    tren_harian,
    per_staff,
  }
}

// ── Tab 3 — Per Villa ───────────────────────────────────────────────────────

export interface DaftarVilla {
  nama_villa: string
  jumlah_staff: number
  pic: string
}

export function daftarVilla(staff: Staff[]): DaftarVilla[] {
  const map = new Map<string, Staff[]>()
  for (const s of staff) {
    if (!s.aktif) continue
    const key = s.villa || '—'
    const arr = map.get(key)
    if (arr) arr.push(s)
    else map.set(key, [s])
  }
  return [...map.entries()]
    .map(([nama_villa, rows]) => ({
      nama_villa,
      jumlah_staff: rows.length,
      pic: rows.find(s => s.role === 'pic')?.nama ?? '-',
    }))
    .sort((a, b) => a.nama_villa.localeCompare(b.nama_villa))
}

export function rekapVilla(
  staff: Staff[],
  presensi: Presensi[],
  villa: string,
  dari: string,
  sampai: string,
  o: Opsi,
) {
  const kandidat = villa && villa !== 'semua' ? staff.filter(s => s.villa === villa) : staff
  const peserta = staffPartisipan(kandidat, presensi, dari, sampai)
  const baris = susunBaris(peserta, presensi, dari, sampai, o)
  const hariKerja = hitungHariKerja(presensi, dari, sampai)

  const perStaffMap = new Map<string, Baris[]>()
  for (const b of baris) {
    const arr = perStaffMap.get(b.staff_id)
    if (arr) arr.push(b)
    else perStaffMap.set(b.staff_id, [b])
  }

  const per_staff = [...perStaffMap.entries()].map(([id, rows]) => {
    const r = hitungRingkasan(rows)
    const hadirTotal = r.hadir + r.terlambat + r.pulang_awal
    const hariDinilai = rows.filter(b => b.kategori !== 'belum_absen').length
    return {
      id,
      nama: rows[0].nama,
      villa: rows[0].villa,
      hadir: r.hadir,
      terlambat: r.terlambat,
      pulang_awal: r.pulang_awal,
      alpha: r.alpha,
      persen: hariDinilai ? Math.round((hadirTotal / hariDinilai) * 100) : 0,
      skor: hitungSkorBaris(rows, hariKerja),
      rata_jam_masuk: menitKeJam(rataJamMasuk(rows)),
      riwayat: rows.map(r => ({
        tanggal: r.tanggal,
        kategori: r.kategori,
        jam_masuk: r.jam_masuk,
        jam_pulang: r.jam_pulang,
      })),
    }
  })

  const ringkasan = hitungRingkasan(baris)
  const totalHadir = ringkasan.hadir + ringkasan.terlambat + ringkasan.pulang_awal

  const perTanggal = new Map<string, Baris[]>()
  for (const b of baris) {
    const arr = perTanggal.get(b.tanggal)
    if (arr) arr.push(b)
    else perTanggal.set(b.tanggal, [b])
  }
  const tren = [...perTanggal.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([tanggal, rows]) => {
      const r = hitungRingkasan(rows)
      return {
        tanggal,
        hadir: r.hadir + r.terlambat + r.pulang_awal,
        terlambat: r.terlambat,
      }
    })

  return {
    villa,
    pic: peserta.find(s => s.role === 'pic')?.nama ?? '-',
    statistik: {
      hadir: totalHadir,
      terlambat: ringkasan.terlambat,
      alpha: ringkasan.alpha,
      pulang_awal: ringkasan.pulang_awal,
      belum_absen: ringkasan.belum_absen,
      skor: hitungSkorBaris(baris, hariKerja),
      persen: baris.some(b => b.kategori !== 'belum_absen')
        ? Math.round((totalHadir / baris.filter(b => b.kategori !== 'belum_absen').length) * 100)
        : 0,
      hari_kerja: hariKerja,
      total_staff: peserta.length,
    },
    per_staff,
    tren,
  }
}

// ── Tab 4 — Individu ────────────────────────────────────────────────────────

export function performaIndividu(
  staff: Staff[],
  presensi: Presensi[],
  staffId: string,
  bulan: number,
  tahun: number,
  o: Opsi,
) {
  const { dari, sampai } = rentangBulan(bulan, tahun)
  const orang = staff.find(s => s.id === staffId)
  const baris = susunBaris(orang ? [orang] : [], presensi, dari, sampai, o)
  const hariKerja = hitungHariKerja(presensi, dari, sampai)
  const r = hitungRingkasan(baris)

  const riwayat = baris
    .slice()
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .map(b => ({
      tanggal: b.tanggal,
      jam_masuk: b.jam_masuk,
      jam_pulang: b.jam_pulang,
      status: b.kategori,
      menit_terlambat: b.menit_terlambat,
      durasi: b.durasi,
      foto_masuk: b.foto_masuk,
      foto_pulang: b.foto_pulang,
    }))

  // Tren skor 6 bulan terakhir (termasuk bulan yang dipilih)
  const tren_skor: { bulan: number; tahun: number; label: string; skor: number }[] = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(tahun, bulan - 1 - i, 1))
    const b = d.getUTCMonth() + 1
    const t = d.getUTCFullYear()
    const rr = rentangBulan(b, t)
    const barisB = susunBaris(
      orang ? [orang] : [],
      presensi,
      rr.dari,
      rr.sampai,
      { ...o, hariIni: rr.sampai < o.hariIni ? rr.sampai : o.hariIni },
    )
    const hk = hitungHariKerja(presensi, rr.dari, rr.sampai)
    tren_skor.push({
      bulan: b,
      tahun: t,
      label: `${b}/${t}`,
      skor: hitungSkorBaris(barisB, hk),
    })
  }

  return {
    profil: {
      id: staffId,
      nama: orang?.nama ?? '-',
      villa: orang?.villa ?? '-',
      role: orang?.role ?? 'staff',
      hp: orang?.no_hp ?? '-',
      aktif: orang?.aktif ?? false,
      bergabung: orang?.tanggal_bergabung ?? '',
    },
    statistik: {
      hadir: r.hadir,
      terlambat: r.terlambat,
      alpha: r.alpha,
      belum_absen: r.belum_absen,
      pulang_awal: r.pulang_awal,
      rata_jam_masuk: menitKeJam(rataJamMasuk(baris)),
      skor: hitungSkorBaris(baris, hariKerja),
      hari_kerja: hariKerja,
    },
    riwayat,
    tren_skor,
  }
}

// ── Tab 5 — Laporan Rincian ────────────────────────────────────────────────

export interface FilterLaporan {
  dari: string
  sampai: string
  villa: string
  staff_id: string
  status: Kategori[]
}

export function laporanRincian(
  staff: Staff[],
  presensi: Presensi[],
  f: FilterLaporan,
  o: Opsi,
) {
  const kandidat = staff.filter(s => {
    if (!s.aktif) return false
    if (f.villa && f.villa !== 'semua' && s.villa !== f.villa) return false
    if (f.staff_id && f.staff_id !== 'semua' && s.id !== f.staff_id) return false
    return true
  })

  const baris = susunBaris(kandidat, presensi, f.dari, f.sampai, o).filter(b => {
    if (!f.status.length) return true
    return f.status.includes(b.kategori)
  })

  const r = hitungRingkasan(baris)
  const totalHadir = r.hadir + r.terlambat + r.pulang_awal

  const data = baris
    .slice()
    .sort(
      (a, b) =>
        b.tanggal.localeCompare(a.tanggal) || a.nama.localeCompare(b.nama),
    )
    .map((b, i) => ({
      no: i + 1,
      tanggal: b.tanggal,
      staff_id: b.staff_id,
      nama: b.nama,
      villa: b.villa,
      jam_masuk: b.jam_masuk,
      jam_pulang: b.jam_pulang,
      durasi: b.durasi,
      status: b.kategori,
      menit_terlambat: b.menit_terlambat,
      foto_masuk: b.foto_masuk,
      foto_pulang: b.foto_pulang,
    }))

  const durasiValid = baris
    .map(b => b.durasi)
    .filter((d): d is number => d != null && d > 0)

  return {
    total: {
      hadir: r.hadir,
      terlambat: r.terlambat,
      alpha: r.alpha,
      pulang_awal: r.pulang_awal,
      belum_absen: r.belum_absen,
      jumlah: data.length,
    },
    rata_jam_masuk: menitKeJam(rataJamMasuk(baris)),
    rata_durasi: durasiValid.length
      ? durasiValid.reduce((a, b) => a + b, 0) / durasiValid.length
      : null,
    total_hadir: totalHadir,
    data,
  }
}
