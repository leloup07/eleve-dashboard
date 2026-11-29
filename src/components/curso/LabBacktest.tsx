'use client'

import { useMemo, useState } from 'react'
import { backtest, paramsPorDefecto, puertaEleve, OPCIONES_BASE, type Opciones } from '@/lib/curso/motor'
import { useVelas } from '@/lib/curso/datos'
import { ACTIVOS_CURSO } from '@/lib/curso/activos'
import type { EjecucionBT, Lab } from '@/lib/curso/contenido'
import { Avisos, Cargando, ControlesEstrategia, ControlesOpciones, GraficoCurva, Panel, Retos, TablaMetricas, TablaOperaciones, anio, fecha } from './comun'

type LabBT = Extract<Lab, { tipo: 'backtest' }>

export function LabBacktest({ lab }: { lab: LabBT }) {
  const [ticker, setTicker] = useState(lab.inicial.ticker)
  const [estrategia, setEstrategia] = useState(lab.inicial.estrategia)
  const [params, setParams] = useState<Record<string, number>>({ ...paramsPorDefecto(lab.inicial.estrategia), ...lab.inicial.params })
  const [opc, setOpc] = useState<Opciones>({ ...OPCIONES_BASE, ...lab.inicial.opciones })
  const [referencia, setReferencia] = useState<EjecucionBT | null>(null)
  const { datos, error, cargando } = useVelas([ticker])
  const velas = datos?.[ticker]

  const actual: EjecucionBT | null = useMemo(() => {
    if (!velas) return null
    return { ticker, estrategia, params, opciones: opc, resultado: backtest(velas, estrategia, params, opc) }
  }, [velas, ticker, estrategia, params, opc])

  const rangoAnios: [number, number] | undefined = velas ? [anio(velas[0].t) + 1, anio(velas[velas.length - 1].t)] : undefined

  const serie = useMemo(() => {
    if (!actual) return []
    const refMap = new Map(referencia ? referencia.resultado.curva.map((p) => [p.t, p.equity]) : [])
    return actual.resultado.curva.map((p) => ({ t: p.t, estrategia: p.equity, bh: p.bh, referencia: refMap.get(p.t), dd: p.dd }))
  }, [actual, referencia])

  const ctx = useMemo(() => ({ actual, referencia }), [actual, referencia])
  const puerta = actual && lab.puerta ? puertaEleve(actual.resultado.metricas) : null

  return (
    <div className="space-y-4">
      <Retos labId={lab.id} retos={lab.retos} ctx={ctx} />
      <div className="grid lg:grid-cols-[320px_1fr] gap-4">
        <div className="space-y-4">
          <Panel titulo="Configuración">
            <div className="space-y-4">
              <ControlesEstrategia
                activos={lab.activos}
                estrategias={lab.estrategias}
                ticker={ticker}
                estrategia={estrategia}
                params={params}
                onTicker={setTicker}
                onEstrategia={(e) => {
                  setEstrategia(e)
                  setParams(paramsPorDefecto(e))
                }}
                onParam={(k, v) => setParams((p) => ({ ...p, [k]: v }))}
              />
              <div className="border-t border-gray-800 pt-4">
                <ControlesOpciones controles={lab.controles} opc={opc} onChange={(o) => setOpc((x) => ({ ...x, ...o }))} rangoAnios={rangoAnios} />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  disabled={!actual}
                  onClick={() => setReferencia(actual)}
                  className="flex-1 px-3 py-2 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-sm font-medium text-white"
                >
                  Fijar como referencia
                </button>
                {referencia && (
                  <button onClick={() => setReferencia(null)} className="px-3 py-2 rounded-md bg-gray-800 hover:bg-gray-700 text-sm text-gray-300">
                    Quitar
                  </button>
                )}
              </div>
              {referencia && (
                <p className="text-xs text-amber-200/80">
                  Referencia: {ACTIVOS_CURSO[referencia.ticker]} · {referencia.estrategia} {JSON.stringify(referencia.params)} · ejecución {referencia.opciones.ejecucion}, costes{' '}
                  {(referencia.opciones.comisionPct + referencia.opciones.slippagePct).toFixed(2)}%/lado, stop {referencia.opciones.stopAtr} ATR, trailing {referencia.opciones.trailingAtr} ATR
                </p>
              )}
            </div>
          </Panel>
        </div>

        <div className="space-y-4 min-w-0">
          {!actual ? (
            <Cargando error={error} />
          ) : (
            <>
              <Avisos avisos={actual.resultado.avisos} />
              <Panel
                titulo={`${ACTIVOS_CURSO[ticker]} · velas diarias`}
                derecha={
                  actual.resultado.curva.length ? (
                    <span className="text-xs text-gray-500">
                      {fecha(actual.resultado.curva[0].t)} → {fecha(actual.resultado.curva[actual.resultado.curva.length - 1].t)}
                    </span>
                  ) : null
                }
              >
                {cargando ? <p className="text-xs text-gray-500">Actualizando…</p> : null}
                <GraficoCurva serie={serie} />
              </Panel>
              {puerta && (
                <Panel titulo={`Puerta de ELEVE: ${puerta.pasa ? 'PASA' : 'NO PASA'}`}>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {puerta.criterios.map((c) => (
                      <div key={c.nombre} className={`rounded-md px-3 py-2 text-sm border ${c.ok ? 'border-green-700 bg-green-950/30 text-green-200' : 'border-red-800 bg-red-950/30 text-red-200'}`}>
                        {c.ok ? '✓' : '✗'} {c.nombre}: <strong>{c.valor}</strong>
                      </div>
                    ))}
                  </div>
                </Panel>
              )}
              <Panel titulo="Métricas">
                <TablaMetricas m={actual.resultado.metricas} bh={actual.resultado.metricasBH} referencia={referencia?.resultado.metricas} />
              </Panel>
              <Panel titulo={`Operaciones (${actual.resultado.operaciones.length})`}>
                <TablaOperaciones ops={actual.resultado.operaciones} />
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
