'use client'

import { useState } from 'react'
import type { Pregunta } from '@/lib/curso/contenido'
import { useProgreso } from '@/lib/curso/progreso'
import { Panel } from './comun'

export function Test({ moduloId, preguntas }: { moduloId: string; preguntas: Pregunta[] }) {
  const { progreso, guardarTest } = useProgreso()
  const [resp, setResp] = useState<(number | null)[]>(preguntas.map(() => null))
  const respondidas = resp.filter((r) => r != null).length
  const aciertos = resp.filter((r, i) => r === preguntas[i].correcta).length
  const mejor = progreso.tests[moduloId]

  const responder = (i: number, j: number) => {
    if (resp[i] != null) return
    const nuevo = resp.map((r, k) => (k === i ? j : r))
    setResp(nuevo)
    if (nuevo.every((r) => r != null)) guardarTest(moduloId, nuevo.filter((r, k) => r === preguntas[k].correcta).length)
  }

  return (
    <div className="space-y-4">
      {preguntas.map((p, i) => (
        <Panel key={i} titulo={`${i + 1}. ${p.pregunta}`}>
          <div className="space-y-2">
            {p.opciones.map((o, j) => {
              const elegida = resp[i] === j
              const contestada = resp[i] != null
              const correcta = j === p.correcta
              const estilo = !contestada
                ? 'border-gray-700 hover:border-blue-500 hover:bg-gray-800'
                : correcta
                  ? 'border-green-600 bg-green-950/40 text-green-100'
                  : elegida
                    ? 'border-red-700 bg-red-950/40 text-red-100'
                    : 'border-gray-800 opacity-60'
              return (
                <button key={j} onClick={() => responder(i, j)} className={`w-full text-left px-3 py-2 rounded-md border text-sm text-gray-200 ${estilo}`}>
                  {o}
                </button>
              )
            })}
          </div>
          {resp[i] != null && <p className="mt-3 text-sm text-gray-300 border-t border-gray-800 pt-3">{p.explicacion}</p>}
        </Panel>
      ))}
      <div className="flex items-center justify-between text-sm text-gray-400">
        <span>
          {respondidas === preguntas.length ? `Resultado: ${aciertos}/${preguntas.length}` : `${respondidas}/${preguntas.length} respondidas`}
          {mejor != null && ` · mejor marca ${mejor}/${preguntas.length}`}
        </span>
        {respondidas > 0 && (
          <button onClick={() => setResp(preguntas.map(() => null))} className="text-blue-400 hover:text-blue-300">
            Repetir
          </button>
        )}
      </div>
    </div>
  )
}
