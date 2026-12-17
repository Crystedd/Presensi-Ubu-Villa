/**
 * GET /api/admin/rekap?tab=... — data untuk seluruh tab dashboard admin.
 *
 * Tab yang tersedia:
 *   harian    ?tanggal=YYYY-MM-DD
 *   bulanan   ?bulan=1&tahun=2026
 *   villa     ?villa=&dari=YYYY-MM-DD&sampai=YYYY-MM-DD
 *   villa-daftar ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD  (ringkasan semua villa)
 *   individu  ?staff_id=&bulan=1&tahun=2026
 *   laporan   ?dari=&sampai=&villa=&staff_id=&status=hadir,alpha
 *   meta      (daftar villa + staff untuk filter)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getAllPresensi, getAllStaff, getSettings } from '@/lib/sheets'
import {
  buatOpsi,
  daftarVilla,
  laporanRincian,
  performaIndividu,
  rekapBulanan,
  rekapHarian,
  rekapVilla,
  SEMUA_KATEGORI,
  type FilterLaporan,
  type Kategori,
} from '@/lib/analytics'
import { nowTimeWIB, todayWIB, toMinutes } from '@/lib/utils'

export const dynamic = 'force-dynamic'

function boleh(payload: { role?: string } | null): boolean {
  return !!payload && (payload.role === 'admin' || payload.role === 'pic')
}

function angka(v: string | null, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!boleh(session)) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
    }

    const p = req.nextUrl.searchParams
    const tab = p.get('tab') ?? 'harian'

    const [presensi, staff, settings] = await Promise.all([
      getAllPresensi(),
      getAllStaff(),
      getSettings(),
    ])

    const o = buatOpsi(settings, todayWIB(), toMinutes(nowTimeWIB()))

    switch (tab) {
      case 'meta': {
        return NextResponse.json({
          villa: daftarVilla(staff),
          staff: staff
            .filter(s => s.aktif)
            .map(s => ({
              id: s.id,
              nama: s.nama,
              villa: s.villa,
              role: s.role,
              jam_masuk: s.jam_masuk || o.jamMasukBatas,
              jam_pulang: s.jam_pulang || o.jamPulangAwal,
              jadwal_mingguan: s.jadwal_mingguan,
            })),
          pengaturan: {
            jam_masuk_batas: o.jamMasukBatas,
            jam_pulang_awal: o.jamPulangAwal,
          },
        })
      }

      case 'harian': {
        const tanggal = p.get('tanggal') || todayWIB()
        return NextResponse.json(rekapHarian(staff, presensi, tanggal, o))
      }

      case 'bulanan': {
        const now = new Date()
        const bulan = angka(p.get('bulan'), now.getMonth() + 1)
        const tahun = angka(p.get('tahun'), now.getFullYear())
        return NextResponse.json(rekapBulanan(staff, presensi, bulan, tahun, o))
      }

      case 'villa': {
        const villa = p.get('villa') ?? 'semua'
        const dari = p.get('dari') || todayWIB()
        const sampai = p.get('sampai') || dari
        return NextResponse.json(rekapVilla(staff, presensi, villa, dari, sampai, o))
      }

      case 'villa-daftar': {
        // Ringkasan tiap villa dalam satu periode — dipakai untuk grid kartu
        // "Per Villa" tanpa memanggil API satu per satu villa.
        const dari = p.get('dari') || todayWIB()
        const sampai = p.get('sampai') || dari
        const daftar = daftarVilla(staff).map(v => {
          const r = rekapVilla(staff, presensi, v.nama_villa, dari, sampai, o)
          return {
            villa: v.nama_villa,
            pic: r.pic,
            total_staff: r.statistik.total_staff,
            hadir: r.statistik.hadir,
            terlambat: r.statistik.terlambat,
            pulang_awal: r.statistik.pulang_awal,
            alpha: r.statistik.alpha,
            belum_absen: r.statistik.belum_absen,
            persen: r.statistik.persen,
            skor: r.statistik.skor,
            hari_kerja: r.statistik.hari_kerja,
          }
        })
        return NextResponse.json(daftar)
      }

      case 'individu': {
        const staff_id = p.get('staff_id') ?? ''
        const now = new Date()
        const bulan = angka(p.get('bulan'), now.getMonth() + 1)
        const tahun = angka(p.get('tahun'), now.getFullYear())
        return NextResponse.json(performaIndividu(staff, presensi, staff_id, bulan, tahun, o))
      }

      case 'laporan': {
        const statusParam = (p.get('status') ?? '')
          .split(',')
          .map(s => s.trim())
          .filter((s): s is Kategori => SEMUA_KATEGORI.includes(s as Kategori))
        const f: FilterLaporan = {
          dari: p.get('dari') || todayWIB(),
          sampai: p.get('sampai') || todayWIB(),
          villa: p.get('villa') ?? 'semua',
          staff_id: p.get('staff_id') ?? 'semua',
          status: statusParam,
        }
        return NextResponse.json(laporanRincian(staff, presensi, f, o))
      }

      default:
        return NextResponse.json({ error: 'Tab tidak dikenal' }, { status: 400 })
    }
  } catch (err) {
    console.error('Admin rekap error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
