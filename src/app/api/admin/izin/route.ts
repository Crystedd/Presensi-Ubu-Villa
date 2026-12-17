/**
 * GET  /api/admin/izin            → daftar pengajuan izin
 * PATCH /api/admin/izin {id,status} → setujui / tolak pengajuan
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getAllIzin, updateIzinStatus, type StatusIzin } from '@/lib/sheets'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
    }

    const status = req.nextUrl.searchParams.get('status')
    const semua = await getAllIzin()
    const data = status ? semua.filter(i => i.status === status) : semua
    return NextResponse.json(data)
  } catch (err) {
    console.error('Admin izin error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const id = String(body?.id ?? '')
    const status = String(body?.status ?? '') as StatusIzin
    if (!id || !['disetujui', 'ditolak'].includes(status)) {
      return NextResponse.json({ error: 'Parameter id atau status tidak valid' }, { status: 400 })
    }

    await updateIzinStatus(id, status)
    return NextResponse.json({ ok: true, id, status })
  } catch (err) {
    console.error('Update izin error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
