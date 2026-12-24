import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CupSoda, Lightbulb, ListChecks, Moon, ScrollText, Send, Store, Wrench } from 'lucide-react'
import Secao from '../components/Secao'
import { useAuth } from '../lib/auth'
import { HORA_FIM_DA_NOITE } from '../lib/turno'

/** Passo numerado. */
function Passo({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex items-center justify-center w-7 h-7 shrink-0 rounded-full bg-marca-700 text-white text-sm font-bold">{n}</span>
      <div className="min-w-0 space-y-1 pt-0.5">
        <p className="text-sm font-bold text-gray-900 dark:text-gray-100">{titulo}</p>
        <div className="text-sm text-gray-700 dark:text-gray-300 space-y-1">{children}</div>
      </div>
    </li>
  )
}

/** Campo e o que colocar nele. */
function Campo({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <li className="text-sm text-gray-700 dark:text-gray-300">
      <span className="font-semibold text-gray-900 dark:text-gray-100">{nome}:</span> {children}
    </li>
  )
}

function Dica({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/70 px-3.5 py-2.5 text-sm text-sky-900 dark:text-sky-200">
      <Lightbulb size={16} className="shrink-0 mt-0.5" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

/** Guia de quem fecha o caixa. O dono também pode abrir para conferir. */
export default function Ajuda() {
  const { papel } = useAuth()
  const noite = papel === 'noite'

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-24">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">Como usar</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Guia rápido do fechamento e do relatório da noite. Leva 3 minutos.</p>
      </header>

      {!noite && (
        <p className="flex gap-2 rounded-xl bg-gray-100 dark:bg-gray-800 px-3.5 py-2.5 text-sm text-gray-700 dark:text-gray-200">
          <Moon size={16} className="shrink-0 mt-0.5" aria-hidden />
          <span>
            Este é o guia de quem fecha o caixa. Os nomes que aparecem em "Quem está fechando o caixa?" você escolhe em{' '}
            <Link to="/cadastros" className="font-semibold underline">Cadastros</Link> → Funcionários → <strong>Caixa</strong>. O{' '}
            <strong>login da noite</strong> vê só o fechamento e o relatório da noite: os vales, o acerto, os resumos e os
            cadastros continuam só com você.
          </span>
        </p>
      )}

      <Secao titulo="Toda noite, em 3 passos" icone={ListChecks} defaultAberto preenchido>
        <ol className="space-y-4">
          <Passo n={1} titulo="Fechamento">
            <p>
              Toque em <strong>Fechar</strong>, toque no <strong>seu nome</strong>, preencha os valores do LC e do Brendi e coloque
              os <strong>dois prints</strong>.
            </p>
          </Passo>
          <Passo n={2} titulo="Relatório">
            <p>
              Lance só o que aconteceu: consumo, cortesias, sangrias, vales e estoque. Seu nome e o dinheiro do caixa já vêm do
              fechamento.
            </p>
          </Passo>
          <Passo n={3} titulo="Enviar">
            <p>
              Mostra o resumo da noite e o que ainda falta. Confira e toque em <strong>Salvar e enviar</strong>: salva os dois e
              abre a lista de aplicativos, para escolher o WhatsApp (no computador, o PDF é baixado para você anexar).
            </p>
          </Passo>
        </ol>
        <Dica>
          Dá para preencher o fechamento e o relatório <strong>ao mesmo tempo</strong>: troque de aba no topo da tela quantas vezes
          quiser. Nada se perde e não precisa salvar para trocar.
        </Dica>
        <Dica>
          Parou no meio? O <strong>Início</strong> mostra em laranja o que falta.
        </Dica>
        <Dica>
          Tudo o que você digita fica guardado sozinho (rascunho), mesmo sem internet. Dá para começar no celular e terminar no
          computador: os dois mostram a mesma coisa.
        </Dica>
      </Secao>

      <Secao titulo="Fechamento da noite, campo por campo" icone={Store}>
        <Dica>
          Confira a <strong>data</strong> no topo. Se fechar depois da meia-noite, não precisa mudar: até as {HORA_FIM_DA_NOITE}h o
          sistema já usa o dia em que a noite começou.
        </Dica>
        <ul className="space-y-1.5 list-disc pl-5">
          <Campo nome="Quem está fechando o caixa?">
            toque no seu nome. Fica marcado no histórico, no recibo e no PDF. Não está na lista? Toque em{' '}
            <strong>Outra pessoa</strong> e escreva.
          </Campo>
        </ul>
        <div className="space-y-1.5">
          <p className="titulo-bloco">1. Caixa LC</p>
          <ul className="space-y-1.5 list-disc pl-5">
            <Campo nome="Dinheiro no fechamento">
              o dinheiro em espécie que ficou na gaveta no fim (com o troco). É o que fica para a noite seguinte.
            </Campo>
            <Campo nome="PIX, Débito, Crédito, Consumo da loja, A prazo, Ticket">
              os valores que o LC mostra. O <strong>+</strong> ao lado do campo soma comprovantes um a um.
            </Campo>
            <Campo nome="Dinheiro de abertura">o troco que estava no caixa quando a noite começou. Só fica registrado.</Campo>
            <Campo nome="Suprimento">
              dinheiro colocado no caixa durante a noite. Só fica registrado, mas precisa dizer de onde veio.
            </Campo>
          </ul>
        </div>
        <div className="space-y-1.5">
          <p className="titulo-bloco">2. Brendi</p>
          <ul className="space-y-1.5 list-disc pl-5">
            <Campo nome="PIX, Débito, Crédito, Crédito online">as vendas do Brendi (delivery).</Campo>
            <Campo nome="Dinheiro">o dinheiro recebido pelo Brendi (ele já está contado na gaveta).</Campo>
          </ul>
        </div>
        <div className="space-y-1.5">
          <p className="titulo-bloco">3. Conferência</p>
          <ul className="space-y-1.5 list-disc pl-5">
            <Campo nome="Total LC Sistema">o total que aparece no computador do LC.</Campo>
            <li className="text-sm text-gray-700 dark:text-gray-300">
              Na hora aparece se o caixa <strong>fechou</strong>, <strong>sobrou</strong> ou <strong>faltou</strong>. Sobrou ou
              faltou mais de R$ 20? Escreva uma observação explicando.
            </li>
            <Campo nome="Ajuste manual">só para algo que você sabe explicar (ex.: troco convertido em PIX). Exige observação.</Campo>
          </ul>
        </div>
        <div className="space-y-1.5">
          <p className="titulo-bloco">4. Total de vendas</p>
          <ul className="space-y-1.5 list-disc pl-5">
            <Campo nome="Total de vendas (LC)">o valor "Total de vendas" que o LC mostra. O sistema soma com tudo do Brendi, inclusive o dinheiro.</Campo>
          </ul>
        </div>
        <div className="space-y-1.5">
          <p className="titulo-bloco">5. Prints</p>
          <ul className="space-y-1.5 list-disc pl-5">
            <Campo nome="Print monitor LC">a foto ou o print da tela do LC com os totais.</Campo>
            <Campo nome="Print resumo Brendi">a foto ou o print do resumo do Brendi. Os dois saem no PDF do WhatsApp.</Campo>
          </ul>
        </div>
      </Secao>

      <Secao titulo="Relatório da noite" icone={ScrollText}>
        <p className="text-sm text-gray-700 dark:text-gray-300">
          Preencha só o que aconteceu: o que ficar vazio não sai no PDF. Toque no nome de cada parte para abrir.
        </p>
        <ul className="space-y-1.5 list-disc pl-5">
          <Campo nome="Quem está fazendo o relatório?">
            já vem com o nome de quem fechou o caixa. Se for outra pessoa, toque em <strong>Foi outra pessoa</strong>.
          </Campo>
          <Campo nome="Consumo de funcionários">
            o que um funcionário consumiu. Escolha o nome na lista: é descontado do salário dele no fim do mês.
          </Campo>
          <Campo nome="Consumo dos motoboys">o que os motoboys consumiram.</Campo>
          <Campo nome="Cortesia a clientes">o que foi dado de cortesia.</Campo>
          <Campo nome="Sangrias e vales">
            dinheiro que saiu do caixa. Compras e pagamentos precisam de um motivo. <strong>Vale</strong>: escolha a pessoa e o
            valor; ele já vai para os vales dela. Compra paga no <strong>PIX do patrão</strong> fica só registrada (não saiu do
            caixa).
          </Campo>
          <Campo nome="Estoque quente">
            a contagem das bebidas. Fica mais fácil com o celular na mão: veja <strong>Contar o estoque pelo celular</strong>, aqui
            embaixo.
          </Campo>
        </ul>
      </Secao>

      <Secao titulo="Contar o estoque pelo celular" icone={CupSoda}>
        <ul className="space-y-2 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>
            No celular, toque em <strong>Contar o estoque</strong> no Início. Digite o número e toque em <strong>Próximo</strong>: a
            lista anda sozinha.
          </li>
          <li>
            Contando por fardo? Faça a conta ali mesmo: <strong>3 × 12 + 5</strong> vira 41.
          </li>
          <li>
            Acabou? Toque em <strong>Não tem</strong>. Assim fica claro que foi contado, e não esquecido.
          </li>
          <li>
            Cada número aparece <strong>no PC na hora</strong>, sem salvar. Enquanto você conta, outra pessoa pode continuar o
            fechamento.
          </li>
          <li>
            Sem sinal perto do estoque? Continue contando: fica no celular e vai sozinho quando a internet voltar.
          </li>
        </ul>
      </Secao>

      <Secao titulo="Enviar: conferir, salvar e mandar" icone={Send}>
        <ul className="space-y-2 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>
            No topo aparece <strong>o que falta</strong>. O que está em vermelho não deixa salvar; o resto é para conferir. O botão
            ao lado leva direto até o lugar.
          </li>
          <li>
            Está tudo certo mesmo assim (uma noite sem nada no relatório, por exemplo)? Toque em <strong>Está certo, enviar</strong>.
          </li>
          <li>
            Mudou alguma coisa depois de enviar? A aba avisa: é só <strong>enviar de novo</strong>.
          </li>
          <li>
            Em <strong>Outras opções</strong> ficam: <strong>Só salvar</strong> (sem enviar agora), <strong>Impressão</strong> (a
            noite toda) e <strong>Recibo do caixa</strong> (só o fechamento), os dois para a impressora de 80 mm.
          </li>
        </ul>
      </Secao>

      <Secao titulo="Dúvidas e problemas comuns" icone={Wrench}>
        <ul className="space-y-2 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>
            <strong>Caiu a internet?</strong> Continue preenchendo: fica guardado no aparelho. Envie quando a conexão voltar.
          </li>
          <li>
            <strong>Errei depois de enviar.</strong> Ainda na mesma noite: toque em <strong>Fechar</strong>, corrija e envie de
            novo. Outro dia: abra pelo <strong>Histórico</strong> (fechamento → Editar) ou por <strong>Relatórios</strong>, corrija
            e salve.
          </li>
          <li>
            <strong>Vírgula ou ponto?</strong> Tanto faz: "1446,50", "1.446,50" e "1446.50" valem R$ 1.446,50.
          </li>
          <li>
            <strong>Apareceu "Chegou do outro aparelho".</strong> Alguém mexeu no mesmo fechamento/relatório em outro aparelho. O
            sistema já juntou tudo; é só conferir.
          </li>
          <li>
            <strong>Apareceu "O sistema foi atualizado".</strong> Feche e abra o app. O que você estava preenchendo continua lá.
          </li>
          <li>
            <strong>Esqueci a senha.</strong> Na tela de entrar, toque em <strong>Esqueci minha senha</strong> e siga o e-mail.
          </li>
          <li>
            <strong>Instalar no celular:</strong> no iPhone, toque em Compartilhar → <strong>Adicionar à Tela de Início</strong>.
            No Android, menu do Chrome → <strong>Instalar app</strong>.
          </li>
          <li>
            Ficou alguma dúvida? Fale com o responsável. <Link to="/hoje" className="font-semibold underline">Voltar ao início</Link>
          </li>
        </ul>
      </Secao>
    </div>
  )
}
