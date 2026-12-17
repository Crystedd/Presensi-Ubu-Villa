import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getAllPresensi } from '@/lib/sheets'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })

    const all = await getAllPresensi()

    // Staff hanya bisa lihat miliknya; admin/pic bisa lihat semua
    const data =
      session.role === 'staff'
        ? all.filter(p => p.staff_id === session.staff_id)
        : all

    // 30 hari terakhir, urutkan terbaru duluan
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - 30)
    const cutoffStr = cutoff.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })

    const filtered = data
      .filter(p => p.tanggal >= cutoffStr)
      .sort((a, b) => (a.tanggal > b.tanggal ? -1 : 1))

    return NextResponse.json(filtered)
  } catch (err) {
    console.error('Riwayat error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
