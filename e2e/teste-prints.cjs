// Prints colocados no fechamento ("Print monitor LC" e "Print resumo Brendi") e levados sozinhos para o
// relatório e o PDF do WhatsApp. Usa o login da noite, no PC e no celular. As partes são independentes
// (cada uma com o seu banco) e rodam juntas.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const SHOTS = process.argv[2], BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++ }
const HOJE = '2026-11-03'
const LC = 'Print monitor LC', BRENDI = 'Print resumo Brendi'
const jpeg = (v) => String(v).startsWith('data:image/jpeg')

const fech = (extra = {}) => ({ id: uid(), created_at: `${HOJE}T23:00:00Z`, data: HOJE, turno: 'noite', dinheiro_abertura: 150, dinheiro_fechamento: 300, pix_lc: 0, debito_lc: 0, credito_lc: 0, consumo_loja: 0, a_prazo: 0, ticket: 0,
  pix_brendi: 0, debito_brendi: 0, credito_brendi: 0, credito_online_brendi: 0, dinheiro_brendi: 0, total_lc: 300, total_brendi: 0, total_caixa: 300, total_lc_sistema: 300, total_sistema: 300, total_vendas_lc: 300,
  diferenca_original: 0, ajuste_tipo: null, ajuste_valor: 0, ajuste_aplicado: 0, diferenca_final: 0, status: 'fechou', observacoes: null, marmitas: [], responsavel: 'Brenner', imagem1: null, imagem2: null, ...extra })
const relat = (extra = {}) => ({ id: uid(), data: HOJE, turno: 'noite', created_at: '', updated_at: '', abertura_caixa: 0, fechamento_caixa: 0, quantidade_vendida: 0, estragou: [], funcionarios_que_comeram: [],
  consumo_loja_mensal: [], consumo_loja_motoboys: [], cortesia_clientes: [], sangrias: [], estoque_quente: { itens: [] }, imagem1: null, imagem2: null, responsavel: 'Brenner', ...extra })

