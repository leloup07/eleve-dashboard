'use client'

import Link from 'next/link'
import { MODULOS } from '@/lib/curso/contenido'
import { useProgreso } from '@/lib/curso/progreso'

export default function CursoPage() {
  const { progreso, reiniciar } = useProgreso()
  const totalRetos = MODULOS.reduce((s, m) => s + m.labs.reduce((t, l) => t + l.retos.length, 0), 0)
  const hechos = Object.keys(progreso.retos).length

  return (
    <div className="min-h-screen bg-gray-950 text-white p-4 md:p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold">🎓 Curso de trading sistemático</h1>
          <p className="text-gray-400 mt-2">
            Ocho módulos para pasar de «la estrategia gana en el backtest» a «sé si tiene ventaja, cuánto arriesgar y cuándo apagarla». Cada módulo trae lecciones cortas, un
            laboratorio de backtest sobre velas diarias reales con retos que se comprueban solos, y un test.
          </p>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-300">Retos completados</span>
            <span className="text-white tabular-nums">
              {hechos}/{totalRetos}
            </span>
          </div>
          <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500" style={{ width: `${Math.min(100, (100 * hechos) / totalRetos)}%` }} />
          </div>
        </div>

        <div className="space-y-3">
          {MODULOS.map((m) => {
            const retos = m.labs.flatMap((l) => l.retos.map((r) => `${l.id}:${r.id}`))
            const hechosM = retos.filter((r) => progreso.retos[r]).length
            const leidas = m.lecciones.filter((l) => progreso.lecciones[`${m.id}:${l.id}`]).length
            const test = progreso.tests[m.id]
            const completo = hechosM === retos.length && leidas === m.lecciones.length && test === m.test.length
            return (
              <Link key={m.id} href={`/curso/${m.id}`} className="block bg-gray-900 border border-gray-800 hover:border-blue-600 rounded-lg p-4 transition-colors">
                <div className="flex items-start gap-4">
                  <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold ${completo ? 'bg-green-600' : 'bg-gray-800 text-gray-300'}`}>
                    {completo ? '✓' : m.numero}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h2 className="font-semibold text-white">{m.titulo}</h2>
                      <span className="text-xs text-gray-500">{m.duracion}</span>
                    </div>
                    <p className="text-sm text-gray-400 mt-0.5">{m.resumen}</p>
                    <p className="text-xs text-gray-500 mt-2">
                      Lecciones {leidas}/{m.lecciones.length} · Retos {hechosM}/{retos.length} · Test {test ?? 0}/{m.test.length}
                    </p>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 text-sm text-gray-400 space-y-2">
          <h3 className="text-white font-semibold">Sobre los laboratorios</h3>
          <p>
            Los backtests corren en tu navegador sobre velas diarias de Yahoo ajustadas por dividendos, con la última vela siempre descartada. El motor es causal (señal al cierre,
            orden en la apertura siguiente), modela costes por lado y rellena los stops con hueco en la apertura.
          </p>
          <p>
            Es un motor didáctico, separado de scripts/backtest.py del worker. Sirve para entrenar el criterio, no para decidir qué se opera en ELEVE: eso sigue pasando por la
            puerta de vigia-backtest y el código de producción.
          </p>
          <button
            onClick={() => {
              if (window.confirm('¿Borrar todo el progreso del curso en este navegador?')) reiniciar()
            }}
            className="text-xs text-gray-500 hover:text-red-400"
          >
            Reiniciar progreso
          </button>
        </div>
      </div>
    </div>
  )
}
