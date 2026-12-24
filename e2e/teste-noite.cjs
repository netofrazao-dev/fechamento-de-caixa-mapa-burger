// Turno da noite: login próprio (só vê e grava a noite), fechamento e relatório da noite,
// vale lançado na noite, e o dono vendo manhã e noite separados.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2 } = require('./simulacao.cjs')
const SHOTS = process.argv[2]
const BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) falhas++ }
const DIA = '2026-11-03'

;(async () => {
  const db = criarDb2()
  const browser = await chromium.launch()
  const erros = []

  async function aparelho(email, senha) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date('2026-11-03T23:30:00Z')) // 03/11 20:30 em Belém (noite)
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
      // cada aparelho com o seu login (o banco simulado guarda quem está logado)
      db.sessaoEmail = email
      const r = handle2(db, req.method(), url.pathname, [...url.searchParams.entries()], body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'))
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.body === null ? '' : JSON.stringify(r.body) })
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => erros.push(e.message))
    const texto = async () => (await page.locator('body').innerText()).replace(/\u00a0/g, ' ')
    const esperar = (t) => page.waitForFunction((x) => document.body.innerText.replace(/\u00a0/g, ' ').includes(x), t, { timeout: 15000 })
    const campo = (nome) => page.getByRole('textbox', { name: nome, exact: true })
    const preencher = async (loc, v) => { await loc.fill(v); await loc.press('Tab') }
    const abrir = async (titulo) => {
      const b = page.getByRole('button', { name: new RegExp('^' + titulo) })
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
    }
    const shot = (nome) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: true })
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Senha', { exact: true }).fill(senha)
    await page.getByRole('button', { name: /Entrar/ }).click()
    return { page, texto, esperar, campo, preencher, abrir, shot }
  }

  console.log('1. Login da noite: menu e início só da noite')
  const n = await aparelho('noite@teste.com', 'senha-noite-123')
  await n.esperar('HOJE À NOITE')
  const menu = await n.page.getByRole('navigation', { name: 'Navegação principal' }).innerText()
  ok(['Início', 'Fechar', 'Relatórios', 'Histórico', 'Ajuda'].every((x) => menu.includes(x)) && !menu.includes('Vales') && !menu.includes('Resumos'),
    'menu da noite: Início, Fechar, Relatórios, Histórico e Ajuda (sem Vales e Resumos)')
  ok((await n.texto()).includes('Turno da noite') && (await n.texto()).includes('Fazer o fechamento da noite'), 'início mostra "Turno da noite" e o botão do fechamento da noite')
  await n.shot('60-noite-inicio')
  for (const rota of ['/vales', '/mensal', '/cadastros', '/acerto']) {
    await n.page.goto(`${BASE}${rota}`)
    await n.page.waitForURL(/\/hoje$/)
  }
  ok(true, 'telas do dono (vales, resumos, cadastros, acerto) voltam para o início')

  console.log('2. Fechamento da noite')
  await n.page.getByRole('link', { name: /Fazer o fechamento da noite/ }).click()
  await n.page.getByRole('heading', { name: 'Fechamento da noite' }).waitFor()
  ok((await n.texto()).includes('Turno da noite') && (await n.page.getByRole('radio', { name: 'Manhã' }).count()) === 0, 'turno da noite fixo (sem escolher manhã)')
  await n.preencher(n.campo('Dinheiro no fechamento'), '300')
  await n.preencher(n.campo('PIX').first(), '200')
  await n.page.getByRole('button', { name: /^2\. Brendi/ }).click()
  await n.preencher(n.campo('PIX').nth(1), '60')
  await n.preencher(n.campo('Dinheiro'), '40')
  await n.preencher(n.campo('Total LC Sistema'), '460')
  await n.preencher(n.campo('Total de vendas (LC)'), '450')
  await n.esperar('CAIXA FECHOU')
  ok(/Vendas LC R\$ 450,00 \+ Brendi R\$ 100,00\s+R\$ 550,00/.test(await n.texto()), 'total de vendas = LC 450 + tudo do Brendi (PIX 60 + dinheiro 40) = R$ 550,00')
  const [recibo] = await Promise.all([n.page.waitForEvent('download'), n.page.getByRole('button', { name: 'Salvar e gerar PDF' }).click()])
  ok(recibo.suggestedFilename() === `fechamento_${DIA}_noite.pdf`, 'recibo da noite baixado: ' + recibo.suggestedFilename())
  await n.esperar('Fechamento salvo.')
  const f = db.fechamentos.find((x) => x.data === DIA)
  ok(f && f.turno === 'noite' && f.total_lc === 500 && f.total_vendas_lc === 450, 'gravado como turno da noite (LC 500, vendas 450)')
  ok(f && f.total_brendi === 60 && f.total_caixa === 560 && f.total_sistema === 560, 'a conta do caixa não mudou: dinheiro do Brendi só no sistema (560 = 560)')
  ok(/\+ Brendi \(com o dinheiro\)\s+R\$ 100,00/.test(await n.texto()) && /= Total de vendas do dia\s+R\$ 550,00/.test(await n.texto()), 'detalhe: vendas do Brendi R$ 100,00 e total de vendas R$ 550,00')
  ok((await n.texto()).includes('Noite') && (await n.page.getByRole('button', { name: 'Excluir fechamento' }).count()) === 0 &&
    !(await n.texto()).includes('Histórico de alterações'), 'detalhe: selo "Noite", sem excluir e sem auditoria (são do dono)')

  console.log('3. Relatório da noite (sem estragos, marmitas e funcionários que comeram)')
  await n.page.goto(`${BASE}/relatorios/novo`)
  await n.page.getByRole('heading', { name: 'Novo relatório da noite' }).waitFor()
  const botoes = await n.page.getByRole('button').allInnerTexts()
  const tem = (t) => botoes.some((b) => b.startsWith(t))
  ok(!tem('Marmitas vendidas') && !tem('Funcionários que comeram') && !tem('Estragou'), 'sem marmitas, sem funcionários que comeram e sem estragou')
  ok(['Consumo de funcionários', 'Consumo dos motoboys', 'Cortesia a clientes', 'Sangrias e vales', 'Estoque quente', 'Anexos'].every(tem),
    'com consumo, motoboys, cortesia, sangrias e vales, estoque e anexos')
  await n.esperar('Vem do fechamento do caixa deste dia')
  ok(/Fechamento\s*R\$ 300,00/.test((await n.page.getByLabel('Dados do fechamento do dia').innerText()).replace(/\u00a0/g, ' ')), 'puxa o fechamento da noite (R$ 300,00)')
  await n.abrir('Consumo dos motoboys')
  await n.page.getByRole('button', { name: /Adicionar/ }).first().click()
  await n.page.getByLabel('Motoboy da linha 1').fill('Carlos')
  await n.page.getByLabel('Item da linha 1').fill('Coca lata')
  await n.abrir('Sangrias')
  await n.page.getByRole('button', { name: 'Lançar vale' }).click()
  await n.page.getByRole('button', { name: 'Neto', exact: true }).click()
  await n.preencher(n.campo('Valor do vale'), '20')
  await n.page.getByRole('button', { name: /Lançar vale$/ }).last().click()
  await n.esperar('Vale de Neto (R$ 20,00) lançado')
  ok(db.vales.some((v) => v.data === DIA && v.valor === 20 && v.turno === 'noite'), 'vale lançado no relatório da noite fica como turno da noite')
  await n.page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await n.esperar('Relatório salvo.')
  const r = db.relatorios.find((x) => x.data === DIA)
  ok(r && r.turno === 'noite' && r.consumo_loja_motoboys.some((c) => c.pessoa === 'Carlos'), 'relatório gravado como turno da noite')
  ok((await n.page.getByRole('button', { name: 'Excluir relatório' }).count()) === 0, 'sem botão de excluir relatório (é do dono)')
  await n.shot('61-noite-relatorio')
  const [pdf] = await Promise.all([n.page.waitForEvent('download'), n.page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click()])
  ok(pdf.suggestedFilename().startsWith('Mapa-Burger_relatorio-da-noite_'), 'PDF da noite: ' + pdf.suggestedFilename())
  await pdf.saveAs(`${SHOTS}/noite.pdf`)
  const tPdf = execSync(`pdftotext -layout ${SHOTS}/noite.pdf -`).toString().replace(/ /g, ' ')
  ok(/Relatório da noite/.test(tPdf) && /TOTAL DE VENDAS DA NOITE/.test(tPdf) && /= Total de vendas do dia\s+R\$ 550,00/.test(tPdf) && !/MARMITAS VENDIDAS/.test(tPdf) && /Neto/.test(tPdf),
    'PDF: "Relatório da noite", total de vendas da noite, vale do Neto e sem marmitas')

  console.log('4. Ajuda')
  await n.page.getByRole('link', { name: 'Ajuda' }).last().click()
  await n.esperar('Toda noite, em 3 passos')
  ok((await n.texto()).includes('Fechamento da noite, campo por campo'), 'página de ajuda com o passo a passo')
  await n.shot('62-noite-ajuda')

  console.log('5. O dono vê manhã e noite separados')
  const d = await aparelho('dono@teste.com', 'senha-forte-123')
  await d.esperar('Fazer o fechamento de hoje')
  await d.esperar('vendas da noite')
  const tHoje = await d.texto()
  ok(tHoje.includes('NOITE') && tHoje.includes('Fechamento feito') && tHoje.includes('Relatório feito') && tHoje.includes('vendas da noite'),
    'início do dono: manhã a fazer e a noite feita (fechamento e relatório)')
  await d.shot('63-dono-inicio-com-noite')
  await d.page.goto(`${BASE}/relatorios/novo?data=${DIA}`)
  await d.page.getByRole('heading', { name: 'Novo relatório do dia' }).waitFor()
  const botoesDono = await d.page.getByRole('button').allInnerTexts()
  ok(botoesDono.some((b) => b.startsWith('Marmitas vendidas')) && !botoesDono.some((b) => b.startsWith('Estragou')),
    'relatório da manhã: com marmitas e sem estragou')
  await d.abrir('Sangrias')
  ok(!(await d.texto()).includes('Neto'), 'o vale da noite não entra nas sangrias da manhã')
  await d.page.getByRole('radio', { name: 'Noite' }).click()
  await d.page.waitForURL(/turno=noite/)
  await d.page.getByRole('heading', { name: /Relatório da noite de 03\/11\/2026/ }).waitFor()
  ok(true, 'dono troca para a noite no mesmo dia e abre o relatório da noite salvo')
  await d.page.goto(`${BASE}/historico?de=${DIA}&ate=${DIA}`)
  await d.esperar('Lançar fechamento')
  const tHist = await d.texto()
  ok(tHist.includes('MANHÃ') && tHist.includes('NOITE'), 'histórico: linha da manhã e da noite no mesmo dia')
  await d.page.goto(`${BASE}/vales?mes=2026-11`)
  await d.page.getByRole('button', { name: /Neto/ }).first().click()
  await d.esperar('noite')
  ok(true, 'vales: o vale da noite aparece com a marca "noite"')

  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  if (falhas) { console.log(`${falhas} verificação(ões) falharam`); process.exit(1) }
})().catch((e) => { console.error(e); process.exit(1) })
