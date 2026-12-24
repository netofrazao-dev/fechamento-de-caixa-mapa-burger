import { memo, type ReactNode } from 'react'
import { Banknote, Bike, Coffee, CupSoda, Gift, Users, UtensilsCrossed } from 'lucide-react'
import { totalMarmitas } from '../lib/calculations'
import type { ConteudoRelatorio } from '../lib/mesclagem'
import type { ProdutosEstoque } from '../lib/useProdutosEstoque'
import { resumoConsumo, resumoEstoque, resumoSecaoSangrias, sangriaSemMotivo } from '../lib/resumosRelatorio'
import { plural } from '../lib/texto'
import { useToque } from '../lib/useToque'
import type { Funcionario, Turno, Vale } from '../types/fechamento'
import ContadorPratos from './ContadorPratos'
import EstoqueForm from './EstoqueForm'
import ListaConsumo from './ListaConsumo'
import SangriasRelatorio from './SangriasRelatorio'
import Secao from './Secao'
import SeletorFuncionarios from './SeletorFuncionarios'

interface Props {
  c: ConteudoRelatorio
  mudar: (m: Partial<ConteudoRelatorio>) => void
  turno: Turno
  funcionarios: Funcionario[] | undefined
  /** Acerto do mês fechado: o consumo de funcionários não muda. */
  consumoTravado: boolean
  /** Vales do dia (null = buscando). */
  vales: Vale[] | null
  erroVales?: string | null
  onValesMudou: (mudanca: { lancado?: Vale; excluidoId?: string }) => void
  /** Avisa que tem um vale começado e ainda não lançado. */
  onValePelaMetade?: (sim: boolean) => void
  /** Dias antigos: marmitas contadas no fechamento do caixa. */
  marmitasNoFechamento?: number
  /** Parte dos prints (relatórios abertos sozinhos, fora da tela da noite). */
  prints?: ReactNode
  /** Produtos que entram na contagem do estoque. */
  produtos: ProdutosEstoque
  /** Abre a contagem em tela cheia (só na tela da noite). No celular, a parte do estoque é ela. */
  onContarEstoque?: () => void
}

