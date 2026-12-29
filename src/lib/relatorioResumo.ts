/**
 * Textos e contas dos relatórios em linguagem simples (pra quem não usa o
 * sistema no dia a dia entender: patrões, contador).
 */
import type { Fechamento, RelatorioDiario, StatusFechamento } from '../types/fechamento'
import { agregarVendasPorPrato, formatarMoeda, totalMarmitas, totalVendasDoDia } from './calculations'
import { resumoSangrias, type ValeDaSangria } from './sangrias'
import { plural } from './texto'
import { normalizarNome, somarValores } from './vales'

/** Quem fez o relatório, quando não foi a mesma pessoa que fechou o caixa ('' = foi a mesma). */
export function outroAutor(rel: Pick<RelatorioDiario, 'responsavel'>, fechamentos: Fechamento[]): string {
  return fechamentos.some((f) => f.responsavel === rel.responsavel) ? '' : rel.responsavel
}

/** Total de vendas de vários fechamentos (null se algum não tem o total de vendas do LC). */
export function vendasDosFechamentos(fechamentos: Fechamento[]): number | null {
  if (fechamentos.length === 0) return null
  const valores = fechamentos.map((f) => totalVendasDoDia(f))
  return valores.some((v) => v === null) ? null : somarValores(valores as number[])
}

/** Os números do dia que vão para o WhatsApp: o PDF e a mensagem escrita usam estes mesmos. */
export function resumoDoDia(rel: RelatorioDiario, fechamentos: Fechamento[], vales: ValeDaSangria[]) {
  // As sangrias são lançadas no relatório; fechamentos antigos podem ter as suas.
  // Compras, pagamentos e vales saíram do caixa; o PIX do patrão fica fora do total.
  const sangriasDoFechamento = fechamentos.flatMap((f) => f.sangrias)
  const { compras, pagamentos, pix, totalPix, totalVales } = resumoSangrias(rel.sangrias, vales)
  const sangriasDoRelatorio = [...compras, ...pagamentos]
  const sangrias = sangriasDoRelatorio.length > 0 ? sangriasDoRelatorio : sangriasDoFechamento
  // Marmitas: contadas no relatório do dia (dias antigos: no fechamento).
  const contagens = rel.marmitas?.length ? [{ marmitas: rel.marmitas }] : fechamentos
  return {
    outroAutor: outroAutor(rel, fechamentos),
    /** O que sobrou (+) ou faltou (-) no caixa, já com o ajuste manual. */
    diferenca: somarValores(fechamentos.map((f) => f.resultado.diferencaFinal)),
    ajuste: somarValores(fechamentos.map((f) => f.resultado.ajusteAplicado)),
    /** null = o total de vendas do LC não foi informado (dias antigos). */
    vendas: vendasDosFechamentos(fechamentos),
    /** Compras e pagamentos feitos com dinheiro do caixa. */
    sangrias,
    sangriasDoRelatorio,
    sangriasDoFechamento,
    /** Compras + pagamentos + vales. */
    totalSangrias: somarValores([...sangrias.map((s) => s.valor), totalVales]),
    /** Compras no PIX do patrão: só registradas, não saíram do caixa. */
    pix,
    totalPix,
    /** Marmitas de cada prato, do mais vendido para o menos vendido. */
    pratos: agregarVendasPorPrato(contagens),
    marmitas: contagens.reduce((acc, x) => acc + totalMarmitas(x.marmitas), 0),
  }
}

export interface ItemPagamento {
  rotulo: string
  valor: number
}

/**
 * De onde veio o total do caixa (LC + Brendi), por forma de pagamento.
 * A soma dos itens é exatamente o Total Caixa. Itens zerados não aparecem.
 */
export function formasDePagamento(fechamentos: Fechamento[]): ItemPagamento[] {
  const soma = (f: (x: Fechamento) => number) => somarValores(fechamentos.map(f))
  const itens: ItemPagamento[] = [
    { rotulo: ROTULO_DINHEIRO_CAIXA, valor: soma((f) => f.lc.dinheiroFechamento) },
    { rotulo: 'PIX', valor: soma((f) => f.lc.pix + f.brendi.pix) },
    { rotulo: 'Cartão de débito', valor: soma((f) => f.lc.debito + f.brendi.debito) },
    { rotulo: 'Cartão de crédito', valor: soma((f) => f.lc.credito + f.brendi.credito) },
    { rotulo: 'Crédito online (Brendi)', valor: soma((f) => f.brendi.creditoOnline) },
    { rotulo: 'Ticket / vale-refeição', valor: soma((f) => f.lc.ticket) },
    { rotulo: 'Consumo da loja', valor: soma((f) => f.lc.consumoLoja) },
    { rotulo: 'A prazo (fiado)', valor: soma((f) => f.lc.aPrazo) },
  ]
  return itens.filter((i) => i.valor > 0).sort((a, b) => b.valor - a.valor)
}

