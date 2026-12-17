import { redirect } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { getSession } from '@/lib/auth'
import { getTodayPresensi } from '@/lib/sheets'
import { todayWIB, formatTanggal } from '@/lib/utils'
import LogoutButton from '@/components/LogoutButton'
import DashboardGpsWarmup from '@/components/DashboardGpsWarmup'

export default async function DashboardPage() {
  const session = await getSession()
  if (!session) redirect('/masuk')
  if (session.role === 'admin' || session.role === 'pic') redirect('/admin')

  const tanggal = todayWIB()
  const presensi = await getTodayPresensi(session.staff_id, tanggal)

  const sudahMasuk = !!presensi?.waktu_masuk
  const sudahPulang = !!presensi?.waktu_pulang
  const statusLabel: Record<string, { label: string; color: string }> = {
    hadir: { label: 'Hadir', color: 'text-green-600 bg-green-50' },
    terlambat: { label: 'Terlambat', color: 'text-amber-600 bg-amber-50' },
    pulang_awal: { label: 'Pulang Awal', color: 'text-orange-600 bg-orange-50' },
  }
  const badge = presensi?.status ? statusLabel[presensi.status] : null

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={40} height={40} className="w-10 h-10 object-contain" />
            <div className="min-w-0">
              <p className="text-xs text-gray-400">Selamat datang</p>
              <p className="font-semibold text-gray-800 truncate">{session.nama}</p>
            </div>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Tanggal */}
        <div className="bg-gradient-to-br from-brand to-brand-accent rounded-2xl p-5 text-white shadow-lg shadow-brand/20">
          <p className="text-brand-100/90 text-sm">{formatTanggal(tanggal)}</p>
          <p className="text-2xl font-bold mt-1">{session.villa || 'Villa'}</p>
          {badge && (
            <span className={`inline-block mt-2 text-xs font-semibold px-3 py-1 rounded-full ${badge.color}`}>
              {badge.label}
            </span>
          )}
        </div>

        {/* Status kartu */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
            <p className="text-xs text-gray-400">Jam Masuk</p>
            <p className={`text-2xl font-bold mt-1 ${sudahMasuk ? 'text-brand' : 'text-gray-300'}`}>
              {presensi?.waktu_masuk || '--:--'}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
            <p className="text-xs text-gray-400">Jam Pulang</p>
            <p className={`text-2xl font-bold mt-1 ${sudahPulang ? 'text-brand' : 'text-gray-300'}`}>
              {presensi?.waktu_pulang || '--:--'}
            </p>
          </div>
        </div>

        {/* Tombol aksi */}
        <div className="space-y-3">
          {!sudahPulang && <DashboardGpsWarmup kind={sudahMasuk ? 'pulang' : 'masuk'} />}
          {!sudahMasuk && (
            <Link
              href="/presensi/masuk"
              className="flex items-center justify-center gap-3 w-full py-4 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-2xl shadow-lg shadow-green-600/25 transition text-base active:scale-[0.98]"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
              Absen Masuk
            </Link>
          )}

          {sudahMasuk && !sudahPulang && (
            <Link
              href="/presensi/pulang"
              className="flex items-center justify-center gap-3 w-full py-4 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-2xl shadow-lg shadow-green-600/25 transition text-base active:scale-[0.98]"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              Absen Pulang
            </Link>
          )}

          {sudahMasuk && sudahPulang && (
            <div className="flex items-center justify-center gap-2 w-full py-4 bg-gray-100 text-gray-500 font-medium rounded-2xl text-sm">
              <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Presensi hari ini selesai
            </div>
          )}
        </div>

        {/* Riwayat link */}
        <Link
          href="/riwayat"
          className="flex items-center justify-between w-full py-4 px-5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gray-50 rounded-xl flex items-center justify-center group-hover:bg-brand/10">
              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <span className="text-sm font-medium text-gray-700">Riwayat Presensi</span>
          </div>
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Link>

        <Link
          href="/izin"
          className="flex items-center justify-between w-full py-4 px-5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand-light rounded-xl flex items-center justify-center">
              <svg className="w-4 h-4 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <span className="block text-sm font-medium text-gray-700">Ajukan Izin</span>
              <span className="block text-xs text-gray-400 mt-0.5">Lihat status pengajuan Anda</span>
            </div>
          </div>
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </main>
    </div>
  )
}
