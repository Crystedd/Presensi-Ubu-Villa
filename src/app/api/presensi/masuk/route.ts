import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import {
  getTodayPresensi,
  createPresensiMasuk,
  getSettings,
  getGeofences,
  getStaffById,
} from '@/lib/sheets'
import {
  readPresensiPayload,
  storePhoto,
  PhotoTooLargeError,
} from '@/lib/photo'
import { todayWIB, nowTimeWIB, timeAfter } from '@/lib/utils'
import { verifikasiGps, watermarkFoto } from '@/lib/presensi-server'
import { signRecord } from '@/lib/attest'
import { appendAudit } from '@/lib/audit'
import { jamKerjaPada } from '@/lib/work-schedule'

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Belum login' }, { status: 401 })

    const tanggal = todayWIB()
    const waktu = nowTimeWIB()

    // Semua data eksternal diambil paralel agar validasi tidak menunggu
    // beberapa round-trip Google Sheets secara berurutan.
    const [existing, settings, geofences, staff] = await Promise.all([
      getTodayPresensi(session.staff_id, tanggal),
      getSettings(),
      getGeofences(),
      getStaffById(session.staff_id),
    ])
    if (existing?.waktu_masuk) {
      return NextResponse.json({ error: 'Sudah absen masuk hari ini', existing }, { status: 409 })
    }

    const fallbackMasuk = staff?.jam_masuk || settings.jam_masuk_batas || '08:00'
    const fallbackPulang = staff?.jam_pulang || settings.jam_pulang_awal || '17:00'
    const jamKerja = jamKerjaPada(tanggal, staff?.jadwal_mingguan, fallbackMasuk, fallbackPulang)
    if (jamKerja.time_off) {
      return NextResponse.json(
        { error: 'Hari ini adalah jadwal Time Off kamu. Presensi masuk tidak diperlukan.' },
        { status: 403 },
      )
    }
    const jamMasuk = jamKerja.masuk
    const terlambat = timeAfter(waktu, jamMasuk)

    let payload
    try {
      payload = await readPresensiPayload(req)
    } catch (err) {
      if (err instanceof PhotoTooLargeError) {
        return NextResponse.json({ error: err.message }, { status: 413 })
      }
      throw err
    }

    // GPS wajib: tanpa lokasi tidak ada bukti kehadiran. Bukti GPS divalidasi
    // server (bukan dipercaya dari client).
    const fence = geofences[session.villa]
    const verifikasi = await verifikasiGps(
      req,
      payload,
      session.villa,
      fence,
      session.staff_id,
      'masuk',
    )
    if (!verifikasi.ok || !verifikasi.lokasi) {
      return NextResponse.json({ error: verifikasi.error }, { status: verifikasi.status })
    }
    const lokasi = verifikasi.lokasi
    const verdict = verifikasi.verdict!

    // Signature: jejak audit yang memungkinkan admin memeriksa apakah baris di
    // spreadsheet masih utuh (tidak diubah manual).
    const signature = signRecord({
      staff_id: session.staff_id,
      tanggal,
      waktu,
      jenis: 'masuk',
      lat: lokasi.lat.toFixed(6),
      lng: lokasi.lng.toFixed(6),
      nonce: verifikasi.nonce,
    })
    const kodeBukti = signature.slice(0, 8).toUpperCase()

    // Watermark digambar server dengan data otoritatif.
    let fotoId = ''
    let peringatanFoto: string | undefined
    if (payload.foto) {
      const withWatermark = await watermarkFoto(payload.foto, {
        nama: session.nama,
        villa: session.villa,
        lokasi,
        kodeBukti,
      })
      const filename = `masuk_${session.staff_id}_${tanggal}_${waktu.replace(':', '')}.jpg`
      const hasil = await storePhoto(withWatermark, session.staff_id, filename)
      fotoId = hasil.nilai
      peringatanFoto = hasil.pesan
    }

    const id = await createPresensiMasuk({
      staff_id: session.staff_id,
      nama_staff: session.nama,
      villa: session.villa,
      tanggal,
      waktu_masuk: waktu,
      foto_masuk: fotoId,
      status: terlambat ? 'terlambat' : 'hadir',
      terlambat,
    })

    // Catat jejak audit GPS.
    try {
      await appendAudit({
        id: crypto.randomUUID(),
        presensi_id: id,
        staff_id: session.staff_id,
        nama_staff: session.nama,
        villa: session.villa,
        tanggal,
        waktu,
        jenis: 'masuk',
        lat: lokasi.lat,
        lng: lokasi.lng,
        accuracy: lokasi.accuracy,
        skor_gps: verdict.skor,
        status_gps: verdict.status === 'ok' ? 'ok' : 'perlu_ditinjau',
        alasan: verdict.alasan.join(' | '),
        nonce: verifikasi.nonce,
        signature,
        device: JSON.stringify(payload.device),
        created_at: new Date().toISOString(),
      })
    } catch (err) {
      // Audit gagal shouldn't membatalkan absensi — log saja.
      console.error('Gagal menulis audit GPS:', err)
    }

    return NextResponse.json({
      ok: true,
      id,
      waktu,
      terlambat,
      jamKerja,
      gps: {
        skor: verdict.skor,
        status: verdict.status,
        kodeBukti,
      },
      peringatan: peringatanFoto,
    })
  } catch (err) {
    console.error('Presensi masuk error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