export interface ResumoPessoa {
  /** '' = fechamentos sem nome (de antes de o sistema perguntar). */
  nome: string
  fechamentos: number
  /** Quantos fecharam sem sobra nem falta. */
  certos: number
  vezesSobrou: number
  sobrou: number
  vezesFaltou: number
  /** Total que faltou (valor positivo). */
  faltou: number
  /** Quantos tiveram ajuste manual: a diferença final pode estar zerada por causa dele. */
  comAjuste: number
}

/**
 * Sobras e faltas de cada pessoa que fechou o caixa, de quem fechou mais para quem fechou menos.
 * O mesmo nome escrito de outro jeito (maiúscula, acento) é a mesma pessoa. Os sem nome ficam
 * juntos no fim; se nenhum fechamento tem nome (meses antigos), a lista é vazia.
 */
export function resumoPorPessoa(fechamentos: Fechamento[]): ResumoPessoa[] {
  const grupos = new Map<string, Fechamento[]>()
  for (const f of [...fechamentos].sort((a, b) => a.data.localeCompare(b.data))) {
    const chave = normalizarNome(f.responsavel)
    grupos.set(chave, [...(grupos.get(chave) ?? []), f])
  }
  if (![...grupos.keys()].some(Boolean)) return []
  return [...grupos.values()]
    .map((fs) => {
      const com = (status: StatusFechamento) => fs.filter((f) => f.resultado.status === status)
      const soma = (lista: Fechamento[]) => Math.abs(somarValores(lista.map((f) => f.resultado.diferencaFinal)))
      return {
        nome: fs[fs.length - 1].responsavel.trim(), // como foi escrito da última vez
        fechamentos: fs.length,
        certos: com('fechou').length,
        vezesSobrou: com('sobrou').length,
        sobrou: soma(com('sobrou')),
        vezesFaltou: com('faltou').length,
        faltou: soma(com('faltou')),
        comAjuste: fs.filter((f) => f.ajuste.tipo && f.ajuste.valor > 0).length,
      }
    })
    .sort((a, b) => Number(!a.nome) - Number(!b.nome) || b.fechamentos - a.fechamentos || a.nome.localeCompare(b.nome))
}

/** Nome do dinheiro em espécie contado no fim (o que fica na gaveta para o próximo turno). */
export const ROTULO_DINHEIRO_CAIXA = 'Dinheiro em espécie que ficou no caixa no fim'

/**
 * Explica o dinheiro em espécie que ficou no caixa: é o que foi deixado na gaveta
 * para o próximo turno, então já tem o troco de abertura e o dinheiro do Brendi
 * dentro, e já está sem o que saiu em sangrias. Null se não há dinheiro.
 */
export function notaDinheiroGaveta(fechamentos: Fechamento[]): string | null {
  const dinheiro = somarValores(fechamentos.map((f) => f.lc.dinheiroFechamento))
  if (dinheiro <= 0) return null
  const abertura = somarValores(fechamentos.map((f) => f.lc.dinheiroAbertura))
  const brendi = somarValores(fechamentos.map((f) => f.brendi.dinheiro))
  const dentro = [
    abertura > 0 ? `o troco de abertura (${formatarMoeda(abertura)})` : '',
    brendi > 0 ? `o dinheiro recebido pelo Brendi (${formatarMoeda(brendi)})` : '',
  ].filter(Boolean)
  return (
    `${ROTULO_DINHEIRO_CAIXA} = o que foi deixado na gaveta para o próximo turno` +
    (dentro.length ? `. Já inclui ${dentro.join(' e ')}` : '') +
    ', e já está sem o que saiu em sangrias. Não é o total de vendas.'
  )
}

/**
 * Total de vendas de um período: soma, dia a dia, "Total de vendas" do LC + vendas do Brendi (com o dinheiro).
 * Dia sem o total de vendas do LC (fechamentos antigos) fica de fora e é contado em diasSem.
 */
export function vendasDoPeriodo(fechamentos: Fechamento[]): { total: number; diasCom: number; diasSem: number } {
  const porDia = new Map<string, (number | null)[]>()
  for (const f of fechamentos) porDia.set(f.data, [...(porDia.get(f.data) ?? []), totalVendasDoDia(f)])
  let total = 0
  let diasCom = 0
  let diasSem = 0
  for (const valores of porDia.values()) {
    if (valores.some((v) => v === null)) diasSem++
    else {
      diasCom++
      total = somarValores([total, ...(valores as number[])])
    }
  }
  return { total, diasCom, diasSem }
}

