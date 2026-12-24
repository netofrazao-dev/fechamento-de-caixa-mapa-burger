import { useState } from 'react'
import { ChevronDown, CircleCheck, DatabaseBackup, Download } from 'lucide-react'
import { baixarCopiaAutomatica, baixarCopiaCompleta, listarCopiasAutomaticas, resumoQuantidades, ultimaCopiaBaixada, type CopiaAutomatica } from '../lib/copiaService'
import { formatarDataHora } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { plural } from '../lib/texto'
import { useDados } from '../lib/useDados'
import { CaixaErro } from './Avisos'
import { Aviso, Bloco } from './ui'

const NOMES_TABELAS: Record<string, string> = {
  fechamentos: 'fechamentos',
  sangrias: 'sangrias',
  relatorios: 'relatórios',
  vales: 'vales',
  vales_meses_fechados: 'meses de vales fechados',
  vales_historico: 'histórico dos vales',
  acertos_mes: 'acertos do mês',
  funcionarios: 'funcionários',
  pratos: 'pratos',
  produtos_estoque: 'produtos do estoque',
  dias_loja_fechada: 'dias de loja fechada',
}

const diasDesde = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
/** Quando foi a última cópia baixada neste aparelho. */
function lerUltima() {
  const em = ultimaCopiaBaixada()
  if (!em) return { atrasada: true, frase: 'Nenhuma cópia foi baixada neste aparelho ainda.' }
  const dias = diasDesde(em)
  const quando = dias === 0 ? 'hoje' : `há ${plural(dias, 'dia')}`
  return dias > 30
    ? { atrasada: true, frase: `A última cópia baixada neste aparelho foi ${quando}.` }
    : { atrasada: false, frase: `Em dia: a última foi baixada ${quando}.` }
}

/** Baixar um arquivo com tudo, e as cópias que o sistema guarda sozinho. */
export default function CopiaSeguranca() {
  const [comImagens, setComImagens] = useState(false)
  const [baixando, setBaixando] = useState<string | null>(null)
  const [pronto, setPronto] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ultima, setUltima] = useState(lerUltima)
  const { dados: automaticas, erro: semAutomaticas } = useDados('copias', async () => ({ lista: await listarCopiasAutomaticas() }), {
    erro: 'Não consegui ver as cópias automáticas.',
  })

  async function baixarAgora() {
    if (baixando) return
    setErro(null)
    setPronto(null)
    setBaixando('tudo')
    try {
      const quantos = await baixarCopiaCompleta({ incluirImagens: comImagens, aoAvancar: (t) => setBaixando(NOMES_TABELAS[t] ?? t) })
      setUltima(lerUltima())
      setPronto(`Cópia baixada: ${resumoQuantidades(quantos)}. Guarde o arquivo no Google Drive ou no e-mail.`)
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui gerar a cópia.'))
    } finally {
      setBaixando(null)
    }
  }
  async function baixarAutomatica(c: CopiaAutomatica) {
    setErro(null)
    try {
      await baixarCopiaAutomatica(c)
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui baixar essa cópia.'))
    }
  }

  return (
    <div id="copia" className="scroll-mt-20">
      <Bloco icone={DatabaseBackup} titulo="Cópia de segurança">
        <p className="-mt-2 text-sm text-gray-600 dark:text-gray-300">
          Um arquivo com tudo o que está no sistema, para recuperar se algo der errado. Baixe uma vez por mês e guarde fora daqui.
        </p>
        {ultima.atrasada ? (
          <Aviso tom="atencao">{ultima.frase}</Aviso>
        ) : (
          <p className="flex items-center gap-2 text-sm font-medium text-green-800 dark:text-green-300">
            <CircleCheck size={17} className="shrink-0" aria-hidden /> {ultima.frase}
          </p>
        )}
        <label className="flex cursor-pointer items-start gap-3 text-sm text-gray-900 dark:text-gray-100">
          <input type="checkbox" checked={comImagens} onChange={(e) => setComImagens(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-marca-700" />
          <span>
            Levar também os prints <span className="text-gray-600 dark:text-gray-300">(o arquivo fica bem maior)</span>
          </span>
        </label>
        <button type="button" onClick={baixarAgora} disabled={Boolean(baixando)} className="botao-primario flex min-h-12 w-full items-center justify-center gap-2 text-sm">
          <Download size={17} aria-hidden /> {baixando ? `Copiando ${baixando}...` : 'Baixar cópia completa agora'}
        </button>
        {pronto && <Aviso tom="sucesso">{pronto}</Aviso>}
        {erro && <CaixaErro>{erro}</CaixaErro>}

        <details className="group -mx-4 -mb-4 border-t border-gray-100 dark:border-gray-800">
          <summary className="linha-toque flex min-h-12 cursor-pointer list-none items-center justify-between rounded-b-2xl px-4 text-sm font-semibold text-gray-700 dark:text-gray-200 [&::-webkit-details-marker]:hidden">
            Cópias automáticas{automaticas?.lista?.length ? ` (${automaticas.lista.length})` : ''}
            <ChevronDown size={18} className="text-gray-500 transition-transform group-open:rotate-180 dark:text-gray-400" aria-hidden />
          </summary>
          <div className="space-y-3 px-4 pb-4 text-sm text-gray-600 dark:text-gray-300">
            <p>O sistema guarda uma cópia sozinho a cada 3 dias (as 10 mais novas), sem os prints.</p>
            {semAutomaticas && <p>{semAutomaticas}</p>}
            {automaticas?.lista === null && <p>Ainda não ativadas: rode o arquivo supabase/migration_v6_copias_seguranca.sql no Supabase.</p>}
            {automaticas?.lista?.length === 0 && <p>Nenhuma cópia automática ainda.</p>}
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {automaticas?.lista?.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 dark:text-gray-100">{formatarDataHora(c.criadaEm)}</p>
                    <p className="text-xs">{resumoQuantidades(c.quantidades)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => baixarAutomatica(c)}
                    className="botao-secundario inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3 text-[13px]"
                    aria-label={`Baixar cópia de ${formatarDataHora(c.criadaEm)}`}
                  >
                    <Download size={14} aria-hidden /> Baixar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      </Bloco>
    </div>
  )
}
