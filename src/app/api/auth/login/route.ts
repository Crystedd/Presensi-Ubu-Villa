import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getStaffByPhone } from '@/lib/sheets'
import { setSession } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const { no_hp, pin } = await req.json()

    if (!no_hp || !pin) {
      return NextResponse.json({ error: 'no_hp dan PIN wajib diisi' }, { status: 400 })
    }

    const staff = await getStaffByPhone(String(no_hp).trim())

    if (!staff || !staff.aktif) {
      return NextResponse.json({ error: 'Nomor HP tidak terdaftar' }, { status: 401 })
    }

    const match = await bcrypt.compare(String(pin), staff.pin_hash)
    if (!match) {
      return NextResponse.json({ error: 'PIN salah' }, { status: 401 })
    }

    await setSession({
      staff_id: staff.id,
      nama: staff.nama,
      role: staff.role,
      villa: staff.villa,
    })

    return NextResponse.json({
      ok: true,
      role: staff.role,
      redirect: staff.role === 'admin' || staff.role === 'pic' ? '/admin' : '/dashboard',
    })
  } catch (err) {
    console.error('Login error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
