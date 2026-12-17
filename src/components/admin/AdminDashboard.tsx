'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import LogoutButton from '@/components/LogoutButton'
import { Ikon, type NamaIkon } from './Ikon'
import TabHarian from './TabHarian'
import TabBulanan from './TabBulanan'
import TabVilla from './TabVilla'
import TabIndividu from './TabIndividu'
import TabLaporan from './TabLaporan'
import TabIzin from './TabIzin'

export interface AuditRow {
  id: string
  nama_staff: string
  villa: string
  tanggal: string
  waktu: string
  jenis: 'masuk' | 'pulang'
  lat: number
  lng: number
  accuracy: number
  skor_gps: number
  status_gps: 'ok' | 'perlu_ditinjau'
  alasan: string
}

type KunciTab = 'harian' | 'bulanan' | 'villa' | 'individu' | 'laporan' | 'izin'

const TABS: { key: KunciTab; label: string; ikon: NamaIkon }[] = [
  { key: 'harian', label: 'Harian', ikon: 'grafik' },
  { key: 'bulanan', label: 'Bulanan', ikon: 'kalender' },
  { key: 'villa', label: 'Per Villa', ikon: 'villa' },
  { key: 'individu', label: 'Individu', ikon: 'pengguna' },
  { key: 'laporan', label: 'Rincian', ikon: 'dokumen' },
  { key: 'izin', label: 'Pengajuan Izin', ikon: 'amplop' },
]

function inisial(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'AD'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

const LABEL_ROLE: Record<string, string> = {
  admin: 'Superadmin',
  pic: 'PIC Villa',
  staff: 'Staff',
}

export default function AdminDashboard({
  nama,
  role,
  drive,
}: {
  nama: string
  role: string
  drive?: { ok: boolean; pesan?: string; folder?: string }
}) {
  const [tab, setTab] = useState<KunciTab>('harian')
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [izinMenunggu, setIzinMenunggu] = useState(0)
  const [staffIdTerpilih, setStaffIdTerpilih] = useState<string | undefined>(undefined)

  useEffect(() => {
    fetch('/api/admin/audit')
      .then(r => r.json())
      .then(d => setAudit(Array.isArray(d) ? d : []))
      .catch(() => setAudit([]))
  }, [])

  // Badge jumlah pengajuan izin yang menunggu persetujuan.
  useEffect(() => {
    let batal = false
    const ambil = () =>
      fetch('/api/admin/izin?status=menunggu')
        .then(r => (r.ok ? r.json() : []))
        .then(d => {
          if (!batal && Array.isArray(d)) setIzinMenunggu(d.length)
        })
        .catch(() => {})

    ambil()
    const t = setInterval(ambil, 60000)
    return () => {
      batal = true
      clearInterval(t)
    }
  }, [tab])

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/admin" className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="Logo Ubu Villa"
              className="h-10 w-10 object-contain"
            />
            <div className="min-w-0">
              <h1 className="font-bold text-base sm:text-lg leading-tight text-gray-900 tracking-tight truncate">
                Presensi Admin
              </h1>
              <p className="text-[10px] sm:text-xs text-brand font-semibold uppercase tracking-wider">
                Ubu Villa
              </p>
            </div>
          </Link>

          {/* User profile */}
          <div className="flex items-center gap-3 sm:gap-5">
            <Link
              href="/admin/staff"
              className="hidden sm:inline-flex items-center gap-2 text-xs font-semibold text-brand-dark bg-brand-light hover:bg-brand hover:text-white border border-brand/20 px-3 py-2 rounded-xl transition-colors"
            >
              <Ikon nama="grup" className="w-3.5 h-3.5" />
              Kelola Staff
            </Link>

            <div className="hidden sm:block w-9 h-9 rounded-full bg-brand-light text-brand border border-brand/20 flex items-center justify-center text-xs font-bold">
              {inisial(nama)}
            </div>

            <div className="text-right hidden md:block">
              <p className="text-sm font-bold text-gray-800 leading-tight">{nama}</p>
              <p className="text-xs text-gray-500">{LABEL_ROLE[role] ?? role}</p>
            </div>

            <LogoutButton />
          </div>
        </div>

        {/* Horizontal tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex overflow-x-auto scroll-halus -mb-px space-x-6 sm:space-x-8" aria-label="Navigasi dashboard">
            {TABS.map(t => {
              const aktif = tab === t.key
              return (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  aria-current={aktif ? 'page' : undefined}
                  className={`tab-btn whitespace-nowrap py-4 px-1 border-b-2 text-sm flex items-center gap-2 transition-colors ${
                    aktif
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent text-gray-500 hover:text-brand hover:border-brand/50 font-medium'
                  }`}
                >
                  <Ikon nama={t.ikon} className="w-4 h-4" />
                  {t.label}
                  {t.key === 'izin' && izinMenunggu > 0 && (
                    <span className="bg-red-100 text-red-600 py-0.5 px-2 rounded-full text-xs font-bold ml-1">
                      {izinMenunggu}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Status folder Drive — foto presensi disimpan di sini */}
        {drive && !drive.ok && (
          <div className="mb-5 bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-2xl px-4 py-3">
            <p className="font-semibold">Folder Drive foto belum siap</p>
            <p className="mt-1 leading-relaxed">{drive.pesan}</p>
            <p className="mt-1 text-amber-700">
              Sementara ini foto hanya tersimpan di tab &quot;foto&quot; spreadsheet.
            </p>
          </div>
        )}
        {drive?.ok && (
          <div className="mb-5 bg-white border border-brand/20 text-brand-dark text-xs rounded-2xl px-4 py-2">
            Folder Drive aktif: <strong>{drive.folder ?? 'FOTO PRESENSI'}</strong>
          </div>
        )}

        <div key={tab} className="animate-fadeIn space-y-5">
          {tab === 'harian' && <TabHarian audit={audit} />}
          {tab === 'bulanan' && <TabBulanan />}
          {tab === 'villa' && (
            <TabVilla
              onPilihStaff={id => {
                setStaffIdTerpilih(id)
                setTab('individu')
              }}
            />
          )}
          {tab === 'individu' && <TabIndividu staffIdAwal={staffIdTerpilih} />}
          {tab === 'laporan' && <TabLaporan />}
          {tab === 'izin' && <TabIzin onPerubahan={setIzinMenunggu} />}
        </div>
      </main>
    </div>
  )
}
