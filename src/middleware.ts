

import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

const COOKIE = 'presensi_session'

function secret() {
  return new TextEncoder().encode(process.env.JWT_SECRET!)
}

async function getPayload(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret())
    return payload as { role?: string }
  } catch {
    return null
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  const payload = await getPayload(req)

  // Jika sudah login → redirect dari /masuk ke dashboard
  if (pathname.startsWith('/masuk')) {
    if (payload) return NextResponse.redirect(new URL('/dashboard', req.url))
    return NextResponse.next()
  }

  // Semua route lain butuh login
  if (!payload) {
    return NextResponse.redirect(new URL('/masuk', req.url))
  }

  // /admin hanya untuk pic dan admin
  if (
    pathname.startsWith('/admin') &&
    payload.role !== 'admin' &&
    payload.role !== 'pic'
  ) {
    return NextResponse.redirect(new URL('/dashboard', req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/masuk',
    '/dashboard/:path*',
    '/presensi/:path*',
    '/riwayat/:path*',
    '/admin/:path*',
    '/api/presensi/:path*',
    '/api/admin/:path*',
  ],
}
