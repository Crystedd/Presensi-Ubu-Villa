export const HARI_KERJA = [
  { key: 'senin', label: 'Senin' },
  { key: 'selasa', label: 'Selasa' },
  { key: 'rabu', label: 'Rabu' },
  { key: 'kamis', label: 'Kamis' },
  { key: 'jumat', label: 'Jumat' },
  { key: 'sabtu', label: 'Sabtu' },
  { key: 'minggu', label: 'Minggu' },
] as const

export type HariKerja = (typeof HARI_KERJA)[number]['key']
export interface JamKerjaHari {
  masuk: string
  pulang: string
  /** Hari libur rutin staf; tidak dihitung sebagai alpha. */
  time_off?: boolean
}
export type JadwalMingguan = Partial<Record<HariKerja, JamKerjaHari>>

const JAM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

/** Nama hari untuk tanggal YYYY-MM-DD tanpa dipengaruhi zona waktu server. */
export function hariDariTanggal(tanggal: string): HariKerja {
  const [y, m, d] = tanggal.split('-').map(Number)
  const index = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return (['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'] as const)[index]
}

export function parseJadwalMingguan(input: unknown): JadwalMingguan {
  let value = input
  if (typeof value === 'string') {
    if (!value.trim()) return {}
    try { value = JSON.parse(value) } catch { return {} }
  }
  if (!value || typeof value !== 'object') return {}
  const source = value as Record<string, unknown>
  const result: JadwalMingguan = {}
  for (const { key } of HARI_KERJA) {
    const item = source[key]
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const masuk = String(raw.masuk ?? '')
    const pulang = String(raw.pulang ?? '')
    if (JAM_RE.test(masuk) && JAM_RE.test(pulang)) {
      result[key] = { masuk, pulang, time_off: raw.time_off === true }
    }
  }
  return result
}

export function jadwalLengkap(
  jadwal: JadwalMingguan | undefined,
  fallbackMasuk: string,
  fallbackPulang: string,
): Record<HariKerja, JamKerjaHari> {
  return Object.fromEntries(HARI_KERJA.map(({ key }) => [
    key,
    jadwal?.[key] ?? { masuk: fallbackMasuk, pulang: fallbackPulang, time_off: false },
  ])) as Record<HariKerja, JamKerjaHari>
}

export function jamKerjaPada(
  tanggal: string,
  jadwal: JadwalMingguan | undefined,
  fallbackMasuk: string,
  fallbackPulang: string,
): JamKerjaHari {
  return jadwal?.[hariDariTanggal(tanggal)] ?? {
    masuk: fallbackMasuk,
    pulang: fallbackPulang,
    time_off: false,
  }
}
