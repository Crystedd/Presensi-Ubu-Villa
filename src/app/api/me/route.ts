import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'

/**
 * Data sesi untuk client: nama & villa (dipakai watermark) plus waktu server
 * supaya jam di watermark tidak bergantung pada jam perangkat.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })

  return NextResponse.json({
    nama: session.nama,
    villa: session.villa,
    role: session.role,
    serverNow: new Date().toISOString(),
  })
}
