'use client'

import { useCallback, useEffect, useState } from 'react'

// Progreso del curso en localStorage: es una comodidad de un solo navegador,
// no estado del sistema. Si el almacenamiento no está disponible, el curso
// funciona igual y simplemente no recuerda nada.
const CLAVE = 'eleve:curso:progreso:v1'

export interface Progreso {
  retos: Record<string, true> // `${labId}:${retoId}`
  lecciones: Record<string, true> // `${moduloId}:${leccionId}`
  tests: Record<string, number> // moduloId → aciertos
  checklist: Record<string, string[]> // labId → items marcados
}

const VACIO: Progreso = { retos: {}, lecciones: {}, tests: {}, checklist: {} }
const oyentes = new Set<(p: Progreso) => void>()

function leer(): Progreso {
  try {
    const raw = window.localStorage.getItem(CLAVE)
    return raw ? { ...VACIO, ...JSON.parse(raw) } : VACIO
  } catch {
    return VACIO
  }
}

function escribir(p: Progreso) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(p))
  } catch {
    /* sin almacenamiento: el progreso vive solo en memoria */
  }
  oyentes.forEach((f) => f(p))
}

export function useProgreso() {
  const [p, setP] = useState<Progreso>(VACIO)
  useEffect(() => {
    setP(leer())
    oyentes.add(setP)
    return () => {
      oyentes.delete(setP)
    }
  }, [])
  const actualizar = useCallback((f: (p: Progreso) => Progreso) => escribir(f(leer())), [])
  return {
    progreso: p,
    marcarReto: (clave: string) =>
      actualizar((x) => (x.retos[clave] ? x : { ...x, retos: { ...x.retos, [clave]: true } })),
    marcarLeccion: (clave: string) =>
      actualizar((x) => (x.lecciones[clave] ? x : { ...x, lecciones: { ...x.lecciones, [clave]: true } })),
    guardarTest: (modulo: string, aciertos: number) =>
      actualizar((x) => ({ ...x, tests: { ...x.tests, [modulo]: Math.max(aciertos, x.tests[modulo] ?? 0) } })),
    guardarChecklist: (lab: string, items: string[]) =>
      actualizar((x) => ({ ...x, checklist: { ...x.checklist, [lab]: items } })),
    reiniciar: () => escribir(VACIO),
  }
}
