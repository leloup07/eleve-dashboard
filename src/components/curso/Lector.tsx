'use client'

import { useEffect, useRef, useState } from 'react'

// Lectura en voz alta con la síntesis de voz del propio navegador (Web Speech
// API): sin servicio externo, sin coste y funciona en Safari de iPhone. Se lee
// bloque a bloque porque iOS corta los textos largos de una sola emisión.

/** Convierte el texto de una lección en bloques legibles en voz alta. */
export function aBloquesHablados(titulo: string, texto: string): string[] {
  const bloques: string[] = [titulo + '.']
  const lineas = texto.split('\n')
  let i = 0
  while (i < lineas.length) {
    const l = lineas[i].trim()
    if (!l) {
      i++
      continue
    }
    if (l.startsWith('~~~')) {
      i++
      while (i < lineas.length && !lineas[i].trim().startsWith('~~~')) i++
      i++
      bloques.push('Fórmula en pantalla.')
      continue
    }
    const parrafo: string[] = []
    while (i < lineas.length && lineas[i].trim() && !lineas[i].trim().startsWith('~~~')) {
      parrafo.push(lineas[i].trim())
      i++
      if (parrafo[parrafo.length - 1].startsWith('### ')) break
    }
    for (const p of parrafo) {
      const limpio = p
        .replace(/^###\s+/, '')
        .replace(/^>\s+/, '')
        .replace(/^-\s+/, '')
        .replace(/^\d+\.\s+/, '')
        .replace(/\*\*/g, '')
        .replace(/\*/g, '')
        .replace(/×/g, ' por ')
        .replace(/≥/g, ' al menos ')
        .replace(/≤/g, ' como mucho ')
        .replace(/→/g, ', ')
        .replace(/±/g, ' más o menos ')
        .replace(/√/g, ' raíz de ')
        .replace(/≈/g, ' aproximadamente ')
        .trim()
      if (limpio) bloques.push(/[.:?!]$/.test(limpio) ? limpio : limpio + '.')
    }
  }
  return bloques
}

function vozEspanola(): SpeechSynthesisVoice | null {
  const voces = window.speechSynthesis.getVoices()
  return (
    voces.find((v) => v.lang === 'es-ES' && /premium|enhanced|mejorad/i.test(v.name)) ||
    voces.find((v) => v.lang === 'es-ES') ||
    voces.find((v) => v.lang.startsWith('es')) ||
    null
  )
}

export function Lector({ titulo, texto }: { titulo: string; texto: string }) {
  const [estado, setEstado] = useState<'parado' | 'leyendo' | 'pausa'>('parado')
  const [velocidad, setVelocidad] = useState(1)
  const [pos, setPos] = useState(0)
  const [disponible, setDisponible] = useState(true)
  const bloques = useRef<string[]>([])
  const indice = useRef(0)
  const activo = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) setDisponible(false)
    else window.speechSynthesis.getVoices() // dispara la carga de voces
    return () => {
      activo.current = false
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  // Cambiar de lección corta la lectura.
  useEffect(() => {
    activo.current = false
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    setEstado('parado')
    setPos(0)
  }, [titulo, texto])

  const hablar = (desde: number, vel: number) => {
    const s = window.speechSynthesis
    s.cancel()
    activo.current = true
    indice.current = desde
    const voz = vozEspanola()
    const siguiente = () => {
      if (!activo.current) return
      if (indice.current >= bloques.current.length) {
        activo.current = false
        setEstado('parado')
        setPos(0)
        return
      }
      const u = new SpeechSynthesisUtterance(bloques.current[indice.current])
      u.lang = 'es-ES'
      if (voz) u.voice = voz
      u.rate = vel
      u.onend = () => {
        indice.current++
        setPos(indice.current)
        siguiente()
      }
      u.onerror = () => {
        if (activo.current) {
          indice.current++
          siguiente()
        }
      }
      s.speak(u)
    }
    siguiente()
    setEstado('leyendo')
  }

  if (!disponible) return null
  const total = Math.max(aBloquesHablados(titulo, texto).length, 1)

  return (
    <div className="flex flex-wrap items-center gap-2 mb-5 bg-gray-950/60 border border-gray-800 rounded-lg px-3 py-2">
      {estado !== 'leyendo' ? (
        <button
          onClick={() => {
            if (estado === 'pausa') {
              window.speechSynthesis.resume()
              setEstado('leyendo')
              return
            }
            bloques.current = aBloquesHablados(titulo, texto)
            hablar(0, velocidad)
          }}
          className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white"
        >
          {estado === 'pausa' ? '▶ Continuar' : '🔊 Escuchar'}
        </button>
      ) : (
        <button
          onClick={() => {
            window.speechSynthesis.pause()
            setEstado('pausa')
          }}
          className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white"
        >
          ⏸ Pausa
        </button>
      )}
      {estado !== 'parado' && (
        <button
          onClick={() => {
            activo.current = false
            window.speechSynthesis.cancel()
            setEstado('parado')
            setPos(0)
          }}
          className="px-3 py-1.5 rounded-md bg-gray-800 hover:bg-gray-700 text-sm text-gray-200"
        >
          ⏹ Parar
        </button>
      )}
      <button
        onClick={() => {
          const v = velocidad === 1 ? 1.25 : velocidad === 1.25 ? 1.5 : velocidad === 1.5 ? 0.85 : 1
          setVelocidad(v)
          if (estado === 'leyendo') hablar(indice.current, v)
        }}
        className="px-2.5 py-1.5 rounded-md bg-gray-800 hover:bg-gray-700 text-sm text-gray-200 tabular-nums"
        title="Velocidad"
      >
        {String(velocidad).replace('.', ',')}×
      </button>
      {estado !== 'parado' && (
        <div className="flex-1 min-w-[80px] h-1.5 bg-gray-800 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500" style={{ width: `${(100 * pos) / total}%` }} />
        </div>
      )}
      <span className="text-xs text-gray-500">Con la pantalla bloqueada el navegador puede pausar la lectura.</span>
    </div>
  )
}