/** Um relatório por dia (para tabelas de um dia por linha): o da manhã; sem ele, o da noite. */
export function relatorioPrincipalPorDia<R extends { data: string; turno?: string }>(relatorios: R[]): Map<string, R> {
  const m = new Map<string, R>()
  for (const r of relatorios) if (r.turno === 'noite' && !m.has(r.data)) m.set(r.data, r)
  for (const r of relatorios) if (r.turno !== 'noite') m.set(r.data, r)
  return m
}

export function statusPorDiferenca(diferenca: number): StatusFechamento {
  if (Math.abs(diferenca) < 0.005) return 'fechou'
  return diferenca > 0 ? 'sobrou' : 'faltou'
}

/** Cor do texto de uma sobra ou falta. */
export const COR_DIFERENCA: Record<StatusFechamento, string> = {
  fechou: 'text-green-700 dark:text-green-400',
  sobrou: 'text-blue-700 dark:text-blue-400',
  faltou: 'text-red-700 dark:text-red-400',
}

/** Título e frase explicando o resultado do caixa. */
export function situacaoDoCaixa(diferencaFinal: number, ajusteAplicado = 0): {
  status: StatusFechamento
  titulo: string
  frase: string
} {
  const status = statusPorDiferenca(diferencaFinal)
  const valor = formatarMoeda(Math.abs(diferencaFinal))
  const ajuste =
    Math.abs(ajusteAplicado) >= 0.005
      ? ` (já considerando o ajuste manual de ${ajusteAplicado > 0 ? '+' : '-'}${formatarMoeda(Math.abs(ajusteAplicado))})`
      : ''
  if (status === 'fechou') {
    return {
      status,
      titulo: 'CAIXA FECHOU CERTINHO',
      frase: `O dinheiro contado bate com o que foi registrado no sistema${ajuste}.`,
    }
  }
  if (status === 'sobrou') {
    return {
      status,
      titulo: `SOBROU ${valor}`,
      frase: `O caixa contado ficou ${valor} acima do registrado no sistema${ajuste}.`,
    }
  }
  return {
    status,
    titulo: `FALTOU ${valor}`,
    frase: `O caixa contado ficou ${valor} abaixo do registrado no sistema${ajuste}.`,
  }
}

function diaMes(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

/** Frases do resumo do mês. */
export function resumoDoMes(params: {
  dias: { data: string; totalCaixaDia: number; diferencaFinalDia: number }[]
  diasSemFechamento: number
  totalMarmitas: number
  /** "o mês" (padrão) ou "a semana" — usado nas frases. */
  periodo?: 'o mês' | 'a semana'
}): string[] {
  const { dias, diasSemFechamento, totalMarmitas, periodo = 'o mês' } = params
  if (dias.length === 0) return ['Nenhum fechamento de caixa registrado neste mês.']
  const fechou = dias.filter((d) => statusPorDiferenca(d.diferencaFinalDia) === 'fechou').length
  const sobrou = dias.filter((d) => statusPorDiferenca(d.diferencaFinalDia) === 'sobrou').length
  const faltou = dias.length - fechou - sobrou
  const diferenca = somarValores(dias.map((d) => d.diferencaFinalDia))
  const maior = [...dias].sort((a, b) => b.totalCaixaDia - a.totalCaixaDia)[0]
  const menor = [...dias].sort((a, b) => a.totalCaixaDia - b.totalCaixaDia)[0]

  const frases = [
    // Sem somar o total do caixa do período: o dinheiro contado tem o troco de abertura dentro (não é "vendas").
    `${plural(dias.length, 'dia')} com fechamento: o caixa fechou certinho em ${fechou}, sobrou em ${sobrou} e faltou em ${faltou}.`,
    statusPorDiferenca(diferenca) === 'fechou'
      ? `Somando ${periodo}, as diferenças se compensaram: saldo zero.`
      : `Somando ${periodo}, ${diferenca > 0 ? 'sobraram' : 'faltaram'} ${formatarMoeda(Math.abs(diferenca))} no total.`,
  ]
  if (dias.length > 1) {
    frases.push(
      `Maior total no caixa: ${diaMes(maior.data)} (${formatarMoeda(maior.totalCaixaDia)}). ` +
        `Menor: ${diaMes(menor.data)} (${formatarMoeda(menor.totalCaixaDia)}).`,
    )
  }
  if (totalMarmitas > 0) {
    frases.push(`Marmitas vendidas: ${totalMarmitas} (média de ${Math.round(totalMarmitas / dias.length)} por dia).`)
  }
  if (diasSemFechamento > 0) frases.push(`Atenção: ${plural(diasSemFechamento, 'dia')} sem fechamento registrado.`)
  return frases
}
