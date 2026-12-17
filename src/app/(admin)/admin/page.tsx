import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { cekAksesDrive } from '@/lib/drive'
import AdminDashboard from '@/components/admin/AdminDashboard'

export default async function AdminPage() {
  const session = await getSession()
  if (!session) redirect('/masuk')
  if (session.role !== 'admin' && session.role !== 'pic') redirect('/dashboard')

  const drive = await cekAksesDrive()

  return (
    <AdminDashboard
      nama={session.nama}
      role={session.role}
      drive={drive}
    />
  )
}
