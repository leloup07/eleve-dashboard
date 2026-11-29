'use client'

import { Fragment, ReactNode, useEffect, useMemo } from 'react'
import { ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { ESTRATEGIAS, type Metricas, type Opciones, type Operacion } from '@/lib/curso/motor'
import { ACTIVOS_CURSO } from '@/lib/curso/activos'
import type { Control, Reto } from '@/lib/curso/contenido'
import { useProgreso } from '@/lib/curso/progreso'

// ───────────────────────── formato ─────────────────────────

export const num = (x: number | null | undefined, d = 2) =>
  x == null || !isFinite(x) ? (x === Infinity ? '∞' : '—') : x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })
export const pct = (x: number | null | undefined, d = 1) => (x == null || !isFinite(x) ? '—' : `${num(x, d)}%`)
export const fecha = (t: number) => new Date(t).toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
export const anio = (t: number) => new Date(t).getUTCFullYear()

// ───────────────────────── texto de lecciones ─────────────────────────

function enLinea(s: string): ReactNode[] {
  const partes = s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
  return partes.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={i} className="text-white">{p.slice(2, -2)}</strong>
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>
    return <Fragment key={i}>{p}</Fragment>
  })
}

export function Texto({ texto }: { texto: string }) {
  const bloques: ReactNode[] = []
  const lineas = texto.split('\n')
  let i = 0
  let k = 0
  while (i < lineas.length) {
    const l = lineas[i]
    if (l.trim() === '') {
      i++
      continue
    }
    if (l.startsWith('~~~')) {
      const cuerpo: string[] = []
      i++
      while (i < lineas.length && !lineas[i].startsWith('~~~')) cuerpo.push(lineas[i++])
      i++
      bloques.push(
        <pre key={k++} className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-blue-200 overflow-x-auto font-mono leading-relaxed">
          {cuerpo.join('\n')}
        </pre>,
      )
      continue
    }
    if (l.startsWith('### ')) {
      bloques.push(<h3 key={k++} className="text-lg font-semibold text-white pt-2">{enLinea(l.slice(4))}</h3>)
      i++
      continue
    }
    if (l.startsWith('> ')) {
      const cuerpo: string[] = []
      while (i < lineas.length && lineas[i].startsWith('> ')) cuerpo.push(lineas[i++].slice(2))
      bloques.push(
        <div key={k++} className="border-l-4 border-blue-500 bg-blue-950/30 rounded-r-lg px-4 py-3 text-sm text-blue-100">
          {enLinea(cuerpo.join(' '))}
        </div>,
      )
      continue
    }
    if (/^- /.test(l) || /^\d+\. /.test(l)) {
      const ordenada = /^\d+\. /.test(l)
      const items: string[] = []
      while (i < lineas.length && (ordenada ? /^\d+\. /.test(lineas[i]) : /^- /.test(lineas[i])))
        items.push(lineas[i++].replace(ordenada ? /^\d+\. / : /^- /, ''))
      const Lista = ordenada ? 'ol' : 'ul'
      bloques.push(
        <Lista key={k++} className={`${ordenada ? 'list-decimal' : 'list-disc'} pl-6 space-y-1.5 text-gray-300`}>
          {items.map((it, j) => (
            <li key={j}>{enLinea(it)}</li>
          ))}
        </Lista>,
      )
      continue
    }
    const parrafo: string[] = []
    while (i < lineas.length && lineas[i].trim() !== '' && !/^(### |> |- |\d+\. |~~~)/.test(lineas[i])) parrafo.push(lineas[i++])
    bloques.push(<p key={k++} className="text-gray-300 leading-relaxed">{enLinea(parrafo.join(' '))}</p>)
  }
  return <div className="space-y-4">{bloques}</div>
}

// ───────────────────────── piezas de interfaz ─────────────────────────

export function Panel({ titulo, children, derecha }: { titulo?: string; children: ReactNode; derecha?: ReactNode }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 md:p-5">
      {(titulo || derecha) && (
        <div className="flex items-center justify-between gap-3 mb-3">
          {titulo && <h3 className="text-white font-semibold">{titulo}</h3>}
          {derecha}
        </div>
      )}
      {children}
    </div>
  )
}

export function Cargando({ error }: { error?: string | null }) {
  if (error)
    return (
      <div className="bg-red-950/40 border border-red-800 rounded-lg p-4 text-sm text-red-200">
        No se pudieron cargar las velas: {error}. La ruta /api/curso/velas lee de Yahoo; vuelve a intentarlo en un minuto.
      </div>
    )
  return <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-sm text-gray-400 animate-pulse">Cargando velas diarias reales…</div>
}

const tono = (x: number | null | undefined, umbral = 0) =>
  x == null || !isFinite(x) ? 'text-white' : x > umbral ? 'text-green-400' : 'text-red-400'

export function TablaMetricas({ m, bh, referencia: r }: { m: Metricas; bh?: Metricas; referencia?: Metricas | null }) {
  const filas: { e: string; f: (x: Metricas) => string; t?: (x: Metricas) => string; soloEst?: boolean }[] = [
    { e: 'CAGR', f: (x) => pct(x.cagrPct), t: (x) => tono(x.cagrPct) },
    { e: 'Máx. drawdown', f: (x) => pct(-x.maxDdPct), t: () => 'text-red-300' },
    { e: 'Sharpe', f: (x) => num(x.sharpe), t: (x) => tono(x.sharpe) },
    { e: 'MAR (CAGR/DD)', f: (x) => num(x.mar) },
    { e: 'Drawdown más largo', f: (x) => `${num(x.ddMasLargoDias, 0)} d` },
    { e: 'Operaciones', f: (x) => num(x.operaciones, 0), soloEst: true },
    { e: 'Acierto', f: (x) => pct(x.aciertoPct), soloEst: true },
    { e: 'Profit factor', f: (x) => num(x.profitFactor), t: (x) => tono(x.profitFactor, 1), soloEst: true },
    { e: 'PF sin la mejor', f: (x) => num(x.pfSinMejor), t: (x) => tono(x.pfSinMejor, 1), soloEst: true },
    { e: 'Payoff (G/P)', f: (x) => num(x.payoff), soloEst: true },
    { e: 'Expectativa / op.', f: (x) => pct(x.expectativaPct, 2), t: (x) => tono(x.expectativaPct), soloEst: true },
    { e: 'R medio', f: (x) => num(x.rMedio), soloEst: true },
    { e: 'Exposición', f: (x) => pct(x.exposicionPct, 0), soloEst: true },
    { e: 'Costes pagados', f: (x) => `${num(x.costesTotales, 0)} €`, soloEst: true },
  ]
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs uppercase text-gray-500 border-b border-gray-800">
            <th className="text-left py-2 font-medium">Métrica</th>
            <th className="text-right py-2 font-medium">Estrategia</th>
            {r && <th className="text-right py-2 font-medium">Referencia</th>}
            {bh && <th className="text-right py-2 font-medium">Comprar y mantener</th>}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.e} className="border-b border-gray-800/60">
              <td className="py-1.5 text-gray-400">{f.e}</td>
              <td className={`py-1.5 text-right tabular-nums font-medium ${f.t ? f.t(m) : 'text-white'}`}>{f.f(m)}</td>
              {r && <td className="py-1.5 text-right tabular-nums text-amber-200/90">{f.f(r)}</td>}
              {bh && <td className="py-1.5 text-right tabular-nums text-gray-400">{f.soloEst ? '' : f.f(bh)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Reduce una serie a ~n puntos para que el gráfico no pinte 4.000 velas. */
export function reducir<T>(x: T[], n = 500): T[] {
  if (x.length <= n) return x
  const paso = x.length / n
  const out: T[] = []
  for (let i = 0; i < n; i++) out.push(x[Math.floor(i * paso)])
  out.push(x[x.length - 1])
  return out
}

export function GraficoCurva({
  serie,
  log = true,
}: {
  serie: { t: number; estrategia: number; bh?: number; referencia?: number; dd?: number }[]
  log?: boolean
}) {
  const datos = useMemo(() => reducir(serie).map((p) => ({ ...p, ddNeg: p.dd != null ? -p.dd * 100 : undefined })), [serie])
  const hayRef = datos.some((d) => d.referencia != null)
  const hayBh = datos.some((d) => d.bh != null)
  return (
    <div className="space-y-2">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={datos} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#1f2937" vertical={false} />
            <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(t) => String(anio(t))} stroke="#6b7280" fontSize={11} />
            <YAxis
              scale={log ? 'log' : 'auto'}
              domain={['auto', 'auto']}
              stroke="#6b7280"
              fontSize={11}
              width={60}
              tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)))}
              allowDataOverflow
            />
            <Tooltip
              contentStyle={{ background: '#111827', border: '1px solid #374151', fontSize: 12 }}
              labelFormatter={(t) => fecha(Number(t))}
              formatter={(v: number, n: string) => [`${num(v, 0)} €`, n]}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {hayBh && <Line dataKey="bh" name="Comprar y mantener" stroke="#6b7280" dot={false} strokeWidth={1.2} isAnimationActive={false} />}
            {hayRef && <Line dataKey="referencia" name="Referencia" stroke="#f59e0b" dot={false} strokeWidth={1.3} strokeDasharray="4 3" isAnimationActive={false} />}
            <Line dataKey="estrategia" name="Estrategia" stroke="#60a5fa" dot={false} strokeWidth={1.8} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {datos.some((d) => d.ddNeg != null) && (
        <div className="h-24">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={datos} margin={{ top: 0, right: 10, left: 0, bottom: 0 }}>
              <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} hide />
              <YAxis stroke="#6b7280" fontSize={11} width={60} tickFormatter={(v) => `${Math.round(v)}%`} />
              <Tooltip
                contentStyle={{ background: '#111827', border: '1px solid #374151', fontSize: 12 }}
                labelFormatter={(t) => fecha(Number(t))}
                formatter={(v: number) => [`${num(v, 1)}%`, 'Drawdown']}
              />
              <Area dataKey="ddNeg" stroke="#f87171" fill="#7f1d1d" fillOpacity={0.6} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="text-xs text-gray-500">{log ? 'Escala logarítmica: la misma distancia vertical es el mismo % de cambio.' : ''}</p>
    </div>
  )
}

