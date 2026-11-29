import { NextRequest, NextResponse } from 'next/server'
import { ACTIVOS_CURSO } from '@/lib/curso/activos'

// Velas diarias para los laboratorios del curso. Mismo origen que /api/indicators
// (Yahoo chart v8), con dos diferencias que importan para un backtest:
//
//  1. Precios AJUSTADOS por dividendos y splits (adjclose). Sin ajustar, un
//     backtest de TLT o SPY se come el dividendo como si fuera una caída.
//  2. Se descarta SIEMPRE la última vela: puede estar en formación, y una vela
//     a medias es exactamente el look-ahead que el curso enseña a evitar.
//
// Aquí sí se cachea (6 h): son velas diarias históricas, no estado vivo de
// Redis. El problema de x-nextjs-cache que sirvió snapshots viejos como datos
// en vivo no aplica a series que solo cambian una vez al día.
export const dynamic = 'force-dynamic'


const CACHE_MS = 6 * 3600 * 1000
const cache = new Map<string, { hasta: number; velas: unknown[] }>()

export async function GET(request: NextRequest) {
  const ticker = request.nextUrl.searchParams.get('ticker') || 'BTC-USD'
  if (!ACTIVOS_CURSO[ticker]) {
    return NextResponse.json({ success: false, error: `Activo no disponible en el curso: ${ticker}` }, { status: 400 })
  }

  const enCache = cache.get(ticker)
  if (enCache && enCache.hasta > Date.now()) {
    return NextResponse.json({ success: true, ticker, velas: enCache.velas, cache: true })
  }

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=max&events=div,split`
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store' })
    if (!res.ok) throw new Error(`Yahoo respondió ${res.status}`)
    const json = await res.json()
    const r = json.chart?.result?.[0]
    const q = r?.indicators?.quote?.[0]
    const adj: (number | null)[] | undefined = r?.indicators?.adjclose?.[0]?.adjclose
    const ts: number[] = r?.timestamp || []
    if (!q || !ts.length) throw new Error('Yahoo no devolvió velas')

    const velas: { t: number; o: number; h: number; l: number; c: number; v: number }[] = []
    for (let i = 0; i < ts.length; i++) {
      const c = q.close[i]
      const o = q.open[i]
      const h = q.high[i]
      const l = q.low[i]
      if ([c, o, h, l].some((x) => x == null || !isFinite(x) || x <= 0)) continue
      const f = adj && adj[i] != null && adj[i]! > 0 ? (adj[i] as number) / c : 1
      // Fecha a medianoche UTC del día de la sesión: alinea cripto y bolsa por día.
      const d = new Date(ts[i] * 1000)
      const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
      if (velas.length && velas[velas.length - 1].t === t) continue
      velas.push({
        t,
        o: o * f,
        h: Math.max(h, o, c) * f,
        l: Math.min(l, o, c) * f,
        c: c * f,
        v: q.volume?.[i] || 0,
      })
    }
    velas.pop() // la última puede estar en formación
    if (velas.length < 300) throw new Error(`Solo ${velas.length} velas: insuficiente para un backtest`)

    cache.set(ticker, { hasta: Date.now() + CACHE_MS, velas })
    return NextResponse.json({ success: true, ticker, velas, cache: false })
  } catch (error) {
    console.error(`[api/curso/velas] ${ticker}:`, error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Error desconocido' },
      { status: 502 },
    )
  }
}
