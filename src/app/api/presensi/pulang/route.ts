import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import {
  getTodayPresensi,
  updatePresensiPulang,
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

    const [existing, settings, geofences, staff] = await Promise.all([
      getTodayPresensi(session.staff_id, tanggal),
      getSettings(),
      getGeofences(),
      getStaffById(session.staff_id),
    ])
    const fallbackMasuk = staff?.jam_masuk || settings.jam_masuk_batas || '08:00'
    const fallbackPulang = staff?.jam_pulang || settings.jam_pulang_awal || '17:00'
    const jamKerja = jamKerjaPada(tanggal, staff?.jadwal_mingguan, fallbackMasuk, fallbackPulang)
    if (jamKerja.time_off) {
      return NextResponse.json(
        { error: 'Hari ini adalah jadwal Time Off kamu. Presensi pulang tidak diperlukan.' },
        { status: 403 },
      )
    }
    if (!existing?.waktu_masuk) {
      return NextResponse.json({ error: 'Belum absen masuk hari ini' }, { status: 409 })
    }
    if (existing.waktu_pulang) {
      return NextResponse.json({ error: 'Sudah absen pulang hari ini', existing }, { status: 409 })
    }
    const jamPulang = jamKerja.pulang
    const pulangAwal = timeAfter(jamPulang, waktu)

    let payload
    try {
      payload = await readPresensiPayload(req)
    } catch (err) {
      if (err instanceof PhotoTooLargeError) {
        return NextResponse.json({ error: err.message }, { status: 413 })
      }
      throw err
    }

    // GPS wajib & divalidasi server.
    const fence = geofences[session.villa]
    const verifikasi = await verifikasiGps(
      req,
      payload,
      session.villa,
      fence,
      session.staff_id,
      'pulang',
    )
    if (!verifikasi.ok || !verifikasi.lokasi) {
      return NextResponse.json({ error: verifikasi.error }, { status: verifikasi.status })
    }
    const lokasi = verifikasi.lokasi
    const verdict = verifikasi.verdict!

    const signature = signRecord({
      staff_id: session.staff_id,
      tanggal,
      waktu,
      jenis: 'pulang',
      lat: lokasi.lat.toFixed(6),
      lng: lokasi.lng.toFixed(6),
      nonce: verifikasi.nonce,
    })
    const kodeBukti = signature.slice(0, 8).toUpperCase()

    // Simpan foto (jika ada) dengan watermark server.
    let fotoId = ''
    let peringatanFoto: string | undefined
    if (payload.foto) {
      const withWatermark = await watermarkFoto(payload.foto, {
        nama: session.nama,
        villa: session.villa,
        lokasi,
        kodeBukti,
      })
      const filename = `pulang_${session.staff_id}_${tanggal}_${waktu.replace(':', '')}.jpg`
      const hasil = await storePhoto(withWatermark, session.staff_id, filename)
      fotoId = hasil.nilai
      peringatanFoto = hasil.pesan
    }

    const newStatus = pulangAwal ? 'pulang_awal' : existing.status || 'hadir'
    await updatePresensiPulang(existing.id, {
      waktu_pulang: waktu,
      foto_pulang: fotoId,
      status: newStatus,
    })

    try {
      await appendAudit({
        id: crypto.randomUUID(),
        presensi_id: existing.id,
        staff_id: session.staff_id,
        nama_staff: session.nama,
        villa: session.villa,
        tanggal,
        waktu,
        jenis: 'pulang',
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
      console.error('Gagal menulis audit GPS:', err)
    }

    return NextResponse.json({
      ok: true,
      waktu,
      pulangAwal,
      jamKerja,
      gps: { skor: verdict.skor, status: verdict.status, kodeBukti },
      peringatan: peringatanFoto,
    })
  } catch (err) {
    console.error('Presensi pulang error:', err)
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 })
  }
}
