// Só a noite, com pessoas diferentes no caixa: o nome de quem fechou é obrigatório e aparece no
// histórico, no recibo e no PDF; o dono escolhe os nomes em Cadastros; e os dias antigos da manhã
// continuam abrindo. As partes são independentes (cada uma com o seu banco) e rodam juntas.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
const SHOTS = process.argv[2]
const BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) falhas++ }
const HOJE = '2026-11-03'
const F = 'Quem está fechando o caixa?', R = 'Quem está fazendo o relatório?'

function fech(data, turno, caixa, extra = {}) {
  return { id: uid(), created_at: `${data}T23:00:00Z`, data, turno, dinheiro_abertura: 150, dinheiro_fechamento: caixa, pix_lc: 0, debito_lc: 0, credito_lc: 0, consumo_loja: 0, a_prazo: 0, ticket: 0,
    pix_brendi: 0, debito_brendi: 0, credito_brendi: 0, credito_online_brendi: 0, dinheiro_brendi: 0, total_lc: caixa, total_brendi: 0, total_caixa: caixa, total_lc_sistema: caixa, total_sistema: caixa,
    diferenca_original: 0, ajuste_tipo: null, ajuste_valor: 0, ajuste_aplicado: 0, diferenca_final: 0, status: 'fechou', observacoes: null, marmitas: [], ...extra }
}
const relat = (data, turno, extra = {}) => ({ id: uid(), data, turno, created_at: '', updated_at: '', abertura_caixa: 0, fechamento_caixa: 0, quantidade_vendida: 0, estragou: [], funcionarios_que_comeram: [],
  consumo_loja_mensal: [], consumo_loja_motoboys: [], cortesia_clientes: [], sangrias: [], estoque_quente: { itens: [] }, imagem1: null, imagem2: null, ...extra })

