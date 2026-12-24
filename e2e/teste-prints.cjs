// Prints colocados no fechamento ("Print monitor LC" e "Print resumo Brendi") e levados sozinhos para a
// aba Enviar e o PDF do WhatsApp. Usa o login da noite, no PC e no celular; e o dono, nos dias já salvos.
// As partes são independentes (cada uma com o seu banco) e rodam juntas.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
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
    let baixados = 0
    page.on('download', () => baixados++)
    const tela = telaDaNoite(page)
    const a = {
      page, listasComPrint, tela,
      baixados: () => baixados,
      texto: async () => (await page.locator('body').innerText()).replace(/\u00a0/g, ' '),
      esperar: (t, timeout = 20000) => page.waitForFunction((x) => document.body.innerText.replace(/\u00a0/g, ' ').includes(x), t, { timeout }),
      campo: (nome) => page.getByRole('textbox', { name: nome, exact: true }),
      preencher: async (loc, v) => { await loc.fill(v); await loc.press('Tab') },
      print: tela.print,
      escolher: (nome, foto) => page.getByLabel(`Escolher ${nome} da galeria`).setInputFiles(foto),
      shot: (nome, tudo = false) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: tudo }),
      /** PDF do WhatsApp: pela aba Enviar ou pelo relatório salvo. */
      pdf: async (arquivo, daNoite = false) => {
        const [d] = daNoite
          ? [await tela.enviar()]
          : await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click()])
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
    await cel.tela.colocarPrint(LC, fotos.lc)
    await cel.print(LC).waitFor()
    v(jpeg(await cel.print(LC).getAttribute('src')) && (await secao.innerText()).includes(LC), 'a foto aparece na hora (comprimida) e o nome continua em cima dela')
    await pc.esperar('Recebendo a foto do outro aparelho')
    await pc.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Brenner', exact: true }).click()
    await pc.preencher(pc.campo('Dinheiro no fechamento'), '300')
    await pc.preencher(pc.campo('Total LC Sistema'), '300')
    await pc.preencher(pc.campo('Total de vendas (LC)'), '300')
    await pc.tela.ir('Enviar')
    await pc.tela.botao('Salvar e enviar').click()
    await pc.tela.botao('Está certo, enviar').click()
    await pc.esperar('ainda está chegando')
    v(db.fechamentos.length === 0 && db.relatorios.length === 0 && pc.baixados() === 0, 'PC: não salva nem envia sem a foto que ainda está chegando do celular (avisa para esperar)')
    segurar = false
    await cel.tela.colocarPrint(BRENDI, fotos.brendi)
    await cel.print(BRENDI).waitFor()
    await secao.scrollIntoViewIfNeeded()
    await cel.shot('91-prints-no-fechamento')
    await Promise.all([LC, BRENDI].map((n) => pc.print(n).waitFor({ timeout: 25000 })))
    v(true, 'PC: as duas fotos tiradas no celular chegam sozinhas (na aba Enviar, sem sair dela)')
    await pc.tela.soSalvar('Fechamento salvo.')
    const f = db.fechamentos[0]
    const copias = () => db.rascunhos.filter((r) => r.chave.startsWith('mapa-burger-foto-')).length
    for (let i = 0; i < 50 && copias() > 0; i++) await pc.page.waitForTimeout(100) // (saem em segundo plano)
    v(db.fechamentos.length === 1 && jpeg(f.imagem1) && jpeg(f.imagem2) && f.imagem1 !== f.imagem2 && copias() === 0,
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
    await cel.tela.esperarSituacao('Fechamento', 'Salvo')
    v(await cel.tela.parte('Relatório').locator('input[type=file]').count() === 0, 'relatório: não pede foto (os prints são do fechamento)')
    await cel.tela.ir('Enviar')
    await Promise.all([LC, BRENDI].map((n) => cel.print(n).waitFor()))
    v(!(await cel.tela.lista()).includes('print'), 'Enviar: os dois prints aparecem ali, com o nome, e nada é cobrado')
    await cel.print(BRENDI).scrollIntoViewIfNeeded()
    await cel.shot('93-prints-no-enviar')
    const pdf = await cel.pdf('prints-noite.pdf', true)
    v(db.relatorios.length === 1 && !db.relatorios[0].imagem1 && !db.relatorios[0].imagem2, 'relatório salvo sem copiar as imagens (ficam só no fechamento)')
    v(pdf.texto.includes(LC) && pdf.texto.includes(BRENDI) && !/Anexo \d/.test(pdf.texto) && pdf.imagens >= 2, 'PDF do WhatsApp: uma página para cada print, com o nome em cima')

    // Trocar um e tirar o outro, depois de enviar. "Editar" o fechamento de hoje cai na tela da noite.
    await pc.page.goto(`${BASE}/fechamento/${f.id}/editar`)
    await pc.page.waitForURL(`**/novo?data=${HOJE}`)
    await pc.page.getByRole('button', { name: `Remover ${LC}` }).click()
    await pc.tela.colocarPrint(LC, fotos.outro)
    await pc.print(LC).waitFor()
    await pc.page.getByRole('button', { name: `Remover ${BRENDI}` }).click()
    const velho = f.imagem1
    await pc.tela.soSalvar('Fechamento salvo.')
    v(jpeg(db.fechamentos[0].imagem1) && db.fechamentos[0].imagem1 !== velho && !db.fechamentos[0].imagem2, 'mexer no fechamento troca um print e tira o outro')
    await cel.tela.esperarSituacao('Enviar', 'Envie de novo')
    const pdf2 = await cel.pdf('prints-trocado.pdf', true)
    v(pdf2.texto.includes(LC) && !pdf2.texto.includes(BRENDI), 'o outro aparelho, que já tinha enviado, pede para enviar de novo e o PDF sai com os prints de agora')

    // No computador dá para copiar a tela e colar: vai para o que está sem foto.
    const colar = (foto) => pc.page.evaluate((b64) => {
      const bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))
      const copiado = new DataTransfer()
      copiado.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: copiado, bubbles: true, cancelable: true }))
    }, foto.buffer.toString('base64'))
    const lcDeAgora = await pc.print(LC).getAttribute('src')
    await colar(fotos.brendi)
    await pc.print(BRENDI).waitFor()
    v(jpeg(await pc.print(BRENDI).getAttribute('src')) && (await pc.print(LC).getAttribute('src')) === lcDeAgora, 'PC: Ctrl+V coloca a tela copiada no print que falta, sem mexer no outro')
    await colar(fotos.lc)
    await pc.esperar('Os dois prints já estão aí. Para trocar, tire um deles antes de colar.')
    v((await pc.print(LC).getAttribute('src')) === lcDeAgora, 'com os dois no lugar, colar não troca nada: avisa')
    await pc.tela.soSalvar('Fechamento salvo.')
    v(jpeg(db.fechamentos[0].imagem2) && (await cel.print(BRENDI).waitFor({ timeout: 25000 }).then(() => true, () => false)), 'e o print colado fica salvo e aparece no celular')

    await cel.page.goto(`${BASE}/hoje`); await cel.page.getByRole('link', { name: /Fechamento .*por Brenner/ }).waitFor()
    await cel.page.goto(`${BASE}/historico`); await cel.esperar('Sobras e faltas somadas')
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
    await d.escolher(BRENDI, fotos.brendi)
    await d.print(BRENDI).waitFor()
    await d.page.getByRole('button', { name: 'Salvar alterações' }).click()
    const confirmar = d.page.getByRole('button', { name: 'Está certo, salvar' })
    if (await confirmar.waitFor({ timeout: 1500 }).then(() => true, () => false)) await confirmar.click()
    await d.page.waitForURL(`**/relatorios/${db.relatorios[0].id}`)
    await d.esperar('Alterações do fechamento salvas.')
    const pdf2 = await d.pdf('prints-antigo-e-novo.pdf')
    v(jpeg(db.fechamentos[0].imagem2) && pdf2.texto.includes(BRENDI) && pdf2.texto.includes('Print 1') && !pdf2.texto.includes('Print 2'),
      'o relatório leva até o fechamento para colocar o print, e salvar lá volta para o relatório (PDF com os dois)')
    return l
  }

  async function semFechamentoOuSemInternet() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    let semPrints = false
    const n = await aparelho(db, { filtro: (req, url) => (semPrints && url.pathname.endsWith('/fechamentos') && (url.searchParams.get('select') || '').startsWith('imagem1') ? 403 : 0) })
    // Um dia que já passou: o relatório abre na tela dele (o de hoje abre na tela da noite).
    const ANTES = '2026-10-20'
    db.relatorios.push(relat({ data: ANTES }))
    await n.page.goto(`${BASE}/relatorios/${db.relatorios[0].id}`)
    await n.page.getByRole('button', { name: /^Prints.*Nenhum print/s }).waitFor()
    await n.abrir('Prints')
    await n.esperar('Os prints são colocados lá')
    v(await n.page.getByRole('link', { name: 'fazer o fechamento da noite', exact: true }).getAttribute('href') === `/novo?data=${ANTES}`, 'sem fechamento no dia: explica e leva para fazer o fechamento')
    semPrints = true
    db.fechamentos.push(fech({ data: ANTES, imagem1: comoJpeg(fotos.lc) }))
    await n.page.reload()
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
