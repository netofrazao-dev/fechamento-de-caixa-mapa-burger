import { diaDaSemana } from './datas'

/** Contas de desenho dos gráficos de colunas (um dia em cada coluna). */

/** Número curto para o eixo: 350, "2,5 mil", "-1 mil". */
export function numeroCurto(v: number): string {
  const a = Math.abs(v)
  const texto = a >= 1000 ? `${(a / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : a.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return v < 0 ? `-${texto}` : texto
}

/** Marcas redondas do eixo (0, 1 mil, 2 mil...) que cobrem do menor ao maior valor e sempre passam pelo zero. */
export function marcasDoEixo(menor: number, maior: number, quantas = 3): number[] {
  const de = Math.min(0, menor)
  const ate = Math.max(0, maior)
  const bruto = Math.max(ate - de, 1) / quantas
  const grandeza = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * grandeza).find((p) => p >= bruto) ?? 10 * grandeza
  const marcas: number[] = []
  for (let i = Math.floor(de / passo); i <= Math.ceil(ate / passo); i++) marcas.push(Math.round(i * passo * 100) / 100 || 0)
  return marcas.length > 1 ? marcas : [0, passo]
}

/** Coluna que sai da linha do zero (`base`) e termina em `ponta`, com os cantos da ponta arredondados. */
export function desenhoDaColuna(x: number, largura: number, base: number, ponta: number): string {
  const altura = Math.max(2, Math.abs(base - ponta))
  const r = Math.min(4, largura / 2, altura)
  const paraCima = ponta <= base
  const fim = paraCima ? base - altura : base + altura
  const curva = paraCima ? fim + r : fim - r
  return `M${x},${base} V${curva} Q${x},${fim} ${x + r},${fim} H${x + largura - r} Q${x + largura},${fim} ${x + largura},${curva} V${base} Z`
}

/**
 * O que escrever embaixo de cada coluna, sem um nome encostar no outro. `passo` = largura de cada dia em pixels.
 * Poucos dias: "qua 17". Um mês: 1, 5, 10... Muitos meses: só o começo de cada um ("1/12").
 */
export function rotulosDosDias(datas: string[], passo: number): (string | null)[] {
  const numero = (d: string) => Number(d.slice(8, 10))
  if (datas.length <= 7 && passo >= 38) return datas.map((d) => `${diaDaSemana(d).slice(0, 3)} ${numero(d)}`)
  if (passo >= 17) return datas.map((d) => String(numero(d)))
  const doMes = passo * 5 >= 24
  let ultimo = -Infinity
  return datas.map((d, i) => {
    const n = numero(d)
    const cabe = (i - ultimo) * passo >= (doMes ? 20 : 34)
    if (!cabe || !(n === 1 || (doMes && n % 5 === 0))) return null
    ultimo = i
    return doMes ? String(n) : `1/${Number(d.slice(5, 7))}`
  })
}
