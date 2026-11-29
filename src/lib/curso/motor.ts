/**
 * Motor de backtest del Curso ELEVE.
 *
 * Está escrito para enseñar, no para operar: corre en el navegador sobre velas
 * diarias reales y responde en milisegundos, para que cada reto se pueda
 * resolver moviendo un parámetro y mirando qué pasa. NO sustituye a
 * scripts/backtest.py del worker, que es el que replaya las reglas de
 * producción. Aquí no hay nada que se despliegue ni que toque Redis.
 *
 * Reglas de honestidad que el motor respeta siempre:
 *  - Causalidad: la señal se calcula con la vela CERRADA i y se ejecuta en la
 *    apertura de i+1. El modo 'mismo_cierre' existe solo para enseñar cuánto
 *    infla los resultados el look-ahead; está marcado como tal en la interfaz.
 *  - Stops con hueco: si la vela abre ya al otro lado del stop, se rellena en
 *    la apertura (peor que el stop), no al precio pedido.
 *  - Costes por lado: comisión sobre nocional y slippage adverso en el precio.
 *  - Solo largos, una posición por activo, sin apalancamiento.
 */

export interface Vela {
  t: number // ms UTC de la vela
  o: number
  h: number
  l: number
  c: number
  v: number
}

// ───────────────────────── Indicadores (todos causales) ─────────────────────────

export function sma(x: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(x.length).fill(null)
  if (n <= 0) return out
  let suma = 0
  for (let i = 0; i < x.length; i++) {
    suma += x[i]
    if (i >= n) suma -= x[i - n]
    if (i >= n - 1) out[i] = suma / n
  }
  return out
}

/** RSI de Wilder. */
export function rsi(c: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(c.length).fill(null)
  if (c.length <= n) return out
  let g = 0
  let p = 0
  for (let i = 1; i <= n; i++) {
    const d = c[i] - c[i - 1]
    if (d > 0) g += d
    else p -= d
  }
  g /= n
  p /= n
  out[n] = p === 0 ? 100 : 100 - 100 / (1 + g / p)
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1]
    g = (g * (n - 1) + Math.max(d, 0)) / n
    p = (p * (n - 1) + Math.max(-d, 0)) / n
    out[i] = p === 0 ? 100 : 100 - 100 / (1 + g / p)
  }
  return out
}

/** ATR de Wilder sobre el True Range. */
export function atr(v: Vela[], n = 14): (number | null)[] {
  const out: (number | null)[] = new Array(v.length).fill(null)
  if (v.length <= n) return out
  const tr = v.map((x, i) =>
    i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - v[i - 1].c), Math.abs(x.l - v[i - 1].c)),
  )
  let a = 0
  for (let i = 1; i <= n; i++) a += tr[i]
  a /= n
  out[n] = a
  for (let i = n + 1; i < v.length; i++) {
    a = (a * (n - 1) + tr[i]) / n
    out[i] = a
  }
  return out
}

/** Máximo de las n velas ANTERIORES a i (excluye la propia i). */
export function maxPrevio(x: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(x.length).fill(null)
  for (let i = n; i < x.length; i++) {
    let m = -Infinity
    for (let k = i - n; k < i; k++) if (x[k] > m) m = x[k]
    out[i] = m
  }
  return out
}

export function minPrevio(x: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(x.length).fill(null)
  for (let i = n; i < x.length; i++) {
    let m = Infinity
    for (let k = i - n; k < i; k++) if (x[k] < m) m = x[k]
    out[i] = m
  }
  return out
}

/** Volatilidad realizada anualizada (desv. típica de retornos log de n velas). */
export function volRealizada(c: number[], n: number, periodosAnio: number): (number | null)[] {
  const out: (number | null)[] = new Array(c.length).fill(null)
  for (let i = n; i < c.length; i++) {
    let s = 0
    let s2 = 0
    for (let k = i - n + 1; k <= i; k++) {
      const r = Math.log(c[k] / c[k - 1])
      s += r
      s2 += r * r
    }
    const media = s / n
    const varianza = Math.max(s2 / n - media * media, 0)
    out[i] = Math.sqrt(varianza) * Math.sqrt(periodosAnio)
  }
  return out
}

/** PRNG determinista (mulberry32): mismos parámetros → mismo resultado. */
export function rng(semilla: number) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function periodosPorAnio(t: number[]): number {
  if (t.length < 2) return 252
  const anios = (t[t.length - 1] - t[0]) / (365.25 * 86400000)
  return anios > 0 ? (t.length - 1) / anios : 252
}

// ───────────────────────────── Estrategias ─────────────────────────────

export interface DefParam {
  clave: string
  etiqueta: string
  min: number
  max: number
  paso: number
  def: number
}

