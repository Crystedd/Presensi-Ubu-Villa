'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'

export default function MasukPage() {
  const router = useRouter()
  const [no_hp, setNoHp] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const pinRef = useRef<HTMLInputElement>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ no_hp, pin }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Login gagal')
        setLoading(false)
        return
      }
      // Jangan gunakan bukti GPS milik sesi pengguna sebelumnya.
      sessionStorage.removeItem('presensi:gps:masuk')
      sessionStorage.removeItem('presensi:gps:pulang')
      router.push(data.redirect ?? '/dashboard')
    } catch {
      setError('Gagal terhubung ke server')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-brand-light to-brand/20 p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <Image
            src="/logo.png"
            alt="Logo Ubu Villa"
            width={88}
            height={88}
            priority
            className="inline-block w-22 h-22 object-contain mb-4"
          />
          <h1 className="text-2xl font-bold text-gray-800">Presensi Ubu Villa</h1>
          <p className="text-sm text-gray-500 mt-1">Sistem Absensi Housekeeping</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-xl p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nomor HP
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={no_hp}
              onChange={e => setNoHp(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') pinRef.current?.focus() }}
              placeholder="08xxxxxxxxxx"
              required
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none text-base transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              PIN (6 digit)
            </label>
            <input
              ref={pinRef}
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              required
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none text-base transition tracking-widest"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !no_hp || pin.length < 6}
            className="w-full py-3 bg-brand hover:bg-brand-dark disabled:bg-gray-300 disabled:text-gray-400 text-white font-semibold rounded-xl transition text-base shadow-lg shadow-brand/20"
          >
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  )
}
