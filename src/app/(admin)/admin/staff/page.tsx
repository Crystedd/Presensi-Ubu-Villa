'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  HARI_KERJA,
  type HariKerja,
  type JamKerjaHari,
} from '@/lib/work-schedule'

type JadwalForm = Record<HariKerja, JamKerjaHari>
const buatJadwal = (masuk = '08:00', pulang = '17:00') =>
  Object.fromEntries(HARI_KERJA.map(({ key }) => [
    key,
    { masuk, pulang, time_off: false },
  ])) as JadwalForm

interface Staff {
  id: string
  nama: string
  no_hp: string
  role: string
  villa: string
  aktif: boolean
  jam_masuk?: string
  jam_pulang?: string
  jadwal_mingguan?: JadwalForm
}

export default function AdminStaffPage() {
  const [staff, setStaff] = useState<Staff[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    nama: '', no_hp: '', pin: '', role: 'staff', villa: '',
    jam_masuk: '08:00', jam_pulang: '17:00', jadwal_mingguan: buatJadwal(),
  })
  const [editingSchedule, setEditingSchedule] = useState<string | null>(null)
  const [schedule, setSchedule] = useState<JadwalForm>(buatJadwal())
  const [submitting, setSubmitting] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  function loadStaff() {
    setLoading(true)
    fetch('/api/admin/staff')
      .then(r => r.json())
      .then(d => { if (Array.isArray(d)) setStaff(d) })
      .finally(() => setLoading(false))
  }

  useEffect(loadStaff, [])

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setMsg(null)
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    if (res.ok) {
      setMsg({ type: 'ok', text: 'Staff berhasil ditambahkan' })
      setForm({ nama: '', no_hp: '', pin: '', role: 'staff', villa: '', jam_masuk: '08:00', jam_pulang: '17:00', jadwal_mingguan: buatJadwal() })
      setShowForm(false)
      loadStaff()
    } else {
      setMsg({ type: 'err', text: data.error ?? 'Gagal' })
    }
    setSubmitting(false)
  }

  async function handleResetPin(id: string) {
    const pin = prompt('PIN baru (6 digit):')
    if (!pin || pin.length < 4) return
    const res = await fetch(`/api/admin/staff?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    })
    if (res.ok) alert('PIN berhasil direset')
    else alert('Gagal reset PIN')
  }

  async function handleSaveSchedule(id: string) {
    setSubmitting(true)
    setMsg(null)
    const res = await fetch(`/api/admin/staff?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jam_masuk: schedule.senin.masuk,
        jam_pulang: schedule.senin.pulang,
        jadwal_mingguan: schedule,
      }),
    })
    const data = await res.json()
    if (res.ok) {
      setMsg({ type: 'ok', text: 'Jam kerja berhasil diperbarui' })
      setEditingSchedule(null)
      loadStaff()
    } else {
      setMsg({ type: 'err', text: data.error ?? 'Gagal mengubah jam kerja' })
    }
    setSubmitting(false)
  }

  function startEditSchedule(s: Staff) {
    setEditingSchedule(s.id)
    setSchedule(s.jadwal_mingguan || buatJadwal(s.jam_masuk, s.jam_pulang))
  }

  function ubahJadwalForm(hari: HariKerja, field: 'masuk' | 'pulang', value: string) {
    setForm(prev => ({
      ...prev,
      jadwal_mingguan: {
        ...prev.jadwal_mingguan,
        [hari]: { ...prev.jadwal_mingguan[hari], [field]: value },
      },
    }))
  }

  function ubahJadwalEdit(hari: HariKerja, field: 'masuk' | 'pulang', value: string) {
    setSchedule(prev => ({
      ...prev,
      [hari]: { ...prev[hari], [field]: value },
    }))
  }

  function toggleTimeOffForm(hari: HariKerja) {
    setForm(prev => ({
      ...prev,
      jadwal_mingguan: {
        ...prev.jadwal_mingguan,
        [hari]: {
          ...prev.jadwal_mingguan[hari],
          time_off: !prev.jadwal_mingguan[hari].time_off,
        },
      },
    }))
  }

  function toggleTimeOffEdit(hari: HariKerja) {
    setSchedule(prev => ({
      ...prev,
      [hari]: { ...prev[hari], time_off: !prev[hari].time_off },
    }))
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <Link href="/admin" className="text-brand font-semibold" aria-label="Kembali ke dashboard admin">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="font-semibold text-gray-800">Kelola Staff</h1>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-4">
        {msg && (
          <div className={`rounded-xl px-4 py-3 text-sm ${msg.type === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            {msg.text}
          </div>
        )}

        <button
          onClick={() => setShowForm(!showForm)}
          className="w-full py-3 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl shadow-sm transition"
        >
          + Tambah Staff Baru
        </button>

        {showForm && (
          <form onSubmit={handleAdd} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3">
            <h2 className="font-semibold text-gray-700 text-sm">Form Tambah Staff</h2>
            {[
              { label: 'Nama Lengkap', key: 'nama', type: 'text', ph: 'Budi Santoso' },
              { label: 'Nomor HP', key: 'no_hp', type: 'tel', ph: '081234567890' },
              { label: 'PIN (6 digit)', key: 'pin', type: 'password', ph: '••••••' },
              { label: 'Villa', key: 'villa', type: 'text', ph: 'Villa Melati' },
            ].map(f => (
              <div key={f.key}>
                <label className="text-xs font-medium text-gray-600 block mb-1">{f.label}</label>
                <input
                  type={f.type}
                  placeholder={f.ph}
                  value={(form as unknown as Record<string, string>)[f.key]}
                  onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  required={f.key !== 'villa'}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none text-sm"
                />
              </div>
            ))}
            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1">Role</label>
              <select
                value={form.role}
                onChange={e => setForm(prev => ({ ...prev, role: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none text-sm bg-white"
              >
                <option value="staff">Staff</option>
                <option value="pic">PIC</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-600">Jam Kerja Per Hari</p>
              <div className="grid grid-cols-[64px_1fr_1fr_58px] gap-2 text-[10px] text-gray-400">
                <span>Hari</span><span>Masuk</span><span>Pulang</span><span>Libur</span>
              </div>
              {HARI_KERJA.map(({ key, label }) => (
                <div key={key} className={`grid grid-cols-[64px_1fr_1fr_58px] gap-2 items-center rounded-xl ${form.jadwal_mingguan[key].time_off ? 'bg-gray-50' : ''}`}>
                  <span className="text-xs text-gray-600">{label}</span>
                  <input type="time" required aria-label={`Jam masuk ${label}`}
                    value={form.jadwal_mingguan[key].masuk}
                    disabled={form.jadwal_mingguan[key].time_off}
                    onChange={e => ubahJadwalForm(key, 'masuk', e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400" />
                  <input type="time" required aria-label={`Jam pulang ${label}`}
                    value={form.jadwal_mingguan[key].pulang}
                    disabled={form.jadwal_mingguan[key].time_off}
                    onChange={e => ubahJadwalForm(key, 'pulang', e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400" />
                  <button type="button" onClick={() => toggleTimeOffForm(key)}
                    aria-pressed={!!form.jadwal_mingguan[key].time_off}
                    className={`h-9 rounded-xl text-[10px] font-semibold border ${form.jadwal_mingguan[key].time_off ? 'bg-slate-700 text-white border-slate-700' : 'text-gray-400 border-gray-200'}`}>
                    {form.jadwal_mingguan[key].time_off ? 'OFF' : 'Kerja'}
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setShowForm(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600">
                Batal
              </button>
              <button type="submit" disabled={submitting}
                className="flex-1 py-2.5 bg-brand hover:bg-brand-dark disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold">
                {submitting ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        )}

        {/* Daftar staff */}
        {loading ? (
          <div className="text-center py-8 text-gray-400 text-sm">Memuat...</div>
        ) : (
          <div className="space-y-2">
            {staff.map(s => (
              <div key={s.id} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                  <p className="font-medium text-gray-800 truncate">{s.nama}</p>
                  <p className="text-xs text-gray-400">{s.no_hp} • {s.villa || '-'}</p>
                  <p className="text-xs text-brand mt-1">Jadwal kerja berbeda per hari</p>
                  <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-semibold ${
                    s.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                    s.role === 'pic'   ? 'bg-blue-100 text-blue-700' :
                    'bg-gray-100 text-gray-500'
                  }`}>{s.role}</span>
                  </div>
                  <div className="flex flex-col gap-2 items-end">
                    <button onClick={() => startEditSchedule(s)}
                      className="text-xs text-brand border border-brand/30 rounded-xl px-3 py-1.5 whitespace-nowrap">
                      Atur Jam
                    </button>
                    <button onClick={() => handleResetPin(s.id)}
                      className="text-xs text-amber-600 hover:text-amber-700 border border-amber-200 rounded-xl px-3 py-1.5 whitespace-nowrap">
                      Reset PIN
                    </button>
                  </div>
                </div>
                {editingSchedule === s.id && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <div className="grid grid-cols-[64px_1fr_1fr_58px] gap-2 text-[10px] text-gray-400 mb-1">
                      <span>Hari</span><span>Masuk</span><span>Pulang</span><span>Libur</span>
                    </div>
                    <div className="space-y-2">
                      {HARI_KERJA.map(({ key, label }) => (
                        <div key={key} className={`grid grid-cols-[64px_1fr_1fr_58px] gap-2 items-center rounded-xl ${schedule[key].time_off ? 'bg-gray-50' : ''}`}>
                          <span className="text-xs text-gray-600">{label}</span>
                          <input type="time" value={schedule[key].masuk}
                            aria-label={`Jam masuk ${label}`}
                            disabled={schedule[key].time_off}
                            onChange={e => ubahJadwalEdit(key, 'masuk', e.target.value)}
                            className="w-full px-2 py-2 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400" />
                          <input type="time" value={schedule[key].pulang}
                            aria-label={`Jam pulang ${label}`}
                            disabled={schedule[key].time_off}
                            onChange={e => ubahJadwalEdit(key, 'pulang', e.target.value)}
                            className="w-full px-2 py-2 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400" />
                          <button type="button" onClick={() => toggleTimeOffEdit(key)}
                            aria-pressed={!!schedule[key].time_off}
                            className={`h-9 rounded-xl text-[10px] font-semibold border ${schedule[key].time_off ? 'bg-slate-700 text-white border-slate-700' : 'text-gray-400 border-gray-200'}`}>
                            {schedule[key].time_off ? 'OFF' : 'Kerja'}
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button onClick={() => setEditingSchedule(null)}
                        className="flex-1 py-2 border border-gray-200 rounded-xl text-xs text-gray-600">Batal</button>
                      <button onClick={() => handleSaveSchedule(s.id)} disabled={submitting}
                        className="flex-1 py-2 bg-brand disabled:bg-gray-300 text-white rounded-xl text-xs font-semibold">
                        {submitting ? 'Menyimpan...' : 'Simpan Jam'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
