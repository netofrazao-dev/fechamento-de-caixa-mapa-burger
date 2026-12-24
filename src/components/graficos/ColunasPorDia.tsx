import { useState, type PointerEvent, type ReactNode } from 'react'
import { diaDaSemana, formatarDiaMes } from '../../lib/datas'
import { numeroCurto, rotulosDosDias } from '../../lib/grafico'
import { useLargura } from '../../lib/useLargura'

const ESQUERDA = 42
const TOPO = 8
const BASE = 22
const LARGURA_BALAO = 168

export interface AreaDoGrafico {
  /** Altura na tela de um valor. */
  y: (v: number) => number
  /** Onde começa e termina a área das colunas. */
  x1: number
  x2: number
}

interface Props {
  /** Um dia em cada coluna (YYYY-MM-DD). */
  datas: string[]
  marcas: number[]
  altura?: number
  descricao: string
  coluna: (i: number, area: AreaDoGrafico & { x: number; largura: number }) => ReactNode
  /** Linhas por cima das colunas (médias). */
  linhas?: (area: AreaDoGrafico) => ReactNode
  /** O que o balão diz do dia tocado. */
  balao: (i: number) => ReactNode
  legenda?: ReactNode
}

/**
 * Base dos gráficos de um dia por coluna: eixo, dias embaixo e o balão do dia tocado. Passe o mouse,
 * arraste o dedo ou use as setas do teclado para ir de um dia para o outro.
 */
export default function ColunasPorDia({ datas, marcas, altura = 190, descricao, coluna, linhas, balao, legenda }: Props) {
  const [ref, largura] = useLargura<HTMLDivElement>()
  const [ativo, setAtivo] = useState<number | null>(null)
  const menor = Math.min(...marcas)
  const maior = Math.max(...marcas)
  const passo = Math.max(0, largura - ESQUERDA) / Math.max(datas.length, 1)
  const larguraColuna = Math.min(24, Math.max(2, passo - 2)) // 2 px entre uma e outra
  const area: AreaDoGrafico = {
    y: (v) => TOPO + (1 - (v - menor) / (maior - menor)) * (altura - TOPO - BASE),
    x1: ESQUERDA,
    x2: largura,
  }
  const meio = (i: number) => ESQUERDA + passo * (i + 0.5)
  const nomes = rotulosDosDias(datas, passo)
  const aqui = ativo !== null && ativo < datas.length ? ativo : null

  function apontar(e: PointerEvent<SVGSVGElement>) {
    const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - ESQUERDA) / passo)
    setAtivo(i >= 0 && i < datas.length ? i : null)
  }

  return (
    <figure>
      <div ref={ref} className="relative" style={{ height: altura }}>
        {largura > 0 && (
          <svg
            width={largura}
            height={altura}
            role="img"
            aria-label={descricao}
            tabIndex={0}
            className="block touch-pan-y rounded-lg select-none"
            onPointerDown={apontar}
            onPointerMove={apontar}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setAtivo(null)}
            onBlur={() => setAtivo(null)}
            onKeyDown={(e) => {
              const passos = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (passos) setAtivo((a) => (a === null ? (passos > 0 ? 0 : datas.length - 1) : Math.min(datas.length - 1, Math.max(0, a + passos))))
            }}
          >
            {aqui !== null && (
              <rect x={ESQUERDA + passo * aqui} y={TOPO} width={passo} height={altura - TOPO - BASE} rx={3} className="fill-gray-200/70 dark:fill-gray-800" />
            )}
            {marcas.map((v) => (
              <g key={v}>
                <line
                  x1={ESQUERDA}
                  x2={largura}
                  y1={area.y(v)}
                  y2={area.y(v)}
                  strokeWidth={1}
                  className={v === 0 ? 'stroke-gray-300 dark:stroke-gray-600' : 'stroke-gray-200/80 dark:stroke-gray-800'}
                />
                <text x={ESQUERDA - 7} y={area.y(v) + 4} textAnchor="end" fontSize={11} className="fill-gray-500 dark:fill-gray-400">
                  {numeroCurto(v)}
                </text>
              </g>
            ))}
            {datas.map((d, i) => (
              <g key={d}>
                {coluna(i, { ...area, x: meio(i) - larguraColuna / 2, largura: larguraColuna })}
                {nomes[i] && (
                  <text
                    x={meio(i)}
                    y={altura - 5}
                    textAnchor="middle"
                    fontSize={11}
                    className={aqui === i ? 'fill-gray-900 font-bold dark:fill-gray-50' : 'fill-gray-500 dark:fill-gray-400'}
                  >
                    {nomes[i]}
                  </text>
                )}
              </g>
            ))}
            {linhas?.(area)}
          </svg>
        )}
        {aqui !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 rounded-xl bg-gray-900 px-3 py-2 text-xs leading-snug text-white shadow-lg dark:bg-gray-100 dark:text-gray-900"
            style={{ width: LARGURA_BALAO, left: Math.min(Math.max(0, largura - LARGURA_BALAO), Math.max(0, meio(aqui) - LARGURA_BALAO / 2)) }}
          >
            {balao(aqui)}
            <p className="opacity-75">
              {diaDaSemana(datas[aqui])}, {formatarDiaMes(datas[aqui])}
            </p>
          </div>
        )}
      </div>
      {legenda && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">{legenda}</div>}
    </figure>
  )
}
