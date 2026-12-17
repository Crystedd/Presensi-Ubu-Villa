import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getSession } from '@/lib/auth'
import {
  getAllStaff,
  addStaff,
  updateStaffPin,
  updateStaffSchedule,
  getSettings,
} from '@/lib/sheets'
import { jadwalLengkap, parseJadwalMingguan } from '@/lib/work-schedule'

const JAM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function isAdmin(role: string) {
  return role === 'admin' || role === 'pic'
}

export async function GET() {
  const session = await getSession()
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }
  const [staff, settings] = await Promise.all([getAllStaff(), getSettings()])
  // Jangan kirim pin_hash ke client
  return NextResponse.json(staff.map(({ pin_hash: _, ...s }) => {
    const jamMasuk = s.jam_masuk || settings.jam_masuk_batas || '08:00'
    const jamPulang = s.jam_pulang || settings.jam_pulang_awal || '17:00'
    return {
      ...s,
      jam_masuk: jamMasuk,
      jam_pulang: jamPulang,
      jadwal_mingguan: jadwalLengkap(s.jadwal_mingguan, jamMasuk, jamPulang),
    }
  }))
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }

  const { nama, no_hp, pin, role, villa, jam_masuk, jam_pulang, jadwal_mingguan } = await req.json()
  if (!nama || !no_hp || !pin) {
    return NextResponse.json({ error: 'nama, no_hp, dan pin wajib diisi' }, { status: 400 })
  }
  if ((jam_masuk && !JAM_RE.test(jam_masuk)) || (jam_pulang && !JAM_RE.test(jam_pulang))) {
    return NextResponse.json({ error: 'Format jam kerja harus HH:MM' }, { status: 400 })
  }
  const jamMasukDasar = jam_masuk || '08:00'
  const jamPulangDasar = jam_pulang || '17:00'
  const jadwal = jadwalLengkap(
    parseJadwalMingguan(jadwal_mingguan),
    jamMasukDasar,
    jamPulangDasar,
  )

  const pin_hash = await bcrypt.hash(String(pin), 10)
  const id = await addStaff({
    nama,
    no_hp,
    pin_hash,
    role: role ?? 'staff',
    villa: villa ?? '',
    aktif: true,
    jam_masuk: jamMasukDasar,
    jam_pulang: jamPulangDasar,
    jadwal_mingguan: jadwal,
  })

  return NextResponse.json({ ok: true, id })
}

/** PATCH /api/admin/staff?id=xxx → reset PIN atau ubah jam kerja. */
export async function PATCH(req: NextRequest) {
  const session = await getSession()
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })

  const body = await req.json()
  if (body.jam_masuk !== undefined || body.jam_pulang !== undefined) {
    const jamMasuk = String(body.jam_masuk ?? '')
    const jamPulang = String(body.jam_pulang ?? '')
    const jadwal = parseJadwalMingguan(body.jadwal_mingguan)
    if ((jamMasuk && !JAM_RE.test(jamMasuk)) || (jamPulang && !JAM_RE.test(jamPulang))) {
      return NextResponse.json({ error: 'Format jam kerja harus HH:MM' }, { status: 400 })
    }
    if (!jamMasuk || !jamPulang) {
      return NextResponse.json({ error: 'Jam masuk dan jam pulang wajib diisi' }, { status: 400 })
    }
    if (Object.keys(jadwal).length !== 7) {
      return NextResponse.json({ error: 'Jam kerja Senin sampai Minggu wajib diisi' }, { status: 400 })
    }
    await updateStaffSchedule(id, jamMasuk, jamPulang, jadwal)
    return NextResponse.json({ ok: true })
  }

  const { pin } = body
  if (!pin) return NextResponse.json({ error: 'pin wajib' }, { status: 400 })

  const newHash = await bcrypt.hash(String(pin), 10)
  await updateStaffPin(id, newHash)

  return NextResponse.json({ ok: true })
}
