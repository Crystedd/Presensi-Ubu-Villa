import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getGeofences, setGeofence, deleteGeofence, getVillas } from '@/lib/sheets'

function isAdmin(role: string) {
  return role === 'admin' || role === 'pic'
}

/** GET /api/admin/geofence → daftar villa + geofence yang terpasang. */
export async function GET() {
  const session = await getSession()
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }
  const [villas, geofences] = await Promise.all([getVillas(), getGeofences()])
  return NextResponse.json({ villas, geofences })
}

/** POST /api/admin/geofence → pasang geofence satu villa. */
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }

  const { villa, lat, lng, radius } = await req.json()
  const v = String(villa ?? '').trim()
  const la = Number(lat)
  const ln = Number(lng)
  const r = Number(radius)

  if (!v) return NextResponse.json({ error: 'Nama villa wajib diisi' }, { status: 400 })
  if (!Number.isFinite(la) || la < -90 || la > 90) {
    return NextResponse.json({ error: 'Latitude tidak valid' }, { status: 400 })
  }
  if (!Number.isFinite(ln) || ln < -180 || ln > 180) {
    return NextResponse.json({ error: 'Longitude tidak valid' }, { status: 400 })
  }
  if (!Number.isFinite(r) || r < 10 || r > 5000) {
    return NextResponse.json({ error: 'Radius harus antara 10 dan 5000 meter' }, { status: 400 })
  }

  await setGeofence(v, { lat: la, lng: ln, radius: r })
  return NextResponse.json({ ok: true })
}

/** DELETE /api/admin/geofence?villa=Nama → lepas geofence. */
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }

  const villa = (req.nextUrl.searchParams.get('villa') ?? '').trim()
  if (!villa) return NextResponse.json({ error: 'villa wajib diisi' }, { status: 400 })

  await deleteGeofence(villa)
  return NextResponse.json({ ok: true })
}
