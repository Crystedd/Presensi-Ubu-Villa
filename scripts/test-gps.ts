/**
 * Tes logika anti-fake-GPS (dev-only, tidak ikut ke production bundle).
 * Jalankan: npx tsx scripts/test-gps.ts
 */
import { validateGps } from '../src/lib/gps.ts'
import { issueChallenge, encodeChallenge, decodeChallenge } from '../src/lib/attest.ts'

/** Jam server = jam perangkat dalam skenario normal (tidak ada skew). */
const NOW = 1_700_000_000_000

/**
 * Sampletaken pada waktu perangkat tertentu.
 * `at` = epoch ms absolut; `acc` = akurasi.
 */
function sample(lat: number, lng: number, accuracy: number, at: number, acc = accuracy) {
  return { lat, lng, accuracy, timestamp: at, speed: null, heading: null }
}

function run(name: string, opts: any) {
  const v = validateGps(opts)
  const tanda =
    v.status === 'ok' ? 'OK  ' : v.status === 'perlu_ditinjau' ? 'REVIEW' : 'TOLAK'
  console.log(`  [${tanda}] skor=${String(v.skor).padStart(3)} | ${v.alasan[0] ?? '-'}`)
  return v
}

const device = {
  userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit Chrome/120 Mobile',
  webdriver: false,
  emulator: false,
  permission: 'granted',
  accelerometer: true,
  timezone: 'Asia/Jakarta',
  languages: 'id-ID',
  platform: 'Linux armv8l',
  touchpoints: 5,
}

/**
 * Skenario standar: challenge diterbitkan di NOW, GPS diambil 1–7 detik
 * kemudian, request dibuat 8 detik setelah challenge.
 */
function skenario(samples: any[], overrides: any = {}) {
  return {
    samples,
    device,
    serverNow: NOW + 8000,
    clientNow: NOW + 8000,
    challengeIat: NOW,
    challengeAt: NOW,
    ...overrides,
  }
}

console.log('\n=== Skenario bukti GPS ===')

// 1. Bukti GPS asli: 5 titik berpindah sedikit dalam 6 detik.
run('Bukti normal (harus OK)', skenario([
  sample(-6.208763, 106.845614, 12, NOW + 1000),
  sample(-6.208751, 106.845601, 11, NOW + 2400),
  sample(-6.208775, 106.845628, 14, NOW + 3900),
  sample(-6.208740, 106.845590, 10, NOW + 5300),
  sample(-6.208769, 106.845640, 13, NOW + 6800),
]))

// 2. Fake GPS app: koordinat dibekukan persis, akurasi sama persis.
run('Fake GPS (titik identik)', skenario([
  sample(-6.208763, 106.845614, 5, NOW + 1000),
  sample(-6.208763, 106.845614, 5, NOW + 2400),
  sample(-6.208763, 106.845614, 5, NOW + 3900),
  sample(-6.208763, 106.845614, 5, NOW + 5300),
  sample(-6.208763, 106.845614, 5, NOW + 6800),
]))

// 3. Replay: rekaman GPS dari 3 jam lalu dikirim ulang dengan challenge baru.
run('Replay rekaman lama', skenario([
  sample(-6.208763, 106.845614, 12, NOW - 3 * 3600_000 + 1000),
  sample(-6.208751, 106.845601, 11, NOW - 3 * 3600_000 + 2400),
  sample(-6.208775, 106.845628, 14, NOW - 3 * 3600_000 + 3900),
  sample(-6.208740, 106.845590, 10, NOW - 3 * 3600_000 + 5300),
  sample(-6.208769, 106.845640, 13, NOW - 3 * 3600_000 + 6800),
]))

// 4. Client memalsukan "challenge diterima 3 jam lalu" agar rekaman lama cocok,
//    dan mengarang clientNow agar terlihat konsisten.
run('Replay dengan challenge & jam dipalsukan', skenario([
  sample(-6.208763, 106.845614, 12, NOW - 3 * 3600_000 + 1000),
  sample(-6.208751, 106.845601, 11, NOW - 3 * 3600_000 + 2400),
  sample(-6.208775, 106.845628, 14, NOW - 3 * 3600_000 + 3900),
  sample(-6.208740, 106.845590, 10, NOW - 3 * 3600_000 + 5300),
  sample(-6.208769, 106.845640, 13, NOW - 3 * 3600_000 + 6800),
], {
  clientNow: NOW - 3 * 3600_000 + 8000,
  challengeAt: NOW - 3 * 3600_000,
}))

