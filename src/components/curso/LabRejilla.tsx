'use client'

import { useMemo, useState } from 'react'
import { rejilla, rango, walkForward, OPCIONES_BASE, paramsPorDefecto, ESTRATEGIAS, type Rejilla, type Metricas } from '@/lib/curso/motor'
import { useVelas } from '@/lib/curso/datos'
import { ACTIVOS_CURSO } from '@/lib/curso/activos'
import type { Lab } from '@/lib/curso/contenido'
import { Cargando, Deslizador, Panel, Retos, Selector, GraficoCurva, anio, num, pct } from './comun'

type LabR = Extract<Lab, { tipo: 'rejilla' }>

function color(v: number, maxAbs: number) {
  if (!isFinite(v)) return 'rgb(31,41,55)'
  const a = Math.min(1, Math.abs(v) / (maxAbs || 1))
  return v >= 0 ? `rgba(34,197,94,${0.12 + 0.68 * a})` : `rgba(239,68,68,${0.12 + 0.68 * a})`
}

function Mapa({
  titulo,
  g,
  etX,
  etY,
  sel,
  mejor,
  onSel,
}: {
  titulo: string
  g: Rejilla
  etX: string
  etY: string
  sel: { ix: number; iy: number } | null
  mejor: { ix: number; iy: number }
  onSel: (s: { ix: number; iy: number }) => void
}) {
  const maxAbs = Math.max(...g.valores.flat().map((v) => Math.abs(v)).filter(isFinite), 0.01)
  return (
    <div className="min-w-0">
      <p className="text-sm text-white font-medium mb-2">{titulo}</p>
      <div className="overflow-x-auto">
        <table className="text-xs tabular-nums border-separate" style={{ borderSpacing: 3 }}>
          <thead>
            <tr>
              <th className="text-gray-500 font-normal text-right pr-1">{etY} ↓ · {etX} →</th>
              {g.xs.map((x) => (
                <th key={x} className="text-gray-400 font-normal w-12">{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {g.ys.map((y, iy) => (
              <tr key={y}>
                <td className="text-gray-400 text-right pr-1">{y}</td>
                {g.xs.map((x, ix) => {
                  const v = g.valores[iy][ix]
                  const esSel = sel?.ix === ix && sel?.iy === iy
                  const esMejor = mejor.ix === ix && mejor.iy === iy
                  return (
                    <td
                      key={x}
                      onClick={() => onSel({ ix, iy })}
                      title={`${etX} ${x} · ${etY} ${y} · ${g.operaciones[iy][ix]} operaciones`}
                      className={`h-9 w-12 text-center cursor-pointer rounded text-white ${esSel ? 'ring-2 ring-white' : ''}`}
                      style={{ background: color(v, maxAbs) }}
                    >
                      {num(v)}
                      {esMejor && <span className="text-yellow-300">★</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const posMax = (g: Rejilla) => {
  let best = { ix: 0, iy: 0 }
  let v = -Infinity
  g.valores.forEach((f, iy) => f.forEach((x, ix) => x > v && ((v = x), (best = { ix, iy }))))
  return best
}

export function LabRejilla({ lab }: { lab: LabR }) {
  const [ticker, setTicker] = useState(lab.activos[0])
  const [corteAnio, setCorteAnio] = useState(lab.corteAnio)
  const [sel, setSel] = useState<{ ix: number; iy: number } | null>(null)
  const [wf, setWf] = useState<{ metricas: Metricas; curva: { t: number; e: number }[]; ventanas: any[] } | null>(null)
  const [calculando, setCalculando] = useState(false)
  const { datos, error } = useVelas([ticker])
  const velas = datos?.[ticker]
  const def = ESTRATEGIAS[lab.estrategia]
  const etX = def.params.find((p) => p.clave === lab.px.clave)?.etiqueta ?? lab.px.clave
  const etY = def.params.find((p) => p.clave === lab.py.clave)?.etiqueta ?? lab.py.clave
  const opc = useMemo(() => ({ ...OPCIONES_BASE, ...lab.opciones }), [lab.opciones])
  const ejes = useMemo(
    () => ({ px: { clave: lab.px.clave, valores: rango(lab.px.min, lab.px.max, lab.px.paso) }, py: { clave: lab.py.clave, valores: rango(lab.py.min, lab.py.max, lab.py.paso) } }),
    [lab.px, lab.py],
  )

  const anios: [number, number] | null = velas ? [anio(velas[0].t) + 3, anio(velas[velas.length - 1].t) - 1] : null
  const corte = anios ? Math.min(Math.max(corteAnio, anios[0]), anios[1]) : corteAnio
  const tCorte = Date.UTC(corte, 0, 1)

  const grids = useMemo(() => {
    if (!velas) return null
    const base = paramsPorDefecto(lab.estrategia)
    return {
      is: rejilla(velas, lab.estrategia, base, ejes.px, ejes.py, { ...opc, hasta: tCorte }, 'sharpe'),
      oos: rejilla(velas, lab.estrategia, base, ejes.px, ejes.py, { ...opc, desde: tCorte }, 'sharpe'),
    }
  }, [velas, lab.estrategia, ejes, opc, tCorte])

  const ctx = useMemo(() => ({ ticker, corteAnio: corte, is: grids?.is ?? null, oos: grids?.oos ?? null, seleccion: sel, wf }), [ticker, corte, grids, sel, wf])

  const ejecutarWF = () => {
    if (!velas) return
    setCalculando(true)
    setTimeout(() => {
      const r = walkForward(velas, lab.estrategia, paramsPorDefecto(lab.estrategia), ejes.px, ejes.py, opc, 'sharpe', 3)
      setWf(r)
      setCalculando(false)
    }, 20)
  }

  const mejorIS = grids ? posMax(grids.is) : { ix: 0, iy: 0 }
  const rangoOOS = (() => {
    if (!grids || !sel) return null
    const v = grids.oos.valores[sel.iy][sel.ix]
    const todos = grids.oos.valores.flat().sort((a, b) => b - a)
    return { puesto: todos.indexOf(v) + 1, total: todos.length }
  })()

  return (
    <div className="space-y-4">
      <Retos labId={lab.id} retos={lab.retos} ctx={ctx} />
      <Panel titulo="Configuración">
        <div className="grid md:grid-cols-3 gap-4">
          <Selector
            etiqueta="Activo"
            valor={ticker}
            opciones={lab.activos.map((a) => ({ v: a, e: ACTIVOS_CURSO[a] ?? a }))}
            onChange={(t) => {
              setTicker(t)
              setSel(null)
              setWf(null)
            }}
          />
          {anios && <Deslizador etiqueta="Fuera de muestra desde" valor={corte} min={anios[0]} max={anios[1]} paso={1} onChange={(v) => { setCorteAnio(v); setSel(null) }} />}
          <p className="text-xs text-gray-500 self-center">
            {def.nombre} · stop {opc.stopAtr} ATR · costes {(opc.comisionPct + opc.slippagePct).toFixed(2)}%/lado · métrica: Sharpe. Clic en una celda para elegirla.
          </p>
        </div>
      </Panel>
      {!grids ? (
        <Cargando error={error} />
      ) : (
        <>
          <Panel>
            <div className="grid xl:grid-cols-2 gap-6">
              <Mapa titulo={`Dentro de muestra (hasta ${corte - 1})`} g={grids.is} etX={etX} etY={etY} sel={sel} mejor={mejorIS} onSel={setSel} />
              <Mapa titulo={`Fuera de muestra (${corte} en adelante)`} g={grids.oos} etX={etX} etY={etY} sel={sel} mejor={mejorIS} onSel={setSel} />
            </div>
            <p className="text-xs text-gray-500 mt-3">★ = mejor celda dentro de muestra, marcada en los dos mapas para ver qué fue de ella.</p>
            {sel && rangoOOS && (
              <div className="mt-3 text-sm text-gray-200 bg-gray-950/60 border border-gray-800 rounded-lg p-3">
                Elegida: {etX} {grids.is.xs[sel.ix]}, {etY} {grids.is.ys[sel.iy]} · Sharpe IS <strong>{num(grids.is.valores[sel.iy][sel.ix])}</strong> → OOS{' '}
                <strong>{num(grids.oos.valores[sel.iy][sel.ix])}</strong> · puesto {rangoOOS.puesto} de {rangoOOS.total} fuera de muestra
              </div>
            )}
          </Panel>
          <Panel
            titulo="Walk-forward (3 años de entreno, 1 de operación)"
            derecha={
              <button onClick={ejecutarWF} disabled={calculando} className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm text-white">
                {calculando ? 'Calculando…' : wf ? 'Recalcular' : 'Ejecutar'}
              </button>
            }
          >
            {!wf ? (
              <p className="text-sm text-gray-400">Cada año elige la mejor celda con los tres anteriores y la opera sin tocarla. Solo cuenta lo operado fuera de muestra.</p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <div className="bg-gray-950/60 border border-gray-800 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Sharpe walk-forward</p>
                    <p className="text-lg font-semibold text-white">{num(wf.metricas.sharpe)}</p>
                  </div>
                  <div className="bg-gray-950/60 border border-gray-800 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Mejor Sharpe IS (★)</p>
                    <p className="text-lg font-semibold text-white">{num(grids.is.valores[mejorIS.iy][mejorIS.ix])}</p>
                  </div>
                  <div className="bg-gray-950/60 border border-gray-800 rounded-lg p-3">
                    <p className="text-xs text-gray-500">CAGR walk-forward</p>
                    <p className="text-lg font-semibold text-white">{pct(wf.metricas.cagrPct)}</p>
                  </div>
                  <div className="bg-gray-950/60 border border-gray-800 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Máx. drawdown</p>
                    <p className="text-lg font-semibold text-red-300">{pct(-wf.metricas.maxDdPct)}</p>
                  </div>
                </div>
                <GraficoCurva serie={wf.curva.map((p) => ({ t: p.t, estrategia: p.e }))} />
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-gray-500 uppercase border-b border-gray-800">
                        <th className="text-left py-1.5 font-medium">Año operado</th>
                        <th className="text-left py-1.5 font-medium">Parámetros elegidos</th>
                        <th className="text-right py-1.5 font-medium">Sharpe entreno</th>
                        <th className="text-right py-1.5 font-medium">Sharpe operado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wf.ventanas.map((v) => (
                        <tr key={v.testDesde} className="border-b border-gray-800/50">
                          <td className="py-1.5 text-gray-300">{anio(v.testDesde)}</td>
                          <td className="py-1.5 text-gray-400">{Object.entries(v.elegido).map(([k, x]) => `${k} ${x}`).join(' · ')}</td>
                          <td className="py-1.5 text-right tabular-nums text-gray-300">{num(v.metricaIS)}</td>
                          <td className={`py-1.5 text-right tabular-nums ${v.metricaOOS >= 0 ? 'text-green-400' : 'text-red-400'}`}>{num(v.metricaOOS)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-gray-500">Fíjate en cuánto cambian los parámetros elegidos de un año a otro: esa inestabilidad es información sobre la robustez.</p>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
