'use client'

import { useRouter } from 'next/navigation'

export default function LogoutButton() {
  const router = useRouter()

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    sessionStorage.removeItem('presensi:gps:masuk')
    sessionStorage.removeItem('presensi:gps:pulang')
    router.push('/masuk')
    router.refresh()
  }

  return (
    <button
      onClick={handleLogout}
      className="text-xs font-medium text-gray-500 hover:text-brand border border-gray-200 hover:border-brand/40 transition-colors px-3 py-1.5 rounded-xl"
    >
      Keluar
    </button>
  )
}
