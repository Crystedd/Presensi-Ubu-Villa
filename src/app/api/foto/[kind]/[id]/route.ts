import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getPhotoBlob } from '@/lib/photo'
import { downloadFromDrive } from '@/lib/drive'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })

  const { kind, id } = await params

  if (kind === 'drive') {
    const file = await downloadFromDrive(id)
    if (!file) return NextResponse.json({ error: 'Foto tidak ditemukan' }, { status: 404 })
    return new NextResponse(new Uint8Array(file.buffer), {
      headers: {
        'Content-Type': file.mimeType,
        'Cache-Control': 'private, max-age=86400',
      },
    })
  }

  if (kind === 'sheet') {
    const photo = await getPhotoBlob(id)
    if (!photo) return NextResponse.json({ error: 'Foto tidak ditemukan' }, { status: 404 })
    return new NextResponse(new Uint8Array(Buffer.from(photo.data, 'base64')), {
      headers: {
        'Content-Type': photo.mime || 'image/jpeg',
        'Cache-Control': 'private, max-age=86400',
      },
    })
  }

  return NextResponse.json({ error: 'Jenis foto tidak dikenal' }, { status: 400 })
}