export interface Senales {
  entrada: boolean[]
  salida: boolean[]
  inicio: number // primera vela con indicadores válidos
}

export interface DefEstrategia {
  id: string
  nombre: string
  familia: 'referencia' | 'tendencia' | 'reversion' | 'control'
  descripcion: string
  params: DefParam[]
  senales: (v: Vela[], p: Record<string, number>) => Senales
}

const vacio = (n: number) => new Array(n).fill(false) as boolean[]

export const ESTRATEGIAS: Record<string, DefEstrategia> = {
  buy_hold: {
    id: 'buy_hold',
    nombre: 'Comprar y mantener',
    familia: 'referencia',
    descripcion: 'Compra en la primera vela y no vende nunca. Es la vara de medir: si tu sistema no la mejora en retorno ajustado a riesgo, el sistema sobra.',
    params: [],
    senales: (v) => {
      const e = vacio(v.length)
      e.fill(true)
      return { entrada: e, salida: vacio(v.length), inicio: 0 }
    },
  },
  cruce_medias: {
    id: 'cruce_medias',
    nombre: 'Cruce de medias',
    familia: 'tendencia',
    descripcion: 'Dentro mientras la media rápida esté por encima de la lenta; fuera cuando cruce por debajo.',
    params: [
      { clave: 'rapida', etiqueta: 'Media rápida', min: 5, max: 100, paso: 5, def: 20 },
      { clave: 'lenta', etiqueta: 'Media lenta', min: 20, max: 300, paso: 10, def: 100 },
    ],
    senales: (v, p) => {
      const c = v.map((x) => x.c)
      const r = sma(c, p.rapida)
      const l = sma(c, p.lenta)
      const e = vacio(v.length)
      const s = vacio(v.length)
      for (let i = 0; i < v.length; i++) {
        if (r[i] == null || l[i] == null) continue
        e[i] = (r[i] as number) > (l[i] as number)
        s[i] = (r[i] as number) < (l[i] as number)
      }
      return { entrada: e, salida: s, inicio: Math.max(p.rapida, p.lenta) }
    },
  },
  tendencia_sma: {
    id: 'tendencia_sma',
    nombre: 'Filtro de tendencia (precio vs. media)',
    familia: 'tendencia',
    descripcion: 'Dentro si el cierre está por encima de su media de N días; fuera si cierra por debajo. El trend-following más simple que existe.',
    params: [{ clave: 'periodo', etiqueta: 'Media (días)', min: 20, max: 300, paso: 10, def: 200 }],
    senales: (v, p) => {
      const c = v.map((x) => x.c)
      const m = sma(c, p.periodo)
      const e = vacio(v.length)
      const s = vacio(v.length)
      for (let i = 0; i < v.length; i++) {
        if (m[i] == null) continue
        e[i] = c[i] > (m[i] as number)
        s[i] = c[i] < (m[i] as number)
      }
      return { entrada: e, salida: s, inicio: p.periodo }
    },
  },
  donchian: {
    id: 'donchian',
    nombre: 'Ruptura de Donchian',
    familia: 'tendencia',
    descripcion: 'Entra cuando el cierre supera el máximo de las N velas anteriores; sale cuando pierde el mínimo de las M anteriores. Es la familia de crypto_breakout.',
    params: [
      { clave: 'entrada', etiqueta: 'Canal de entrada (días)', min: 5, max: 100, paso: 5, def: 20 },
      { clave: 'salida', etiqueta: 'Canal de salida (días)', min: 5, max: 60, paso: 5, def: 10 },
    ],
    senales: (v, p) => {
      const hi = maxPrevio(v.map((x) => x.h), p.entrada)
      const lo = minPrevio(v.map((x) => x.l), p.salida)
      const e = vacio(v.length)
      const s = vacio(v.length)
      for (let i = 0; i < v.length; i++) {
        if (hi[i] != null) e[i] = v[i].c > (hi[i] as number)
        if (lo[i] != null) s[i] = v[i].c < (lo[i] as number)
      }
      return { entrada: e, salida: s, inicio: Math.max(p.entrada, p.salida) }
    },
  },
  rsi2: {
    id: 'rsi2',
    nombre: 'Reversión RSI-2',
    familia: 'reversion',
    descripcion: 'Compra cuando el RSI corto está muy sobrevendido dentro de una tendencia alcista (cierre sobre la media de filtro) y vende cuando el precio recupera su media corta. Es la idea de index_reversion.',
    params: [
      { clave: 'periodo', etiqueta: 'Periodo RSI', min: 2, max: 14, paso: 1, def: 2 },
      { clave: 'umbral', etiqueta: 'Comprar si RSI <', min: 2, max: 40, paso: 1, def: 10 },
      { clave: 'salidaSma', etiqueta: 'Salir sobre media de', min: 3, max: 20, paso: 1, def: 5 },
      { clave: 'filtroSma', etiqueta: 'Filtro de tendencia (0 = sin filtro)', min: 0, max: 300, paso: 10, def: 200 },
    ],
    senales: (v, p) => {
      const c = v.map((x) => x.c)
      const r = rsi(c, p.periodo)
      const ms = sma(c, p.salidaSma)
      const mf = p.filtroSma > 0 ? sma(c, p.filtroSma) : null
      const e = vacio(v.length)
      const s = vacio(v.length)
      for (let i = 0; i < v.length; i++) {
        const filtroOk = !mf || (mf[i] != null && c[i] > (mf[i] as number))
        if (r[i] != null && filtroOk) e[i] = (r[i] as number) < p.umbral
        if (ms[i] != null) s[i] = c[i] > (ms[i] as number)
      }
      return { entrada: e, salida: s, inicio: Math.max(p.periodo + 1, p.salidaSma, p.filtroSma) }
    },
  },
  aleatoria: {
    id: 'aleatoria',
    nombre: 'Entradas al azar (control)',
    familia: 'control',
    descripcion: 'Cada día sin posición tira una moneda cargada. No sabe nada del mercado. Sirve para medir cuánto del resultado lo ponen las salidas y la deriva del activo, no la entrada.',
    params: [
      { clave: 'prob', etiqueta: 'Probabilidad diaria de entrar (%)', min: 1, max: 50, paso: 1, def: 5 },
      { clave: 'semilla', etiqueta: 'Semilla', min: 1, max: 50, paso: 1, def: 1 },
      { clave: 'dias', etiqueta: 'Salir tras N días (0 = solo stops)', min: 0, max: 60, paso: 1, def: 20 },
    ],
    senales: (v, p) => {
      const azar = rng(p.semilla * 7919)
      const e = vacio(v.length)
      for (let i = 0; i < v.length; i++) e[i] = azar() < p.prob / 100
      return { entrada: e, salida: vacio(v.length), inicio: 15 }
    },
  },
}

