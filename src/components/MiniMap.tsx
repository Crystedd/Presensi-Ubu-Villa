'use client'

import { TILE_SIZE, visibleMapTiles } from '@/lib/map'

interface Props {
  lat: number
  lng: number
  accuracy?: number
  className?: string
  compact?: boolean
}

export default function MiniMap({ lat, lng, accuracy, className = '', compact = false }: Props) {
  const width = compact ? 150 : 320
  const height = compact ? 94 : 150
  const tiles = visibleMapTiles({ lat, lng }, width, height)

  return (
    <div
      className={`relative isolate overflow-hidden bg-slate-200 ${className}`}
      role="img"
      aria-label={`Peta lokasi GPS ${lat.toFixed(6)}, ${lng.toFixed(6)}`}
    >
      <div className="absolute inset-0 left-1/2 top-1/2" style={{ width, height, transform: 'translate(-50%, -50%)' }}>
        {tiles.map(tile => (
          <img
            key={tile.url}
            src={tile.url}
            alt=""
            crossOrigin="anonymous"
            className="absolute max-w-none select-none"
            style={{ width: TILE_SIZE, height: TILE_SIZE, left: tile.left, top: tile.top }}
          />
        ))}
      </div>
      <div className="absolute inset-0 bg-sky-400/5" />
      {accuracy && (
        <div
          className="absolute left-1/2 top-1/2 rounded-full border border-blue-500/50 bg-blue-400/15"
          style={{ width: compact ? 30 : 42, height: compact ? 30 : 42, transform: 'translate(-50%, -50%)' }}
        />
      )}
      <svg className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-full drop-shadow-md" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#2563eb" stroke="white" strokeWidth="1.5" d="M12 22s7-6.1 7-13A7 7 0 1 0 5 9c0 6.9 7 13 7 13Z" />
        <circle cx="12" cy="9" r="2.5" fill="white" />
      </svg>
      <span className="absolute bottom-1 right-1 rounded bg-white/85 px-1 text-[7px] font-medium text-slate-600">
        © OpenStreetMap
      </span>
    </div>
  )
}
