'use client'

import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { backtest, monteCarlo, paramsPorDefecto, OPCIONES_BASE, type Opciones } from '@/lib/curso/motor'
import { useVelas } from '@/lib/curso/datos'
import type { EjecucionBT, Lab } from '@/lib/curso/contenido'
import { Cargando, ControlesEstrategia, ControlesOpciones, Deslizador, Panel, Retos, num, pct } from './comun'

type LabMC = Extract<Lab, { tipo: 'montecarlo' }>

// El backtest base siempre arriesga el 1% por operación con stop ATR; el
// control de riesgo escala esos retornos. Es exacto mientras la posición no
// llegue al 100% del capital, que con stops de 2 ATR solo pasa con riesgos altos.
const RIESGO_BASE = 1

export function LabMonteCarlo({ lab }: { lab: LabMC }) {
  const [ticker, setTicker] = useState(lab.inicial.ticker)
  const [estrategia, setEstrategia] = useState(lab.inicial.estrategia)
  const [params, setParams] = useState<Record<string, number>>({ ...paramsPorDefecto(lab.inicial.estrategia), ...lab.inicial.params })
  const [opc, setOpc] = useState<Opciones>({ ...OPCIONES_BASE, ...lab.inicial.opciones, sizing: 'riesgo', riesgoPct: RIESGO_BASE })
  const [riesgoPct, setRiesgoPct] = useState(1)
  const { datos, error } = useVelas([ticker])
  const velas = datos?.[ticker]

  const actual: EjecucionBT | null = useMemo(() => {
    if (!velas) return null
    const o = { ...opc, stopAtr: Math.max(opc.stopAtr, 0.5), sizing: 'riesgo' as const, riesgoPct: RIESGO_BASE }
    return { ticker, estrategia, params, opciones: o, resultado: backtest(velas, estrategia, params, o) }
  }, [velas, ticker, estrategia, params, opc])

  const retornos = useMemo(() => actual?.resultado.operaciones.map((o) => o.retorno) ?? [], [actual])
  const mc = useMemo(() => (retornos.length >= 5 ? monteCarlo(retornos, riesgoPct / RIESGO_BASE, 2000, lab.umbralDdPct / 100) : null), [retornos, riesgoPct, lab.umbralDdPct])

  // Kelly en R: con el 1% de riesgo base, retorno/1% ≈ R de cada operación.
  const kellyPct = useMemo(() => {
    if (retornos.length < 10) return null
    const rs = retornos.map((r) => (r * 100) / RIESGO_BASE)
    const g = rs.filter((r) => r > 0)
    const p = rs.filter((r) => r <= 0)
    if (!g.length || !p.length) return null
    const w = g.length / rs.length
    const b = g.reduce((a, x) => a + x, 0) / g.length / Math.abs(p.reduce((a, x) => a + x, 0) / p.length)
    return 100 * (w - (1 - w) / b)
  }, [retornos])

  const ctx = useMemo(() => ({ actual, riesgoPct, mc, kellyPct }), [actual, riesgoPct, mc, kellyPct])
  const m = actual?.resultado.metricas

  return (
    <div className="space-y-4">
      <Retos labId={lab.id} retos={lab.retos} ctx={ctx} />
      <div className="grid lg:grid-cols-[320px_1fr] gap-4">
        <Panel titulo="Estrategia candidata">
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
              <ControlesOpciones controles={['stops']} opc={opc} onChange={(o) => setOpc((x) => ({ ...x, ...o }))} />
              <p className="text-xs text-gray-500 mt-2">El stop es obligatorio aquí (mínimo 0,5 ATR): sin stop no existe 1R.</p>
            </div>
            <div className="border-t border-gray-800 pt-4">
              <Deslizador etiqueta="Riesgo por operación" valor={riesgoPct} min={0.25} max={25} paso={0.25} sufijo="%" onChange={setRiesgoPct} />
            </div>
          </div>
        </Panel>

        <div className="space-y-4 min-w-0">
          {!actual || !m ? (
            <Cargando error={error} />
          ) : !mc ? (
            <Panel>
              <p className="text-sm text-gray-400">Con {retornos.length} operaciones no hay muestra para un Monte Carlo. Cambia de regla o de parámetros.</p>
            </Panel>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Dato e="Operaciones" v={num(m.operaciones, 0)} />
                <Dato e="Acierto" v={pct(m.aciertoPct)} />
                <Dato e="R medio" v={num(m.rMedio)} />
                <Dato e="Kelly completo" v={kellyPct == null ? '—' : pct(kellyPct)} nota={kellyPct != null && kellyPct > 0 ? `medio Kelly: ${pct(kellyPct / 2)}` : 'sin ventaja medible'} />
              </div>
              <Panel titulo={`Monte Carlo · ${num(mc.simulaciones, 0)} órdenes posibles de las mismas ${retornos.length} operaciones`}>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                  <Dato e="DD mediano" v={pct(-mc.ddP50)} />
                  <Dato e="DD P95" v={pct(-mc.ddP95)} tono="text-red-300" />
                  <Dato e="DD P99 · kill switch" v={pct(-mc.ddP99)} tono="text-red-400" />
                  <Dato e={`P(DD ≥ ${lab.umbralDdPct}%)`} v={pct(mc.probRuina)} tono={mc.probRuina > 10 ? 'text-red-400' : 'text-white'} />
                  <Dato e="Capital final P5" v={`× ${num(mc.finalP5)}`} />
                  <Dato e="Capital final P50" v={`× ${num(mc.finalP50)}`} />
                  <Dato e="Capital final P95" v={`× ${num(mc.finalP95)}`} />
                  <Dato e="DD del backtest (1%)" v={pct(-m.maxDdPct)} nota="un solo orden" />
                </div>
                <p className="text-xs text-gray-400 mb-2">Distribución del peor drawdown por simulación</p>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={mc.histogramaDd.map((h) => ({ cubo: `${h.desde}-${h.hasta}%`, n: h.n, desde: h.desde }))}>
                      <XAxis dataKey="cubo" stroke="#6b7280" fontSize={11} />
                      <YAxis stroke="#6b7280" fontSize={11} width={40} />
                      <Tooltip contentStyle={{ background: '#111827', border: '1px solid #374151', fontSize: 12 }} formatter={(v: number) => [`${v} simulaciones`, '']} />
                      <Bar dataKey="n" isAnimationActive={false}>
                        {mc.histogramaDd.map((h) => (
                          <Cell key={h.desde} fill={h.desde >= lab.umbralDdPct ? '#ef4444' : '#3b82f6'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {riesgoPct > 3 && (
                  <p className="text-xs text-amber-300 mt-3">
                    Con más del 3% por operación y stops de 2 ATR, algunas posiciones necesitarían más del 100% del capital. El escalado supone que puedes apalancarte: en spot sin margen el resultado real sería menor.
                  </p>
                )}
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Dato({ e, v, nota, tono = 'text-white' }: { e: string; v: string; nota?: string; tono?: string }) {
  return (
    <div className="bg-gray-950/60 border border-gray-800 rounded-lg p-3">
      <p className="text-xs text-gray-500">{e}</p>
      <p className={`text-lg font-semibold tabular-nums ${tono}`}>{v}</p>
      {nota && <p className="text-xs text-gray-500">{nota}</p>}
    </div>
  )
}
