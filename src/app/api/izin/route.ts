/**
 * GET  /api/izin        → pengajuan izin milik staff yang sedang login
 * POST /api/izin        → ajukan izin baru
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { addIzin, getAllIzin } from '@/lib/sheets'
import { todayWIB } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })
    if (session.role !== 'staff') return NextResponse.json({ error: 'Akses hanya untuk staff' }, { status: 403 })

    const semua = await getAllIzin()
    return NextResponse.json(semua.filter(i => i.staff_id === session.staff_id))
  } catch (err) {
    console.error('Izin error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })
    if (session.role !== 'staff') return NextResponse.json({ error: 'Akses hanya untuk staff' }, { status: 403 })

    const body = await req.json().catch(() => ({}))
    const tanggal = String(body?.tanggal ?? todayWIB())
    const tanggal_selesai = String(body?.tanggal_selesai ?? tanggal)
    const jenis = String(body?.jenis ?? 'lainnya')
    const keterangan = String(body?.keterangan ?? '').trim()

    if (!keterangan) {
      return NextResponse.json({ error: 'Keterangan wajib diisi' }, { status: 400 })
    }
    if (keterangan.length > 500) {
      return NextResponse.json({ error: 'Keterangan maksimal 500 karakter' }, { status: 400 })
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal_selesai)) {
      return NextResponse.json({ error: 'Format tanggal tidak valid' }, { status: 400 })
    }
    if (tanggal_selesai < tanggal) {
      return NextResponse.json({ error: 'Tanggal selesai tidak boleh sebelum tanggal mulai' }, { status: 400 })
    }
    if (!['sakit', 'keperluan_keluarga', 'lainnya'].includes(jenis)) {
      return NextResponse.json({ error: 'Jenis izin tidak valid' }, { status: 400 })
    }

    const id = await addIzin({
      staff_id: session.staff_id,
      nama_staff: session.nama,
      villa: session.villa,
      tanggal,
      tanggal_selesai,
      jenis,
      keterangan,
    })
    return NextResponse.json({ ok: true, id })
  } catch (err) {
    console.error('Ajukan izin error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