;(async () => {
  const browser = await chromium.launch()
  const erros = []

  async function aparelho(db, email, senha, hooks) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date('2026-11-03T23:30:00Z')) // 03/11 20:30 em Belém
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
      db.sessaoEmail = email
      const r = handle2(db, req.method(), url.pathname, [...url.searchParams.entries()], body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'), hooks)
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.body === null ? '' : JSON.stringify(r.body) })
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => erros.push(e.message))
    const a = {
      page,
      tela: telaDaNoite(page),
      texto: async () => (await page.locator('body').innerText()).replace(/\u00a0/g, ' '),
      esperar: (t) => page.waitForFunction((x) => document.body.innerText.replace(/\u00a0/g, ' ').includes(x), t, { timeout: 15000 }),
      campo: (nome) => page.getByRole('textbox', { name: nome, exact: true }),
      preencher: async (loc, v) => { await loc.fill(v); await loc.press('Tab') },
      quem: (titulo) => page.getByRole('group', { name: titulo }),
      nome: (titulo, n) => page.getByRole('group', { name: titulo }).getByRole('button', { name: n, exact: true }),
      marcado: async (titulo) => (await page.getByRole('group', { name: titulo }).locator('button[aria-pressed=true]').allInnerTexts()).join('|'),
      shot: (nome, tudo = true) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: tudo }),
      pdf: async (acao, arquivo) => {
        const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), acao()])
        await d.saveAs(`${SHOTS}/${arquivo}`)
        return execSync(`pdftotext -layout ${SHOTS}/${arquivo} -`).toString().replace(/\u00a0/g, ' ')
      },
    }
    a.abrir = async (titulo) => {
      const b = page.getByRole('button', { name: new RegExp('^' + titulo) })
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
    }
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Senha', { exact: true }).fill(senha)
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()
    return a
  }
  const noite = (db, hooks) => aparelho(db, 'noite@teste.com', 'senha-noite-123', hooks)
  const dono = (db) => aparelho(db, 'dono@teste.com', 'senha-forte-123')
  async function valores(n) {
    await n.preencher(n.campo('Dinheiro no fechamento'), '300')
    await n.preencher(n.campo('Total LC Sistema'), '300')
  }

  async function quemFechou() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const n = await noite(db)
    await n.page.goto(`${BASE}/novo`)
    await n.nome(F, 'Brenner').waitFor()
    v((await n.quem(F).getByRole('button').allInnerTexts()).join('|') === 'Brenner|Diogo|Luciano|Neto|Outra pessoa' && (await n.marcado(F)) === '',
      'fechamento pergunta quem está fechando: Brenner, Diogo, Luciano, Neto ou outra pessoa (nenhum já marcado)')
    await valores(n)
    await n.shot('80-quem-esta-fechando', false)
    await n.tela.ir('Enviar')
    await n.tela.botao('Salvar e enviar').click()
    await n.esperar('Falta isto para poder salvar')
    await n.esperar('Toque no nome de quem está fechando o caixa.')
    await n.page.waitForTimeout(600) // rolagem suave até o aviso
    const noTopo = await n.quem(F).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight })
    v(db.fechamentos.length === 0 && db.relatorios.length === 0 && noTopo && (await n.tela.lista()).includes('Falta dizer quem está fechando o caixa.'), 'sem o nome não salva: avisa, com os nomes ali mesmo para tocar')
    await n.shot('81-falta-o-nome', false)
    await n.nome(F, 'Brenner').click()
    v((await n.marcado(F)) === 'Brenner' && !(await n.texto()).includes('Falta dizer quem') && !(await n.texto()).includes('Toque no nome'), 'um toque marca o Brenner e o aviso some')
    const recibo = await n.pdf(() => n.tela.opcao('Recibo do caixa').click(), 'quem-recibo.pdf')
    await n.tela.soSalvar('Fechamento salvo.')
    await n.page.goto(`${BASE}/fechamento/${db.fechamentos[0].id}`)
    await n.esperar('Quem fechou: Brenner')
    v(db.fechamentos[0]?.responsavel === 'Brenner' && /Quem fechou: Brenner/.test(recibo) && (await n.texto()).includes('Quem fechou: Brenner'), 'gravado, no recibo e no detalhe: "Quem fechou: Brenner"')
    await n.shot('82-detalhe-quem-fechou', false)

    await n.page.goto(`${BASE}/relatorios/novo`)
    await n.esperar('Feito por Brenner, que está no caixa.')
    v((await n.quem(R).count()) === 0, 'relatório já vem com o nome de quem fechou o caixa, sem perguntar de novo')
    await n.page.getByRole('button', { name: 'Foi outra pessoa' }).click()
    await n.nome(R, 'Brenner').waitFor()
    v((await n.marcado(R)) === 'Brenner', '"Foi outra pessoa" abre os nomes para trocar')
    await n.nome(R, 'Outra pessoa').click()
    const escrever = n.quem(R).getByRole('textbox')
    v((await escrever.inputValue()) === '', '"Outra pessoa" abre um campo vazio para escrever o nome')
    await escrever.fill('  Valéria   Lima ')
    await n.shot('83-relatorio-outra-pessoa', false)
    await n.abrir('Estoque quente')
    await n.preencher(n.page.getByLabel('Quantidade de Coca KS'), '6')
    await n.tela.soSalvar('Relatório salvo.')
    v(db.relatorios.length === 1 && db.relatorios[0].responsavel === 'Valéria Lima' && db.fechamentos[0].responsavel === 'Brenner', 'relatório gravado com o nome escrito (sem espaços sobrando); o fechamento continua com o Brenner')
    const zap = await n.pdf(async () => { await n.tela.botao('Enviar').click(); await n.tela.botao('Está certo, enviar').click() }, 'quem-whatsapp.pdf')
    v(/caixa fechado por Brenner · relatório feito por Valéria Lima/.test(zap), 'PDF do WhatsApp diz quem fechou o caixa e quem fez o relatório')
    await n.page.goto(`${BASE}/relatorios/novo`)
    await n.quem(R).getByRole('button', { name: 'Trocar' }).waitFor()
    v((await n.quem(R).innerText()).includes('Valéria Lima') && (await n.quem(R).getByRole('button').count()) === 1, 'ao reabrir, o nome escrito continua lá (só ele, com "Trocar" do lado)')

    await n.page.goto(`${BASE}/hoje`)
    await Promise.all([/Fechamento .* por Brenner/, /Relatório Feito por Valéria Lima/].map((name) => n.page.getByRole('link', { name }).waitFor()))
    v(true, 'início mostra quem fechou e quem fez o relatório')
    await n.shot('84-inicio-com-nomes', false)
    await n.page.goto(`${BASE}/historico?de=2026-11-01&ate=${HOJE}`)
    await n.esperar('Brenner')
    v(!/manhã/i.test(await n.texto()), 'histórico mostra o nome no dia, sem falar em manhã')
    await n.shot('85-historico-com-nomes', false)
    await n.page.getByLabel('Buscar no período').fill('brenner')
    await n.esperar('1 dia com “brenner” no período')
    v((await n.texto()).includes('Quem fechou o caixa'), 'busca por nome no Histórico acha as noites da pessoa')
    return l
  }

  async function nomesDoDono() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const d = await dono(db)
    await d.page.goto(`${BASE}/cadastros`)
    // Quem fecha o caixa tem o selo na lista; um toque no nome abre a chave que liga e desliga.
    const pessoa = (nome) => d.page.locator('#funcionarios').getByRole('button', { name: new RegExp(`^${nome}`) })
    const comSelo = (nome) => pessoa(nome).filter({ hasText: 'Fecha o caixa' })
    await pessoa('Pâmela').waitFor()
    v((await comSelo('Neto').count()) === 1 && (await comSelo('Pâmela').count()) === 0, 'Cadastros mostra quem fecha o caixa')
    v(!(await d.texto()).includes('Pratos (marmitas)'), 'Cadastros sem a lista de pratos (era da manhã)')
    await pessoa('Pâmela').click()
    await d.page.getByRole('switch', { name: 'Pâmela fecha o caixa' }).click()
    await comSelo('Pâmela').waitFor()
    await pessoa('Diogo').click()
    await d.page.getByRole('switch', { name: 'Diogo fecha o caixa' }).click()
    await comSelo('Diogo').waitFor({ state: 'detached' })
    v(db.funcionarios.find((f) => f.nome === 'Pâmela').fecha_caixa === true && db.funcionarios.find((f) => f.nome === 'Diogo').fecha_caixa === false, 'a chave "Fecha o caixa" põe a Pâmela e tira o Diogo')
    await d.shot('86-cadastros-caixa', false)
    await d.page.goto(`${BASE}/novo`)
    await d.nome(F, 'Pâmela').waitFor()
    v((await d.quem(F).getByRole('button').allInnerTexts()).join('|') === 'Brenner|Luciano|Neto|Pâmela|Outra pessoa', 'no fechamento os nomes já mudaram')

    // Vale lançado pelo dono na tela Vales entra nas sangrias do relatório da noite.
    await d.page.goto(`${BASE}/vales/novo`)
    await d.page.getByRole('button', { name: 'Luciano', exact: true }).click()
    await d.preencher(d.page.locator('input[inputmode="decimal"]').first(), '45')
    await d.page.getByRole('button', { name: /Lançar vale|Salvar/ }).last().click()
    await d.page.waitForURL(/\/vales(\?|$)/)
    v(db.vales[0]?.turno === 'noite' && db.vales[0]?.data === HOJE, 'vale lançado pelo dono fica na noite de hoje')
    await d.page.goto(`${BASE}/relatorios/novo`)
    await d.tela.parte('Relatório').waitFor()
    await d.abrir('Sangrias')
    await d.page.getByLabel('Vales do dia').getByText('Luciano').waitFor()
    v(true, 'e já aparece nas sangrias do relatório da noite')
    // Relatório de um dia antigo da manhã (outra tela, fora das abas): novo, também precisa do nome.
    await d.page.goto(`${BASE}/relatorios/novo?data=2026-10-20&turno=manha`)
    await d.quem(R).waitFor()
    await d.page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await d.esperar('Toque no nome de quem está fazendo o relatório e salve de novo.')
    v(db.relatorios.length === 0, 'relatório novo de um dia antigo também não salva sem nome')
    return l
  }

  async function diasDaManha() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    // 30/10: manhã e noite; 31/10: só manhã, sem relatório; semana atual: só noite.
    const antigo = fech('2026-10-30', 'manha', 2000, { observacoes: 'dia de chuva', total_vendas_lc: 1850 })
    db.fechamentos.push(antigo, fech('2026-10-30', 'noite', 1500, { responsavel: 'Neto' }), fech('2026-10-31', 'manha', 1800), fech('2026-11-02', 'noite', 1600, { responsavel: 'Luciano' }))
    const relAntigo = relat('2026-10-30', 'manha', { funcionarios_que_comeram: ['Pâmela'], marmitas: [{ prato: 'Estrogonofe', quantidade: 2 }, { prato: 'Frango Grelhado', quantidade: 1 }], quantidade_vendida: 3 })
    db.relatorios.push(relAntigo, relat('2026-10-30', 'noite', { responsavel: 'Neto' }), relat('2026-11-02', 'noite', { responsavel: 'Luciano' }))
    const d = await dono(db)
    await d.esperar('NOVEMBRO ATÉ AGORA')
    v(!/manhã/i.test(await d.texto()), 'início do dono não fala mais da manhã')
    await d.page.goto(`${BASE}/historico?de=2026-10-30&ate=${HOJE}`)
    await d.esperar('Luciano')
    v((await d.page.getByText('Manhã', { exact: true }).count()) === 2 && (await d.page.getByRole('region', { name: 'Noites do período' }).getByText('/10/2026').count()) === 3,
      'histórico: os dias que tinham manhã continuam mostrando manhã e noite (as duas manhãs com o selo)')
    await d.shot('87-historico-dias-antigos')
    v(await d.page.locator('a[href="/relatorios/novo?data=2026-10-31&turno=manha"]').count() > 0, 'criar o relatório de uma manhã antiga abre como manhã')

    await d.page.goto(`${BASE}/relatorios/${relAntigo.id}`)
    await d.page.getByRole('heading', { name: 'Relatório da manhã de 30/10/2026' }).waitFor()
    await d.abrir('Marmitas vendidas')
    await d.abrir('Funcionários que comeram')
    v(true, 'relatório antigo da manhã abre com as marmitas e quem comeu')
    const pdf = await d.pdf(() => d.page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click(), 'manha-antiga.pdf')
    v(/MARMITAS VENDIDAS POR PRATO/i.test(pdf) && /Frango Grelhado\s+1/.test(pdf) && !/fechado por|feito por/.test(pdf), 'PDF antigo igual: marmitas por prato, sem nome inventado')
    await d.page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await d.esperar('Relatório salvo.')
    v(relAntigo.quantidade_vendida === 3 && !db.relatorios.find((r) => r.id === relAntigo.id).responsavel, 'corrigir um relatório antigo sem nome salva sem exigir o nome')
    await d.page.getByRole('button', { name: 'Aumentar Frango Grelhado' }).click()
    v(await d.page.getByText('Relatório salvo.').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false), 'mudou alguma coisa depois: "Relatório salvo" some, até salvar de novo')
    await d.page.getByRole('button', { name: 'Diminuir Frango Grelhado' }).click()
    await d.page.goto(`${BASE}/fechamento/${antigo.id}/editar`)
    await d.page.getByRole('heading', { name: 'Editar fechamento da manhã' }).waitFor()
    await d.page.getByPlaceholder(/^Explique/).fill('conferido')
    await d.page.getByRole('button', { name: 'Salvar alterações' }).click()
    await d.esperar('Confira antes de salvar') // data antiga e valores: pede a confirmação de sempre
    await d.page.getByRole('button', { name: /salvar$/i }).first().click()
    await d.page.waitForURL(new RegExp(`/fechamento/${antigo.id}$`))
    await d.esperar('Conferência com o sistema')
    const corrigido = db.fechamentos.find((f) => f.id === antigo.id)
    v(corrigido.observacoes === 'conferido' && corrigido.turno === 'manha', 'fechamento antigo sem nome também pode ser corrigido (continua da manhã)')
    v(corrigido.total_vendas_lc === 1850 && !/total de vendas/i.test(await d.texto()), 'o total de vendas que ele tinha não aparece mais, mas continua guardado no banco')

    await d.page.goto(`${BASE}/semanal`)
    await d.esperar('Média por dia')
    v(!(await d.page.locator('body').innerText()).includes('Marmitas vendidas'), 'resumo da semana sem marmitas: no lugar, a média por dia')
    await d.shot('88-semana-so-noite')
    await d.page.goto(`${BASE}/mensal?mes=2026-10`)
    await d.esperar('Marmitas vendidas')
    v(true, 'mês antigo que teve marmitas continua mostrando')
    return l
  }

  async function resumoDoMes() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const dif = (data, responsavel, valor, extra = {}) => fech(data, 'noite', 1500 + valor, {
      responsavel, total_lc_sistema: 1500, total_sistema: 1500, diferenca_original: valor, diferenca_final: valor, status: valor === 0 ? 'fechou' : valor > 0 ? 'sobrou' : 'faltou', ...extra })
    db.fechamentos.push(
      fech('2026-09-05', 'noite', 1400), // setembro: ninguém com nome
      fech('2026-11-01', 'noite', 1500), // novembro: uma noite de antes dos nomes
      dif('2026-11-02', 'Brenner', 12.5), dif(HOJE, 'Brenner', -30),
      dif('2026-10-31', 'Neto', -99), dif('2026-10-30', 'Neto', 1234.5)) // outro mês: não entra em novembro
    const nov = dif('2026-11-04', 'Luciano', 0, { diferenca_original: -10, ajuste_tipo: 'adicionar', ajuste_valor: 10, ajuste_aplicado: 10, observacoes: 'troco' })
    db.fechamentos.push(nov)
    const d = await dono(db)
    await d.page.goto(`${BASE}/mensal?mes=2026-11`)
    const secao = d.page.getByRole('region', { name: 'Por quem fechou o caixa' })
    await secao.waitFor()
    const linhas = (await secao.getByRole('row').allInnerTexts()).slice(1).map((x) => x.replace(/\s+/g, ' ').trim())
    v(linhas.length === 3 && linhas[0] === 'Brenner 2 fechamentos · 0 certos R$ 12,50 1 vez R$ 30,00 1 vez' && linhas[1] === 'Luciano 1 fechamento · 1 certo · 1 com ajuste — —' && linhas[2].startsWith('Sem nome (antigos) 1 fechamento'),
      'resumo do mês: sobra e falta de cada um em separado; ajuste contado; sem nome no fim: ' + linhas.join(' | '))
    await secao.scrollIntoViewIfNeeded()
    await secao.screenshot({ path: `${SHOTS}/89-resumo-por-pessoa.png` })
    const pdf = await d.pdf(() => d.page.getByRole('button', { name: 'PDF', exact: true }).click(), 'mensal-por-pessoa.pdf')
    v(/POR QUEM FECHOU O CAIXA/.test(pdf) && /Brenner\s+2\s+0\s+R\$ 12,50 \(1x\)\s+R\$ 30,00 \(1x\)/.test(pdf) && /Luciano\s+1 \(1 com ajuste\)\s+1\s+—\s+—/.test(pdf), 'PDF do mês traz a mesma tabela')
    await secao.getByRole('link', { name: 'Brenner' }).click()
    await d.page.waitForURL(/\/historico\?/)
    await d.esperar('2 dias com “fechou Brenner” no período')
    const dias = (await d.page.getByLabel('Resultado da busca').innerText()).replace(/\u00a0/g, ' ')
    v(!dias.includes('Luciano') && /Sobrou R\$ 12,50/.test(dias) && /Faltou R\$ 30,00/.test(dias), 'tocar no nome abre só os dias dessa pessoa no Histórico, com o que sobrou ou faltou em cada um')
    await d.shot('90-dias-da-pessoa', false)
    await d.page.goto(`${BASE}/mensal?mes=2026-09`)
    await d.esperar('Como o caixa fechou')
    v((await secao.count()) === 0, 'mês antigo, com fechamentos sem nome, não mostra a tabela')
    return l
  }

  async function semNomes() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const n = await noite(db, (metodo, tabela) => (tabela === 'funcionarios' ? { status: 500, body: { message: 'fora do ar' } } : undefined))
    await n.page.goto(`${BASE}/novo`)
    await n.quem(F).getByRole('textbox').waitFor({ timeout: 20000 })
    await n.quem(F).getByRole('textbox').fill('Luciano')
    await valores(n)
    await n.tela.soSalvar('Fechamento salvo.')
    v(db.fechamentos[0]?.responsavel === 'Luciano', 'se a lista de nomes não carregar, dá para escrever o nome e fechar o caixa')
    return l
  }

  const partes = [['Quem fechou o caixa', quemFechou], ['O dono escolhe os nomes', nomesDoDono], ['Dias antigos da manhã', diasDaManha], ['Resumo do mês por pessoa', resumoDoMes], ['Lista de nomes fora do ar', semNomes]]
  const resultados = await Promise.all(partes.map(([, f]) => f().catch((e) => [[false, String(e.stack || e).split('\n').slice(0, 6).join('\n    ')]])))
  partes.forEach(([titulo], i) => { console.log(`${i + 1}. ${titulo}`); resultados[i].forEach(([c, m]) => ok(c, m)) })
  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  if (falhas) { console.log(`${falhas} verificação(ões) falharam`); process.exit(1) }
  console.log('\nTUDO OK')
})().catch((e) => { console.error(e); process.exit(1) })
