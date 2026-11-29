'use client'

import { useMemo } from 'react'
import type { Lab } from '@/lib/curso/contenido'
import { useProgreso } from '@/lib/curso/progreso'
import { Panel, Retos } from './comun'

type LabCk = Extract<Lab, { tipo: 'checklist' }>

export function LabChecklist({ lab }: { lab: LabCk }) {
  const { progreso, guardarChecklist } = useProgreso()
  const marcados = useMemo(() => progreso.checklist[lab.id] ?? [], [progreso.checklist, lab.id])
  const ctx = useMemo(() => ({ marcados }), [marcados])
  const alternar = (id: string) => guardarChecklist(lab.id, marcados.includes(id) ? marcados.filter((x) => x !== id) : [...marcados, id])
  return (
    <div className="space-y-4">
      <Retos labId={lab.id} retos={lab.retos} ctx={ctx} />
      <Panel titulo={`${marcados.length}/${lab.items.length} puntos demostrados`}>
        <ul className="space-y-2">
          {lab.items.map((it) => {
            const ok = marcados.includes(it.id)
            return (
              <li key={it.id}>
                <label className={`flex gap-3 items-start rounded-md px-3 py-2 cursor-pointer border ${ok ? 'border-green-800 bg-green-950/30' : 'border-gray-800 hover:bg-gray-800/50'}`}>
                  <input type="checkbox" checked={ok} onChange={() => alternar(it.id)} className="mt-1 accent-green-500" />
                  <span>
                    <span className={`text-sm ${ok ? 'text-green-200' : 'text-gray-200'}`}>{it.texto}</span>
                    {it.detalle && <span className="block text-xs text-gray-500">{it.detalle}</span>}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </Panel>
    </div>
  )
}