export function paramsPorDefecto(id: string): Record<string, number> {
  return Object.fromEntries(ESTRATEGIAS[id].params.map((p) => [p.clave, p.def]))
}

// ───────────────────────────── Motor ─────────────────────────────

export interface Opciones {
  capital: number
  comisionPct: number // % por lado sobre nocional
  slippagePct: number // % por lado, siempre en contra
  ejecucion: 'siguiente_apertura' | 'mismo_cierre' | 'misma_apertura'
  sizing: 'todo' | 'riesgo' | 'vol'
  riesgoPct: number // % del capital arriesgado por operación (sizing 'riesgo')
  volObjetivoPct: number // volatilidad anual objetivo (sizing 'vol')
  stopAtr: number // 0 = sin stop inicial
  trailingAtr: number // 0 = sin trailing (chandelier sobre el máximo desde la entrada)
  maxDias: number // 0 = sin salida por tiempo
  desde?: number // ms; no se abren posiciones antes
  hasta?: number // ms; se cierra todo en la última vela anterior
}

export const OPCIONES_BASE: Opciones = {
  capital: 10000,
  comisionPct: 0.1,
  slippagePct: 0.05,
  ejecucion: 'siguiente_apertura',
  sizing: 'todo',
  riesgoPct: 1,
  volObjetivoPct: 20,
  stopAtr: 0,
  trailingAtr: 0,
  maxDias: 0,
}

export type Motivo = 'señal' | 'stop' | 'trailing' | 'tiempo' | 'fin'

export interface Operacion {
  tEntrada: number
  tSalida: number
  entrada: number // precio de relleno, con slippage
  salida: number
  cantidad: number
  pnl: number // neto de costes
  retorno: number // pnl / capital total al entrar (lo que mueve la curva)
  r: number | null // pnl / riesgo inicial; null si no había stop
  costes: number
  dias: number
  motivo: Motivo
  hueco: boolean
}

export interface PuntoCurva {
  t: number
  equity: number
  bh: number // comprar y mantener sobre el mismo tramo
  dd: number // drawdown de la estrategia (0..1)
}

export interface Metricas {
  operaciones: number
  aciertoPct: number
  ganMedia: number // % medio de las ganadoras (sobre capital)
  perMedia: number // % medio de las perdedoras (sobre capital)
  payoff: number | null
  expectativaPct: number // retorno medio por operación (% del capital)
  rMedio: number | null
  profitFactor: number | null
  pfSinMejor: number | null
  retornoTotalPct: number
  cagrPct: number
  maxDdPct: number
  ddMasLargoDias: number
  sharpe: number
  sortino: number
  mar: number | null // CAGR / maxDD
  exposicionPct: number
  mitadRecientePositiva: boolean
  costesTotales: number
  anios: number
}

