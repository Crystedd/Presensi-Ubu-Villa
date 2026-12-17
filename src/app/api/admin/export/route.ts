/**
 * POST /api/admin/export — ekspor rekap admin.
 *
 * Dua mode:
 *   format: 'csv'    → unduh file CSV yang bisa dibuka di Excel.
 *   format: 'sheets' → tulis laporan sebagai tab baru di spreadsheet yang
 *                      sudah ada, lalu kembalikan linknya.
 *
 * Service account tidak bisa membuat spreadsheet baru di Drive akun admin,
 * jadi laporan ditulis sebagai tab di spreadsheet utama (file itu sudah
 * di-share ke admin, jadi linknya langsung bisa dibuka).
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getAllPresensi, getAllStaff, getSettings, upsertSheetTab } from '@/lib/sheets'
import {
  buatOpsi,
  laporanRincian,
  rekapBulanan,
  SEMUA_KATEGORI,
  type FilterLaporan,
  type Kategori,
} from '@/lib/analytics'
import { formatDurasi, nowTimeWIB, todayWIB, toMinutes } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const LABEL: Record<string, string> = {
  hadir: 'Hadir',
  terlambat: 'Terlambat',
  pulang_awal: 'Pulang Awal',
  alpha: 'Alpha',
  belum_absen: 'Belum Absen',
}

function csv(rows: (string | number)[][]): string {
  const escape = (v: string | number) => {
    const s = String(v ?? '')
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map(r => r.map(escape).join(';')).join('\r\n')
}

function namaFile(parts: string[]) {
  return parts.join('_').replace(/[^\w\-. ]+/g, '_') + '.csv'
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const format = body.format === 'sheets' ? 'sheets' : 'csv'
    const jenis = body.jenis === 'bulanan' ? 'bulanan' : 'laporan'

    const [presensi, staff, settings] = await Promise.all([
      getAllPresensi(),
      getAllStaff(),
      getSettings(),
    ])
    const o = buatOpsi(settings, todayWIB(), toMinutes(nowTimeWIB()))

    let judul = 'Laporan Rincian Presensi'
    let ringkasanRows: (string | number)[][] = []
    let detailRows: (string | number)[][] = []
    let staffRows: (string | number)[][] = []

    if (jenis === 'bulanan') {
      const bulan = Number(body.bulan) || new Date().getMonth() + 1
      const tahun = Number(body.tahun) || new Date().getFullYear()
      const r = rekapBulanan(staff, presensi, bulan, tahun, o)
      judul = `Rekap Bulanan ${bulan}/${tahun}`

      ringkasanRows = [
        ['Rekap Bulanan Presensi', judul],
        [],
        ['Total Presensi', r.statistik.total_presensi],
        ['Rata-rata Kehadiran (%)', r.statistik.rata_kehadiran],
        ['Ketepatan Waktu (%)', r.statistik.ketepatan_waktu],
        ['Hari Kerja', r.statistik.hari_kerja],
        ['Total Staff', r.statistik.total_staff],
        ['Alpha', r.statistik.alpha],
        ['Alpha Terbanyak', r.statistik.alpha_terbanyak
          ? `${r.statistik.alpha_terbanyak.nama} (${r.statistik.alpha_terbanyak.jumlah})`
          : '-'],
        [],
        ['Rekap per Staff'],
        ['Nama', 'Villa', 'Hadir', 'Terlambat', 'Pulang Awal', 'Alpha', '% Kehadiran', 'Skor'],
        ...r.per_staff.map(s => [
          s.nama, s.villa, s.hadir, s.terlambat, s.pulang_awal, s.alpha, s.persen, s.skor,
        ]),
      ]
      detailRows = [['Tanggal', 'Hadir', 'Terlambat', 'Pulang Awal', 'Alpha', '% Kehadiran'],
        ...r.tren_harian.map(t => [
          t.tanggal, t.hadir, t.terlambat, t.pulang_awal, t.alpha, t.persen,
        ])]
      staffRows = []
    } else {
      const status = (Array.isArray(body.status) ? body.status : [])
        .filter((s: string) => SEMUA_KATEGORI.includes(s as Kategori))
      const f: FilterLaporan = {
        dari: body.dari || todayWIB(),
        sampai: body.sampai || todayWIB(),
        villa: body.villa || 'semua',
        staff_id: body.staff_id || 'semua',
        status: status as Kategori[],
      }
      const r = laporanRincian(staff, presensi, f, o)
      judul = `Laporan Rincian ${f.dari} s/d ${f.sampai}`

      ringkasanRows = [
        ['Laporan Rincian Presensi', judul],
        [],
        ['Periode', `${f.dari} s/d ${f.sampai}`],
        ['Villa', f.villa],
        ['Total Catatan', r.total.jumlah],
        ['Total Hadir', r.total.hadir],
        ['Terlambat', r.total.terlambat],
        ['Pulang Awal', r.total.pulang_awal],
        ['Alpha', r.total.alpha],
        ['Rata-rata Jam Masuk', r.rata_jam_masuk],
        ['Rata-rata Durasi Kerja', formatDurasi(r.rata_durasi)],
      ]

      detailRows = [
        ['No', 'Tanggal', 'Nama Staff', 'Villa', 'Jam Masuk', 'Jam Pulang',
          'Durasi Kerja', 'Status', 'Terlambat (menit)'],
        ...r.data.map(d => [
          d.no, d.tanggal, d.nama, d.villa, d.jam_masuk || '-', d.jam_pulang || '-',
          formatDurasi(d.durasi), LABEL[d.status] ?? d.status,
          d.menit_terlambat > 0 ? d.menit_terlambat : '-',
        ]),
      ]

      // Rekap per staff
      const perStaff = new Map<string, {
        nama: string; villa: string; hadir: number; terlambat: number;
        pulang_awal: number; alpha: number; durasi: number[]
      }>()
      for (const d of r.data) {
        const key = d.staff_id
        const cur = perStaff.get(key) ?? {
          nama: d.nama, villa: d.villa, hadir: 0, terlambat: 0, pulang_awal: 0,
          alpha: 0, durasi: [],
        }
        if (d.status === 'hadir') cur.hadir++
        else if (d.status === 'terlambat') cur.terlambat++
        else if (d.status === 'pulang_awal') cur.pulang_awal++
        else if (d.status === 'alpha') cur.alpha++
        if (d.durasi != null && d.durasi > 0) cur.durasi.push(d.durasi)
        perStaff.set(key, cur)
      }
      staffRows = [
        ['Nama', 'Villa', 'Hadir', 'Terlambat', 'Pulang Awal', 'Alpha',
          'Rata-rata Durasi', 'Total Hari'],
        ...[...perStaff.values()].map(s => [
          s.nama, s.villa, s.hadir, s.terlambat, s.pulang_awal, s.alpha,
          formatDurasi(s.durasi.length ? s.durasi.reduce((a, b) => a + b, 0) / s.durasi.length : null),
          s.hadir + s.terlambat + s.pulang_awal + s.alpha,
        ]),
      ]
    }

    if (format === 'csv') {
      const isi = csv([ringkasanRows, [], detailRows, [], staffRows].flat())
      const filename = namaFile([judul, todayWIB()])
      return new NextResponse('﻿' + isi, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      })
    }

    // format === 'sheets'
    const prefix = judul.slice(0, 40).replace(/[^\w\s-]/g, '').trim()
    const urls: string[] = []
    const target = [
      { suffix: 'Ringkasan', rows: ringkasanRows },
      { suffix: 'Detail', rows: detailRows },
      { suffix: 'Per Staff', rows: staffRows },
    ].filter(t => t.rows.length)

    for (const t of target) {
      const { url } = await upsertSheetTab(`${prefix} - ${t.suffix}`, t.rows)
      urls.push(url)
    }

    return NextResponse.json({ ok: true, url: urls[0], urls })
  } catch (err) {
    console.error('Admin export error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
