import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Lightbulb, ListChecks, Moon, ScrollText, Store, Wrench } from 'lucide-react'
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
          <Passo n={1} titulo="Faça o fechamento do caixa">
            <p>
              Toque em <strong>Fechar</strong>, toque no <strong>seu nome</strong>, preencha os valores do LC e do Brendi, coloque
              os <strong>dois prints</strong> e toque em <strong>Salvar e ir para o relatório</strong>.
              O recibo é baixado na hora e o relatório abre sozinho.
            </p>
          </Passo>
          <Passo n={2} titulo="Faça o relatório da noite">
            <p>
              Lance só o que aconteceu: consumo, cortesias, sangrias, vales e estoque. Seu nome já vem do fechamento. Toque em <strong>Salvar</strong>.
            </p>
          </Passo>
          <Passo n={3} titulo="Mande o PDF">
            <p>
              O botão <strong>PDF WhatsApp</strong> fica laranja: toque nele e sai um PDF com o fechamento e o relatório, pronto
              para enviar. No topo da tela aparece se ainda falta alguma coisa.
            </p>
          </Passo>
        </ol>
        <Dica>
          Os três são feitos em seguida, antes de ir embora. Parou no meio? O <strong>Início</strong> mostra em laranja o que falta.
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
            <Campo nome="Print resumo Brendi">a foto ou o print do resumo do Brendi. Os dois vão sozinhos para o relatório e saem no PDF do WhatsApp.</Campo>
          </ul>
        </div>
        <Dica>
          Se aparecer <strong>Confira antes de salvar</strong>, leia os avisos: corrija o que estiver errado ou toque em{' '}
          <strong>Está certo, salvar</strong>.
        </Dica>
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
          <Campo nome="Estoque quente">a contagem das bebidas.</Campo>
          <Campo nome="Prints">vêm sozinhos do fechamento. Para colocar ou trocar, edite o fechamento.</Campo>
        </ul>
        <p className="text-sm text-gray-700 dark:text-gray-300">
          Embaixo ficam os botões: <strong>Salvar</strong>, <strong>PDF WhatsApp</strong> (para enviar; salva antes, se você
          esqueceu) e{' '}
          <strong>Impressão</strong> (recibo da impressora de 80 mm).
        </p>
      </Secao>

      <Secao titulo="Dúvidas e problemas comuns" icone={Wrench}>
        <ul className="space-y-2 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>
            <strong>Caiu a internet?</strong> Continue preenchendo: fica guardado no aparelho. Salve quando a conexão voltar.
          </li>
          <li>
            <strong>Errei depois de salvar.</strong> Abra pelo <strong>Histórico</strong> (fechamento → Editar) ou por{' '}
            <strong>Relatórios</strong>, corrija e salve de novo.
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