export interface Resultado {
  operaciones: Operacion[]
  curva: PuntoCurva[]
  metricas: Metricas
  metricasBH: Metricas
  avisos: string[]
}

function indiceDesde(v: Vela[], t?: number) {
  if (t == null) return 0
  const i = v.findIndex((x) => x.t >= t)
  return i < 0 ? v.length : i
}
function indiceHasta(v: Vela[], t?: number) {
  if (t == null) return v.length
  const i = v.findIndex((x) => x.t >= t)
  return i < 0 ? v.length : i
}

interface Posicion {
  cantidad: number
  precio: number
  base: number
  coste: number // nocional + comisión de entrada
  costesEntrada: number
  stop: number | null
  stopInicial: number | null
  maxDesdeEntrada: number
  iEntrada: number
  tEntrada: number
  capitalEntrada: number
  motivoPendiente?: Motivo
}

export function backtest(
  v: Vela[],
  estrategiaId: string,
  params: Record<string, number>,
  opc: Opciones,
  senalesPrecalculadas?: Senales,
): Resultado {
  const avisos: string[] = []
  const est = ESTRATEGIAS[estrategiaId]
  const sen = senalesPrecalculadas ?? est.senales(v, params)
  const at = atr(v, 14)
  const ppa = periodosPorAnio(v.map((x) => x.t))
  const vol = opc.sizing === 'vol' ? volRealizada(v.map((x) => x.c), 20, ppa) : null
  const com = opc.comisionPct / 100
  const slip = opc.slippagePct / 100
  let sizing = opc.sizing
  if (sizing === 'riesgo' && !(opc.stopAtr > 0)) {
    sizing = 'todo'
    avisos.push('El sizing por riesgo necesita un stop: sin stop ATR se invierte el 100% del capital.')
  }
  if (opc.ejecucion === 'mismo_cierre') {
    avisos.push('Look-ahead leve: se opera al cierre de la misma vela que genera la señal. En real no puedes conocer el cierre y ejecutar a ese precio.')
  }
  if (opc.ejecucion === 'misma_apertura') {
    avisos.push('Look-ahead grave: la señal usa el cierre de hoy y se ejecuta en la apertura de hoy, horas antes de que la señal exista. Es el bug más caro de los backtests.')
  }
  const trampa = opc.ejecucion !== 'siguiente_apertura'
  const baseTrampa = (x: Vela) => (opc.ejecucion === 'misma_apertura' ? x.o : x.c)

  const ini = Math.max(indiceDesde(v, opc.desde), sen.inicio, 15)
  const fin = indiceHasta(v, opc.hasta) // exclusivo
  const ops: Operacion[] = []
  const curva: PuntoCurva[] = []

  let caja = opc.capital
  let pos = null as Posicion | null
  let pendiente: null | 'entrar' | 'salir' = null
  let iSenalEntrada = -1
  let pico = opc.capital
  const bhBase = ini < fin ? v[ini].o * (1 + slip) * (1 + com) : 1

  const abrir = (i: number, base: number, iSenal: number) => {
    const precio = base * (1 + slip)
    const a = at[iSenal]
    const stop = opc.stopAtr > 0 && a != null ? precio - opc.stopAtr * a : null
    let fraccion = 1
    if (sizing === 'riesgo' && stop != null && precio > stop) {
      const riesgo = caja * (opc.riesgoPct / 100)
      fraccion = Math.min(1, (riesgo / (precio - stop)) * precio / caja)
    } else if (sizing === 'vol' && vol) {
      const vr = vol[iSenal]
      fraccion = vr && vr > 0 ? Math.min(1, opc.volObjetivoPct / 100 / vr) : 1
    }
    const nocional = (caja * fraccion) / (1 + com)
    if (nocional <= 0) return
    const comision = nocional * com
    const cantidad = nocional / precio
    pos = {
      cantidad,
      precio,
      base,
      coste: nocional + comision,
      costesEntrada: comision + cantidad * base * slip,
      stop,
      stopInicial: stop,
      maxDesdeEntrada: v[i].h,
      iEntrada: i,
      tEntrada: v[i].t,
      capitalEntrada: caja,
    }
    caja -= nocional + comision
  }

  const cerrar = (i: number, base: number, motivo: Motivo, hueco = false) => {
    if (!pos) return
    const p = pos
    const precio = base * (1 - slip)
    const bruto = p.cantidad * precio
    const comision = bruto * com
    caja += bruto - comision
    const pnl = bruto - comision - p.coste
    const riesgoInicial =
      p.stopInicial != null && isFinite(p.stopInicial) ? (p.precio - p.stopInicial) * p.cantidad : null
    ops.push({
      tEntrada: p.tEntrada,
      tSalida: v[i].t,
      entrada: p.precio,
      salida: precio,
      cantidad: p.cantidad,
      pnl,
      retorno: pnl / p.capitalEntrada,
      r: riesgoInicial && riesgoInicial > 0 ? pnl / riesgoInicial : null,
      costes: p.costesEntrada + comision + p.cantidad * base * slip,
      dias: Math.round((v[i].t - p.tEntrada) / 86400000),
      motivo,
      hueco,
    })
    pos = null
  }

  for (let i = ini; i < fin; i++) {
    const x = v[i]
    // 1) Órdenes pendientes de la vela anterior, en la apertura.
    if (pendiente === 'entrar' && !pos) abrir(i, x.o, iSenalEntrada)
    else if (pendiente === 'salir' && pos) cerrar(i, x.o, pos.motivoPendiente ?? 'señal')
    pendiente = null

    // 2) Stops dentro de la vela (no en la vela en que se entró al cierre).
    if (pos) {
      const p = pos as NonNullable<typeof pos>
      if (p.stop != null && !(trampa && p.iEntrada === i)) {
        const motivo: Motivo = p.stopInicial != null && p.stop > p.stopInicial + 1e-12 ? 'trailing' : 'stop'
        if (x.o <= p.stop) cerrar(i, x.o, motivo, true)
        else if (x.l <= p.stop) cerrar(i, p.stop, motivo)
      }
    }

    // 3) Al cierre: actualizar trailing y evaluar señales.
    if (pos) {
      const p = pos as NonNullable<typeof pos>
      p.maxDesdeEntrada = Math.max(p.maxDesdeEntrada, x.h)
      const a = at[i]
      if (opc.trailingAtr > 0 && a != null) {
        const candidato = p.maxDesdeEntrada - opc.trailingAtr * a
        if (p.stop == null || candidato > p.stop) {
          if (p.stopInicial == null) p.stopInicial = -Infinity // trailing sin stop inicial
          p.stop = candidato
        }
      }
    }

    const ultima = i === fin - 1
    if (ultima) {
      if (pos) cerrar(i, x.c, 'fin')
    } else if (pos) {
      const p = pos as NonNullable<typeof pos>
      const porTiempo = opc.maxDias > 0 && i - p.iEntrada >= opc.maxDias
      const porTiempoAleatoria = estrategiaId === 'aleatoria' && params.dias > 0 && i - p.iEntrada >= params.dias
      if (sen.salida[i] || porTiempo || porTiempoAleatoria) {
        const motivo: Motivo = sen.salida[i] ? 'señal' : 'tiempo'
        if (trampa) cerrar(i, baseTrampa(x), motivo)
        else {
          pendiente = 'salir'
          p.motivoPendiente = motivo
        }
      }
    } else if (sen.entrada[i]) {
      if (trampa) abrir(i, baseTrampa(x), i)
      else {
        pendiente = 'entrar'
        iSenalEntrada = i
      }
    }

    // 4) Curva marcada a mercado al cierre.
    const eq = caja + (pos ? (pos as NonNullable<typeof pos>).cantidad * x.c : 0)
    pico = Math.max(pico, eq)
    curva.push({ t: x.t, equity: eq, bh: (opc.capital * x.c) / bhBase, dd: 1 - eq / pico })
  }

  // Las r de operaciones con trailing sin stop inicial no tienen sentido
  for (const o of ops) if (o.r != null && !isFinite(o.r)) o.r = null

  const expuesto = contarExposicion(ops, curva)
  return {
    operaciones: ops,
    curva,
    metricas: metricas(ops, curva.map((p) => ({ t: p.t, e: p.equity })), opc.capital, expuesto),
    metricasBH: metricas([], curva.map((p) => ({ t: p.t, e: p.bh })), opc.capital, 1),
    avisos,
  }
}

