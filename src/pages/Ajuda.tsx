import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, CupSoda, KeyRound, ScrollText, Send, Shuffle, Smartphone, Store, WifiOff, type LucideIcon } from 'lucide-react'
import Secao from '../components/Secao'
import { CabecalhoPagina, IconeBloco, Pagina } from '../components/ui'
import { useAuth } from '../lib/auth'
import { ROTAS } from '../lib/navegacao'
import { HORA_FIM_DA_NOITE } from '../lib/turno'

const TEXTO = 'text-sm text-gray-700 dark:text-gray-200'

/** Guia de quem fecha o caixa. Para o dono, também o que só ele vê. */
export default function Ajuda() {
  const { papel } = useAuth()
  return (
    <Pagina larga>
      <CabecalhoPagina titulo="Ajuda" subtitulo="Como fechar a noite, passo a passo. Três minutos de leitura." />
      <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
        <div className="space-y-3">
          <TodaNoite />
          <BomSaber />
          <Duvidas />
        </div>
        <div className="space-y-3">
          {papel !== 'noite' && <SoODono />}
          <CamposDoFechamento />
          <PartesDoRelatorio />
          <Estoque />
          <Enviar />
        </div>
      </div>
    </Pagina>
  )
}

function TodaNoite() {
  const passos: [string, ReactNode][] = [
    [
      'Preencha o fechamento',
      <>
        Toque em <strong>Fechar</strong> (no computador, <strong>Fechar o caixa</strong>), toque no <strong>seu nome</strong> e preencha os valores do LC e do
        Brendi. Coloque os <strong>dois prints</strong>.
      </>,
    ],
    [
      'Preencha o relatório',
      <>Só o que aconteceu: consumo, cortesias, sangrias, vales e a contagem das bebidas. Seu nome e o dinheiro do caixa já vêm do fechamento.</>,
    ],
    [
      'Confira e envie',
      <>
        Em <strong>Enviar</strong> aparece o resumo da noite e o que ainda falta. Toque em <strong>Salvar e enviar</strong>: salva tudo e abre a lista de
        aplicativos, para escolher o WhatsApp. No computador, baixa o PDF para você anexar. Para mandar também o relatório escrito, toque em{' '}
        <strong>Copiar mensagem</strong> e cole no WhatsApp.
      </>,
    ],
  ]
  return (
    <section aria-label="Toda noite, em 3 passos" className="cartao p-4 lg:p-5">
      <h2 className="text-base font-bold text-gray-900 dark:text-gray-50">Toda noite, em 3 passos</h2>
      <ol className="mt-4">
        {passos.map(([titulo, texto], i) => (
          <li key={titulo} className="relative flex gap-3.5 pb-5 last:pb-0">
            {/* Linha que liga um passo ao outro. */}
            {i < passos.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[13px] w-0.5 rounded-full bg-gray-200 dark:bg-gray-800" />}
            <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-marca-700 text-sm font-bold text-white">
              {i + 1}
            </span>
            <div className="min-w-0 space-y-1 pt-0.5">
              <h3 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">{titulo}</h3>
              <p className={TEXTO}>{texto}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function BomSaber() {
  const itens: [LucideIcon, string, ReactNode][] = [
    [Shuffle, 'Não precisa seguir a ordem', 'Preencha um pouco de cada, indo e voltando nas abas do topo. No computador, o fechamento e o relatório ficam lado a lado.'],
    [
      WifiOff,
      'Nada se perde',
      <>
        O que você digita fica guardado sozinho, mesmo sem internet. Parou no meio? O <strong>Início</strong> mostra o que falta.
      </>,
    ],
    [
      Smartphone,
      'Celular e computador juntos',
      'Os dois mostram a mesma noite, na hora. Dá para contar as bebidas com o celular enquanto o fechamento está aberto no computador.',
    ],
  ]
  return (
    <section aria-label="Bom saber" className="cartao divide-y divide-gray-100 px-4 dark:divide-gray-800">
      {itens.map(([icone, titulo, texto]) => (
        <div key={titulo} className="flex gap-3.5 py-3.5">
          <IconeBloco icone={icone} />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">{titulo}</h3>
            <p className={`mt-0.5 ${TEXTO}`}>{texto}</p>
          </div>
        </div>
      ))}
    </section>
  )
}

function SoODono() {
  const onde = (para: string, nome: string) => (
    <Link to={para} className="font-semibold text-gray-900 underline underline-offset-2 dark:text-gray-100">
      {nome}
    </Link>
  )
  return (
    <Secao titulo="O que só aparece para você" icone={KeyRound} preenchido defaultAberto>
      <ul className={`divide-y divide-gray-100 dark:divide-gray-800 ${TEXTO} *:py-2.5`}>
        <li>{onde(ROTAS.resumos, 'Resumos')}: a semana e o mês em números e gráficos, comparados com o período anterior.</li>
        <li>{onde(ROTAS.vales, 'Vales')}: os adiantamentos de cada funcionário. Os que o caixa lança no relatório já entram aqui.</li>
        <li>
          {onde(ROTAS.acerto, 'Acerto do mês')}: vales + consumo na loja = quanto descontar de cada um. No fim do mês, confira, pegue as assinaturas e feche.
        </li>
        <li>
          {onde(ROTAS.cadastros, 'Cadastros')}: as bebidas da contagem, os funcionários e quem fecha o caixa (toque no nome e ligue <strong>Fecha o caixa</strong>).
        </li>
        <li>
          {onde(`${ROTAS.cadastros}#copia`, 'Cópia de segurança')}: um arquivo com tudo. Baixe uma vez por mês e guarde fora do sistema.
        </li>
        <li>
          <strong className="text-gray-900 dark:text-gray-100">Login da noite</strong>: vê só o fechamento, o relatório e o histórico das noites. O resto desta lista
          continua só com você.
        </li>
      </ul>
    </Secao>
  )
}

/** Um grupo de campos e o que colocar em cada um. */
function Campos({ titulo, itens }: { titulo?: string; itens: [nome: string, texto: ReactNode][] }) {
  return (
    <div className="space-y-2">
      {titulo && <h3 className="titulo-bloco pt-1">{titulo}</h3>}
      <dl className="space-y-2.5 text-sm">
        {itens.map(([nome, texto]) => (
          <div key={nome}>
            <dt className="font-semibold text-gray-900 dark:text-gray-100">{nome}</dt>
            <dd className="text-gray-700 dark:text-gray-200">{texto}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function CamposDoFechamento() {
  return (
    <Secao titulo="Fechamento: o que vai em cada campo" icone={Store}>
      <Campos
        itens={[
          [
            'Quem está fechando o caixa?',
            <>
              Toque no seu nome: fica marcado no histórico e no PDF. Não está na lista? Toque em <strong>Outra pessoa</strong> e escreva.
            </>,
          ],
        ]}
      />
      <Campos
        titulo="1. Caixa LC"
        itens={[
          ['Dinheiro no fechamento', 'O dinheiro em espécie que ficou na gaveta no fim, com o troco. É o que fica para a noite seguinte.'],
          [
            'PIX, Débito, Crédito, Consumo da loja, A prazo e Ticket',
            <>
              Os valores que o LC mostra. O <strong>+</strong> ao lado do campo soma comprovantes um a um.
            </>,
          ],
          ['Dinheiro de abertura', 'O troco que estava no caixa quando a noite começou. Só fica registrado.'],
          ['Suprimento', 'Dinheiro colocado no caixa durante a noite. Só fica registrado, mas precisa dizer de onde veio.'],
        ]}
      />
      <Campos
        titulo="2. Brendi"
        itens={[
          ['PIX, Débito, Crédito e Crédito Online', 'As vendas do Brendi (delivery).'],
          ['Dinheiro', 'O dinheiro recebido pelo Brendi. Ele já está contado na gaveta.'],
        ]}
      />
      <Campos
        titulo="3. Conferência com o sistema"
        itens={[
          ['Total LC Sistema', 'O total que aparece no computador do LC. Na hora aparece se o caixa fechou, sobrou ou faltou.'],
          ['Observação', 'Sobrou ou faltou mais de R$ 20? Toque em Observação e explique.'],
          ['Ajuste manual', 'Só para algo que você sabe explicar (ex.: troco convertido em PIX). Pede uma observação.'],
        ]}
      />
      <Campos
        titulo="4. Total de vendas do dia"
        itens={[['Total de vendas (LC)', 'O valor "Total de vendas" que o LC mostra. O sistema soma com tudo do Brendi, inclusive o dinheiro.']]}
      />
      <Campos
        titulo="5. Prints"
        itens={[
          ['Print monitor LC', 'A foto ou o print da tela do LC com os totais.'],
          ['Print resumo Brendi', 'A foto ou o print do resumo do Brendi. Os dois vão no PDF.'],
          [
            'No computador',
            <>
              Copie a tela (tecla Print Screen) e aperte <strong>Ctrl + V</strong> na tela do fechamento.
            </>,
          ],
        ]}
      />
    </Secao>
  )
}

function PartesDoRelatorio() {
  return (
    <Secao titulo="Relatório: o que vai em cada parte" icone={ScrollText}>
      <p className={`pt-2 ${TEXTO}`}>Toque numa parte para abrir. O que ficar vazio não sai no PDF.</p>
      <Campos
        itens={[
          ['Consumo de funcionários', 'O que um funcionário consumiu. Escolha o nome na lista: é descontado do salário dele no fim do mês.'],
          ['Consumo dos motoboys', 'O que os motoboys consumiram.'],
          ['Cortesia a clientes', 'O que foi dado de cortesia.'],
          [
            'Sangrias e vales',
            <>
              Dinheiro que saiu do caixa. Compra e pagamento precisam de um motivo. <strong>Vale</strong>: escolha a pessoa e o valor, e ele já vai para os vales
              dela. Compra no <strong>PIX do patrão</strong> só fica registrada, porque não saiu do caixa.
            </>,
          ],
          ['Estoque quente', 'A contagem das bebidas. É mais fácil com o celular na mão (veja aqui embaixo).'],
          [
            'Foi outra pessoa que fez o relatório?',
            <>
              Ele já vem com o nome de quem fechou o caixa. Para trocar, toque em <strong>Foi outra pessoa</strong>.
            </>,
          ],
        ]}
      />
    </Secao>
  )
}

function Estoque() {
  return (
    <Secao titulo="Contar as bebidas pelo celular" icone={CupSoda}>
      <Campos
        itens={[
          [
            'Uma por vez',
            <>
              No Início, toque em <strong>Contar o estoque</strong>. Digite o número e toque em <strong>Próximo</strong>: a lista anda sozinha.
            </>,
          ],
          ['Por fardo', 'Faça a conta ali mesmo: 3 × 12 + 5 vira 41.'],
          [
            'Acabou?',
            <>
              Toque em <strong>Não tem</strong>. Assim fica claro que foi contado, e não esquecido.
            </>,
          ],
          ['Aparece no computador na hora', 'Sem salvar nada. Enquanto você conta, outra pessoa pode continuar o fechamento.'],
          ['Sem sinal perto do estoque?', 'Continue contando: fica no celular e vai sozinho quando a internet voltar.'],
        ]}
      />
    </Secao>
  )
}

function Enviar() {
  return (
    <Secao titulo="Conferir e enviar" icone={Send}>
      <Campos
        itens={[
          ['O que falta aparece no topo', 'O que está em vermelho não deixa salvar. O resto é só para conferir. O botão do lado leva direto até o lugar.'],
          [
            'Está certo mesmo assim?',
            <>
              Uma noite sem nada no relatório, por exemplo: toque em <strong>Está certo, enviar</strong>.
            </>,
          ],
          [
            'Mandar o relatório escrito',
            <>
              Toque em <strong>Copiar mensagem</strong> e cole na conversa: no celular, segure o dedo onde escreve a mensagem e toque em <strong>Colar</strong>; no
              computador, <strong>Ctrl + V</strong>. Vai tudo escrito: o caixa, quem consumiu, as sangrias, os vales e o estoque. Os prints vão só no PDF.
            </>,
          ],
          [
            'Mandar o relatório de outro dia',
            <>
              Abra a noite no <strong>Histórico</strong> e toque em <strong>Relatório da noite</strong>: lá também tem o PDF e a mensagem para copiar.
            </>,
          ],
          ['Mudou alguma coisa depois de enviar?', 'A tela avisa: é só enviar de novo.'],
          [
            'Outras opções',
            <>
              <strong>Só salvar</strong>, <strong>Impressão</strong> da noite toda e <strong>Recibo do caixa</strong> (os dois para a impressora de 80 mm).
            </>,
          ],
        ]}
      />
    </Secao>
  )
}

function Duvidas() {
  const perguntas: [string, ReactNode][] = [
    ['Caiu a internet. E agora?', 'Continue preenchendo: fica guardado no aparelho. Só para salvar e enviar é preciso esperar a conexão voltar.'],
    [
      'Errei depois de enviar',
      <>
        Na mesma noite: toque em <strong>Fechar</strong>, corrija e envie de novo. Outro dia: abra a noite no <strong>Histórico</strong>, toque em{' '}
        <strong>Editar</strong> (o fechamento) ou em <strong>Relatório da noite</strong>, corrija e salve.
      </>,
    ],
    ['Passou da meia-noite. Troco a data?', `Não. Até as ${HORA_FIM_DA_NOITE}h o sistema já usa o dia em que a noite começou.`],
    ['Escrevo com vírgula ou com ponto?', 'Tanto faz: "1446,50", "1.446,50" e "1446.50" valem R$ 1.446,50.'],
    ['Apareceu "Chegou do outro aparelho"', 'Alguém mexeu na mesma noite em outro aparelho, e o sistema já juntou tudo. É só conferir.'],
    [
      'Apareceu "Mudado nos dois aparelhos ao mesmo tempo"',
      'Os dois mudaram o mesmo campo. Ficou o que está na sua tela: confira os campos que aparecem no aviso.',
    ],
    [
      'Apareceu "O sistema foi atualizado"',
      <>
        Toque em <strong>Recarregar</strong>. O que você estava preenchendo continua lá.
      </>,
    ],
    [
      'Como coloco o sistema na tela do celular?',
      <>
        No iPhone: Compartilhar → <strong>Adicionar à Tela de Início</strong>. No Android: menu <strong>☰</strong> no alto → <strong>Instalar no celular</strong>.
      </>,
    ],
    [
      'Como deixo a tela escura?',
      <>
        No menu <strong>☰</strong> no alto, toque em <strong>Tema escuro</strong>. No computador, fica embaixo, no menu do lado.
      </>,
    ],
    [
      'Esqueci a senha',
      <>
        Na tela de entrar, toque em <strong>Esqueci minha senha</strong> e abra o link que chega no e-mail.
      </>,
    ],
  ]
  return (
    <section aria-label="Dúvidas comuns" className="cartao overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 text-[15px] font-bold text-gray-900 dark:text-gray-100">Dúvidas comuns</h2>
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {perguntas.map(([pergunta, resposta]) => (
          <details key={pergunta} className="group">
            <summary className="linha-toque flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold text-gray-800 dark:text-gray-100 [&::-webkit-details-marker]:hidden">
              {pergunta}
              <ChevronDown size={18} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180 dark:text-gray-400" aria-hidden />
            </summary>
            <p className={`px-4 pb-3.5 ${TEXTO}`}>{resposta}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
