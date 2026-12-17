import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { encodeChallenge, issueChallenge } from '@/lib/attest'

/**
 * POST /api/gps/challenge → terbitkan challenge GPS untuk sesi absen.
 *
 * Client harus mengambil challenge ini SEBELUM mengambil koordinat GPS, lalu
 * mengirimkannya bersama bukti lokasi. Server menolak bukti yang timestamp-nya
 * lebih tua dari challenge, sehingga rekaman GPS lama tidak bisa dipakai ulang.
 */
export async function POST(req: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })

    const body = await req.json().catch(() => ({}))
    const kind = body?.kind === 'pulang' ? 'pulang' : 'masuk'

    const challenge = issueChallenge(session.staff_id, kind)
    return NextResponse.json({
      challenge: encodeChallenge(challenge),
      issuedAt: challenge.iat,
      serverNow: Date.now(),
    })
  } catch (err) {
    console.error('Issue challenge error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