function contarExposicion(ops: Operacion[], curva: PuntoCurva[]) {
  if (!curva.length) return 0
  const dias = ops.reduce((s, o) => s + Math.max(o.dias, 1), 0)
  const total = (curva[curva.length - 1].t - curva[0].t) / 86400000 || 1
  return Math.min(1, dias / total)
}

export function metricas(
  ops: Operacion[],
  eq: { t: number; e: number }[],
  capital: number,
  exposicion: number,
): Metricas {
  const n = ops.length
  const gan = ops.filter((o) => o.pnl > 0)
  const per = ops.filter((o) => o.pnl <= 0)
  const sumG = gan.reduce((s, o) => s + o.pnl, 0)
  const sumP = -per.reduce((s, o) => s + o.pnl, 0)
  const mejor = n ? Math.max(...ops.map((o) => o.pnl)) : 0
  const ganMedia = gan.length ? gan.reduce((s, o) => s + o.retorno, 0) / gan.length : 0
  const perMedia = per.length ? per.reduce((s, o) => s + o.retorno, 0) / per.length : 0
  const rs = ops.map((o) => o.r).filter((r): r is number => r != null)

  // Curva
  const rets: number[] = []
  for (let i = 1; i < eq.length; i++) rets.push(eq[i].e / eq[i - 1].e - 1)
  const ppa = periodosPorAnio(eq.map((p) => p.t))
  const media = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0
  const sd = rets.length > 1 ? Math.sqrt(rets.reduce((s, r) => s + (r - media) ** 2, 0) / (rets.length - 1)) : 0
  const neg = rets.filter((r) => r < 0)
  const sdNeg = rets.length > 1 ? Math.sqrt(neg.reduce((s, r) => s + r * r, 0) / rets.length) : 0
  let pico = capital
  let maxDd = 0
  let inicioDd = eq.length ? eq[0].t : 0
  let ddLargo = 0
  for (const p of eq) {
    if (p.e >= pico) {
      pico = p.e
      inicioDd = p.t
    } else {
      maxDd = Math.max(maxDd, 1 - p.e / pico)
      ddLargo = Math.max(ddLargo, (p.t - inicioDd) / 86400000)
    }
  }
  const final = eq.length ? eq[eq.length - 1].e : capital
  const anios = eq.length > 1 ? (eq[eq.length - 1].t - eq[0].t) / (365.25 * 86400000) : 0
  const cagr = anios > 0 && final > 0 ? Math.pow(final / capital, 1 / anios) - 1 : 0

  const mitad = eq.length ? (eq[0].t + eq[eq.length - 1].t) / 2 : 0
  const reciente = ops.filter((o) => o.tEntrada >= mitad).reduce((s, o) => s + o.pnl, 0)

  return {
    operaciones: n,
    aciertoPct: n ? (100 * gan.length) / n : 0,
    ganMedia: ganMedia * 100,
    perMedia: perMedia * 100,
    payoff: per.length && perMedia !== 0 && gan.length ? Math.abs(ganMedia / perMedia) : null,
    expectativaPct: n ? (100 * ops.reduce((s, o) => s + o.retorno, 0)) / n : 0,
    rMedio: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
    profitFactor: sumP > 0 ? sumG / sumP : n && sumG > 0 ? Infinity : null,
    pfSinMejor: n > 1 && sumP > 0 ? (sumG - Math.max(mejor, 0)) / sumP : null,
    retornoTotalPct: (final / capital - 1) * 100,
    cagrPct: cagr * 100,
    maxDdPct: maxDd * 100,
    ddMasLargoDias: Math.round(ddLargo),
    sharpe: sd > 0 ? (media / sd) * Math.sqrt(ppa) : 0,
    sortino: sdNeg > 0 ? (media / sdNeg) * Math.sqrt(ppa) : 0,
    mar: maxDd > 0 ? cagr / maxDd : null,
    exposicionPct: exposicion * 100,
    mitadRecientePositiva: reciente > 0,
    costesTotales: ops.reduce((s, o) => s + o.costes, 0),
    anios,
  }
}

