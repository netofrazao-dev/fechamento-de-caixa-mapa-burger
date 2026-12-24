import { useSearchParams } from 'react-router-dom'
import ResumoPeriodo from '../components/ResumoPeriodo'
import { SeletorMes } from '../components/ui'
import { compararMeses, fraseComparacao } from '../lib/comparacao'
import { limitesDoMes } from '../lib/datas'
import { carregarPdf } from '../lib/pdfSobDemanda'
import { ultimoDiaPronto } from '../lib/resumoPeriodo'
import { hojeDaLoja, mesDaLoja } from '../lib/turno'
import { mesValido, nomeMes, somarMeses } from '../lib/vales'

export default function RelatorioMensal() {
  const [params, setParams] = useSearchParams()
  const mesUrl = params.get('mes')
  const mes = mesUrl && mesValido(mesUrl) ? mesUrl : mesDaLoja()
  const mesAntes = somarMeses(mes, -1)
  const anterior = nomeMes(mesAntes).split(' de ')[0]
  return (
    <ResumoPeriodo
      key={mes}
      titulo="Resumo do mês"
      rota="/mensal"
      periodo={limitesDoMes(mes)}
      antes={limitesDoMes(mesAntes)}
      seletor={<SeletorMes mes={mes} nome={nomeMes(mes)} onTrocar={(novo) => mesValido(novo) && setParams({ mes: novo }, { replace: true })} />}
      verAnterior={{ para: `/mensal?mes=${mesAntes}`, texto: `Ver ${anterior}` }}
      textos={{ contexto: `em ${nomeMes(mes)}`, no: 'no mês', media: 'Média do mês', anterior, daAnterior: `de ${anterior}`, anteriorNoPdf: anterior }}
      comparar={(d) => {
        const c = compararMeses({ mes, fechamentos: d.fechamentos, fechamentosAnterior: d.anterior, hoje: ultimoDiaPronto(d.fechamentos, hojeDaLoja()) })
        return { ...c, mediaAnterior: c.mediaDiaAnteriorMesInteiro, frase: fraseComparacao(c, anterior) }
      }}
      gerarPdf={async (dados) => (await carregarPdf()).gerarPdfMensal({ mes, ...dados })}
    />
  )
}
