import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { CupSoda, Users } from 'lucide-react'
import CopiaSeguranca from '../components/CopiaSeguranca'
import ListaCadastro, { type ServicoCadastro } from '../components/ListaCadastro'
import MinhaConta from '../components/MinhaConta'
import { CabecalhoPagina, Pagina } from '../components/ui'
import { atualizarFuncionario, criarFuncionario, listarFuncionarios } from '../lib/funcionarioService'
import { atualizarProdutoEstoque, criarProdutoEstoque, listarProdutosEstoque, ordenarProdutosEstoque, type ProdutoEstoque } from '../lib/produtoEstoqueService'
import type { Funcionario } from '../types/fechamento'

const FUNCIONARIOS: ServicoCadastro<Funcionario> = {
  listar: () => listarFuncionarios({ incluirInativos: true }),
  criar: criarFuncionario,
  atualizar: atualizarFuncionario,
}
const PRODUTOS: ServicoCadastro<ProdutoEstoque> = {
  listar: () => listarProdutosEstoque({ incluirInativos: true }),
  criar: criarProdutoEstoque,
  atualizar: atualizarProdutoEstoque,
  ordenar: ordenarProdutosEstoque,
}

/** Nomes e produtos usados no dia a dia, cópia de segurança e conta. */
export default function Cadastros() {
  const { hash } = useLocation()
  // Os links de outras telas ("Mudar os produtos", "Baixar cópia") abrem direto no lugar certo.
  useEffect(() => {
    if (!hash) return
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
    return () => clearTimeout(t)
  }, [hash])

  return (
    <Pagina larga>
      <CabecalhoPagina titulo="Cadastros" subtitulo="Funcionários, produtos da contagem, cópia de segurança e sua conta." />
      <div className="space-y-3 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-4 lg:space-y-0">
        <ListaCadastro
          id="funcionarios"
          titulo="Funcionários"
          icone={Users}
          explicacao="Aparecem nos vales, no consumo e em quem fecha o caixa. Toque num nome para mudar."
          exemplo="Nome do funcionário"
          servico={FUNCIONARIOS}
        />
        <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <ListaCadastro
            id="produtos-estoque"
            titulo="Produtos do estoque"
            icone={CupSoda}
            explicacao="As bebidas da contagem da noite, na ordem em que aparecem no celular."
            exemplo="Nome do produto"
            servico={PRODUTOS}
          />
        </div>
        <CopiaSeguranca />
        <MinhaConta />
      </div>
    </Pagina>
  )
}