/** La puerta de ELEVE (vigia-backtest): ≥30 operaciones, PF sin la mejor > 1,5, mitad reciente positiva. */
export function puertaEleve(m: Metricas) {
  const criterios = [
    { nombre: '≥ 30 operaciones', ok: m.operaciones >= 30, valor: String(m.operaciones) },
    {
      nombre: 'PF sin la mejor operación > 1,5',
      ok: (m.pfSinMejor ?? 0) > 1.5,
      valor: m.pfSinMejor == null ? '—' : m.pfSinMejor.toFixed(2),
    },
    { nombre: 'Mitad reciente positiva', ok: m.mitadRecientePositiva, valor: m.mitadRecientePositiva ? 'sí' : 'no' },
  ]
  return { pasa: criterios.every((c) => c.ok), criterios }
}

// ───────────────────────── Monte Carlo ─────────────────────────

export interface ResultadoMC {
  simulaciones: number
  finalP5: number
  finalP50: number
  finalP95: number
  ddP50: number
  ddP95: number
  ddP99: number
  probRuina: number // P(DD ≥ umbral)
  histogramaDd: { desde: number; hasta: number; n: number }[]
}

function percentil(x: number[], p: number) {
  if (!x.length) return 0
  const s = [...x].sort((a, b) => a - b)
  const k = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))
  return s[k]
}

/**
 * Remuestrea con reemplazo la secuencia de retornos por operación. Conserva la
 * distribución de operaciones pero no su orden: responde a "¿qué drawdown
 * podría haber visto con estas mismas operaciones en otro orden?".
 * escala: multiplica cada retorno (para simular otro tamaño de posición).
 */
