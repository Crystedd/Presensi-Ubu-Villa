'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import CameraCapture from '@/components/CameraCapture'
import type { CapturedPhoto, OpsiWatermark } from '@/lib/image'
import { useGpsEvidence } from '@/lib/useGpsEvidence'
import { useMe } from '@/lib/useMe'
import { formatTanggalWIB, formatWaktuWIB } from '@/lib/utils'

type Step = 'camera' | 'confirm' | 'success' | 'error'

const JUMLAH_SAMPLE = 3

export default function PresensiMasukPage() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('camera')
  const [foto, setFoto] = useState<CapturedPhoto | null>(null)
  const [result, setResult] = useState<{
    waktu?: string
    terlambat?: boolean
    error?: string
    kodeBukti?: string
    peringatan?: string
  }>({})
  const [loading, setLoading] = useState(false)
  const [kameraSelesai, setKameraSelesai] = useState(false)
  const {
    bukti,
    error: locationError,
    loading: locationLoading,
    progress,
    izin,
    collect,
    mintaIzin,
    cacheChecked,
  } = useGpsEvidence('masuk')
  const { nama, villa, serverOffset } = useMe()

  const previewUrl = useMemo(() => (foto ? URL.createObjectURL(foto.blob) : null), [foto])

  // Watermark yang dibakar ke dalam foto saat pengambilan: nama & villa dari
  // sesi login, jam dari jam server, koordinat dari GPS yang sudah terkumpul.
  const watermark = useMemo<OpsiWatermark | undefined>(() => {
    if (!bukti) return undefined
    const now = new Date(Date.now() + serverOffset)
    return {
      peta: bukti.lokasi,
      jenis: 'MASUK',
      waktu: formatWaktuWIB(now),
      baris: [
        `Nama: ${nama || '-'}`,
        `Villa: ${villa || '-'}`,
        `${formatTanggalWIB(now)} ${formatWaktuWIB(now)} WIB`,
        `GPS ${bukti.lokasi.lat.toFixed(6)}, ${bukti.lokasi.lng.toFixed(6)} (±${Math.round(bukti.lokasi.accuracy)}m)`,
      ],
    }
  }, [bukti, nama, villa, serverOffset])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  // Permintaan izin lokasi ditunggu sampai dialog izin kamera selesai —
  // browser hanya menampilkan satu dialog izin pada satu waktu.
  const handleKameraSelesai = useCallback(() => setKameraSelesai(true), [])

  // Kumpulkan bukti GPS berurutan setelah izin kamera selesai.
  const gpsFallbackDimulai = useRef(false)
  useEffect(() => {
    if (kameraSelesai && cacheChecked && !bukti && !locationLoading && !gpsFallbackDimulai.current) {
      gpsFallbackDimulai.current = true
      collect('masuk')
    }
  }, [kameraSelesai, cacheChecked, bukti, locationLoading, collect])

  function handleCapture(photo: CapturedPhoto) {
    setFoto(photo)
    setStep('confirm')
  }

  async function handleSubmit() {
    if (!bukti) {
      setResult({ error: 'Bukti GPS belum siap. Tunggu sampai proses GPS selesai.' })
      setStep('error')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/presensi/masuk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foto: foto?.base64,
          samples: bukti.samples,
          device: bukti.device,
          challenge: bukti.challenge,
          challengeAt: bukti.challengeAt,
          // Dicatat saat request dibuat — inilah jam perangkat yang dipakai
          // server untuk mengukur kesegaran bukti.
          clientNow: Date.now(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setResult({ error: data.error })
        setStep('error')
      } else {
        setResult({
          waktu: data.waktu,
          terlambat: data.terlambat,
          kodeBukti: data.gps?.kodeBukti,
          peringatan: data.peringatan,
        })
        setStep('success')
      }
    } catch {
      setResult({ error: 'Gagal terhubung ke server' })
      setStep('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <Link href="/dashboard" className="text-brand font-semibold" aria-label="Kembali ke dashboard">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="font-semibold text-gray-800">Absen Masuk</h1>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {step === 'camera' && (
          <div className="space-y-4">
            <p className="text-sm text-gray-500 text-center">Ambil foto selfie untuk absen masuk</p>
            <CameraCapture
              onCapture={handleCapture}
              onCancel={() => router.push('/dashboard')}
              onSettled={handleKameraSelesai}
              watermark={watermark}
              izinLokasi={izin}
              onMintaIzin={mintaIzin}
              gpsReady={!!bukti}
              locationError={locationError}
              locationLoading={locationLoading}
              gpsProgress={progress}
              gpsTotal={JUMLAH_SAMPLE}
            />
            <button
              onClick={handleSubmit}
              disabled={!bukti || loading}
              className="w-full py-3 border border-gray-200 rounded-xl text-sm text-gray-500 hover:bg-gray-50 disabled:text-gray-300 disabled:border-gray-100 transition"
            >
              {bukti ? 'Absen tanpa foto' : izin === 'granted' ? 'Menunggu bukti GPS…' : 'Menunggu izin lokasi…'}
            </button>
          </div>
        )}

        {step === 'confirm' && (
          <div className="space-y-4">
            <div className="text-center">
              <h2 className="font-semibold text-gray-800">Periksa hasil foto</h2>
              <p className="mt-1 text-sm text-gray-500">Pastikan wajah dan informasi lokasi terlihat jelas.</p>
            </div>
            {previewUrl && (
              <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                <img src={previewUrl} alt="Hasil foto absen masuk" className="aspect-[4/3] w-full object-cover" />
                <div className="flex items-center justify-between bg-gray-50 px-4 py-3 text-xs">
                  <span className="font-medium text-gray-700">Lokasi: {villa || 'GPS perangkat'}</span>
                  <span className="rounded-full bg-green-100 px-2.5 py-1 font-bold text-green-700">MASUK</span>
                </div>
              </div>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => { setFoto(null); setStep('camera') }}
                className="flex-1 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Ambil Ulang
              </button>
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="flex-1 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold"
              >
                {loading ? 'Menyimpan...' : 'Konfirmasi'}
              </button>
            </div>
          </div>
        )}

        {step === 'success' && (
          <div className="text-center py-12 space-y-4">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-brand-light rounded-full">
              <svg className="w-10 h-10 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800">Absen Masuk Berhasil!</h2>
              <p className="text-gray-500 mt-1">Jam masuk: <strong>{result.waktu}</strong></p>
              {result.terlambat && (
                <span className="inline-block mt-2 text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 text-amber-700">
                  Terlambat
                </span>
              )}
              {result.kodeBukti && (
                <p className="text-xs text-gray-400 mt-2">
                  Kode bukti: <span className="font-mono">{result.kodeBukti}</span>
                </p>
              )}
            </div>
            {result.peringatan && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-2xl px-4 py-3 text-left">
                {result.peringatan}
              </div>
            )}
            <Link
              href="/dashboard"
              className="inline-block py-3 px-8 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl shadow-lg shadow-brand/20"
            >
              Kembali ke Dashboard
            </Link>
          </div>
        )}

        {step === 'error' && (
          <div className="text-center py-12 space-y-4">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-red-100 rounded-full">
              <svg className="w-10 h-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800">Gagal</h2>
              <p className="text-gray-500 mt-1">{result.error}</p>
            </div>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => { collect('masuk'); setStep('camera') }}
                className="py-3 px-6 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl"
              >
                Coba Lagi
              </button>
              <Link href="/dashboard"
                className="py-3 px-6 border border-gray-200 text-gray-600 font-medium rounded-2xl">
                Dashboard
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