;(async () => {
  const browser = await chromium.launch()
  const erros = []

  // Duas imagens de verdade, parecidas com as que a equipe tira.
  const fotos = {}
  {
    const p = await browser.newPage({ viewport: { width: 900, height: 620 } })
    for (const [nome, cor, linhas] of [['lc', '#1d3b8b', ['Dinheiro 300,00', 'PIX 0,00', 'Total de vendas 300,00']], ['brendi', '#b3261e', ['PIX 60,00', 'Crédito online 40,00', 'Pedidos 7']], ['outro', '#1b7f3b', ['Dinheiro 310,00']]]) {
      await p.setContent(`<body style="margin:0;font:32px Arial;background:#fff"><h1 style="margin:0;padding:24px;background:${cor};color:#fff">${nome === 'brendi' ? 'Brendi: resumo' : 'Monitor LC'}</h1>${linhas.map((l) => `<p style="padding:0 24px">${l}</p>`).join('')}</body>`)
      fotos[nome] = { name: `${nome}.png`, mimeType: 'image/png', buffer: await p.screenshot() }
    }
    await p.close()
  }
  const comoJpeg = (f) => `data:image/png;base64,${f.buffer.toString('base64')}`

  async function aparelho(db, { email = 'noite@teste.com', senha = 'senha-noite-123', viewport = { width: 390, height: 844 }, filtro } = {}) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date('2026-11-03T23:30:00Z')) // 03/11 20:30 em Belém
    const listasComPrint = []
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      const params = [...url.searchParams.entries()]
      const barrado = filtro?.(req, url, params)
      if (barrado) return route.fulfill({ status: barrado, contentType: 'application/json', headers: cors, body: JSON.stringify({ code: 'PGRST116', message: 'no rows' }) })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
      db.sessaoEmail = email
      const r = handle2(db, req.method(), url.pathname, params, body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'))
      const texto = r.body === null ? '' : JSON.stringify(r.body)
      if (url.pathname.endsWith('/fechamentos') && req.method() === 'GET' && url.searchParams.get('data') && !url.searchParams.get('data').startsWith('eq.') && texto.includes('data:image/')) listasComPrint.push(url.search)
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: cors, body: texto })
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => erros.push(e.message))
    const a = {
      page, listasComPrint,
      texto: async () => (await page.locator('body').innerText()).replace(/\u00a0/g, ' '),
      esperar: (t, timeout = 20000) => page.waitForFunction((x) => document.body.innerText.replace(/\u00a0/g, ' ').includes(x), t, { timeout }),
      campo: (nome) => page.getByRole('textbox', { name: nome, exact: true }),
      preencher: async (loc, v) => { await loc.fill(v); await loc.press('Tab') },
      print: (nome) => page.getByAltText(nome, { exact: true }),
      escolher: (nome, foto) => page.getByLabel(`Escolher ${nome} da galeria`).setInputFiles(foto),
      shot: (nome, tudo = false) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: tudo }),
      pdf: async (arquivo) => {
        const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click()])
        await d.saveAs(`${SHOTS}/${arquivo}`)
        const imagens = execSync(`pdfimages -list ${SHOTS}/${arquivo}`).toString().split('\n').filter((l) => /\bimage\b/.test(l) && !/^page/.test(l)).length
        return { texto: execSync(`pdftotext -layout ${SHOTS}/${arquivo} -`).toString().replace(/\u00a0/g, ' '), imagens }
      },
    }
    a.abrir = async (titulo) => {
      const b = page.getByRole('button', { name: new RegExp('^' + titulo) })
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
    }
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email); await page.getByLabel('Senha', { exact: true }).fill(senha)
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()
    return a
  }

  async function noiteInteira() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    let segurar = true // a foto demora a chegar no PC (internet lenta)
    const [pc, cel] = await Promise.all([
      aparelho(db, { viewport: { width: 1280, height: 900 }, filtro: (req, url, params) => (segurar && req.method() === 'GET' && params.some(([k, x]) => k === 'chave' && x.startsWith('eq.mapa-burger-foto-')) ? 406 : 0) }),
      aparelho(db),
    ])
    await Promise.all([pc, cel].map((a) => a.page.goto(`${BASE}/novo`)))
    const secao = cel.page.getByRole('region', { name: 'Prints' })
    await secao.waitFor()
    const nomes = (await secao.innerText()).replace(/\s+/g, ' ')
    v(nomes.includes(LC) && nomes.includes(BRENDI) && !/Print [12]\b/.test(nomes), 'fechamento tem os dois espaços com nome: "Print monitor LC" e "Print resumo Brendi"')
    v(await cel.page.getByLabel(`Tirar foto para o ${LC}`).getAttribute('capture') === 'environment', '"Tirar foto" abre a câmera de trás do celular')
    await cel.escolher(LC, fotos.lc)
    await cel.print(LC).waitFor()
    v(jpeg(await cel.print(LC).getAttribute('src')) && (await secao.innerText()).includes(LC), 'a foto aparece na hora (comprimida) e o nome continua em cima dela')
    await pc.esperar('Recebendo a foto do outro aparelho')
    await pc.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Brenner', exact: true }).click()
    await pc.preencher(pc.campo('Dinheiro no fechamento'), '300')
    await pc.preencher(pc.campo('Total LC Sistema'), '300')
    await pc.preencher(pc.campo('Total de vendas (LC)'), '300')
    await pc.page.getByRole('button', { name: 'Salvar e ir para o relatório' }).click()
    await pc.esperar('ainda está chegando')
    v(db.fechamentos.length === 0, 'PC: não salva sem a foto que ainda está chegando do celular (avisa para esperar)')
    segurar = false
    await cel.escolher(BRENDI, fotos.brendi)
    await cel.print(BRENDI).waitFor()
    await secao.scrollIntoViewIfNeeded()
    await cel.shot('91-prints-no-fechamento')
    await Promise.all([LC, BRENDI].map((n) => pc.print(n).waitFor({ timeout: 25000 })))
    v(true, 'PC: as duas fotos tiradas no celular chegam no fechamento')
    await Promise.all([pc.page.waitForEvent('download', { timeout: 20000 }), pc.page.getByRole('button', { name: 'Salvar e ir para o relatório' }).click()])
    await pc.esperar('Fechamento salvo.')
    const f = db.fechamentos[0]
    v(db.fechamentos.length === 1 && jpeg(f.imagem1) && jpeg(f.imagem2) && f.imagem1 !== f.imagem2 && !db.rascunhos.some((r) => r.chave.startsWith('mapa-burger-foto-')),
      'fechamento salvo com os dois prints (e a cópia que ficava no rascunho sai)')

    await cel.page.goto(`${BASE}/fechamento/${f.id}`)
    await cel.print(LC).waitFor()
    const antes = (await cel.print(LC).boundingBox()).width
    await cel.page.getByRole('button', { name: `Ver grande: ${LC}` }).click()
    await cel.page.getByRole('button', { name: `Diminuir: ${LC}` }).waitFor()
    v((await cel.print(LC).boundingBox()).width > antes * 1.8, 'detalhe do fechamento mostra os prints; um toque abre grande')
    await cel.print(LC).scrollIntoViewIfNeeded()
    await cel.shot('92-print-grande')

    await cel.page.goto(`${BASE}/relatorios/novo`)
    await cel.page.getByRole('button', { name: /^Prints.*2 prints/s }).waitFor()
    await cel.abrir('Prints')
    await Promise.all([LC, BRENDI].map((n) => cel.print(n).waitFor()))
    v(await cel.page.locator('input[type=file]').count() === 0, 'relatório: os dois prints aparecem sozinhos, sem lugar para colocar foto (é no fechamento)')
    await cel.print(BRENDI).scrollIntoViewIfNeeded()
    await cel.shot('93-prints-no-relatorio')
    await cel.page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await cel.esperar('Relatório salvo.')
    v(db.relatorios.length === 1 && !db.relatorios[0].imagem1 && !db.relatorios[0].imagem2, 'relatório salvo sem copiar as imagens (ficam só no fechamento)')
    const pdf = await cel.pdf('prints-noite.pdf')
    v(pdf.texto.includes(LC) && pdf.texto.includes(BRENDI) && !/Anexo \d/.test(pdf.texto) && pdf.imagens >= 2, 'PDF do WhatsApp: uma página para cada print, com o nome em cima')

    // Trocar um e tirar o outro, editando o fechamento.
    await pc.page.goto(`${BASE}/fechamento/${f.id}/editar`)
    await pc.page.getByRole('button', { name: `Remover ${LC}` }).click()
    await pc.escolher(LC, fotos.outro)
    await pc.print(LC).waitFor()
    await pc.page.getByRole('button', { name: `Remover ${BRENDI}` }).click()
    const velho = f.imagem1
    await pc.page.getByRole('button', { name: 'Salvar alterações' }).click()
    await pc.esperar('Alterações salvas.')
    v(jpeg(db.fechamentos[0].imagem1) && db.fechamentos[0].imagem1 !== velho && !db.fechamentos[0].imagem2, 'editar o fechamento troca um print e tira o outro')
    const pdf2 = await cel.pdf('prints-trocado.pdf')
    v(pdf2.texto.includes(LC) && !pdf2.texto.includes(BRENDI), 'o relatório que já estava aberto gera o PDF com os prints de agora')

    await cel.page.goto(`${BASE}/hoje`); await cel.esperar('Fechamento feito')
    await cel.page.goto(`${BASE}/historico`); await cel.esperar('1 fechamento(s)')
    v(cel.listasComPrint.length + pc.listasComPrint.length === 0, 'início, histórico e listas não baixam os prints (são pesados)')
    return l
  }

  async function antigos() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    db.fechamentos.push(fech())
    db.relatorios.push(relat({ imagem1: comoJpeg(fotos.lc), imagem2: comoJpeg(fotos.brendi) }))
    const d = await aparelho(db, { email: 'dono@teste.com', senha: 'senha-forte-123' })
    await d.page.goto(`${BASE}/relatorios/${db.relatorios[0].id}`)
    await d.page.getByRole('button', { name: /^Prints.*2 prints/s }).waitFor()
    await d.abrir('Prints')
    await Promise.all(['Print 1', 'Print 2'].map((n) => d.print(n).waitFor()))
    const pdf = await d.pdf('prints-antigo.pdf')
    v(pdf.texto.includes('Print 1') && pdf.texto.includes('Print 2'), 'relatório antigo: os prints que estão nele continuam na tela e no PDF')
    await d.page.getByRole('button', { name: 'Remover Print 2' }).click()
    await d.page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await d.esperar('Relatório salvo.')
    v(db.relatorios[0].imagem1 && !db.relatorios[0].imagem2, 'e ainda dá para tirar um print antigo')
    await d.page.getByRole('link', { name: 'edite o fechamento' }).click()
    await d.page.waitForURL(/\/fechamento\/.*\/editar/)
    await d.page.getByRole('region', { name: 'Prints' }).waitFor()
    v(true, 'o relatório leva até o fechamento para colocar os prints')
    return l
  }

  async function semFechamentoOuSemInternet() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    let semPrints = false
    const n = await aparelho(db, { filtro: (req, url) => (semPrints && url.pathname.endsWith('/fechamentos') && (url.searchParams.get('select') || '').startsWith('imagem1') ? 403 : 0) })
    await n.page.goto(`${BASE}/relatorios/novo`)
    await n.page.getByRole('button', { name: /^Prints.*Nenhum print/s }).waitFor()
    await n.abrir('Prints')
    await n.esperar('Os prints são colocados lá')
    v(await n.page.getByRole('link', { name: 'fazer o fechamento da noite', exact: true }).getAttribute('href') === `/novo?data=${HOJE}`, 'sem fechamento no dia: explica e leva para fazer o fechamento')
    semPrints = true
    db.fechamentos.push(fech({ imagem1: comoJpeg(fotos.lc) }))
    db.relatorios.push(relat())
    await n.page.goto(`${BASE}/relatorios/${db.relatorios[0].id}`)
    await n.abrir('Prints')
    await n.esperar('Não consegui carregar os prints agora')
    await n.page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click()
    await n.esperar('Não consegui buscar os prints do fechamento')
    v(true, 'se os prints não carregarem, o PDF não sai sem eles: avisa para tentar de novo')
    semPrints = false
    const pdf = await n.pdf('prints-depois.pdf')
    v(pdf.texto.includes(LC), 'tentando de novo, o PDF sai com o print')
    return l
  }

  const partes = [['Prints no fechamento, no PC e no celular', noiteInteira], ['Relatórios antigos', antigos], ['Sem fechamento ou sem os prints', semFechamentoOuSemInternet]]
  const resultados = await Promise.all(partes.map(([, f]) => f().catch((e) => [[false, `parou: ${e.stack}`]])))
  partes.forEach(([titulo], i) => { console.log(`${i + 1}. ${titulo}`); resultados[i].forEach(([c, m]) => ok(c, m)) })
  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK')
  process.exit(falhas ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
