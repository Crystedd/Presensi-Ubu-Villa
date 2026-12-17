'use client'

import { useRef, useState, useCallback, useEffect } from 'react'
import { compressFrame, type CapturedPhoto, type OpsiWatermark } from '@/lib/image'
import {
  pesanIzinLokasi,
  type StatusIzinLokasi,
} from '@/lib/locationPermission'
import {
  FONT_WATERMARK,
  WARNA_PITA,
  WARNA_TEKS,
  layoutWatermark,
} from '@/lib/watermark-layout'
import MiniMap from '@/components/MiniMap'

interface Props {
  onCapture: (photo: CapturedPhoto) => void
  onCancel?: () => void
  /**
   * Dipanggil setelah permintaan izin kamera selesai — baik kamera terbuka
   * maupun gagal. Dipakai untuk memulai pengumpulan titik GPS, supaya dialog
   * izin lokasi tidak bentrok dengan dialog izin kamera.
   */
  onSettled?: () => void
  /** Isi watermark yang dibakar ke dalam foto saat pengambilan. */
  watermark?: OpsiWatermark
  /** Status izin lokasi saat ini. */
  izinLokasi: StatusIzinLokasi | null
  /** Meminta izin lokasi ke browser; mengembalikan status barunya. */
  onMintaIzin: () => Promise<StatusIzinLokasi>
  /** Bukti GPS sudah lengkap & lolos validasi client-side (dicek lagi di server). */
  gpsReady: boolean
  /** Pesan error GPS terakhir. */
  locationError: string
  /** Sedang mengumpulkan titik GPS. */
  locationLoading: boolean
  /** Jumlah titik GPS yang sudah terkumpul. */
  gpsProgress: number
  /** Total titik GPS yang dibutuhkan. */
  gpsTotal: number
}

