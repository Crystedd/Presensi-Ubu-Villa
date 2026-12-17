import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { cekAksesDrive } from '@/lib/drive'

export async function GET() {
  const session = await getSession()
  if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }
  const status = await cekAksesDrive()
  return NextResponse.json(status)
}
