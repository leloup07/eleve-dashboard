'use client'

import { useMemo, useState } from 'react'
import { cartera, correlaciones, paramsPorDefecto, OPCIONES_BASE, type Metricas } from '@/lib/curso/motor'
import { useVelas } from '@/lib/curso/datos'
import { ACTIVOS_CURSO } from '@/lib/curso/activos'
import type { Lab } from '@/lib/curso/contenido'
import { Cargando, ControlesEstrategia, GraficoCurva, Panel, Retos, fecha, num, pct } from './comun'

type LabC = Extract<Lab, { tipo: 'cartera' }>

export function LabCartera({ lab }: { lab: LabC }) {
  const [activos, setActivos] = useState<string[]>(lab.inicialActivos)
  const [estrategia, setEstrategia] = useState(lab.estrategias[0])
  const [params, setParams] = useState<Record<string, number>>(paramsPorDefecto(lab.estrategias[0]))
  const ordenados = useMemo(() => lab.activos.filter((a) => activos.includes(a)), [lab.activos, activos])
  const { datos, error } = useVelas(ordenados)

  const res = useMemo(() => {
    if (!datos || ordenados.some((a) => !datos[a]) || !ordenados.length) return null
    const sub = Object.fromEntries(ordenados.map((a) => [a, datos[a]]))
    const c = cartera(sub, estrategia, params, OPCIONES_BASE)
    const corr = correlaciones(sub, c.desde)
    const individuales: Record<string, Metricas> = Object.fromEntries(ordenados.map((a) => [a, c.porActivo[a].metricas]))
    return { c, corr, individuales }
  }, [datos, ordenados, estrategia, params])

  const ctx = useMemo(
    () => ({ activos: ordenados, estrategia, metricas: res?.c.metricas ?? null, individuales: res?.individuales ?? {}, corr: res?.corr ?? null }),
    [ordenados, estrategia, res],
  )

  const alternar = (a: string) => setActivos((x) => (x.includes(a) ? (x.length > 1 ? x.filter((y) => y !== a) : x) : [...x, a]))

  return (
    <div className="space-y-4">
      <Retos labId={lab.id} retos={lab.retos} ctx={ctx} />
      <div className="grid lg:grid-cols-[320px_1fr] gap-4">
        <Panel titulo="Cartera">
          <div className="space-y-4">
            <div>
              <p className="text-xs text-gray-400 mb-2">Activos (partes iguales, sin rebalanceo)</p>
              <div className="flex flex-wrap gap-2">
                {lab.activos.map((a) => (
                  <button
                    key={a}
                    onClick={() => alternar(a)}
                    className={`px-2.5 py-1 rounded-md text-xs border ${activos.includes(a) ? 'bg-blue-600 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-300'}`}
                    title={ACTIVOS_CURSO[a]}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
            <div className="border-t border-gray-800 pt-4">
              <ControlesEstrategia
                sinActivo
                activos={[ordenados[0]]}
                estrategias={lab.estrategias}
                ticker={ordenados[0]}
                estrategia={estrategia}
                params={params}
                onTicker={() => {}}
                onEstrategia={(e) => {
                  setEstrategia(e)
                  setParams(paramsPorDefecto(e))
                }}
                onParam={(k, v) => setParams((p) => ({ ...p, [k]: v }))}
              />
              <p className="text-xs text-gray-500 mt-2">La misma regla y los mismos parámetros en todos los activos. Costes: 0,15% por lado.</p>
            </div>
          </div>
        </Panel>
        <div className="space-y-4 min-w-0">
          {!res ? (
            <Cargando error={error} />
          ) : (
            <>
              <Panel titulo={`Cartera desde ${fecha(res.c.desde)}`}>
                <GraficoCurva serie={res.c.curva.map((p) => ({ t: p.t, estrategia: p.e, bh: p.bh }))} />
              </Panel>
              <Panel titulo="Cartera frente a sus componentes">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs uppercase text-gray-500 border-b border-gray-800">
                        <th className="text-left py-2 font-medium">Componente</th>
                        <th className="text-right py-2 font-medium">CAGR</th>
                        <th className="text-right py-2 font-medium">Máx. DD</th>
                        <th className="text-right py-2 font-medium">Sharpe</th>
                        <th className="text-right py-2 font-medium">MAR</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-gray-800 bg-blue-950/30">
                        <td className="py-1.5 text-white font-medium">Cartera</td>
                        <td className="py-1.5 text-right tabular-nums text-white">{pct(res.c.metricas.cagrPct)}</td>
                        <td className="py-1.5 text-right tabular-nums text-red-300">{pct(-res.c.metricas.maxDdPct)}</td>
                        <td className="py-1.5 text-right tabular-nums text-white">{num(res.c.metricas.sharpe)}</td>
                        <td className="py-1.5 text-right tabular-nums text-white">{num(res.c.metricas.mar)}</td>
                      </tr>
                      <tr className="border-b border-gray-800">
                        <td className="py-1.5 text-gray-400">Cartera comprar y mantener</td>
                        <td className="py-1.5 text-right tabular-nums text-gray-400">{pct(res.c.metricasBH.cagrPct)}</td>
                        <td className="py-1.5 text-right tabular-nums text-gray-400">{pct(-res.c.metricasBH.maxDdPct)}</td>
                        <td className="py-1.5 text-right tabular-nums text-gray-400">{num(res.c.metricasBH.sharpe)}</td>
                        <td className="py-1.5 text-right tabular-nums text-gray-400">{num(res.c.metricasBH.mar)}</td>
                      </tr>
                      {ordenados.map((a) => {
                        const m = res.individuales[a]
                        return (
                          <tr key={a} className="border-b border-gray-800/50">
                            <td className="py-1.5 text-gray-300">{ACTIVOS_CURSO[a]}</td>
                            <td className="py-1.5 text-right tabular-nums text-gray-300">{pct(m.cagrPct)}</td>
                            <td className="py-1.5 text-right tabular-nums text-gray-300">{pct(-m.maxDdPct)}</td>
                            <td className="py-1.5 text-right tabular-nums text-gray-300">{num(m.sharpe)}</td>
                            <td className="py-1.5 text-right tabular-nums text-gray-300">{num(m.mar)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-gray-500 mt-2">Las métricas de cada componente son sobre su propia sub-cuenta, en el mismo periodo que la cartera.</p>
              </Panel>
              <Panel titulo="Correlación de retornos diarios (mismo periodo)">
                <div className="overflow-x-auto">
                  <table className="text-xs tabular-nums border-separate" style={{ borderSpacing: 3 }}>
                    <thead>
                      <tr>
                        <th />
                        {res.corr.tickers.map((t) => (
                          <th key={t} className="text-gray-400 font-normal px-1">{t}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {res.corr.tickers.map((t, i) => (
                        <tr key={t}>
                          <td className="text-gray-400 pr-2">{t}</td>
                          {res.corr.matriz[i].map((v, j) => (
                            <td
                              key={j}
                              className="w-14 h-8 text-center rounded text-white"
                              style={{ background: !isFinite(v) ? '#1f2937' : v >= 0 ? `rgba(239,68,68,${0.1 + 0.7 * v})` : `rgba(34,197,94,${0.1 + 0.7 * -v})` }}
                            >
                              {num(v)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-gray-500 mt-2">Rojo: se mueven juntos (diversifican poco). Verde: se mueven en sentido contrario.</p>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