export function monteCarlo(retornos: number[], escala = 1, sims = 2000, umbralRuina = 0.5, semilla = 42): ResultadoMC {
  const azar = rng(semilla)
  const finales: number[] = []
  const dds: number[] = []
  const n = retornos.length
  for (let s = 0; s < sims; s++) {
    let e = 1
    let pico = 1
    let dd = 0
    for (let k = 0; k < n; k++) {
      const r = retornos[Math.floor(azar() * n)] * escala
      e *= Math.max(1 + r, 0)
      if (e > pico) pico = e
      dd = Math.max(dd, 1 - e / pico)
    }
    finales.push(e)
    dds.push(dd)
  }
  const cubos = 10
  const hist = Array.from({ length: cubos }, (_, i) => ({ desde: i * 10, hasta: (i + 1) * 10, n: 0 }))
  for (const d of dds) hist[Math.min(cubos - 1, Math.floor(d * 10))].n++
  return {
    simulaciones: sims,
    finalP5: percentil(finales, 5),
    finalP50: percentil(finales, 50),
    finalP95: percentil(finales, 95),
    ddP50: percentil(dds, 50) * 100,
    ddP95: percentil(dds, 95) * 100,
    ddP99: percentil(dds, 99) * 100,
    probRuina: (100 * dds.filter((d) => d >= umbralRuina).length) / sims,
    histogramaDd: hist,
  }
}

// ───────────────────────── Rejilla y walk-forward ─────────────────────────

export type MetricaClave = 'sharpe' | 'cagrPct' | 'profitFactor' | 'mar'

export function valorMetrica(m: Metricas, k: MetricaClave): number {
  const x = m[k] as number | null
  if (x == null || !isFinite(x)) return k === 'profitFactor' ? (m.operaciones ? 10 : 0) : 0
  return x
}

export interface Rejilla {
  xs: number[]
  ys: number[]
  valores: number[][] // [iy][ix]
  operaciones: number[][]
}

export function rango(min: number, max: number, paso: number) {
  const out: number[] = []
  for (let x = min; x <= max + 1e-9; x += paso) out.push(Math.round(x * 1000) / 1000)
  return out
}

export function rejilla(
  v: Vela[],
  estrategiaId: string,
  base: Record<string, number>,
  px: { clave: string; valores: number[] },
  py: { clave: string; valores: number[] },
  opc: Opciones,
  metrica: MetricaClave,
): Rejilla {
  const valores: number[][] = []
  const operaciones: number[][] = []
  for (const y of py.valores) {
    const fila: number[] = []
    const filaOps: number[] = []
    for (const x of px.valores) {
      const r = backtest(v, estrategiaId, { ...base, [px.clave]: x, [py.clave]: y }, opc)
      fila.push(valorMetrica(r.metricas, metrica))
      filaOps.push(r.metricas.operaciones)
    }
    valores.push(fila)
    operaciones.push(filaOps)
  }
  return { xs: px.valores, ys: py.valores, valores, operaciones }
}

export interface VentanaWF {
  entrenoDesde: number
  testDesde: number
  testHasta: number
  elegido: Record<string, number>
  metricaIS: number
  metricaOOS: number
}

/**
 * Walk-forward anclado en ventanas móviles: en cada ventana se elige el mejor
 * par de parámetros con los años de entrenamiento y se opera el año siguiente
 * con él. Lo único que se mide es lo operado fuera de muestra.
 */
export function walkForward(
  v: Vela[],
  estrategiaId: string,
  base: Record<string, number>,
  px: { clave: string; valores: number[] },
  py: { clave: string; valores: number[] },
  opc: Opciones,
  metrica: MetricaClave,
  aniosEntreno: number,
  minOps = 5,
) {
  const DIA = 86400000
  const ANIO = 365.25 * DIA
  const t0 = v[0].t + 220 * DIA // margen para calentar indicadores
  const tN = v[v.length - 1].t
  const ventanas: VentanaWF[] = []
  const curva: { t: number; e: number }[] = []
  const ops: Operacion[] = []
  let capital = opc.capital
  for (let ts = t0 + aniosEntreno * ANIO; ts < tN - 30 * DIA; ts += ANIO) {
    const te = ts - aniosEntreno * ANIO
    const th = Math.min(ts + ANIO, tN + DIA)
    let mejor: Record<string, number> | null = null
    let mejorV = -Infinity
    for (const y of py.valores)
      for (const x of px.valores) {
        const p = { ...base, [px.clave]: x, [py.clave]: y }
        const r = backtest(v, estrategiaId, p, { ...opc, desde: te, hasta: ts })
        const val = r.metricas.operaciones >= minOps ? valorMetrica(r.metricas, metrica) : -Infinity
        if (val > mejorV) {
          mejorV = val
          mejor = p
        }
      }
    if (!mejor) continue
    const oos = backtest(v, estrategiaId, mejor, { ...opc, capital, desde: ts, hasta: th })
    ventanas.push({
      entrenoDesde: te,
      testDesde: ts,
      testHasta: th,
      elegido: { [px.clave]: mejor[px.clave], [py.clave]: mejor[py.clave] },
      metricaIS: mejorV,
      metricaOOS: valorMetrica(oos.metricas, metrica),
    })
    for (const p of oos.curva) curva.push({ t: p.t, e: p.equity })
    ops.push(...oos.operaciones)
    if (oos.curva.length) capital = oos.curva[oos.curva.length - 1].equity
  }
  const m = metricas(ops, curva, opc.capital, 1)
  return { ventanas, curva, operaciones: ops, metricas: m }
}

