import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import ResumoPeriodo from '../components/ResumoPeriodo'
import { carregarPdf } from '../lib/pdfSobDemanda'
import { ultimoDiaPronto } from '../lib/resumoPeriodo'
import { compararSemanas, fimDaSemana, fraseComparacaoSemana, rotuloSemana, semanaDe, somarSemanas } from '../lib/semana'
import { hojeDaLoja } from '../lib/turno'

export default function RelatorioSemanal() {
  const [params, setParams] = useSearchParams()
  const hoje = hojeDaLoja()
  const inicio = semanaDe(params.get('inicio'), hoje)
  const fim = fimDaSemana(inicio)
  const inicioAntes = somarSemanas(inicio, -1)
  const trocar = (semanas: number) => setParams({ inicio: somarSemanas(inicio, semanas) }, { replace: true })
  const seta = 'rounded-xl p-2.5 text-gray-600 hover:bg-gray-100 disabled:opacity-30 dark:text-gray-300 dark:hover:bg-gray-800'
  return (
    <ResumoPeriodo
      key={inicio}
      titulo="Resumo da semana"
      rota="/semanal"
      periodo={{ inicio, fim }}
      antes={{ inicio: inicioAntes, fim: fimDaSemana(inicioAntes) }}
      seletor={
        <section aria-label="Semana" className="cartao flex items-center gap-2 p-2">
          <button type="button" onClick={() => trocar(-1)} className={seta} aria-label="Semana anterior">
            <ChevronLeft size={20} />
          </button>
          <p className="flex-1 text-center leading-tight">
            <span className="block font-bold text-gray-900 dark:text-gray-100">{rotuloSemana(inicio)}</span>
            <span className="block text-xs text-gray-600 dark:text-gray-300">{hoje <= fim ? 'Semana atual, de segunda a domingo' : 'De segunda a domingo'}</span>
          </p>
          <button type="button" onClick={() => trocar(1)} disabled={hoje <= fim} className={seta} aria-label="Próxima semana">
            <ChevronRight size={20} />
          </button>
        </section>
      }
      verAnterior={{ para: `/semanal?inicio=${inicioAntes}`, texto: 'Ver a semana anterior' }}
      textos={{
        contexto: 'nesta semana',
        no: 'na semana',
        media: 'Média da semana',
        anterior: 'a semana passada',
        daAnterior: 'da semana passada',
        anteriorNoPdf: 'semana passada',
      }}
      comparar={(d) => {
        const c = compararSemanas({ inicio, fechamentos: d.fechamentos, fechamentosAnterior: d.anterior, hoje: ultimoDiaPronto(d.fechamentos, hoje) })
        return { ...c, mediaAnterior: c.mediaDiaAnteriorInteira, frase: fraseComparacaoSemana(c) }
      }}
      gerarPdf={async (dados) => (await carregarPdf()).gerarPdfSemanal({ inicio, fim, ...dados })}
    />
  )
}
