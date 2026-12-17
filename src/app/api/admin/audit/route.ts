import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getRecentAudit } from '@/lib/audit'

/**
 * GET /api/admin/audit → jejak audit GPS terbaru.
 *
 * Admin/pic bisa melihat skor kepercayaan GPS tiap absensi. Baris dengan
 * status "perlu_ditinjau" menandakan bukti GPS tampak tidak wajar (mis.
 * koordinat berbeda jauh dari lokasi IP, atau titik-titik GPS identik).
 */
export async function GET() {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
    }
    const rows = await getRecentAudit(200)
    return NextResponse.json(rows)
  } catch (err) {
    console.error('Admin audit error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