// ───────────────────────── Cartera ─────────────────────────

export const claveDia = (t: number) => new Date(t).toISOString().slice(0, 10)

/**
 * Cartera de sub-cuentas independientes con el mismo capital inicial cada una
 * (1/N), sin rebalanceo. Las fechas se alinean por día natural y cada
 * sub-cuenta arrastra su último valor los días que su mercado no cotiza.
 */
export function cartera(
  datos: Record<string, Vela[]>,
  estrategiaId: string,
  params: Record<string, number>,
  opc: Opciones,
) {
  const tickers = Object.keys(datos).filter((k) => datos[k]?.length)
  const DIA = 86400000
  const desde = Math.max(...tickers.map((k) => datos[k][0].t)) + 300 * DIA
  const capitalPorActivo = opc.capital / tickers.length
  const porActivo: Record<string, Resultado> = {}
  const series: Record<string, Map<string, number>> = {}
  const seriesBH: Record<string, Map<string, number>> = {}
  const dias = new Set<string>()
  for (const k of tickers) {
    const r = backtest(datos[k], estrategiaId, params, { ...opc, capital: capitalPorActivo, desde })
    porActivo[k] = r
    series[k] = new Map(r.curva.map((p) => [claveDia(p.t), p.equity]))
    seriesBH[k] = new Map(r.curva.map((p) => [claveDia(p.t), p.bh]))
    for (const p of r.curva) dias.add(claveDia(p.t))
  }
  const orden = Array.from(dias).sort()
  const ultimo: Record<string, number> = Object.fromEntries(tickers.map((k) => [k, capitalPorActivo]))
  const ultimoBH: Record<string, number> = { ...ultimo }
  const curva: { t: number; e: number; bh: number }[] = []
  for (const d of orden) {
    let e = 0
    let b = 0
    for (const k of tickers) {
      if (series[k].has(d)) ultimo[k] = series[k].get(d) as number
      if (seriesBH[k].has(d)) ultimoBH[k] = seriesBH[k].get(d) as number
      e += ultimo[k]
      b += ultimoBH[k]
    }
    curva.push({ t: Date.parse(d), e, bh: b })
  }
  const todas = tickers.flatMap((k) => porActivo[k].operaciones)
  const exp = tickers.reduce((s, k) => s + porActivo[k].metricas.exposicionPct, 0) / tickers.length / 100
  return {
    desde,
    porActivo,
    curva,
    metricas: metricas(todas, curva.map((p) => ({ t: p.t, e: p.e })), opc.capital, exp),
    metricasBH: metricas([], curva.map((p) => ({ t: p.t, e: p.bh })), opc.capital, 1),
  }
}

/** Correlación de retornos diarios de cierre, sobre los días que cotizan ambos. */
export function correlaciones(datos: Record<string, Vela[]>, desde?: number) {
  const tickers = Object.keys(datos)
  const rets: Record<string, Map<string, number>> = {}
  for (const k of tickers) {
    const m = new Map<string, number>()
    const v = datos[k]
    for (let i = 1; i < v.length; i++) if (desde == null || v[i].t >= desde) m.set(claveDia(v[i].t), v[i].c / v[i - 1].c - 1)
    rets[k] = m
  }
  const matriz: number[][] = tickers.map((a) =>
    tickers.map((b) => {
      if (a === b) return 1
      const xs: number[] = []
      const ys: number[] = []
      for (const [d, r] of Array.from(rets[a].entries())) {
        const s = rets[b].get(d)
        if (s != null) {
          xs.push(r)
          ys.push(s)
        }
      }
      if (xs.length < 30) return NaN
      const mx = xs.reduce((p, q) => p + q, 0) / xs.length
      const my = ys.reduce((p, q) => p + q, 0) / ys.length
      let sxy = 0
      let sxx = 0
      let syy = 0
      for (let i = 0; i < xs.length; i++) {
        sxy += (xs[i] - mx) * (ys[i] - my)
        sxx += (xs[i] - mx) ** 2
        syy += (ys[i] - my) ** 2
      }
      return sxy / Math.sqrt(sxx * syy)
    }),
  )
  return { tickers, matriz }
}