/** As partes do relatório do dia. Cada uma abre com um toque; fechada, mostra o resumo do que tem. */
function CamposRelatorio(props: Props) {
  const { c, mudar, turno, funcionarios, consumoTravado, vales, erroVales, onValesMudou, onValePelaMetade, marmitasNoFechamento = 0, prints, produtos, onContarEstoque } = props
  const noite = turno === 'noite'
  const toque = useToque()
  return (
    <>
      {/* Marmitas: só nos dias antigos da manhã (à noite vendem hambúrguer e ninguém conta). */}
      {!noite && (
        <>
          <TituloGrupo>Vendas</TituloGrupo>
          <Secao
            titulo="Marmitas vendidas"
            icone={UtensilsCrossed}
            resumo={totalMarmitas(c.marmitas) > 0 ? plural(totalMarmitas(c.marmitas), 'marmita') : 'Nenhuma contada'}
            ajuda="Toque no + de cada prato vendido. Dá para ir contando durante o dia, no PC ou no celular (os dois somam)."
          >
            {marmitasNoFechamento > 0 && (
              <p className="rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/70 px-3 py-2 text-xs text-blue-900 dark:text-blue-200">
                Neste dia as marmitas foram contadas no fechamento do caixa: {marmitasNoFechamento}. É esse número que vale enquanto
                não contar aqui.
              </p>
            )}
            <ContadorPratos value={c.marmitas} onChange={(marmitas) => mudar({ marmitas })} />
          </Secao>
        </>
      )}

      <TituloGrupo>{noite ? 'Consumo e cortesia' : 'Ocorrências do dia'}</TituloGrupo>
      {!noite && (
        <Secao
          titulo="Funcionários que comeram"
          icone={Users}
          resumo={c.funcionariosQueComeram.length > 0 ? c.funcionariosQueComeram.join(', ') : 'Nenhum'}
          ajuda="Toque no nome de quem comeu na loja hoje."
        >
          <SeletorFuncionarios value={c.funcionariosQueComeram} onChange={(funcionariosQueComeram) => mudar({ funcionariosQueComeram })} />
        </Secao>
      )}

      <Secao
        titulo="Consumo de funcionários"
        lugar="consumo"
        icone={Coffee}
        resumo={`${resumoConsumo(c.consumoLojaMensal, 'Nenhum')}${consumoTravado ? ' · acerto fechado' : ''}`}
        ajuda="O que o funcionário consumiu na loja. Entra no Acerto do mês e é descontado do salário."
      >
        {consumoTravado && (
          <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            O acerto deste mês já foi fechado: o consumo de funcionários está travado. Para corrigir, é preciso reabrir o Acerto do mês antes.
          </p>
        )}
        <ListaConsumo
          value={c.consumoLojaMensal}
          onChange={(consumoLojaMensal) => mudar({ consumoLojaMensal })}
          placeholderPessoa="Funcionário"
          funcionarios={funcionarios}
          travado={consumoTravado}
        />
      </Secao>

      <Secao
        titulo="Consumo dos motoboys"
        lugar="motoboys"
        icone={Bike}
        resumo={resumoConsumo(c.consumoLojaMotoboys, 'Nenhum')}
        ajuda="O que os motoboys consumiram."
      >
        <ListaConsumo value={c.consumoLojaMotoboys} onChange={(consumoLojaMotoboys) => mudar({ consumoLojaMotoboys })} placeholderPessoa="Motoboy" />
      </Secao>

      <Secao
        titulo="Cortesia a clientes"
        lugar="cortesia"
        icone={Gift}
        resumo={resumoConsumo(c.cortesiaClientes, 'Nenhuma')}
        ajuda="O que foi dado de cortesia a clientes."
      >
        <ListaConsumo value={c.cortesiaClientes} onChange={(cortesiaClientes) => mudar({ cortesiaClientes })} placeholderPessoa="Cliente" />
      </Secao>

      <TituloGrupo>Dinheiro que saiu</TituloGrupo>
      <Secao
        titulo="Sangrias e vales"
        lugar="sangrias"
        icone={Banknote}
        resumo={resumoSecaoSangrias(c.sangrias, vales ?? [])}
        alerta={sangriaSemMotivo(c.sangrias)}
        ajuda="Compras, pagamentos e vales pagos com dinheiro do caixa entram no total de sangrias. Compras no PIX do patrão ficam só registradas. Não mexem no Total LC."
      >
        <SangriasRelatorio
          value={c.sangrias}
          onChange={(sangrias) => mudar({ sangrias })}
          data={c.data}
          turno={turno}
          vales={vales}
          erroVales={erroVales}
          onValesMudou={onValesMudou}
          onValePelaMetade={onValePelaMetade}
        />
      </Secao>

      <TituloGrupo>{prints ? 'Estoque e prints' : 'Estoque'}</TituloGrupo>
      <Secao
        titulo="Estoque quente"
        lugar="estoque"
        icone={CupSoda}
        resumo={resumoEstoque(c.estoqueQuente, produtos.nomes)}
        ajuda="Quantas tem de cada bebida agora. Se não tem nenhuma, conte zero: assim dá para saber que não foi esquecida."
        onAbrir={toque ? onContarEstoque : undefined}
      >
        <EstoqueForm
          value={c.estoqueQuente}
          onChange={(estoqueQuente) => mudar({ estoqueQuente })}
          produtos={produtos}
          dicaCelular={Boolean(onContarEstoque)}
        />
      </Secao>
      {prints}
    </>
  )
}

/** Título de um grupo de seções ("Vendas", "Dinheiro que saiu"...). */
function TituloGrupo({ children }: { children: string }) {
  return <h2 className="titulo-bloco px-1 pt-3">{children}</h2>
}

export default memo(CamposRelatorio)