export default function CameraCapture({
  onCapture,
  onCancel,
  onSettled,
  watermark,
  izinLokasi,
  onMintaIzin,
  gpsReady,
  locationError,
  locationLoading,
  gpsProgress,
  gpsTotal,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const bingkaiRef = useRef<HTMLDivElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [base64, setBase64] = useState('')
  const [error, setError] = useState('')
  const [memintaIzin, setMemintaIzin] = useState(false)
  const [lebarBingkai, setLebarBingkai] = useState(0)

  const startCamera = useCallback(async () => {
    setError('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      streamRef.current = s
      setStream(s)
      if (videoRef.current) videoRef.current.srcObject = s
    } catch {
      setError('Kamera tidak bisa dibuka. Izinkan akses kamera lalu coba lagi.')
    } finally {
      onSettled?.()
    }
  }, [onSettled])

  const handleMintaIzin = useCallback(async () => {
    setMemintaIzin(true)
    setError('')
    try {
      const status = await onMintaIzin()
      if (status !== 'granted') setError(pesanIzinLokasi(status))
      return status
    } finally {
      setMemintaIzin(false)
    }
  }, [onMintaIzin])

  const capture = useCallback(async () => {
    if (!videoRef.current) return
    setError('')

    if (!gpsReady) {
      setError('Bukti GPS belum lengkap. Tunggu sampai proses GPS selesai.')
      return
    }

    // Kalau izin lokasi belum diberikan, minta sekarang: tombol ini ditekan
    // pengguna, jadi browser pasti menampilkan dialog izinnya.
    if (izinLokasi !== 'granted') {
      const statusIzin = await handleMintaIzin()
      if (statusIzin !== 'granted') return
    }

    try {
      // Watermark digambar di perangkat ini supaya foto yang diambil sudah
      // langsung memuat nama, villa, waktu, dan koordinat GPS. Saat disimpan,
      // server menimpa pita yang sama dengan data otoritatif.
      const photo = await compressFrame(videoRef.current, 45000, watermark)
      setBlob(photo.blob)
      setBase64(photo.base64)
      setPreview(URL.createObjectURL(photo.blob))
      // Stop camera
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
      setStream(null)
    } catch {
      setError('Gagal mengambil foto. Coba lagi.')
    }
  }, [gpsReady, izinLokasi, handleMintaIzin, watermark])

  const retake = useCallback(() => {
    setPreview(null)
    setBlob(null)
    setBase64('')
    startCamera()
  }, [startCamera])

  const confirm = useCallback(() => {
    if (blob && base64) onCapture({ blob, base64 })
  }, [blob, base64, onCapture])

  // Auto-start on mount, and release the camera when the component goes away.
  useEffect(() => {
    startCamera()
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
  }, [startCamera])

  // Lebar bingkai pratinjau — dipakai supaya ukuran watermark di layar
  // proporsional dengan yang akan tercetak di foto.
  useEffect(() => {
    const el = bingkaiRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width ?? 0
      setLebarBingkai(Math.round(w))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Watermark yang tampil di atas pratinjau kamera — sama persis dengan yang
  // akan tercetak di foto.
  const barisWatermark = watermark?.baris ?? []
  const wm = layoutWatermark(lebarBingkai || 360, barisWatermark.length)

  // Panel status izin lokasi — selalu terlihat supaya pengguna tahu bahwa
  // akses lokasi memang diminta dan bisa memintanya ulang kalau ditolak.
  const panelIzin =
    izinLokasi === 'granted' ? (
      <div className="bg-green-50 border border-green-200 text-green-700 text-xs rounded-xl px-4 py-2">
        Izin lokasi aktif — koordinat GPS dikirim bersama foto.
      </div>
    ) : izinLokasi ? (
      <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3 space-y-2">
        <div>{pesanIzinLokasi(izinLokasi)}</div>
        <button
          onClick={handleMintaIzin}
          disabled={memintaIzin || izinLokasi === 'insecure' || izinLokasi === 'unsupported'}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-300 text-white rounded-xl text-sm font-medium"
        >
          {memintaIzin ? 'Meminta izin...' : 'Minta Izin Lokasi'}
        </button>
      </div>
    ) : null

  if (error) {
    return (
      <div className="text-center p-6 space-y-3">
        <div className="text-red-500 text-sm">{error}</div>
        {panelIzin}
        <button onClick={startCamera}
          className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-medium">
          Coba Lagi
        </button>
        {onCancel && (
          <button onClick={onCancel} className="block mx-auto text-sm text-gray-400">
            Batal
          </button>
        )}
      </div>
    )
  }

  if (preview) {
    return (
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-gray-800">Hasil foto presensi</p>
              <p className="text-[11px] text-gray-500">Peta, waktu, dan GPS sudah tercantum</p>
            </div>
            <span className="rounded-full bg-green-50 px-2.5 py-1 text-[10px] font-bold text-green-700">SIAP DIGUNAKAN</span>
          </div>
          <div className="relative">
          <img src={preview} alt="Foto presensi"
            className="w-full object-cover aspect-[4/3]" />
          <div className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
            GPS tervalidasi
          </div>
          </div>
          <div className="flex items-center gap-2 bg-gray-50 px-4 py-2.5 text-[11px] text-gray-600">
            <svg className="h-4 w-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2"/></svg>
            Foto memuat bukti lokasi yang dapat diperiksa kembali.
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={retake}
            className="flex-1 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition">
            Ambil Ulang
          </button>
          <button onClick={confirm}
            className="flex-1 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl text-sm font-semibold transition">
            Gunakan Foto
          </button>
        </div>
        {onCancel && (
          <button onClick={onCancel} className="block mx-auto text-xs text-gray-400">
            Batal
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div ref={bingkaiRef} className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: 'scaleX(-1)' }} /* mirror preview */
        />
        {!stream && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <div className="text-white text-sm">Membuka kamera...</div>
          </div>
        )}
        {!gpsReady && (
          <div className="absolute inset-x-0 top-0 bg-amber-500/90 px-3 py-2 text-white text-xs">
            {izinLokasi === 'granted'
              ? `Mengumpulkan titik GPS… ${gpsProgress}/${gpsTotal}`
              : 'Menunggu izin lokasi…'}
          </div>
        )}
        {gpsReady && watermark?.peta && (
          <div className="absolute left-3 top-3 w-[36%] overflow-hidden rounded-xl border-2 border-white/90 shadow-lg">
            <MiniMap
              lat={watermark.peta.lat}
              lng={watermark.peta.lng}
              accuracy={watermark.peta.accuracy}
              className="aspect-[1.6/1] w-full"
              compact
            />
          </div>
        )}
        {gpsReady && watermark?.jenis && (
          <div className={`absolute right-3 top-3 rounded-full px-3 py-1.5 text-xs font-bold text-white shadow-lg ${watermark.jenis === 'PULANG' ? 'bg-blue-600' : 'bg-green-600'}`}>
            {watermark.jenis}{watermark.waktu ? `  ${watermark.waktu}` : ''}
          </div>
        )}
        {barisWatermark.length > 0 && (
          <div
            className="absolute inset-x-0 bottom-0"
            style={{
              background: WARNA_PITA,
              padding: `${wm.padding}px ${wm.padding}px`,
            }}
          >
            {barisWatermark.map((baris, i) => (
              <div
                key={i}
                style={{
                  fontSize: `${wm.fontSize}px`,
                  lineHeight: `${wm.lineHeight}px`,
                  color: WARNA_TEKS,
                  fontFamily: FONT_WATERMARK,
                  whiteSpace: 'nowrap',
                }}
              >
                {baris}
              </div>
            ))}
          </div>
        )}
      </div>

      {panelIzin}

      {locationError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
          {locationError}
        </div>
      )}

      <div className="flex gap-3">
        {onCancel && (
          <button onClick={onCancel}
            className="flex-1 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition">
            Batal
          </button>
        )}
        <button
          onClick={capture}
          disabled={!stream || !gpsReady || locationLoading}
          className="flex-1 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold transition"
        >
          📸 Ambil Foto
        </button>
      </div>
    </div>
  )
}
