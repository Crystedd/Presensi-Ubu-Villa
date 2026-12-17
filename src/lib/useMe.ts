'use client'

import { useEffect, useState } from 'react'

export interface Me {
  nama: string
  villa: string
  /**
   * Selisih antara jam server dan jam perangkat (ms).
   * Dipakai supaya jam di watermark sama dengan jam server, bukan jam HP.
   */
  serverOffset: number
  ready: boolean
}

/** Ambil data sesi (nama, villa) + offset jam server dari /api/me. */
export function useMe(): Me {
  const [nama, setNama] = useState('')
  const [villa, setVilla] = useState('')
  const [serverOffset, setServerOffset] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let aktif = true
    fetch('/api/me')
      .then(r => r.json())
      .then(d => {
        if (!aktif || d?.error) return
        setNama(d.nama ?? '')
        setVilla(d.villa ?? '')
        setServerOffset(new Date(d.serverNow).getTime() - Date.now())
        setReady(true)
      })
      .catch(() => {})
    return () => {
      aktif = false
    }
  }, [])

  return { nama, villa, serverOffset, ready }
}
