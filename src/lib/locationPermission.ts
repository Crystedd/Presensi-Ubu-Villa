/**
 * Pengambilan izin lokasi (geolocation) di sisi browser.
 *
 * Izin lokasi tidak pernah diminta otomatis oleh browser — harus ada
 * pemanggilan getCurrentPosition. Modul ini mengcentralkan:
 *   - pengecekan apakah geolocation tersedia sama sekali (butuh HTTPS),
 *   - status izin saat ini (granted / denied / prompt),
 *   - pemicu dialog izin browser secara eksplisit.
 *
 * Dialog izin di browser hanya tampil satu per satu, jadi permintaan izin
 * lokasi harus ditunggu sampai permintaan izin kamera selesai — kalau tidak,
 * dialog lokasi bisa tertelan dialog kamera dan pengguna tidak pernah
 * ditanya.
 */

export type StatusIzinLokasi = 'granted' | 'denied' | 'prompt' | 'unsupported' | 'insecure'

/** Geolocation hanya tersedia di konteks aman (https:// atau localhost). */
export function geolocationTersedia(): boolean {
  if (typeof navigator === 'undefined') return false
  if (!('geolocation' in navigator)) return false
  if (typeof window !== 'undefined' && window.isSecureContext === false) return false
  return true
}

/** Status izin lokasi saat ini; 'prompt' bila izin belum pernah diminta. */
export async function cekIzinLokasi(): Promise<StatusIzinLokasi> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return 'unsupported'
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure'
  try {
    const perm = await navigator.permissions?.query({ name: 'geolocation' as PermissionName })
    if (perm) return perm.state as StatusIzinLokasi
  } catch {
    /* Permissions API tidak mendukung 'geolocation' — anggap belum diminta */
  }
  return 'prompt'
}

/**
 * Minta izin lokasi ke browser sehingga dialog izin benar-benar muncul.
 *
 * Kalau izin sudah diberikan/diteolak, statusnya dikembalikan apa adanya.
 * Kalau masih 'prompt', satu permintaan posisi dipakai sebagai pemicu dialog
 * izin browser — hasilnya diabaikan, yang penting dialognya muncul.
 *
 * Browser yang tidak mendukung Permissions API untuk geolocation tetap
 * ditangani: posisi yang berhasil dibaca membuktikan izin sudah diberikan.
 */
export async function mintaIzinLokasi(): Promise<StatusIzinLokasi> {
  const status = await cekIzinLokasi()
  if (status !== 'prompt') return status

  try {
    await new Promise<void>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve(),
        err => reject(err),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
      )
    })
    return 'granted'
  } catch (err) {
    const e = err as GeolocationPositionError
    // Hanya penolakan izin yang berarti 'denied'. Galat lain (timeout,
    // posisi tidak tersedia) justru menandakan izinnya sudah diberikan.
    if (e && e.code === e.PERMISSION_DENIED) return 'denied'
    return 'granted'
  }
}

/** Pesan yang bisa ditampilkan ke pengguna sesuai status izin. */
export function pesanIzinLokasi(status: StatusIzinLokasi): string {
  switch (status) {
    case 'denied':
      return 'Izin lokasi ditolak. Aktifkan akses lokasi untuk situs ini di pengaturan browser, lalu muat ulang halaman ini.'
    case 'insecure':
      return 'Lokasi GPS hanya bisa diakses lewat koneksi HTTPS. Buka aplikasi memakai alamat https:// lalu coba lagi.'
    case 'unsupported':
      return 'Browser ini tidak mendukung pengambilan lokasi GPS.'
    case 'prompt':
      return 'Izin lokasi belum diberikan. Tekan "Minta Izin Lokasi" lalu izinkan akses lokasi pada dialog browser.'
    default:
      return ''
  }
}
