// Turno da noite: login próprio (só vê e grava a noite), fechamento e relatório da noite,
// vale lançado na noite, e o dono vendo a mesma noite.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2 } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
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
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()
    return { page, texto, esperar, campo, preencher, abrir, shot, tela: telaDaNoite(page) }
  }

  console.log('1. Login da noite: menu e início só da noite')
  const n = await aparelho('noite@teste.com', 'senha-noite-123')
  await n.esperar('HOJE À NOITE')
  const menu = await n.page.getByRole('navigation', { name: 'Navegação principal' }).innerText()
  ok(['Início', 'Fechar', 'Histórico', 'Ajuda'].every((x) => menu.includes(x)) && !menu.includes('Vales') && !menu.includes('Resumos'),
    'menu da noite: Início, Fechar, Histórico e Ajuda (sem Vales e Resumos)')
  ok(await n.page.getByRole('link', { name: 'Fazer o fechamento da noite' }).waitFor().then(() => true, () => false), 'início mostra o botão do fechamento da noite')
  await n.shot('60-noite-inicio')
  for (const rota of ['/vales', '/mensal', '/cadastros', '/acerto']) {
    await n.page.goto(`${BASE}${rota}`)
    await n.page.waitForURL(/\/hoje$/)
  }
  ok(true, 'telas do dono (vales, resumos, cadastros, acerto) voltam para o início')

  console.log('2. Fechamento da noite')
  await n.page.getByRole('link', { name: /Fazer o fechamento da noite/ }).click()
  await n.page.getByRole('heading', { name: 'Noite de terça' }).waitFor()
  ok((await n.tela.aqui()) === 'Fechamento' && (await n.tela.abas.getByRole('link').count()) === 3, 'abre na aba Fechamento; Relatório e Enviar ficam ao lado')
  ok((await n.page.getByRole('radio').count()) === 0 && !(await n.texto()).includes('Manhã'), 'não pergunta o turno: é sempre a noite')
  await n.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Brenner', exact: true }).click()
  await n.preencher(n.campo('Dinheiro no fechamento'), '300')
  await n.preencher(n.campo('PIX').first(), '200')
  await n.preencher(n.campo('PIX').nth(1), '60')
  await n.preencher(n.campo('Dinheiro'), '40')
  await n.preencher(n.campo('Total LC Sistema'), '460')
  await n.preencher(n.campo('Total de vendas (LC)'), '450')
  await n.esperar('CAIXA FECHOU')
  ok(/Vendas LC R\$ 450,00 \+ Brendi R\$ 100,00\s+R\$ 550,00/.test(await n.texto()), 'total de vendas = LC 450 + tudo do Brendi (PIX 60 + dinheiro 40) = R$ 550,00')
  await n.tela.ir('Enviar')
  const [recibo] = await Promise.all([n.page.waitForEvent('download'), n.tela.opcao('Recibo do caixa').click()])
  ok(recibo.suggestedFilename() === `fechamento_${DIA}_noite.pdf` && db.fechamentos.length === 0, 'recibo da noite baixado (não precisa salvar antes): ' + recibo.suggestedFilename())
  await n.tela.soSalvar('Fechamento salvo. Quando terminar o relatório')
  ok(db.relatorios.length === 0, 'salvar no meio da noite não cria um relatório em branco (ele continua "a fazer")')
  const f = db.fechamentos.find((x) => x.data === DIA)
  await n.page.goto(`${BASE}/fechamento/${f.id}`)
  await n.esperar('Quem fechou: Brenner')
  ok(f && f.turno === 'noite' && f.total_lc === 500 && f.total_vendas_lc === 450, 'gravado como turno da noite (LC 500, vendas 450)')
  ok(f && f.total_brendi === 60 && f.total_caixa === 560 && f.total_sistema === 560, 'a conta do caixa não mudou: dinheiro do Brendi só no sistema (560 = 560)')
  ok(/\+ Brendi \(com o dinheiro\)\s+R\$ 100,00/.test(await n.texto()) && /= Total de vendas do dia\s+R\$ 550,00/.test(await n.texto()), 'detalhe: vendas do Brendi R$ 100,00 e total de vendas R$ 550,00')
  ok((await n.texto()).includes('Quem fechou: Brenner') && (await n.page.getByRole('button', { name: 'Excluir fechamento' }).count()) === 0 &&
    !(await n.texto()).includes('Histórico de alterações'), 'detalhe: quem fechou, sem excluir e sem auditoria (são do dono)')

  console.log('3. Relatório da noite (sem estragos, marmitas e funcionários que comeram)')
  await n.page.goto(`${BASE}/novo`)
  await n.tela.esperarSituacao('Fechamento', 'Salvo')
  await n.tela.esperarSituacao('Relatório', 'Falta preencher')
  ok(await n.page.getByRole('region', { name: 'Prints' }).count() === 1, 'os prints ficam no fechamento')
  await n.tela.ir('Relatório')
  const botoes = await n.page.getByRole('button').allInnerTexts()
  const tem = (t) => botoes.some((b) => b.startsWith(t))
  ok(!tem('Marmitas vendidas') && !tem('Funcionários que comeram') && !tem('Estragou'), 'sem marmitas, sem funcionários que comeram e sem estragou')
  ok(['Consumo de funcionários', 'Consumo dos motoboys', 'Cortesia a clientes', 'Sangrias e vales', 'Estoque quente'].every(tem),
    'com consumo, motoboys, cortesia, sangrias e vales e estoque')
  await n.esperar('Vem do fechamento, sem digitar de novo')
  ok(/Fechamento\s*R\$ 300,00/.test((await n.page.getByLabel('Dados do fechamento do dia').innerText()).replace(/\u00a0/g, ' ')), 'puxa o fechamento da noite (R$ 300,00)')
  await n.abrir('Consumo dos motoboys')
  await n.page.getByRole('button', { name: /Adicionar/ }).first().click()
  await n.page.getByLabel('Motoboy da linha 1').fill('Carlos')
  await n.page.getByLabel('Item da linha 1').fill('Coca lata')
  await n.abrir('Sangrias')
  await n.page.getByRole('button', { name: 'Lançar vale' }).click()
  await n.page.getByRole('group', { name: 'Para quem é o vale?' }).getByRole('button', { name: 'Neto', exact: true }).click()
  await n.preencher(n.campo('Valor do vale'), '20')
  await n.page.getByRole('button', { name: /Lançar vale$/ }).last().click()
  await n.esperar('Vale de Neto (R$ 20,00) lançado')
  ok(db.vales.some((v) => v.data === DIA && v.valor === 20 && v.turno === 'noite'), 'vale lançado no relatório da noite fica como turno da noite')
  ok((await n.tela.situacao('Relatório')) === 'Preenchendo' && (await n.tela.situacao('Fechamento')) === 'Salvo', 'as abas mostram o que já foi feito: fechamento salvo, relatório preenchendo')
  const pdf = await n.tela.enviar()
  const r = db.relatorios.find((x) => x.data === DIA)
  ok(r && r.turno === 'noite' && r.consumo_loja_motoboys.some((c) => c.pessoa === 'Carlos'), 'relatório gravado como turno da noite')
  ok((await n.page.getByRole('button', { name: 'Excluir relatório' }).count()) === 0, 'sem botão de excluir relatório (é do dono)')
  await n.shot('61-noite-relatorio')
  ok(pdf.suggestedFilename().startsWith('Mapa-Burger_relatorio-da-noite_'), 'PDF da noite: ' + pdf.suggestedFilename())
  await pdf.saveAs(`${SHOTS}/noite.pdf`)
  const tPdf = execSync(`pdftotext -layout ${SHOTS}/noite.pdf -`).toString().replace(/ /g, ' ')
  ok(/Relatório da noite/.test(tPdf) && /TOTAL DE VENDAS DA NOITE/.test(tPdf) && /= Total de vendas do dia\s+R\$ 550,00/.test(tPdf) && !/MARMITAS VENDIDAS/.test(tPdf) && /Neto/.test(tPdf),
    'PDF: "Relatório da noite", total de vendas da noite, vale do Neto e sem marmitas')

  console.log('4. Ajuda')
  await n.page.getByRole('link', { name: 'Ajuda' }).last().click()
  await n.esperar('Toda noite, em 3 passos')
  ok((await n.texto()).includes('Fechamento: o que vai em cada campo'), 'página de ajuda com o passo a passo')
  await n.shot('62-noite-ajuda')

  console.log('5. O dono vê a mesma noite')
  const d = await aparelho('dono@teste.com', 'senha-forte-123')
  await d.esperar('Vendas da noite')
  const tHoje = await d.texto()
  ok(tHoje.includes('HOJE À NOITE') && /Fechamento\s+✓\s*Fechou\s+Vendas da noite R\$ 550,00 · por Brenner/.test(tHoje) && /Relatório\s+Feito por Brenner/.test(tHoje) && !/manhã/i.test(tHoje),
    'início do dono: só a noite (fechamento e relatório feitos, por quem e como fechou)')
  await d.esperar('Noite completa: tudo salvo e enviado.')
  ok(/Enviar\s+PDF baixado às 20:30 · por Brenner/.test(await d.texto()), 'e o dono vê, no aparelho dele, que a noite foi enviada, a hora e por quem')
  await d.shot('63-dono-inicio-com-noite')
  await d.page.getByRole('link', { name: /Relatório Feito por Brenner/ }).click()
  await d.page.getByRole('heading', { name: 'Relatório da noite de 03/11/2026' }).waitFor()
  await d.abrir('Sangrias')
  await d.page.getByLabel('Vales do dia').getByText('Neto').waitFor()
  ok(await d.page.getByRole('button', { name: 'Excluir relatório' }).count() === 1, 'dono abre o relatório da noite salvo, com o vale do Neto (e pode excluir)')
  // Quem usava "?turno=noite" num link guardado continua caindo no lugar certo.
  await d.page.goto(`${BASE}/novo?data=${DIA}&turno=noite`)
  await d.page.getByRole('heading', { name: 'Noite de terça' }).waitFor()
  await d.tela.esperarSituacao('Enviar', 'Enviado')
  await d.tela.esperarSituacao('Fechamento', 'Salvo')
  ok((await d.tela.aqui()) === 'Fechamento' && (await d.campo('Dinheiro no fechamento').inputValue()) === '300,00', 'link antigo com "turno=noite" continua funcionando')
  await d.page.goto(`${BASE}/vales?mes=2026-11`)
  await d.page.locator('summary').filter({ hasText: 'Neto' }).click()
  await d.esperar('R$ 20,00')
  ok(true, 'vales: o vale lançado à noite está na conta do Neto')

  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  if (falhas) { console.log(`${falhas} verificação(ões) falharam`); process.exit(1) }
})().catch((e) => { console.error(e); process.exit(1) })
