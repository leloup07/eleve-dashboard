'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { MODULOS } from '@/lib/curso/contenido'
import { useProgreso } from '@/lib/curso/progreso'
import { Texto } from '@/components/curso/comun'
import { LabBacktest } from '@/components/curso/LabBacktest'
import { LabMonteCarlo } from '@/components/curso/LabMonteCarlo'
import { LabRejilla } from '@/components/curso/LabRejilla'
import { LabCartera } from '@/components/curso/LabCartera'
import { LabChecklist } from '@/components/curso/LabChecklist'
import { Test } from '@/components/curso/Test'
import { Lector } from '@/components/curso/Lector'

type Pestana = { tipo: 'leccion'; i: number } | { tipo: 'lab'; i: number } | { tipo: 'test' }

export default function ModuloPage() {
  const { modulo: id } = useParams<{ modulo: string }>()
  const idx = MODULOS.findIndex((m) => m.id === id)
  const m = MODULOS[idx]
  const [tab, setTab] = useState<Pestana>({ tipo: 'leccion', i: 0 })
  const { progreso, marcarLeccion } = useProgreso()

  useEffect(() => {
    setTab({ tipo: 'leccion', i: 0 })
  }, [id])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [tab])

  if (!m) {
    return (
      <div className="min-h-screen bg-gray-950 text-white p-6">
        <p>Módulo no encontrado.</p>
        <Link href="/curso" className="text-blue-400">← Volver al curso</Link>
      </div>
    )
  }

  const pestanas: { p: Pestana; e: string; hecho: boolean }[] = [
    ...m.lecciones.map((l, i) => ({ p: { tipo: 'leccion', i } as Pestana, e: l.titulo, hecho: !!progreso.lecciones[`${m.id}:${l.id}`] })),
    ...m.labs.map((l, i) => ({
      p: { tipo: 'lab', i } as Pestana,
      e: '🧪 ' + l.titulo.replace(/^Laboratorio \S+ · /, ''),
      hecho: l.retos.every((r) => progreso.retos[`${l.id}:${r.id}`]),
    })),
    { p: { tipo: 'test' }, e: '✍️ Test del módulo', hecho: progreso.tests[m.id] === m.test.length },
  ]
  const activa = (p: Pestana) => p.tipo === tab.tipo && ('i' in p ? 'i' in tab && p.i === tab.i : true)
  const posActual = pestanas.findIndex((x) => activa(x.p))
  const siguiente = pestanas[posActual + 1]
  const sigModulo = MODULOS[idx + 1]

  return (
    <div className="min-h-screen bg-gray-950 text-white p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div>
          <Link href="/curso" className="text-sm text-blue-400 hover:text-blue-300">← Curso</Link>
          <h1 className="text-2xl md:text-3xl font-bold mt-2">
            <span className="text-gray-500">{m.numero}.</span> {m.titulo}
          </h1>
          <p className="text-gray-400 mt-1">{m.resumen}</p>
        </div>

        <div className="space-y-2">
          {(['leccion', 'lab', 'test'] as const).map((grupo) => {
            const items = pestanas.filter((x) => x.p.tipo === grupo)
            const etiqueta = grupo === 'leccion' ? 'Lecciones' : grupo === 'lab' ? 'Ejercicios' : 'Test'
            return (
              <div key={grupo} className="flex flex-wrap items-center gap-2">
                <span className="w-20 shrink-0 text-xs uppercase tracking-wide text-gray-500">{etiqueta}</span>
                {items.map((x, k) => (
                  <button
                    key={k}
                    onClick={() => setTab(x.p)}
                    className={`px-3 py-1.5 rounded-md text-sm border text-left ${
                      activa(x.p)
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : grupo === 'lab'
                          ? 'bg-emerald-950/50 border-emerald-700 text-emerald-100 hover:bg-emerald-900/50'
                          : 'bg-gray-900 border-gray-800 text-gray-300 hover:bg-gray-800'
                    }`}
                  >
                    {x.hecho && <span className="text-green-400 mr-1">✓</span>}
                    {grupo === 'leccion' ? `${k + 1}. ${x.e}` : x.e}
                  </button>
                ))}
              </div>
            )
          })}
        </div>

        {tab.tipo === 'leccion' && (
          <article className="max-w-3xl bg-gray-900 border border-gray-800 rounded-lg p-5 md:p-7">
            <h2 className="text-xl font-semibold mb-4">{m.lecciones[tab.i].titulo}</h2>
            <Lector titulo={m.lecciones[tab.i].titulo} texto={m.lecciones[tab.i].texto} />
            <Texto texto={m.lecciones[tab.i].texto} />
          </article>
        )}

        {tab.tipo === 'lab' &&
          (() => {
            const lab = m.labs[tab.i]
            return (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-semibold">{lab.titulo}</h2>
                  <p className="text-sm text-gray-400 mt-1 max-w-3xl">{lab.intro}</p>
                </div>
                {lab.tipo === 'backtest' && <LabBacktest key={lab.id} lab={lab} />}
                {lab.tipo === 'montecarlo' && <LabMonteCarlo key={lab.id} lab={lab} />}
                {lab.tipo === 'rejilla' && <LabRejilla key={lab.id} lab={lab} />}
                {lab.tipo === 'cartera' && <LabCartera key={lab.id} lab={lab} />}
                {lab.tipo === 'checklist' && <LabChecklist key={lab.id} lab={lab} />}
              </div>
            )
          })()}

        {tab.tipo === 'test' && (
          <div className="max-w-3xl">
            <Test key={m.id} moduloId={m.id} preguntas={m.test} />
          </div>
        )}

        <div className="flex justify-between items-center pt-2 max-w-6xl">
          <span />
          {siguiente ? (
            <button
              onClick={() => {
                if (tab.tipo === 'leccion') marcarLeccion(`${m.id}:${m.lecciones[tab.i].id}`)
                setTab(siguiente.p)
              }}
              className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-500 text-sm font-medium"
            >
              {tab.tipo === 'leccion' ? 'Hecho, siguiente →' : 'Siguiente →'}
            </button>
          ) : sigModulo ? (
            <Link href={`/curso/${sigModulo.id}`} className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-500 text-sm font-medium">
              Módulo {sigModulo.numero}: {sigModulo.titulo} →
            </Link>
          ) : (
            <Link href="/curso" className="px-4 py-2 rounded-md bg-green-700 hover:bg-green-600 text-sm font-medium">
              Fin del curso · volver al índice
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
