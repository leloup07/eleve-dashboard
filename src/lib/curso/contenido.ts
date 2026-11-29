/**
 * Contenido del Curso ELEVE de trading sistemático.
 *
 * Cada módulo: lecciones (texto), uno o más laboratorios con retos que se
 * comprueban solos contra el resultado del backtest, y un test corto.
 *
 * Formato de las lecciones (renderizador propio, ver components/curso/Texto):
 *   ### título · párrafos · "- " listas · "1. " listas numeradas · "> " nota
 *   ~~~ bloque de fórmula ~~~ · **negrita** · *cursiva*
 *
 * Los umbrales de los retos se han fijado para que tengan solución con datos
 * diarios reales, pero no se calibraron contra la serie exacta que sirve Yahoo
 * hoy. Si un reto resulta imposible o trivial, se ajusta aquí.
 */
import type { Opciones, Resultado, ResultadoMC, Rejilla, Metricas } from './motor'

export interface EjecucionBT {
  ticker: string
  estrategia: string
  params: Record<string, number>
  opciones: Opciones
  resultado: Resultado
}

export interface Reto<C = any> {
  id: string
  enunciado: string
  pista?: string
  comprobar: (ctx: C) => boolean
}

export interface CtxBacktest {
  actual: EjecucionBT | null
  referencia: EjecucionBT | null
}
export interface CtxMC {
  actual: EjecucionBT | null
  riesgoPct: number
  mc: ResultadoMC | null
  kellyPct: number | null
}
export interface CtxRejilla {
  ticker: string
  corteAnio: number
  is: Rejilla | null
  oos: Rejilla | null
  seleccion: { ix: number; iy: number } | null
  wf: { metricas: Metricas } | null
}
export interface CtxCartera {
  activos: string[]
  estrategia: string
  metricas: Metricas | null
  individuales: Record<string, Metricas>
  corr: { tickers: string[]; matriz: number[][] } | null
}
export interface CtxChecklist {
  marcados: string[]
}

export type Control = 'costes' | 'ejecucion' | 'stops' | 'sizing' | 'periodo'

export type Lab =
  | {
      tipo: 'backtest'
      id: string
      titulo: string
      intro: string
      activos: string[]
      estrategias: string[]
      inicial: { ticker: string; estrategia: string; params?: Record<string, number>; opciones?: Partial<Opciones> }
      controles: Control[]
      puerta?: boolean
      retos: Reto<CtxBacktest>[]
    }
  | {
      tipo: 'montecarlo'
      id: string
      titulo: string
      intro: string
      activos: string[]
      estrategias: string[]
      inicial: { ticker: string; estrategia: string; params?: Record<string, number>; opciones?: Partial<Opciones> }
      umbralDdPct: number
      retos: Reto<CtxMC>[]
    }
  | {
      tipo: 'rejilla'
      id: string
      titulo: string
      intro: string
      activos: string[]
      estrategia: string
      px: { clave: string; min: number; max: number; paso: number }
      py: { clave: string; min: number; max: number; paso: number }
      corteAnio: number
      opciones?: Partial<Opciones>
      retos: Reto<CtxRejilla>[]
    }
  | {
      tipo: 'cartera'
      id: string
      titulo: string
      intro: string
      activos: string[]
      inicialActivos: string[]
      estrategias: string[]
      retos: Reto<CtxCartera>[]
    }
  | {
      tipo: 'checklist'
      id: string
      titulo: string
      intro: string
      items: { id: string; texto: string; detalle?: string }[]
      retos: Reto<CtxChecklist>[]
    }

export interface Pregunta {
  pregunta: string
  opciones: string[]
  correcta: number
  explicacion: string
}

export interface Leccion {
  id: string
  titulo: string
  texto: string
}

export interface Modulo {
  id: string
  numero: number
  titulo: string
  resumen: string
  duracion: string
  lecciones: Leccion[]
  labs: Lab[]
  test: Pregunta[]
}

// ───────────────────────── utilidades de retos ─────────────────────────

const mismoActivoYRegla = (a: EjecucionBT | null, b: EjecucionBT | null) =>
  !!a && !!b && a.ticker === b.ticker && a.estrategia === b.estrategia

const mismosParams = (a: EjecucionBT, b: EjecucionBT) =>
  JSON.stringify(a.params) === JSON.stringify(b.params) &&
  a.opciones.stopAtr === b.opciones.stopAtr &&
  a.opciones.trailingAtr === b.opciones.trailingAtr &&
  a.opciones.sizing === b.opciones.sizing

const pasaPuerta = (m: Metricas) => m.operaciones >= 30 && (m.pfSinMejor ?? 0) > 1.5 && m.mitadRecientePositiva

const CRIPTO = ['BTC-USD', 'ETH-USD', 'SOL-USD']

// ───────────────────────────── MÓDULOS ─────────────────────────────

