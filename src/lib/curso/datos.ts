'use client'

import { useEffect, useState } from 'react'
import type { Vela } from './motor'

// Una petición por activo y sesión de navegador: los laboratorios comparten datos.
const memoria = new Map<string, Promise<Vela[]>>()

export function cargarVelas(ticker: string): Promise<Vela[]> {
  let p = memoria.get(ticker)
  if (!p) {
    p = fetch(`/api/curso/velas?ticker=${encodeURIComponent(ticker)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.error || 'sin datos')
        return j.velas as Vela[]
      })
    p.catch(() => memoria.delete(ticker))
    memoria.set(ticker, p)
  }
  return p
}

export function useVelas(tickers: string[]) {
  const clave = tickers.join(',')
  const [estado, setEstado] = useState<{ datos: Record<string, Vela[]> | null; error: string | null; cargando: boolean }>({
    datos: null,
    error: null,
    cargando: true,
  })
  useEffect(() => {
    let vivo = true
    setEstado((e) => ({ ...e, cargando: true, error: null }))
    Promise.all(tickers.map((t) => cargarVelas(t).then((v) => [t, v] as const)))
      .then((pares) => vivo && setEstado({ datos: Object.fromEntries(pares), error: null, cargando: false }))
      .catch((e) => vivo && setEstado({ datos: null, error: e instanceof Error ? e.message : String(e), cargando: false }))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return estado
}
