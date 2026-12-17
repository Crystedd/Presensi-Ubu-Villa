import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'

export default async function RootPage() {
  const session = await getSession()
  if (session) {
    if (session.role === 'admin' || session.role === 'pic') redirect('/admin')
    else redirect('/dashboard')
  }
  redirect('/masuk')
}
