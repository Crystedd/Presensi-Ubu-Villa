import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getAllPresensi, getAllStaff } from '@/lib/sheets'
import { todayWIB } from '@/lib/utils'

export async function GET() {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
    }

    const tanggal = todayWIB()
    const [allPresensi, allStaff] = await Promise.all([getAllPresensi(), getAllStaff()])

    const todayP = allPresensi.filter(p => p.tanggal === tanggal)
    const activeStaff = allStaff.filter(s => s.aktif)

    const hadir = todayP.filter(p => p.status === 'hadir').length
    const terlambat = todayP.filter(p => p.status === 'terlambat').length
    const pulangAwal = todayP.filter(p => p.status === 'pulang_awal').length
    const sudahAbsen = todayP.length
    const belum = activeStaff.length - sudahAbsen

    return NextResponse.json({
      tanggal,
      stats: { hadir, terlambat, pulangAwal, belum, total: activeStaff.length },
      records: todayP.sort((a, b) => a.waktu_masuk.localeCompare(b.waktu_masuk)),
    })
  } catch (err) {
    console.error('Admin summary error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