// 5. Teleportasi antar-villa.
run('Teleportasi (lompat 50km)', skenario([
  sample(-6.208763, 106.845614, 10, NOW + 1000),
  sample(-6.208763, 106.845614, 10, NOW + 2500),
  sample(-6.600000, 107.100000, 10, NOW + 4000),
  sample(-6.600000, 107.100000, 10, NOW + 5500),
  sample(-6.600000, 107.100000, 10, NOW + 6800),
]))

// 6. Emulator.
run('Emulator terdeteksi', skenario([
  sample(-6.208763, 106.845614, 10, NOW + 1000),
  sample(-6.208751, 106.845601, 10, NOW + 2400),
  sample(-6.208775, 106.845628, 10, NOW + 3900),
  sample(-6.208740, 106.845590, 10, NOW + 5300),
  sample(-6.208769, 106.845640, 10, NOW + 6800),
], { device: { ...device, emulator: true } }))

// 7. Webdriver (otomasi).
run('Browser otomatisasi', skenario([
  sample(-6.208763, 106.845614, 10, NOW + 1000),
  sample(-6.208751, 106.845601, 10, NOW + 2400),
  sample(-6.208775, 106.845628, 10, NOW + 3900),
  sample(-6.208740, 106.845590, 10, NOW + 5300),
  sample(-6.208769, 106.845640, 10, NOW + 6800),
], { device: { ...device, webdriver: true } }));

// 8. Akurasi GPS buruk.
run('Akurasi GPS terlalu buruk', skenario([
  sample(-6.208763, 106.845614, 300, NOW + 1000),
  sample(-6.208751, 106.845601, 280, NOW + 2400),
  sample(-6.208775, 106.845628, 310, NOW + 3900),
  sample(-6.208740, 106.845590, 290, NOW + 5300),
  sample(-6.208769, 106.845640, 305, NOW + 6800),
]));

// 9. Jauh dari lokasi IP.
run('GPS jauh dari lokasi IP', skenario([
  sample(-6.208763, 106.845614, 12, NOW + 1000),
  sample(-6.208751, 106.845601, 11, NOW + 2400),
  sample(-6.208775, 106.845628, 14, NOW + 3900),
  sample(-6.208740, 106.845590, 10, NOW + 5300),
  sample(-6.208769, 106.845640, 13, NOW + 6800),
], { ip: { lat: -6.9, lng: 107.6 } }));

// 10. Jam perangkat meleset 2 menit (masih dalam toleransi — harus OK).
const skew2menit = 2 * 60_000
run('Jam perangkat meleset 2 menit (harus OK)', {
  samples: [
    sample(-6.208763, 106.845614, 12, NOW + skew2menit + 1000),
    sample(-6.208751, 106.845601, 11, NOW + skew2menit + 2400),
    sample(-6.208775, 106.845628, 14, NOW + skew2menit + 3900),
    sample(-6.208740, 106.845590, 10, NOW + skew2menit + 5300),
    sample(-6.208769, 106.845640, 13, NOW + skew2menit + 6800),
  ],
  device,
  serverNow: NOW + 8000,
  clientNow: NOW + skew2menit + 8000,
  challengeIat: NOW,
  challengeAt: NOW + skew2menit,
});

// 11. Jam perangkat meleset jauh (mis. 2 jam — harus TOLAK).
const skew2jam = 2 * 3600_000
run('Jam perangkat meleset 2 jam (harus TOLAK)', {
  samples: [
    sample(-6.208763, 106.845614, 12, NOW + skew2jam + 1000),
    sample(-6.208751, 106.845601, 11, NOW + skew2jam + 2400),
    sample(-6.208775, 106.845628, 14, NOW + skew2jam + 3900),
    sample(-6.208740, 106.845590, 10, NOW + skew2jam + 5300),
    sample(-6.208769, 106.845640, 13, NOW + skew2jam + 6800),
  ],
  device,
  serverNow: NOW + 8000,
  clientNow: NOW + skew2jam + 8000,
  challengeIat: NOW,
  challengeAt: NOW + skew2jam,
});

console.log('\n=== Challenge ===')
const c = issueChallenge('staff-1', 'masuk')
const enc = encodeChallenge(c)
console.log('  challenge asli          :', decodeChallenge(enc)?.staff_id === 'staff-1' ? 'OK' : 'GAGAL')
console.log('  challenge dipalsukan    :', decodeChallenge('abc.def') === null ? 'DITOLAK (OK)' : 'Lolos (BAHAYA)')
console.log('  challenge dicoret        :', decodeChallenge(enc.slice(0, -3) + 'xxx') === null ? 'DITOLAK (OK)' : 'Lolos (BAHAYA)')
