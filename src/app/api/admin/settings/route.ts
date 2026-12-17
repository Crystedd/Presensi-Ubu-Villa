import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getSettings, updateSetting } from '@/lib/sheets'

export async function GET() {
  const session = await getSession()
  if (!session || (session.role !== 'admin' && session.role !== 'pic')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }
  return NextResponse.json(await getSettings())
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }
  const { key, value } = await req.json()
  if (!key || value === undefined) {
    return NextResponse.json({ error: 'key dan value wajib' }, { status: 400 })
  }
  await updateSetting(String(key), String(value))
  return NextResponse.json({ ok: true })
}