export const MODULOS: Modulo[] = [
  // ══════════════════════════ 1 ══════════════════════════
  {
    id: 'edge',
    numero: 1,
    titulo: 'El edge: qué tiene que demostrar una estrategia',
    resumen: 'Expectativa, R-múltiplos y la trampa de confundir la subida del activo con habilidad.',
    duracion: '45 min',
    lecciones: [
      {
        id: 'expectativa',
        titulo: 'Expectativa: la única cifra que importa',
        texto: `Una estrategia es una apuesta repetida. Lo único que decide si gana dinero a largo plazo es su **expectativa**: lo que gana de media cada vez que se ejecuta, una vez descontados los costes.

~~~
E = p × G − (1 − p) × P

p = tasa de acierto
G = ganancia media de las operaciones ganadoras
P = pérdida media de las perdedoras
~~~

La forma útil de leerla es en **R-múltiplos**. 1R es lo que arriesgas en una operación: la distancia entre la entrada y el stop, multiplicada por el tamaño. Si arriesgas 150 € y la operación gana 450 €, ha sido una operación de +3R. Medir en R permite comparar operaciones de tamaños distintos y separa dos preguntas que se suelen mezclar: si la regla tiene ventaja y cuánto apuestas en cada operación.

### Acierto y payoff son la misma moneda

Un 35% de acierto no es malo ni bueno por sí solo:

- 35% de acierto con payoff 3 (ganas 3R, pierdes 1R): E = 0,35×3 − 0,65×1 = **+0,40R**
- 70% de acierto con payoff 0,3: E = 0,70×0,3 − 0,30×1 = **−0,09R**

Los sistemas de tendencia viven en la primera fila: pierden a menudo y poco, y ganan pocas veces y mucho. Los de reversión viven cerca de la segunda: aciertan mucho y, si no se vigila la cola, una sola pérdida grande borra veinte ganancias. Ninguna de las dos es mejor. Lo que importa es que la expectativa sea positiva **después de costes** y que se pueda sostener psicológicamente.

### Expectativa no es rentabilidad

Una expectativa de +0,4R con 1% de riesgo por operación y 15 operaciones al año da, con suerte, en torno al 6% anual antes de rachas. La rentabilidad depende de tres cosas: expectativa × frecuencia × tamaño. El tamaño lo veremos en el módulo 5. Aquí solo importa la primera: **sin expectativa positiva, ningún tamaño sirve**.`,
      },
      {
        id: 'beta',
        titulo: 'Beta disfrazada de alfa',
        texto: `Bitcoin ha multiplicado su precio por cientos desde 2014. En ese contexto, casi cualquier regla que esté comprada una parte del tiempo gana dinero. Eso no demuestra que la regla tenga ventaja. Demuestra que el activo subió.

Separar las dos cosas es la primera disciplina del trading sistemático:

- **Beta**: la rentabilidad que te da el activo solo por estar expuesto a él. Se consigue gratis comprando y manteniendo.
- **Alfa** (o edge): lo que tu regla añade o quita respecto a esa exposición.

### Dos varas de medir

1. **Comprar y mantener** sobre el mismo periodo. Si tu sistema no la mejora en rentabilidad ajustada a riesgo (Sharpe, MAR, drawdown), la complejidad sobra. Ganar menos que comprar y mantener puede estar bien si el drawdown es mucho menor: ese es el trato que ofrece el trend-following.
2. **Entradas al azar con las mismas salidas.** Si una moneda al aire con tu stop y tu trailing obtiene un resultado parecido al tuyo, tu entrada no aporta nada: el resultado lo ponen las salidas y la deriva del activo. Es la prueba más incómoda y la más honesta.

### La exposición importa

Una estrategia que está en mercado el 30% del tiempo y gana el 60% de lo que gana comprar y mantener está haciendo algo, porque consigue más por día expuesto. Una que está dentro el 95% del tiempo y gana lo mismo que comprar y mantener es comprar y mantener con costes. Mira siempre la **exposición** junto al retorno.

> En ELEVE: crypto_breakout opera BTC, ETH y SOL, que han tenido una deriva enorme. Que pase la puerta de backtest es necesario, pero la pregunta de este módulo es la siguiente: ¿lo pasaría una entrada aleatoria con las mismas salidas?`,
      },
      {
        id: 'metricas',
        titulo: 'Métricas que informan y métricas que engañan',
        texto: `### Las que hay que mirar siempre

- **Profit factor (PF)**: ganancias brutas entre pérdidas brutas. Por debajo de 1 pierde dinero. Entre 1,3 y 2 es lo normal en un sistema real. Por encima de 3 con muchas operaciones, sospecha antes de celebrar.
- **PF sin la mejor operación**: el mismo cálculo quitando la mayor ganadora. Si se desploma, el resultado depende de un solo acierto que no se repetirá igual. Es el criterio central de la puerta de ELEVE (> 1,5).
- **Máximo drawdown**: la mayor caída desde un pico. Cuenta el dolor que tendrás que aguantar sin intervenir, y en real será mayor.
- **Duración del drawdown**: cuánto tiempo pasa sin marcar un máximo nuevo. Dos años en negativo rompen la disciplina de casi cualquiera, aunque la caída sea moderada.
- **Sharpe**: rentabilidad media entre volatilidad, anualizada. Penaliza igual la volatilidad al alza que a la baja. El **Sortino** solo penaliza la bajista.
- **MAR**: CAGR dividido por el máximo drawdown. Es la métrica más intuitiva para un trader: cuánto ganas al año por cada punto de dolor máximo.

### Las que engañan

- **Rentabilidad total sin años**: +400% en 12 años es un 14% anual. Usa siempre el CAGR.
- **Tasa de acierto aislada**: ver la lección anterior.
- **Sharpe con pocas operaciones**: con 15 operaciones el intervalo de confianza es tan ancho que el número casi no informa.
- **Cualquier métrica de una sola ejecución**: un backtest es una muestra del pasado, no una predicción. El módulo 5 enseña a medir cuánto podría haber salido distinto.`,
      },
    ],
    labs: [
      {
        tipo: 'backtest',
        id: 'lab-edge',
        titulo: 'Laboratorio 1 · ¿Alfa o deriva?',
        intro: 'Compara tres reglas sobre Bitcoin: comprar y mantener, el filtro de tendencia más simple y entradas al azar. Usa "Fijar como referencia" para comparar dos ejecuciones lado a lado.',
        activos: ['BTC-USD', 'ETH-USD'],
        estrategias: ['buy_hold', 'tendencia_sma', 'aleatoria'],
        inicial: { ticker: 'BTC-USD', estrategia: 'buy_hold' },
        controles: ['stops', 'periodo'],
        retos: [
          {
            id: 'r1',
            enunciado: 'Ejecuta "Comprar y mantener" en Bitcoin y fíjalo como referencia.',
            comprobar: ({ referencia }) => referencia?.estrategia === 'buy_hold' && referencia.ticker === 'BTC-USD',
          },
          {
            id: 'r2',
            enunciado: 'Con el filtro de tendencia, reduce el máximo drawdown al menos 15 puntos frente a comprar y mantener en Bitcoin.',
            pista: 'Prueba medias entre 50 y 200 días. Mira también cuánto CAGR te cuesta esa reducción.',
            comprobar: ({ actual }) =>
              !!actual &&
              actual.estrategia === 'tendencia_sma' &&
              actual.ticker === 'BTC-USD' &&
              actual.resultado.metricas.maxDdPct <= actual.resultado.metricasBH.maxDdPct - 15,
          },
          {
            id: 'r3',
            enunciado: 'Con entradas al azar, un stop y un trailing ATR, consigue un profit factor superior a 1,2 con al menos 30 operaciones en Bitcoin. Luego pregúntate qué has demostrado.',
            pista: 'Stop 2-3 ATR, trailing 3-4 ATR, salida por tiempo 0. Si no sale, cambia la semilla, y date cuenta de lo que estás haciendo al cambiarla.',
            comprobar: ({ actual }) =>
              !!actual &&
              actual.estrategia === 'aleatoria' &&
              actual.ticker === 'BTC-USD' &&
              actual.resultado.metricas.operaciones >= 30 &&
              (actual.resultado.metricas.profitFactor ?? 0) > 1.2,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'Un sistema acierta el 40% con ganancia media de 2,5R y pérdida media de 1R. ¿Cuál es su expectativa?',
        opciones: ['−0,10R', '+0,40R', '+1,00R', '+0,60R'],
        correcta: 1,
        explicacion: '0,40 × 2,5 − 0,60 × 1 = 1,00 − 0,60 = +0,40R por operación, antes de costes.',
      },
      {
        pregunta: 'Unas entradas aleatorias con tus mismas salidas obtienen un PF de 1,8 y tu sistema 1,9. ¿Qué concluyes?',
        opciones: [
          'Tu sistema es bueno: tiene un PF mayor',
          'Tu entrada casi no aporta nada. El resultado viene de las salidas y la deriva del activo',
          'El test aleatorio está mal hecho',
          'Hay que subir el tamaño de posición',
        ],
        correcta: 1,
        explicacion: 'La diferencia es ruido. Lo que aporta tu regla de entrada es la distancia frente al control aleatorio, no frente a cero.',
      },
      {
        pregunta: '¿Por qué la puerta de ELEVE exige PF > 1,5 sin la mejor operación?',
        opciones: [
          'Porque la mejor operación siempre es un error de datos',
          'Para que el resultado no dependa de un único acierto extremo que no se repetirá igual',
          'Porque así hay más operaciones',
          'Para penalizar las estrategias de tendencia',
        ],
        correcta: 1,
        explicacion: 'En tendencia, una o dos operaciones pueden explicar casi todo el beneficio. Quitarlas mide si queda ventaja en el resto.',
      },
    ],
  },

  // ══════════════════════════ 2 ══════════════════════════
  {
    id: 'ejecucion',
    numero: 2,
    titulo: 'Costes, ejecución y look-ahead',
    resumen: 'Por qué la mayoría de backtests ganan más que la realidad, y cómo medir cuánto.',
    duracion: '40 min',
    lecciones: [
      {
        id: 'costes',
        titulo: 'Lo que cuesta operar',
        texto: `Cada operación paga tres peajes:

- **Comisión**: explícita y fácil de modelar. En cripto spot ronda el 0,1% por lado en exchange (menos con volumen o con token de la casa). En ETFs con IBKR es casi despreciable en porcentaje.
- **Spread y slippage**: la diferencia entre el precio que ves y el que obtienes. En BTC con órdenes pequeñas son unos pocos puntos básicos. En altcoins, en mercados abiertos con hueco o al ejecutar un stop en plena caída, puede ser varias veces la comisión.
- **Financiación**: en perpetuos, el funding. En margen, el interés. Este curso opera spot sin apalancamiento, así que no aparece, pero en producción hay que sumarlo.

### El coste escala con la frecuencia

El coste anual es aproximadamente: **operaciones al año × 2 lados × coste por lado**. Con 0,15% por lado:

- 10 operaciones/año → 3% anual
- 50 operaciones/año → 15% anual
- 250 operaciones/año → 75% anual

Por eso las estrategias intradía necesitan una ventaja enorme por operación y las de tendencia diaria apenas notan los costes. Si una estrategia solo gana con costes cero, no tiene ventaja: tiene una simulación sin costes.

### El coste de equilibrio

La pregunta útil no es "¿cuánto gana con 0,1%?", sino **"¿a partir de qué coste deja de ganar?"**. Si el coste de equilibrio está cerca del real, cualquier empeoramiento de ejecución te lleva a pérdidas. Quieres un margen amplio: al menos 3-4 veces el coste realista.`,
      },
      {
        id: 'lookahead',
        titulo: 'Look-ahead: usar el futuro sin darte cuenta',
        texto: `Un backtest tiene **look-ahead** cuando una decisión usa información que no existía en el momento de tomarla. Es el error más caro, porque no da resultados un poco mejores: da resultados espectaculares y falsos.

### Las formas habituales

1. **Decidir con el cierre y ejecutar en la apertura de la misma vela.** La señal "el cierre ha superado el máximo de 20 días" no existe hasta el cierre. Ejecutarla en la apertura de esa vela es comprar horas antes de saber que había que comprar. En una ruptura, eso significa comprar siempre por debajo del precio de ruptura.
2. **Ejecutar al cierre exacto de la vela de señal.** Más sutil: en teoría podrías calcular la señal un minuto antes del cierre. En la práctica el precio se mueve en ese minuto y no siempre se llena al cierre. Es un sesgo leve, pero sistemático.
3. **Indicadores que miran adelante**: medias centradas, normalizaciones con la media de toda la serie, o máximos y mínimos que incluyen la vela actual cuando la regla dice "anteriores".
4. **Velas en formación**: usar la última vela del día antes de que cierre. El endpoint de datos de este curso la descarta siempre.
5. **Supervivencia**: probar en los activos que existen hoy. Los que quebraron o se dejaron de listar no aparecen, y el universo parece mejor de lo que era.

### Cómo se detecta

- **Resultados demasiado buenos**: PF > 3 con cientos de operaciones, curva sin drawdowns, Sharpe > 3 en diario. Es look-ahead hasta que se demuestre lo contrario.
- **Prueba de causalidad**: altera los datos posteriores a una fecha y comprueba que las operaciones anteriores no cambian. El motor de este curso pasa esa prueba en sus tests.
- **Paper trading**: si el paper rinde sistemáticamente peor que el backtest del mismo periodo, la diferencia tiene un origen y hay que encontrarlo.

> En ELEVE: el backtest de crypto_breakout se corrigió en septiembre de 2026 para rellenar de forma causal, y el worker se alineó para entrar una sola vez al día sobre la vela diaria cerrada. Este módulo te permite medir cuánto cambiaba eso los resultados.`,
      },
    ],
    labs: [
      {
        tipo: 'backtest',
        id: 'lab-ejecucion',
        titulo: 'Laboratorio 2 · El precio de mentirse',
        intro: 'Ruptura de Donchian 20/10. Cambia el modo de ejecución y los costes y mira cómo se mueve todo. Fija una ejecución como referencia antes de cambiar nada.',
        activos: ['BTC-USD', 'ETH-USD', 'SPY', 'QQQ'],
        estrategias: ['donchian'],
        inicial: { ticker: 'BTC-USD', estrategia: 'donchian' },
        controles: ['ejecucion', 'costes', 'stops', 'periodo'],
        retos: [
          {
            id: 'r1',
            enunciado: 'Activa el look-ahead grave, fija ese resultado como referencia y vuelve a la ejecución real. Comprueba cuánto CAGR era falso.',
            comprobar: ({ actual, referencia }) =>
              mismoActivoYRegla(actual, referencia) &&
              referencia!.opciones.ejecucion === 'misma_apertura' &&
              actual!.opciones.ejecucion === 'siguiente_apertura' &&
              referencia!.resultado.metricas.cagrPct > actual!.resultado.metricas.cagrPct,
          },
          {
            id: 'r2',
            enunciado: 'En SPY, con ejecución real, encuentra el coste por lado (comisión + slippage) a partir del cual la estrategia deja de ganar dinero.',
            pista: 'Sube los costes poco a poco hasta que la rentabilidad total sea ≤ 0. Ese es tu coste de equilibrio.',
            comprobar: ({ actual }) =>
              !!actual &&
              actual.ticker === 'SPY' &&
              actual.opciones.ejecucion === 'siguiente_apertura' &&
              actual.resultado.metricas.retornoTotalPct <= 0 &&
              actual.resultado.metricas.operaciones > 0,
          },
          {
            id: 'r3',
            enunciado: 'En Bitcoin, con ejecución real, triplica los costes respecto a tu referencia y comprueba que la estrategia sigue siendo rentable.',
            pista: 'Fija como referencia la ejecución con costes por defecto (0,15% por lado en total) y luego sube a ≥ 0,45%.',
            comprobar: ({ actual, referencia }) =>
              mismoActivoYRegla(actual, referencia) &&
              actual!.ticker === 'BTC-USD' &&
              actual!.opciones.ejecucion === 'siguiente_apertura' &&
              actual!.opciones.comisionPct + actual!.opciones.slippagePct >=
                3 * (referencia!.opciones.comisionPct + referencia!.opciones.slippagePct) - 1e-9 &&
              actual!.resultado.metricas.retornoTotalPct > 0,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'Una estrategia hace 60 operaciones al año con 0,15% de coste por lado. ¿Qué coste anual aproximado soporta?',
        opciones: ['0,9%', '9%', '18%', '1,8%'],
        correcta: 2,
        explicacion: '60 × 2 lados × 0,15% = 18% anual. Necesita una ventaja bruta muy superior para compensarlo.',
      },
      {
        pregunta: 'Tu backtest de ruptura diaria da PF 4,5 con 300 operaciones. ¿Qué haces primero?',
        opciones: ['Pasarlo a real con poco capital', 'Buscar look-ahead', 'Subir el riesgo por operación', 'Añadir más activos'],
        correcta: 1,
        explicacion: 'Un PF así con tantas operaciones es extraordinario. Lo más probable es un error de causalidad, y hay que descartarlo antes de nada.',
      },
      {
        pregunta: '¿Por qué un stop ejecutado con hueco es peor que el precio del stop?',
        opciones: [
          'Porque el broker cobra más comisión',
          'Porque si el mercado abre por debajo del stop, la orden se llena en la apertura, más abajo',
          'No lo es: un stop siempre se llena a su precio',
          'Por el spread de la apertura únicamente',
        ],
        correcta: 1,
        explicacion: 'Un stop es una orden a mercado que se activa al tocar el precio. Si el precio salta por encima del nivel, se llena donde esté, que suele ser peor.',
      },
    ],
  },

  // ══════════════════════════ 3 ══════════════════════════
  {
    id: 'tendencia',
    numero: 3,
    titulo: 'Seguimiento de tendencia y rupturas',
    resumen: 'La familia de crypto_breakout: por qué funciona, cuándo falla y cómo se gestiona la salida.',
    duracion: '60 min',
    lecciones: [
      {
        id: 'por-que',
        titulo: 'Por qué existe la prima de tendencia',
        texto: `El seguimiento de tendencia es la anomalía mejor documentada de los mercados: aparece en acciones, bonos, divisas y materias primas durante más de un siglo de datos, y es la base de los fondos CTA. La explicación no es que los precios sean predecibles, sino que **los participantes reaccionan tarde**:

- **Infrarreacción inicial**: la información nueva se incorpora poco a poco (anclaje, órdenes grandes que se ejecutan durante días, inversores que esperan confirmación).
- **Sobrerreacción posterior**: cuando la tendencia es visible, llegan los rezagados, el FOMO y los flujos que siguen al precio (incluidos otros sistemas de tendencia).
- **Coberturas y riesgo**: quien está obligado a cubrirse o a reducir riesgo vende cuando cae, y alarga la tendencia.

En cripto se suman un mercado abierto 24/7 con mucho minorista, apalancamiento que provoca cascadas de liquidaciones y narrativas que se autoalimentan. Por eso las tendencias son más largas y violentas que en bolsa, y también los giros.

### El perfil que hay que aceptar

- Acierto bajo: 30-45% es normal.
- Muchas pérdidas pequeñas seguidas en mercados laterales (el "whipsaw").
- Pocas ganancias enormes que pagan todo. De ahí la importancia del **PF sin la mejor**.
- Drawdowns largos: un año o más sin máximos es habitual.
- Comportamiento de **convexidad**: suele ganar en crisis prolongadas (2008, 2022 en bonos) porque las caídas largas también son tendencias, si se permiten cortos. Este curso solo opera largos, así que la protección viene de salirse.`,
      },
      {
        id: 'reglas',
        titulo: 'Las tres reglas clásicas',
        texto: `### 1. Filtro de precio sobre media
Dentro si el cierre está por encima de la media de N días. Es la más simple y la más robusta. Su gran virtud es **evitar los mercados bajistas largos**. Su defecto: entra y sale muchas veces cuando el precio se mueve alrededor de la media.

### 2. Cruce de medias
Dentro cuando la media rápida supera a la lenta. Es más lenta que la anterior y hace menos operaciones falsas, a cambio de entrar y salir más tarde.

### 3. Ruptura de canal (Donchian)
Entra cuando el cierre supera el máximo de las N velas anteriores y sale cuando pierde el mínimo de las M anteriores. Es la regla de las Tortugas de Richard Dennis en los años 80 (N=20 o 55, M=10 o 20) y la familia de **crypto_breakout**. La asimetría N > M es deliberada: cuesta entrar y es fácil salir.

### Las tres hacen casi lo mismo

En la práctica, con parámetros de horizonte similar, las tres capturan la misma tendencia y sus resultados se parecen mucho. La lección importante es esta: **la elección del horizonte (rápido, medio o lento) importa mucho más que la elección de la regla**. Y ningún horizonte gana siempre: los rápidos ganan en tendencias cortas y pierden en laterales; los lentos al revés.

~~~
Horizonte aproximado de cada regla:
  Precio > media(200)        ≈ lenta
  Cruce 50/200               ≈ muy lenta
  Donchian 20/10             ≈ rápida
  Donchian 55/20             ≈ media
~~~`,
      },
      {
        id: 'salidas',
        titulo: 'La salida es la estrategia',
        texto: `En tendencia, la entrada decide cuántas veces lo intentas y la salida decide cuánto ganas. Hay cuatro tipos:

- **Stop inicial** (por ejemplo, 2 ATR bajo la entrada): limita la pérdida de las entradas falsas y **define 1R**, que es lo que permite dimensionar por riesgo. Si está demasiado ajustado, el ruido normal te saca de buenas operaciones.
- **Trailing stop**: sube con el precio y nunca baja. El tipo chandelier (máximo desde la entrada menos k × ATR) es el estándar. Con k pequeño protege beneficio pero corta las tendencias en el primer retroceso. Con k grande deja correr, pero devuelve mucho en el giro.
- **Salida por señal**: la propia regla se invierte (pierde la media, pierde el mínimo de M días).
- **Salida por tiempo**: cierra tras N días. Es útil en reversión y casi nunca en tendencia.

### El ATR como unidad

Usar múltiplos de ATR en lugar de porcentajes fijos hace que la regla se adapte a la volatilidad: un 5% en BTC es un día normal y en SPY es una semana mala. Con el ATR, el mismo parámetro significa lo mismo en los dos activos, y eso es lo que permite probar una regla en varios mercados sin reajustarla.

### Take profit fijo: casi siempre mala idea en tendencia

Un objetivo fijo de +2R corta justo las operaciones que pagan el sistema. Si quieres asegurar algo, la alternativa es una salida parcial (vender una parte en +1R y dejar el resto con trailing). Es lo que proponía crypto_breakout v5.2, y su coste se mide siempre contra la versión sin parcial.

> Ejercicio mental antes del laboratorio: en Donchian, si añades un trailing de 3 ATR, ¿qué operaciones mejoran y cuáles empeoran? Compruébalo después con la tabla de operaciones.`,
      },
    ],
    labs: [
      {
        tipo: 'backtest',
        id: 'lab-tendencia',
        titulo: 'Laboratorio 3 · Pasar la puerta de ELEVE',
        intro: 'Tres reglas de tendencia sobre cripto con el mismo criterio de aceptación que usa vigia-backtest: ≥ 30 operaciones, PF sin la mejor > 1,5 y mitad reciente positiva.',
        activos: CRIPTO,
        estrategias: ['donchian', 'tendencia_sma', 'cruce_medias'],
        inicial: { ticker: 'BTC-USD', estrategia: 'donchian', opciones: { stopAtr: 2, trailingAtr: 0 } },
        controles: ['stops', 'sizing', 'costes', 'periodo'],
        puerta: true,
        retos: [
          {
            id: 'r1',
            enunciado: 'Pasa la puerta de ELEVE en Bitcoin con cualquier regla de tendencia y ejecución real.',
            pista: 'Empieza con Donchian 20/10 y prueba a añadir trailing. No persigas el máximo: busca algo que pase con margen.',
            comprobar: ({ actual }) =>
              !!actual &&
              actual.ticker === 'BTC-USD' &&
              actual.opciones.ejecucion === 'siguiente_apertura' &&
              pasaPuerta(actual.resultado.metricas),
          },
          {
            id: 'r2',
            enunciado: 'Fija esa configuración como referencia y pásala, sin tocar ni un parámetro, en Ethereum.',
            pista: 'Si solo pasa en BTC con parámetros afinados, no tienes una regla: tienes un ajuste a una serie.',
            comprobar: ({ actual, referencia }) =>
              !!actual &&
              !!referencia &&
              referencia.ticker === 'BTC-USD' &&
              actual.ticker === 'ETH-USD' &&
              actual.estrategia === referencia.estrategia &&
              mismosParams(actual, referencia) &&
              pasaPuerta(referencia.resultado.metricas) &&
              pasaPuerta(actual.resultado.metricas),
          },
          {
            id: 'r3',
            enunciado: 'En Bitcoin, deja el máximo drawdown por debajo del 35% manteniendo un CAGR superior al 15%.',
            pista: 'Pasa a sizing por riesgo con un stop ATR y sube el % de riesgo hasta encontrar el equilibrio.',
            comprobar: ({ actual }) =>
              !!actual &&
              actual.ticker === 'BTC-USD' &&
              actual.opciones.ejecucion === 'siguiente_apertura' &&
              actual.resultado.metricas.maxDdPct < 35 &&
              actual.resultado.metricas.cagrPct > 15,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'En Donchian, ¿por qué el canal de salida suele ser más corto que el de entrada?',
        opciones: [
          'Para hacer más operaciones',
          'Para que cueste entrar y sea fácil salir: confirmar la tendencia y proteger el beneficio',
          'Por convención, sin motivo',
          'Para reducir los costes',
        ],
        correcta: 1,
        explicacion: 'La asimetría filtra rupturas débiles a la entrada y devuelve menos beneficio cuando la tendencia gira.',
      },
      {
        pregunta: '¿Qué afecta más al resultado de un sistema de tendencia?',
        opciones: ['La regla exacta (media, cruce o Donchian)', 'El horizonte temporal elegido', 'El color de las velas', 'El número de decimales del precio'],
        correcta: 1,
        explicacion: 'Con horizontes equivalentes, las reglas se parecen mucho. Lo que cambia el perfil es si capturas tendencias cortas, medias o largas.',
      },
      {
        pregunta: '¿Por qué se usan múltiplos de ATR en lugar de porcentajes fijos?',
        opciones: [
          'Porque el ATR predice la dirección',
          'Porque adapta la distancia a la volatilidad, y el mismo parámetro significa lo mismo en activos distintos',
          'Porque reduce las comisiones',
          'Porque así hay menos stops',
        ],
        correcta: 1,
        explicacion: 'Un 5% es ruido en BTC y una caída fuerte en SPY. 2 ATR significan "dos días típicos" en ambos.',
      },
    ],
  },

  // ══════════════════════════ 4 ══════════════════════════
  {
    id: 'reversion',
    numero: 4,
    titulo: 'Reversión a la media',
    resumen: 'El mundo opuesto: acertar mucho, ganar poco cada vez y vigilar la cola.',
    duracion: '45 min',
    lecciones: [
      {
        id: 'idea',
        titulo: 'Comprar el miedo dentro de una tendencia',
        texto: `La reversión a la media apuesta a que los movimientos extremos y cortos se corrigen. En índices de bolsa tiene una explicación razonable: las caídas bruscas de pocos días suelen deberse a **liquidez** (ventas forzadas, rebalanceos, pánico) más que a información, y quien da liquidez en ese momento cobra una prima.

La versión más conocida es el **RSI de 2 periodos** popularizado por Larry Connors:

1. El activo cotiza por encima de su media de 200 días (tendencia alcista de fondo).
2. El RSI(2) cae por debajo de 10 (dos o tres días de caídas seguidas).
3. Compra al día siguiente.
4. Vende cuando el cierre supera la media de 5 días.

### El perfil

- Acierto alto: 65-75% en índices USA.
- Operaciones cortas: de 3 a 6 días de media.
- Exposición baja: está fuera la mayor parte del tiempo, y ese capital queda libre para otras estrategias.
- **Cola izquierda**: de vez en cuando compra una caída que se convierte en crash. Una de esas operaciones puede borrar meses.

### El filtro de tendencia es la gestión de riesgo

Sin el filtro de la media de 200, la regla compra también en mercados bajistas, donde las caídas no rebotan: siguen. Por eso el filtro no es un adorno. Es lo que separa "comprar retrocesos en un mercado sano" de "comprar cuchillos que caen".

> En ELEVE: index_reversion (RSI-2 sobre SPY/QQQ) está en la spec v5.2 como candidata. Este laboratorio es su primer filtro.`,
      },
      {
        id: 'stops',
        titulo: 'Por qué los stops estropean la reversión',
        texto: `En tendencia, el stop corta las operaciones que van mal, que son precisamente las que no van a funcionar. En reversión ocurre lo contrario: **la operación va mal justo antes de ir bien**. Comprar una caída supone que siga cayendo un poco más antes de rebotar. Un stop ajustado vende exactamente en el peor momento.

Por eso muchas estrategias de reversión publicadas no llevan stop de precio y usan otras protecciones:

- **Salida por tiempo**: si en N días no ha rebotado, la tesis ha fallado.
- **Filtro de régimen**: no operar por debajo de la media de 200 o con la volatilidad disparada.
- **Tamaño pequeño y diversificación** entre índices poco correlacionados.

El precio de no llevar stop es la **cola**: la operación que compra el primer día de un crash. Hay que conocer su tamaño posible antes de operar, y se mide con el peor trade histórico y con el Monte Carlo del módulo 5.

### Régimen: lo que funciona en un activo no viaja

La reversión de corto plazo es fuerte en índices de bolsa grandes y débil, o inversa, en activos con tendencias fuertes de corto plazo como el bitcoin, donde tres días de caídas tienen más probabilidad de continuar. Una regla que funciona en SPY y falla en BTC no está rota: está mostrando que la ventaja depende de la **microestructura del mercado**, no de la fórmula.`,
      },
    ],
    labs: [
      {
        tipo: 'backtest',
        id: 'lab-reversion',
        titulo: 'Laboratorio 4 · RSI-2 en índices',
        intro: 'La regla de Connors sobre ETFs de índices y, como contraste, sobre Bitcoin. Atención al peor trade y al drawdown, no solo al acierto.',
        activos: ['SPY', 'QQQ', 'IWM', 'BTC-USD'],
        estrategias: ['rsi2'],
        inicial: { ticker: 'SPY', estrategia: 'rsi2' },
        controles: ['stops', 'costes', 'periodo'],
        retos: [
          {
            id: 'r1',
            enunciado: 'Consigue en SPY un acierto superior al 65% con al menos 100 operaciones y PF > 1,3.',
            comprobar: ({ actual }) =>
              !!actual &&
              actual.ticker === 'SPY' &&
              actual.resultado.metricas.operaciones >= 100 &&
              actual.resultado.metricas.aciertoPct > 65 &&
              (actual.resultado.metricas.profitFactor ?? 0) > 1.3,
          },
          {
            id: 'r2',
            enunciado: 'Fija una configuración con filtro de tendencia como referencia y quita el filtro (0) sin cambiar nada más. Comprueba que el drawdown empeora.',
            comprobar: ({ actual, referencia }) =>
              mismoActivoYRegla(actual, referencia) &&
              referencia!.params.filtroSma > 0 &&
              actual!.params.filtroSma === 0 &&
              actual!.resultado.metricas.maxDdPct > referencia!.resultado.metricas.maxDdPct,
          },
          {
            id: 'r3',
            enunciado: 'Compara la misma configuración con y sin stop de 2 ATR (fija la versión sin stop como referencia). Decide si el stop ayuda.',
            pista: 'Mira el PF y el acierto de las dos versiones. La respuesta está en la lección 2.',
            comprobar: ({ actual, referencia }) =>
              mismoActivoYRegla(actual, referencia) &&
              referencia!.opciones.stopAtr === 0 &&
              actual!.opciones.stopAtr >= 2 &&
              JSON.stringify(actual!.params) === JSON.stringify(referencia!.params),
          },
          {
            id: 'r4',
            enunciado: 'Prueba la regla, con sus parámetros por defecto, en Bitcoin. ¿Se mantiene la ventaja?',
            comprobar: ({ actual }) => !!actual && actual.ticker === 'BTC-USD' && actual.params.umbral === 10 && actual.params.periodo === 2,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'En RSI-2 sobre SPY, ¿qué función cumple el filtro de la media de 200?',
        opciones: [
          'Aumentar el número de operaciones',
          'Evitar comprar caídas en mercados bajistas, donde no rebotan',
          'Mejorar el cálculo del RSI',
          'Ninguna: es opcional',
        ],
        correcta: 1,
        explicacion: 'Es la principal gestión de riesgo de la estrategia. Sin él, la regla compra cuchillos que caen.',
      },
      {
        pregunta: '¿Por qué un stop ajustado suele empeorar una estrategia de reversión?',
        opciones: [
          'Por las comisiones extra',
          'Porque la operación suele ir en contra justo antes de revertir, y el stop vende en el peor momento',
          'No la empeora nunca',
          'Porque el ATR no funciona en índices',
        ],
        correcta: 1,
        explicacion: 'La reversión compra debilidad. La debilidad adicional a corto plazo forma parte de la tesis, no la invalida.',
      },
      {
        pregunta: 'RSI-2 funciona en SPY y no en BTC. ¿Qué conclusión es más razonable?',
        opciones: [
          'El backtest de BTC tiene un error',
          'La ventaja depende del comportamiento del mercado, y en BTC las caídas cortas tienden a continuar',
          'Hay que optimizar los parámetros para BTC hasta que funcione',
          'RSI-2 no funciona en ningún mercado',
        ],
        correcta: 1,
        explicacion: 'Forzar los parámetros hasta que funcione en BTC es exactamente el sobreajuste del módulo 6.',
      },
    ],
  },

  // ══════════════════════════ 5 ══════════════════════════
  {
    id: 'riesgo',
    numero: 5,
    titulo: 'Tamaño de posición y riesgo de ruina',
    resumen: 'Con la misma ventaja, el tamaño decide si te enriqueces o te arruinas.',
    duracion: '50 min',
    lecciones: [
      {
        id: 'sizing',
        titulo: 'Tres maneras de decidir cuánto comprar',
        texto: `### 1. Todo el capital
Inviertes el 100% en cada señal. Es lo que hace un backtest ingenuo. El riesgo por operación lo decide la distancia al stop y varía muchísimo de una operación a otra.

### 2. Riesgo fijo por operación (fixed fractional)
Decides cuánto del capital pierdes si salta el stop. Por ejemplo, el 1%:

~~~
tamaño (unidades) = (capital × riesgo%) / (entrada − stop)

Capital 15.000 €, riesgo 1% → 150 €
BTC a 60.000, stop a 2 ATR = 54.000 → 6.000 € por unidad
Tamaño = 150 / 6.000 = 0,025 BTC (1.500 € de nocional, 10% del capital)
~~~

Cada operación es 1R = 1% del capital. Es el estándar profesional porque hace las pérdidas homogéneas y el drawdown predecible.

### 3. Volatilidad objetivo
Dimensionas para que la posición tenga una volatilidad anual concreta (por ejemplo, 20%). Si BTC tiene una volatilidad del 60%, compras un tercio del capital; si SPY tiene un 15%, compras el 100% (sin apalancar). Es la base de las carteras multiactivo del módulo 7: iguala la contribución al riesgo de activos muy distintos.

### Cuánto riesgo por operación

No hay número correcto, pero hay órdenes de magnitud:

- 0,25-0,5%: muy conservador, adecuado mientras una estrategia aún se valida.
- 1%: estándar en sistemas con 30-100 operaciones/año.
- 2%: agresivo. Una racha de 10 pérdidas (normal en tendencia) son −18%.
- más de 3%: el drawdown se vuelve psicológicamente insoportable mucho antes de ser matemáticamente fatal.`,
      },
      {
        id: 'kelly',
        titulo: 'Kelly, rachas y Monte Carlo',
        texto: `### El criterio de Kelly

Kelly da el tamaño que maximiza el crecimiento compuesto a largo plazo, si conoces exactamente tu ventaja:

~~~
f* = p − (1 − p) / b

p = probabilidad de ganar
b = payoff (ganancia media / pérdida media)
f* = fracción del capital a arriesgar por operación
~~~

Con p = 40% y b = 3: f* = 0,40 − 0,60/3 = **20%** del capital en riesgo por operación. Es una barbaridad, y por eso nadie usa Kelly completo:

- Tu p y tu b son estimaciones con error. Sobrestimar la ventaja y apostar Kelly completo te pone por encima del óptimo, donde el crecimiento cae deprisa y el riesgo de ruina se dispara.
- Incluso con la ventaja exacta, Kelly completo implica drawdowns del 50% o más con frecuencia.
- La práctica habitual es **medio Kelly o menos**: con medio Kelly obtienes en torno a tres cuartas partes del crecimiento con la mitad de volatilidad. Muchos gestores sistemáticos operan bastante por debajo de eso.

### Las rachas son más largas de lo que crees

Con un 40% de acierto, la probabilidad de encadenar 8 pérdidas seguidas en algún momento de 200 operaciones supera el 50%. No es mala suerte: es la distribución.

### Monte Carlo: el orden de las operaciones

El backtest es **un** orden concreto de operaciones. Si barajas esas mismas operaciones miles de veces (con reemplazo), obtienes la distribución de resultados que podría haber producido la misma ventaja con otra suerte. Lo útil es:

- **Drawdown P95**: el peor drawdown en 19 de cada 20 universos. Planifica tu capital y tu tolerancia contra este número, no contra el del backtest.
- **Probabilidad de un drawdown ≥ X%**: tu riesgo de "ruina práctica", el nivel en el que dejarías de operar el sistema.

> Limitación: el remuestreo supone que las operaciones son independientes. En la realidad las pérdidas se agrupan en ciertos regímenes, así que el Monte Carlo es un suelo del riesgo, no un techo.`,
      },
    ],
    labs: [
      {
        tipo: 'montecarlo',
        id: 'lab-riesgo',
        titulo: 'Laboratorio 5 · Cuánto arriesgar',
        intro: 'Se ejecuta una estrategia con 1% de riesgo por operación y se remuestrean sus operaciones 2.000 veces. El control de riesgo escala esas operaciones a otro tamaño. Kelly se calcula a partir de las propias operaciones.',
        activos: CRIPTO.concat(['SPY']),
        estrategias: ['donchian', 'tendencia_sma', 'rsi2'],
        inicial: { ticker: 'BTC-USD', estrategia: 'donchian', opciones: { stopAtr: 2, trailingAtr: 3, sizing: 'riesgo', riesgoPct: 1 } },
        umbralDdPct: 30,
        retos: [
          {
            id: 'r1',
            enunciado: 'Encuentra un riesgo por operación de al menos 0,5% con el que el drawdown P95 quede por debajo del 25%.',
            comprobar: ({ riesgoPct, mc }) => !!mc && riesgoPct >= 0.5 && mc.ddP95 < 25,
          },
          {
            id: 'r2',
            enunciado: 'Sube el riesgo hasta que la probabilidad de un drawdown ≥ 30% supere el 10%. Ese es tu límite práctico.',
            comprobar: ({ mc }) => !!mc && mc.probRuina > 10,
          },
          {
            id: 'r3',
            enunciado: 'Pon el riesgo en medio Kelly (±0,5 puntos) y mira el drawdown P95. ¿Lo aguantarías?',
            pista: 'El panel muestra el Kelly que implican las operaciones. Medio Kelly es la mitad de ese número.',
            comprobar: ({ riesgoPct, kellyPct, mc }) =>
              !!mc && kellyPct != null && kellyPct > 0 && Math.abs(riesgoPct - kellyPct / 2) <= 0.5,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'Capital 20.000 €, riesgo 1%, entrada 100, stop 95. ¿Cuántas unidades compras?',
        opciones: ['20', '40', '200', '400'],
        correcta: 1,
        explicacion: 'Riesgo = 200 €. Riesgo por unidad = 5. 200 / 5 = 40 unidades (4.000 € de nocional).',
      },
      {
        pregunta: 'Un sistema acierta el 50% con payoff 2. ¿Qué dice Kelly completo?',
        opciones: ['10%', '25%', '50%', '75%'],
        correcta: 1,
        explicacion: 'f* = 0,5 − 0,5/2 = 0,25. En la práctica operarías como mucho la mitad, y probablemente bastante menos.',
      },
      {
        pregunta: 'Tu backtest muestra un drawdown máximo del 18% y el P95 del Monte Carlo es del 31%. ¿Contra cuál planificas?',
        opciones: ['El 18%: es lo que pasó de verdad', 'El 31%, sabiendo que en real puede ser peor', 'La media de los dos', 'Ninguno: el drawdown no se puede planificar'],
        correcta: 1,
        explicacion: 'El 18% es un orden concreto de operaciones que no se repetirá. El P95 aproxima lo que puede pasar con la misma ventaja, y el remuestreo independiente aún subestima la agrupación de pérdidas.',
      },
    ],
  },

  // ══════════════════════════ 6 ══════════════════════════
  {
    id: 'validacion',
    numero: 6,
    titulo: 'Sobreajuste y validación',
    resumen: 'Cómo distinguir una ventaja real de un parámetro que solo ha memorizado el pasado.',
    duracion: '60 min',
    lecciones: [
      {
        id: 'sobreajuste',
        titulo: 'El problema de las múltiples pruebas',
        texto: `Si pruebas 100 combinaciones de parámetros sobre ruido puro, alguna saldrá con un Sharpe de 1,5 por pura casualidad. Si eliges esa y la llamas estrategia, has encontrado el máximo del ruido, no una ventaja. Esto es el **sobreajuste**, y es la razón principal por la que los sistemas que funcionan en backtest fallan en real.

Lo peligroso es que no requiere hacer nada mal a propósito. Basta con:

- Probar un parámetro, mirar el resultado y probar otro.
- Añadir un filtro porque "quita las pérdidas de 2018".
- Elegir el activo, el periodo o el timeframe donde mejor sale.
- Repetir el proceso semanas después con lo aprendido.

Cada mirada al resultado es una prueba más, aunque no la apuntes. Por eso se dice que **el conjunto fuera de muestra solo se puede usar una vez**: si lo miras, ajustas y vuelves a mirar, ya forma parte del entrenamiento.

### El Sharpe deflactado

López de Prado y Bailey formalizaron la corrección: el Sharpe que esperarías obtener de la mejor de N pruebas sin ventaja crece con N. Con unas 100 pruebas independientes en 5 años de datos diarios, un Sharpe de alrededor de 1 se puede explicar por azar. El **Deflated Sharpe Ratio** pregunta si tu Sharpe supera ese listón, teniendo en cuenta cuántas pruebas has hecho. La regla práctica: **anota cuántas variantes has probado**, porque ese número forma parte del resultado.

### Señales de sobreajuste

- Muchos parámetros para pocas operaciones. Una referencia razonable: al menos 30-50 operaciones por parámetro libre.
- Parámetros muy precisos (RSI 37, media 143) que no tienen explicación.
- Rendimiento que se desploma al mover un parámetro un paso.
- Filtros que se añadieron para eliminar periodos concretos.
- Diferencia grande entre dentro y fuera de muestra.`,
      },
      {
        id: 'robustez',
        titulo: 'Fuera de muestra, robustez y walk-forward',
        texto: `### Separar antes de mirar

Divide los datos **antes** de empezar: la parte antigua (dentro de muestra, IS) para investigar y la reciente (fuera de muestra, OOS) para validar una sola vez. Si la estrategia elegida en IS se hunde en OOS, estaba sobreajustada o el régimen cambió. Para decidir, las dos explicaciones llevan a lo mismo: no está lista.

### Mesetas, no picos

En una rejilla de parámetros, el mejor valor suele ser un pico rodeado de valores peores: es ruido. Lo que buscas es una **meseta**, una zona amplia donde casi todo funciona razonablemente. Si Donchian funciona con entradas de 20 a 60 días y salidas de 10 a 25, la ventaja es de la idea, no del parámetro. Elige el centro de la meseta, no su máximo.

### Walk-forward

Es la simulación más honesta de lo que harás en real:

1. Optimiza con los últimos N años.
2. Opera el año siguiente con los parámetros elegidos, sin tocarlos.
3. Avanza un año y repite.
4. Junta solo los años operados fuera de muestra.

El resultado incluye el coste de no saber qué parámetro será el mejor, que es exactamente tu situación real. Si el walk-forward se parece al mejor resultado IS, la ventaja es estable. Si es mucho peor, el "mejor parámetro" era sobre todo suerte.

### Otras pruebas de robustez

- **Varios activos** con los mismos parámetros (reto 2 del módulo 3).
- **Varios periodos**: ¿funciona en cada tercio de la historia o solo en uno?
- **Perturbación**: mover cada parámetro ±20% no debería cambiar el signo del resultado.
- **Control aleatorio** (módulo 1).

> En ELEVE: la validación fuera de muestra de crypto_breakout v5.1 sobre datos de Binance desde 2017 y la puerta de vigia-backtest son exactamente esta disciplina. La regla operativa es que los parámetros se congelan antes de ver los datos nuevos.`,
      },
    ],
    labs: [
      {
        tipo: 'rejilla',
        id: 'lab-validacion',
        titulo: 'Laboratorio 6 · Mesetas, picos y walk-forward',
        intro: 'Rejilla de 36 combinaciones de Donchian. A la izquierda, el Sharpe dentro de muestra (hasta el año de corte). A la derecha, el mismo cálculo fuera de muestra. Haz clic en una celda para elegirla.',
        activos: CRIPTO.concat(['SPY', 'QQQ']),
        estrategia: 'donchian',
        px: { clave: 'entrada', min: 10, max: 60, paso: 10 },
        py: { clave: 'salida', min: 5, max: 30, paso: 5 },
        corteAnio: 2021,
        opciones: { stopAtr: 2, trailingAtr: 0 },
        retos: [
          {
            id: 'r1',
            enunciado: 'Elige la mejor celda dentro de muestra y mira qué puesto ocupa fuera de muestra.',
            comprobar: ({ is, seleccion }) => {
              if (!is || !seleccion) return false
              const max = Math.max(...is.valores.flat())
              return is.valores[seleccion.iy][seleccion.ix] === max
            },
          },
          {
            id: 'r2',
            enunciado: 'Encuentra una celda de meseta: ella y todas sus vecinas con Sharpe IS > 0,5.',
            pista: 'Las celdas del borde tienen menos vecinas, pero cuentan igual.',
            comprobar: ({ is, seleccion }) => {
              if (!is || !seleccion) return false
              for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                  const fila = is.valores[seleccion.iy + dy]
                  const v = fila?.[seleccion.ix + dx]
                  if (v != null && v <= 0.5) return false
                }
              return true
            },
          },
          {
            id: 'r3',
            enunciado: 'Elige una celda que conserve fuera de muestra al menos el 50% de su Sharpe dentro de muestra (con IS > 0,5).',
            comprobar: ({ is, oos, seleccion }) => {
              if (!is || !oos || !seleccion) return false
              const a = is.valores[seleccion.iy][seleccion.ix]
              const b = oos.valores[seleccion.iy][seleccion.ix]
              return a > 0.5 && b >= 0.5 * a
            },
          },
          {
            id: 'r4',
            enunciado: 'Ejecuta el walk-forward y compara su Sharpe con el de la mejor celda dentro de muestra.',
            comprobar: ({ wf }) => !!wf,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'En una rejilla, la mejor celda tiene Sharpe 1,9 y sus vecinas entre 0,2 y 0,6. ¿Qué haces?',
        opciones: ['Elegirla: es la mejor', 'Desconfiar: es un pico aislado, probablemente ruido', 'Promediar sus parámetros', 'Añadir un filtro para mejorar las vecinas'],
        correcta: 1,
        explicacion: 'Un pico rodeado de valores mediocres es lo que produce el ruido. Una ventaja real suele aparecer como una meseta.',
      },
      {
        pregunta: '¿Qué mide el walk-forward que no mide un backtest optimizado?',
        opciones: [
          'Los costes de transacción',
          'El coste de no saber de antemano qué parámetro será el mejor',
          'La volatilidad del activo',
          'El número de operaciones',
        ],
        correcta: 1,
        explicacion: 'En real eliges con el pasado y operas el futuro. El walk-forward reproduce esa situación año a año.',
      },
      {
        pregunta: 'Has mirado el periodo fuera de muestra, has ajustado un filtro y lo has vuelto a mirar. ¿Qué ha pasado?',
        opciones: ['Nada: sigue siendo fuera de muestra', 'Ese periodo ya forma parte del entrenamiento: necesitas datos nuevos para validar', 'Has mejorado la robustez', 'Has eliminado el sesgo de supervivencia'],
        correcta: 1,
        explicacion: 'Cada mirada que influye en una decisión convierte esos datos en datos de entrenamiento.',
      },
    ],
  },

  // ══════════════════════════ 7 ══════════════════════════
  {
    id: 'cartera',
    numero: 7,
    titulo: 'Diversificación y carteras de estrategias',
    resumen: 'El único almuerzo gratis: combinar ventajas que no fallan a la vez.',
    duracion: '45 min',
    lecciones: [
      {
        id: 'correlacion',
        titulo: 'La correlación es lo que importa',
        texto: `Si combinas dos estrategias con el mismo Sharpe y correlación cero, el Sharpe de la cartera sube aproximadamente en un factor √2 (≈1,41). Con N estrategias independientes, en √N. Ninguna mejora de una sola estrategia da tanto como eso. Es la razón por la que los fondos sistemáticos operan decenas de mercados con reglas sencillas en lugar de un mercado con una regla perfecta.

~~~
Sharpe cartera ≈ Sharpe medio × √( N / (1 + (N − 1) × ρ) )

ρ = correlación media entre componentes
Con ρ = 0   y N = 4 → × 2,0
Con ρ = 0,5 y N = 4 → × 1,26
Con ρ = 0,9 y N = 4 → × 1,04
~~~

### La trampa cripto

BTC, ETH y SOL tienen correlaciones diarias en torno a 0,7-0,85. Operar los tres con la misma regla de ruptura **no es diversificar**: es una apuesta en cripto repartida en tres tickers. En una caída general del mercado cripto, las tres posiciones saltan a la vez. Para diversificar de verdad necesitas activos que se mueven por motivos distintos: acciones, bonos, oro, materias primas.

### Las correlaciones cambian

En las crisis, las correlaciones entre activos de riesgo tienden a 1 justo cuando más necesitas que no lo hagan. Los bonos protegieron las carteras de acciones durante 20 años y en 2022 cayeron junto con ellas. Mide la correlación en varios periodos, no solo en el total.`,
      },
      {
        id: 'construccion',
        titulo: 'De una estrategia a un sistema',
        texto: `### Tres capas de diversificación

1. **Activos**: la misma regla en mercados poco correlacionados (trend-following multiactivo con ETFs).
2. **Horizontes**: la misma idea en plazos distintos (Donchian 20 y 100). Fallan en momentos diferentes.
3. **Estrategias**: tendencia y reversión tienen correlación baja o negativa. La reversión gana en los laterales que desangran a la tendencia, y la tendencia gana en los movimientos largos que castigan a la reversión.

### Asignar capital

- **Partes iguales**: lo más robusto cuando no sabes nada. Es lo que hace este laboratorio.
- **Paridad de riesgo**: cada componente aporta la misma volatilidad, así que el activo volátil recibe menos capital. Es el sizing por volatilidad objetivo del módulo 5 aplicado a cada componente.
- **Optimización media-varianza**: casi siempre sobreajusta, porque los rendimientos esperados se estiman muy mal.

### Retirar o mantener

Una estrategia con ventaja real tendrá años malos. Retirarla en el fondo de su drawdown es la forma más común de destruir valor. La regla debe fijarse **antes**: retirar si el drawdown supera el P99 del Monte Carlo, si el número de operaciones se aleja mucho de lo esperado, o si la causa de la ventaja ha desaparecido (por ejemplo, un cambio estructural del mercado), no porque "lleva seis meses mal".

> En ELEVE: el siguiente paso de investigación anotado es trend-following multiactivo con ETFs. Este laboratorio es la primera aproximación: misma regla, varios mercados, partes iguales.`,
      },
    ],
    labs: [
      {
        tipo: 'cartera',
        id: 'lab-cartera',
        titulo: 'Laboratorio 7 · Trend-following multiactivo',
        intro: 'Elige los activos y una regla. Cada activo recibe la misma parte del capital y opera de forma independiente. La cartera empieza cuando todos los activos elegidos tienen historia suficiente.',
        activos: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'SPY', 'QQQ', 'IWM', 'TLT', 'GLD', 'DBC'],
        inicialActivos: ['SPY', 'TLT', 'GLD', 'BTC-USD'],
        estrategias: ['tendencia_sma', 'donchian', 'buy_hold'],
        retos: [
          {
            id: 'r1',
            enunciado: 'Con al menos 4 activos, consigue un drawdown de cartera menor que el del componente con menor drawdown.',
            comprobar: ({ activos, metricas, individuales }) => {
              if (!metricas || activos.length < 4) return false
              const minimo = Math.min(...activos.map((a) => individuales[a]?.maxDdPct ?? Infinity))
              return metricas.maxDdPct < minimo
            },
          },
          {
            id: 'r2',
            enunciado: 'Consigue un Sharpe de cartera superior al de todos sus componentes.',
            comprobar: ({ activos, metricas, individuales }) =>
              !!metricas && activos.length >= 2 && activos.every((a) => metricas.sharpe > (individuales[a]?.sharpe ?? Infinity)),
          },
          {
            id: 'r3',
            enunciado: 'Incluye SPY y un activo con correlación negativa con SPY.',
            comprobar: ({ activos, corr }) => {
              if (!corr || !activos.includes('SPY')) return false
              const i = corr.tickers.indexOf('SPY')
              return corr.tickers.some((t, j) => t !== 'SPY' && corr.matriz[i][j] < 0)
            },
          },
          {
            id: 'r4',
            enunciado: 'Prueba una cartera solo cripto (BTC, ETH, SOL) y compara su drawdown con el de una diversificada.',
            comprobar: ({ activos }) => activos.length === 3 && CRIPTO.every((c) => activos.includes(c)),
          },
        ],
      },
    ],
    test: [
      {
        pregunta: 'Cuatro estrategias con Sharpe 0,6 y correlación 0 entre ellas. ¿Sharpe aproximado de la cartera?',
        opciones: ['0,6', '0,85', '1,2', '2,4'],
        correcta: 2,
        explicacion: '0,6 × √4 = 1,2. Con correlación cero, el riesgo se diversifica y el retorno se suma.',
      },
      {
        pregunta: '¿Por qué operar BTC, ETH y SOL con la misma regla diversifica poco?',
        opciones: ['Porque tienen comisiones distintas', 'Porque sus correlaciones son altas: caen juntas', 'Porque SOL tiene menos historia', 'Sí diversifica mucho'],
        correcta: 1,
        explicacion: 'Con ρ ≈ 0,8, tres activos aportan casi lo mismo que uno.',
      },
      {
        pregunta: '¿Cuándo es razonable retirar una estrategia?',
        opciones: [
          'Tras seis meses en negativo',
          'Cuando se cumple un criterio fijado antes (por ejemplo, drawdown > P99 del Monte Carlo) o desaparece la causa de la ventaja',
          'Cuando otra estrategia gana más este mes',
          'Nunca',
        ],
        correcta: 1,
        explicacion: 'El criterio tiene que existir antes del drawdown. Decidirlo durante el drawdown es decidir con miedo.',
      },
    ],
  },

  // ══════════════════════════ 8 ══════════════════════════
  {
    id: 'produccion',
    numero: 8,
    titulo: 'Del backtest a producción',
    resumen: 'Paper trading, kill switches y la gobernanza que evita que un buen sistema se rompa.',
    duracion: '40 min',
    lecciones: [
      {
        id: 'degradacion',
        titulo: 'Por qué el real rinde menos que el backtest',
        texto: `Es normal que el rendimiento real quede entre un 30% y un 50% por debajo del backtest, incluso sin errores. Las causas habituales:

- **Sobreajuste residual**: por mucho cuidado que pongas, la estrategia que eliges es la que mejor salió entre las que probaste.
- **Ejecución**: slippage mayor del modelado, órdenes que no se llenan, latencia, caídas de la API justo en el momento de la señal.
- **Datos**: el backtest usa velas limpias; el sistema real ve datos con retrasos, huecos y correcciones.
- **Decaimiento de la ventaja**: si una anomalía es conocida y rentable, el capital acude y la erosiona.
- **Diferencias de implementación**: el código del backtest y el de producción hacen cosas distintas en casos límite.

La última es la más evitable. La solución es que **el backtest y el worker ejecuten literalmente el mismo código** de reglas, que es el principio de core/domain.py en ELEVE. Este curso usa un motor didáctico distinto a propósito, y por eso sus resultados no sirven para decidir qué se opera: sirven para entrenar el criterio.

### Paper trading con propósito

El paper no es "probar a ver qué pasa". Es una prueba con hipótesis:

1. Se congelan los parámetros (en ELEVE, los experimentos con /config de solo lectura).
2. Se define de antemano qué se espera: frecuencia de operaciones, rango de resultados plausibles según el Monte Carlo y drawdown máximo tolerable.
3. Se compara cada operación del paper con la que habría hecho el backtest el mismo día. Las discrepancias se investigan una a una.
4. Se fija una duración o un número mínimo de operaciones antes de juzgar.`,
      },
      {
        id: 'gobernanza',
        titulo: 'Kill switches y gobernanza del sistema',
        texto: `Un sistema automático necesita reglas sobre cuándo **no** debe operar, decididas en frío.

### Kill switches cuantitativos

- **Drawdown**: si el drawdown real supera el P95-P99 del Monte Carlo del backtest, algo es distinto de lo que se validó. Se para y se investiga.
- **Frecuencia**: si opera mucho más o mucho menos de lo esperado, la señal o los datos han cambiado. Un sistema que no abre posiciones durante cientos de ciclos también es una alarma: ELEVE lo vivió con el bug de numpy.bool_.
- **Racha**: más pérdidas seguidas de las que el Monte Carlo considera plausibles.
- **Técnicos**: datos viejos, errores de API, posiciones en el exchange que no cuadran con las del sistema.

### Gobernanza

Tu experiencia en compliance se aplica directamente aquí. Un sistema de trading es un proceso con riesgo operacional y merece los mismos controles:

- **Segregación de funciones**: quien investiga una estrategia no la aprueba sin una puerta objetiva (vigia-backtest).
- **Trazabilidad**: cada operación se puede rastrear hasta el commit, la spec y los datos que la generaron.
- **Gestión del cambio**: ningún parámetro se cambia en producción sin backtest, registro y periodo de paper.
- **Pre-mortem**: antes de activar, escribe cómo podría fallar y qué verías primero.
- **Diario de decisiones**: qué decidiste, con qué evidencia y qué esperabas. Releído seis meses después, es la mejor herramienta contra el sesgo de retrospectiva.

### La regla de oro

La intervención discrecional sobre un sistema validado (saltarse una señal, cerrar antes, "esta vez es diferente") convierte un proceso medible en uno que no lo es. Si crees que el sistema está mal, páralo según tus reglas y corrígelo con el proceso. No lo opere a medias.`,
      },
    ],
    labs: [
      {
        tipo: 'montecarlo',
        id: 'lab-killswitch',
        titulo: 'Laboratorio 8a · Calcula tu kill switch',
        intro: 'Elige la estrategia candidata y el riesgo con el que la operarías. El drawdown P99 del Monte Carlo es un umbral razonable para un kill switch de drawdown: si el real lo supera, el sistema ya no se comporta como el validado.',
        activos: CRIPTO.concat(['SPY', 'QQQ']),
        estrategias: ['donchian', 'tendencia_sma', 'cruce_medias', 'rsi2'],
        inicial: { ticker: 'BTC-USD', estrategia: 'donchian', opciones: { stopAtr: 2, trailingAtr: 3, sizing: 'riesgo', riesgoPct: 1 } },
        umbralDdPct: 25,
        retos: [
          {
            id: 'r1',
            enunciado: 'Configura una estrategia con al menos 30 operaciones y un riesgo entre 0,5% y 1,5%, y anota su DD P99 como kill switch.',
            comprobar: ({ actual, riesgoPct, mc }) =>
              !!actual && !!mc && actual.resultado.operaciones.length >= 30 && riesgoPct >= 0.5 && riesgoPct <= 1.5,
          },
        ],
      },
      {
        tipo: 'checklist',
        id: 'lab-checklist',
        titulo: 'Laboratorio 8b · Checklist de despliegue',
        intro: 'Antes de pasar una estrategia de paper a capital real. Cada punto debe tener una respuesta documentada, no un "creo que sí".',
        items: [
          { id: 'causal', texto: 'El backtest es causal y ejecuta el mismo código que el worker', detalle: 'Prueba de causalidad superada y una sola implementación de las reglas.' },
          { id: 'costes', texto: 'Costes realistas y coste de equilibrio ≥ 3× el real', detalle: 'Incluye slippage de stops con hueco.' },
          { id: 'puerta', texto: 'Pasa la puerta con margen, no por los pelos', detalle: '≥ 30 operaciones, PF sin la mejor > 1,5, mitad reciente positiva.' },
          { id: 'robustez', texto: 'Funciona en meseta de parámetros y en más de un activo o periodo' },
          { id: 'oos', texto: 'Validada fuera de muestra una sola vez, con parámetros congelados antes' },
          { id: 'pruebas', texto: 'Número de variantes probadas anotado', detalle: 'Contexto imprescindible para juzgar el Sharpe.' },
          { id: 'mc', texto: 'Drawdown P95 del Monte Carlo asumible con el capital y el riesgo elegidos' },
          { id: 'kill', texto: 'Kill switches de drawdown, frecuencia y técnicos definidos por escrito' },
          { id: 'paper', texto: 'Paper con hipótesis y comparación operación a operación contra el backtest' },
          { id: 'cambio', texto: 'Procedimiento de cambio: ningún parámetro se toca en producción sin backtest y registro' },
          { id: 'premortem', texto: 'Pre-mortem escrito: cómo puede fallar y qué señal lo anticiparía' },
          { id: 'diario', texto: 'Diario de decisiones iniciado con la tesis y lo que se espera' },
        ],
        retos: [
          {
            id: 'r1',
            enunciado: 'Repasa crypto_breakout contra la lista y marca solo lo que puedas demostrar hoy.',
            comprobar: ({ marcados }) => marcados.length >= 1,
          },
          {
            id: 'r2',
            enunciado: 'Completa los 12 puntos antes de poner capital real.',
            comprobar: ({ marcados }) => marcados.length >= 12,
          },
        ],
      },
    ],
    test: [
      {
        pregunta: '¿Cuál es la causa más evitable de que el real rinda menos que el backtest?',
        opciones: ['El decaimiento de la ventaja', 'Que el código del backtest y el de producción sean distintos', 'La volatilidad', 'Los impuestos'],
        correcta: 1,
        explicacion: 'Si backtest y worker ejecutan el mismo código de reglas, esa fuente de discrepancia desaparece por construcción.',
      },
      {
        pregunta: 'Tu sistema lleva un drawdown del 22% y el P99 del Monte Carlo es del 28%. ¿Qué haces?',
        opciones: [
          'Pararlo: está perdiendo',
          'Seguir según las reglas: está dentro de lo esperado, aunque duela',
          'Doblar el tamaño para recuperar',
          'Saltarte las próximas señales hasta que mejore',
        ],
        correcta: 1,
        explicacion: 'El kill switch se fijó en frío para este momento. Romperlo en caliente es la decisión que no se puede medir.',
      },
      {
        pregunta: 'Un worker lleva cientos de ciclos sin abrir posiciones en un mercado con tendencia. ¿Qué indica?',
        opciones: ['Que es prudente', 'Una alarma de frecuencia: probablemente un fallo de datos o de lógica', 'Que los filtros funcionan', 'Nada'],
        correcta: 1,
        explicacion: 'Una frecuencia muy distinta de la esperada es una señal técnica, como pasó con el bug de numpy.bool_ en ELEVE.',
      },
    ],
  },
]