export function TablaOperaciones({ ops }: { ops: Operacion[] }) {
  const ordenadas = useMemo(() => [...ops].sort((a, b) => b.tEntrada - a.tEntrada), [ops])
  if (!ops.length) return <p className="text-sm text-gray-500">Sin operaciones.</p>
  const mejor = Math.max(...ops.map((o) => o.pnl))
  const peor = Math.min(...ops.map((o) => o.pnl))
  return (
    <div className="max-h-80 overflow-y-auto">
      <table className="w-full text-xs md:text-sm">
        <thead className="sticky top-0 bg-gray-900">
          <tr className="text-gray-500 uppercase text-xs border-b border-gray-800">
            <th className="text-left py-2 font-medium">Entrada</th>
            <th className="text-right py-2 font-medium">Días</th>
            <th className="text-right py-2 font-medium">% capital</th>
            <th className="text-right py-2 font-medium">R</th>
            <th className="text-left py-2 pl-3 font-medium">Salida</th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((o, i) => (
            <tr key={i} className={`border-b border-gray-800/50 ${ops.length > 1 && o.pnl === mejor ? 'bg-green-950/40' : ops.length > 1 && o.pnl === peor ? 'bg-red-950/40' : ''}`}>
              <td className="py-1.5 text-gray-300">{fecha(o.tEntrada)}</td>
              <td className="py-1.5 text-right text-gray-400 tabular-nums">{o.dias}</td>
              <td className={`py-1.5 text-right tabular-nums ${o.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>{pct(o.retorno * 100, 2)}</td>
              <td className="py-1.5 text-right tabular-nums text-gray-300">{o.r == null ? '—' : num(o.r)}</td>
              <td className="py-1.5 pl-3 text-gray-400">
                {o.motivo}
                {o.hueco && <span className="ml-1 text-amber-400">· hueco</span>}
                {ops.length > 1 && o.pnl === mejor && <span className="ml-1 text-green-400">· mejor</span>}
                {ops.length > 1 && o.pnl === peor && <span className="ml-1 text-red-400">· peor</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ───────────────────────── retos ─────────────────────────

export function Retos<C>({ labId, retos, ctx }: { labId: string; retos: Reto<C>[]; ctx: C }) {
  const { progreso, marcarReto } = useProgreso()
  // Los retos se marcan solos en cuanto el estado del laboratorio los cumple,
  // y se quedan marcados: el reto es haberlo conseguido, no mantenerlo.
  useEffect(() => {
    for (const r of retos) {
      const clave = `${labId}:${r.id}`
      if (progreso.retos[clave]) continue
      let ok = false
      try {
        ok = r.comprobar(ctx)
      } catch {
        ok = false
      }
      if (ok) marcarReto(clave)
    }
  }, [ctx, retos, labId, progreso.retos, marcarReto])
  const hechos = retos.filter((r) => progreso.retos[`${labId}:${r.id}`]).length
  return (
    <Panel titulo="Retos" derecha={<span className="text-xs text-gray-400">{hechos}/{retos.length} completados</span>}>
      <ol className="space-y-3">
        {retos.map((r, i) => {
          const hecho = !!progreso.retos[`${labId}:${r.id}`]
          return (
            <li key={r.id} className={`flex gap-3 text-sm ${hecho ? 'text-green-200' : 'text-gray-200'}`}>
              <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${hecho ? 'bg-green-600 text-white' : 'bg-gray-800 text-gray-400'}`}>
                {hecho ? '✓' : i + 1}
              </span>
              <div>
                <p>{r.enunciado}</p>
                {r.pista && !hecho && (
                  <details className="mt-1">
                    <summary className="text-xs text-blue-400 cursor-pointer">Pista</summary>
                    <p className="text-xs text-gray-400 mt-1">{r.pista}</p>
                  </details>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}

// ───────────────────────── controles ─────────────────────────

const campo = 'bg-gray-800 border border-gray-700 rounded-md px-2 py-1.5 text-sm text-white focus:outline-none focus:border-blue-500'

export function Selector({ etiqueta, valor, opciones, onChange }: { etiqueta: string; valor: string; opciones: { v: string; e: string }[]; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="block text-xs text-gray-400 mb-1">{etiqueta}</span>
      <select value={valor} onChange={(e) => onChange(e.target.value)} className={`${campo} w-full`}>
        {opciones.map((o) => (
          <option key={o.v} value={o.v}>
            {o.e}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Deslizador({ etiqueta, valor, min, max, paso, onChange, sufijo = '' }: { etiqueta: string; valor: number; min: number; max: number; paso: number; onChange: (v: number) => void; sufijo?: string }) {
  const decimales = paso < 1 ? String(paso).split('.')[1]?.length ?? 2 : 0
  return (
    <label className="block">
      <span className="flex justify-between text-xs text-gray-400 mb-1">
        <span>{etiqueta}</span>
        <span className="text-white tabular-nums">
          {num(valor, decimales)}
          {sufijo}
        </span>
      </span>
      <input type="range" min={min} max={max} step={paso} value={valor} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-blue-500" />
    </label>
  )
}

export function ControlesEstrategia({
  activos,
  estrategias,
  ticker,
  estrategia,
  params,
  onTicker,
  onEstrategia,
  onParam,
  sinActivo = false,
}: {
  sinActivo?: boolean
  activos: string[]
  estrategias: string[]
  ticker: string
  estrategia: string
  params: Record<string, number>
  onTicker: (t: string) => void
  onEstrategia: (e: string) => void
  onParam: (k: string, v: number) => void
}) {
  const def = ESTRATEGIAS[estrategia]
  return (
    <div className="space-y-3">
      <div className={sinActivo ? '' : 'grid grid-cols-2 gap-3'}>
        {!sinActivo && <Selector etiqueta="Activo" valor={ticker} opciones={activos.map((a) => ({ v: a, e: ACTIVOS_CURSO[a] ?? a }))} onChange={onTicker} />}
        <Selector etiqueta="Regla" valor={estrategia} opciones={estrategias.map((e) => ({ v: e, e: ESTRATEGIAS[e].nombre }))} onChange={onEstrategia} />
      </div>
      <p className="text-xs text-gray-500">{def.descripcion}</p>
      {def.params.map((p) => (
        <Deslizador key={p.clave} etiqueta={p.etiqueta} valor={params[p.clave] ?? p.def} min={p.min} max={p.max} paso={p.paso} onChange={(v) => onParam(p.clave, v)} />
      ))}
    </div>
  )
}

export function ControlesOpciones({
  controles,
  opc,
  onChange,
  rangoAnios,
}: {
  controles: Control[]
  opc: Opciones
  onChange: (o: Partial<Opciones>) => void
  rangoAnios?: [number, number]
}) {
  const desdeAnio = opc.desde ? anio(opc.desde) : rangoAnios?.[0]
  const hastaAnio = opc.hasta ? anio(opc.hasta) - 1 : rangoAnios?.[1]
  return (
    <div className="space-y-3">
      {controles.includes('ejecucion') && (
        <Selector
          etiqueta="Ejecución"
          valor={opc.ejecucion}
          onChange={(v) => onChange({ ejecucion: v as Opciones['ejecucion'] })}
          opciones={[
            { v: 'siguiente_apertura', e: 'Real: señal al cierre, orden en la apertura siguiente' },
            { v: 'mismo_cierre', e: 'Look-ahead leve: al cierre de la vela de señal' },
            { v: 'misma_apertura', e: 'Look-ahead grave: en la apertura de la vela de señal' },
          ]}
        />
      )}
      {controles.includes('costes') && (
        <div className="grid grid-cols-2 gap-3">
          <Deslizador etiqueta="Comisión por lado" valor={opc.comisionPct} min={0} max={1} paso={0.01} sufijo="%" onChange={(v) => onChange({ comisionPct: v })} />
          <Deslizador etiqueta="Slippage por lado" valor={opc.slippagePct} min={0} max={0.5} paso={0.01} sufijo="%" onChange={(v) => onChange({ slippagePct: v })} />
        </div>
      )}
      {controles.includes('stops') && (
        <div className="grid grid-cols-2 gap-3">
          <Deslizador etiqueta="Stop inicial (0 = sin)" valor={opc.stopAtr} min={0} max={6} paso={0.5} sufijo=" ATR" onChange={(v) => onChange({ stopAtr: v })} />
          <Deslizador etiqueta="Trailing (0 = sin)" valor={opc.trailingAtr} min={0} max={8} paso={0.5} sufijo=" ATR" onChange={(v) => onChange({ trailingAtr: v })} />
        </div>
      )}
      {controles.includes('sizing') && (
        <div className="space-y-3">
          <Selector
            etiqueta="Tamaño de posición"
            valor={opc.sizing}
            onChange={(v) => onChange({ sizing: v as Opciones['sizing'] })}
            opciones={[
              { v: 'todo', e: '100% del capital' },
              { v: 'riesgo', e: 'Riesgo fijo por operación (requiere stop)' },
              { v: 'vol', e: 'Volatilidad objetivo' },
            ]}
          />
          {opc.sizing === 'riesgo' && <Deslizador etiqueta="Riesgo por operación" valor={opc.riesgoPct} min={0.25} max={10} paso={0.25} sufijo="%" onChange={(v) => onChange({ riesgoPct: v })} />}
          {opc.sizing === 'vol' && <Deslizador etiqueta="Volatilidad objetivo anual" valor={opc.volObjetivoPct} min={5} max={60} paso={5} sufijo="%" onChange={(v) => onChange({ volObjetivoPct: v })} />}
        </div>
      )}
      {controles.includes('periodo') && rangoAnios && (
        <div className="grid grid-cols-2 gap-3">
          <Deslizador
            etiqueta="Desde"
            valor={desdeAnio ?? rangoAnios[0]}
            min={rangoAnios[0]}
            max={rangoAnios[1]}
            paso={1}
            onChange={(v) => onChange({ desde: v <= rangoAnios[0] ? undefined : Date.UTC(v, 0, 1) })}
          />
          <Deslizador
            etiqueta="Hasta (incluido)"
            valor={hastaAnio ?? rangoAnios[1]}
            min={rangoAnios[0]}
            max={rangoAnios[1]}
            paso={1}
            onChange={(v) => onChange({ hasta: v >= rangoAnios[1] ? undefined : Date.UTC(v + 1, 0, 1) })}
          />
        </div>
      )}
    </div>
  )
}

export function Avisos({ avisos }: { avisos: string[] }) {
  if (!avisos.length) return null
  return (
    <div className="space-y-2">
      {avisos.map((a) => (
        <div key={a} className="bg-amber-950/40 border border-amber-800 rounded-lg px-3 py-2 text-xs text-amber-200">
          {a}
        </div>
      ))}
    </div>
  )
}
