// PC e celular no MESMO relatório, do jeito que é usado no dia a dia:
// o PC preenche consumo/sangrias enquanto o celular conta os refrigerantes.
// Cobre: os dois digitando juntos, celular sem sinal (as fotos são do fechamento: teste-prints),
// celular recarregando a página no meio, resposta que se perde no caminho, e o turno da noite com o
// login da noite nos dois.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2 } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
const SHOTS = process.argv[2], BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++ }
const DIA = '2026-11-03'

;(async () => {
  const db = criarDb2()
  const browser = await chromium.launch()
  const erros = []

  async function aparelho(nome, viewport, email, senha) {
    const context = await browser.newContext({ viewport, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date('2026-11-03T15:15:00Z')) // 03/11/2026 12:15 (Belém)
    const page = await context.newPage()
    page.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`))
    let perder = null, recusar = false
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch {}
      const params = [...url.searchParams.entries()]
      db.sessaoEmail = email
      if (recusar && ['POST', 'PATCH'].includes(req.method()) && url.pathname.endsWith('/rascunhos')) {
        return route.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: '22P05', message: 'unsupported Unicode escape sequence' }) })
      }
      const r = handle2(db, req.method(), url.pathname, params, body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'))
      if (perder && req.method() !== 'GET' && url.pathname.endsWith(`/${perder}`)) { perder = null; return route.abort('connectionreset') }
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.body === null ? '' : JSON.stringify(r.body) })
    })
    const texto = async () => (await page.locator('body').innerText()).replace(/ /g, ' ')
    const esperar = (t, timeout = 20000) => page.waitForFunction((x) => document.body.innerText.replace(/ /g, ' ').includes(x), t, { timeout })
    const campo = (n) => page.getByRole('textbox', { name: n, exact: true })
    const preencher = async (loc, v) => { await loc.fill(v); await loc.press('Tab') }
    const abrir = async (titulo) => {
      const b = page.getByRole('button', { name: new RegExp('^' + titulo) })
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
    }
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email); await page.getByLabel('Senha', { exact: true }).fill(senha)
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor() // o endereço já era /hoje antes de entrar: espera o menu
    /** A próxima gravação nesta tabela chega lá, mas a internet cai antes de a resposta voltar. */
    const perderResposta = (tabela) => { perder = tabela }
    const recusarRascunho = (sim) => { recusar = sim }
    return { context, page, texto, esperar, campo, preencher, abrir, perderResposta, recusarRascunho }
  }

  async function noBanco(cond, msg, timeout = 20000) {
    const ate = Date.now() + timeout
    while (Date.now() < ate) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 100)) }
    console.log('    (esperou demais: ' + msg + ')')
    return false
  }
  const rascunho = (chave) => db.rascunhos.find((r) => r.chave === chave)?.dados
  const CHAVE = `mapa-burger-rascunho-relatorio-do-dia-${DIA}`

  const pc = await aparelho('PC', { width: 1280, height: 900 }, 'dono@teste.com', 'senha-forte-123')
  const cel = await aparelho('celular', { width: 390, height: 844 }, 'dono@teste.com', 'senha-forte-123')

  // 1 a 5: um dia antigo da manhã (o dono ainda abre); 6: a noite, no login da noite.
  console.log('1. Os dois abertos no relatório: PC digitando o consumo enquanto o celular conta os refrigerantes')
  await pc.page.goto(`${BASE}/relatorios/novo?turno=manha`)
  await pc.page.getByRole('heading', { name: 'Novo relatório da manhã' }).waitFor()
  await cel.page.goto(`${BASE}/relatorios/novo?turno=manha`)
  await cel.page.getByRole('heading', { name: 'Novo relatório da manhã' }).waitFor()
  await pc.abrir('Consumo de funcionários')
  await cel.abrir('Estoque quente')
  // PC digita devagar (como uma pessoa) enquanto o celular conta o estoque.
  await pc.page.getByRole('button', { name: /Adicionar/ }).first().click()
  const digitarPc = (async () => {
    await pc.page.getByLabel('Item da linha 1').pressSequentially('Coca lata e pão de queijo', { delay: 120 })
  })()
  await cel.preencher(cel.page.getByLabel('Quantidade de Coca KS'), '12')
  await cel.preencher(cel.page.getByLabel('Quantidade de Sprite 350ml'), '6')
  await digitarPc
  ok(await pc.page.getByLabel('Item da linha 1').inputValue() === 'Coca lata e pão de queijo', 'PC: o que estava sendo digitado não foi atropelado pelo que chegou do celular')
  await pc.abrir('Estoque quente')
  await pc.page.waitForFunction(() => document.querySelector('[aria-label="Quantidade de Sprite 350ml"]')?.value === '6', null, { timeout: 20000 })
  ok(await pc.page.getByLabel('Quantidade de Coca KS').inputValue() === '12', 'PC: refrigerantes contados no celular aparecem no PC')
  await cel.abrir('Consumo de funcionários')
  await cel.page.waitForFunction(() => document.querySelector('[aria-label="Item da linha 1"]')?.value === 'Coca lata e pão de queijo', null, { timeout: 20000 })
  ok(true, 'celular: o consumo digitado no PC aparece no celular')

  console.log('2. PDF gerado no PC com o que o celular contou')
  await pc.page.getByRole('group', { name: 'Quem está fazendo o relatório?' }).getByRole('button', { name: 'Neto', exact: true }).click()
  const [pdf] = await Promise.all([pc.page.waitForEvent('download'), pc.page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click()])
  await pdf.saveAs(`${SHOTS}/pc-celular.pdf`)
  const tPdf = execSync(`pdftotext -layout ${SHOTS}/pc-celular.pdf -`).toString()
  ok(/Coca KS\s+12/.test(tPdf), 'PDF gerado no PC tem o estoque contado no celular')

  console.log('3. Celular fica sem sinal, continua contando; o PC salva nesse meio tempo')
  await cel.context.setOffline(true)
  await cel.esperar('Sem internet')
  await cel.preencher(cel.page.getByLabel('Quantidade de Coca KS'), '15')
  await pc.abrir('Sangrias')
  await pc.page.getByRole('button', { name: 'Adicionar compra', exact: true }).click()
  await pc.preencher(pc.campo('Valor da compra 1'), '10')
  await pc.campo('Motivo da compra 1').fill('gelo')
  await pc.page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await pc.esperar('Relatório salvo.')
  const salvo1 = db.relatorios.find((r) => r.data === DIA)
  ok(salvo1 && salvo1.sangrias.some((s) => s.motivo === 'gelo') && salvo1.estoque_quente.itens.some((i) => i.produto === 'Coca KS' && i.quantidade === 12),
    'PC salvou: sangria, consumo e o estoque do celular')
  await cel.context.setOffline(false)
  await cel.page.evaluate(() => window.dispatchEvent(new Event('online')))
  await cel.abrir('Sangrias')
  await cel.page.waitForFunction(() => document.querySelector('[aria-label="Motivo da compra 1"]')?.value === 'gelo', null, { timeout: 25000 })
  ok(await cel.page.getByLabel('Quantidade de Coca KS').inputValue() === '15', 'celular voltou: ficou com a contagem feita sem sinal (15) e recebeu a sangria do PC')
  await cel.page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await cel.esperar('Relatório salvo.')
  const salvo2 = db.relatorios.find((r) => r.data === DIA)
  ok(db.relatorios.filter((r) => r.data === DIA).length === 1 && salvo2.estoque_quente.itens.some((i) => i.produto === 'Coca KS' && i.quantidade === 15) &&
    salvo2.sangrias.some((s) => s.motivo === 'gelo') && salvo2.consumo_loja_mensal.some((c) => c.item === 'Coca lata e pão de queijo'),
  'celular salvou por cima sem apagar nada: estoque 15 + sangria + consumo do PC, um relatório só')

  console.log('4. Celular recarrega a página no meio do preenchimento')
  await cel.page.goto(`${BASE}/relatorios/${salvo2.id}`)
  await cel.abrir('Estoque quente')
  await cel.preencher(cel.page.getByLabel('Quantidade de Monster Azul'), '4')
  await noBanco(() => rascunho(CHAVE)?.conteudo?.estoqueQuente?.itens?.some((i) => i.produto === 'Monster Azul' && i.quantidade === 4), 'celular mandar o Monster')
  await cel.page.reload()
  await cel.abrir('Estoque quente')
  await cel.page.waitForFunction(() => document.querySelector('[aria-label="Quantidade de Monster Azul"]')?.value === '4', null, { timeout: 20000 })
  ok(true, 'depois de recarregar: a contagem não salva continua lá')
  await pc.abrir('Estoque quente')
  await pc.page.waitForFunction(() => document.querySelector('[aria-label="Quantidade de Monster Azul"]')?.value === '4', null, { timeout: 25000 })
  ok(true, 'PC: vê a contagem que o celular ainda não salvou')

  console.log('5. Sinal ruim: o que o celular manda chega lá, mas a resposta se perde no caminho')
  const paes = (sangrias) => (sangrias ?? []).filter((s) => s.motivo === 'pão').map((s) => s.valor).join(' e ')
  const compras = (a) => a.page.getByLabel(/^Valor da compra/).count()
  await cel.abrir('Sangrias')
  cel.perderResposta('rascunhos')
  await cel.page.getByRole('button', { name: 'Adicionar compra', exact: true }).click()
  await cel.campo('Motivo da compra 2').fill('pão')
  await cel.preencher(cel.campo('Valor da compra 2'), '1')
  await noBanco(() => paes(rascunho(CHAVE)?.conteudo?.sangrias) === '1', 'o envio do celular chegar')
  await cel.preencher(cel.campo('Valor da compra 2'), '12,50') // corrige na mesma hora
  await noBanco(() => paes(rascunho(CHAVE)?.conteudo?.sangrias).includes('12.5'), 'a correção chegar')
  await pc.abrir('Sangrias')
  await noBanco(async () => (await pc.page.getByLabel('Valor da compra 2').inputValue().catch(() => '')) === '12,50', 'a correção aparecer no PC', 10000)
  ok(paes(rascunho(CHAVE)?.conteudo?.sangrias) === '12.5' && await compras(cel) === 2 && await compras(pc) === 2, 'valor corrigido em seguida: a linha não fica repetida, nem no celular nem no PC')
  cel.perderResposta('relatorios')
  await cel.page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await cel.esperar('Sem conexão com a internet')
  await cel.preencher(cel.campo('Valor da compra 2'), '13')
  await cel.page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await cel.esperar('Relatório salvo.')
  const salvo3 = db.relatorios.filter((r) => r.data === DIA)
  ok(salvo3.length === 1 && paes(salvo3[0].sangrias) === '13' && salvo3[0].sangrias.length === 2, 'a resposta do salvar se perdeu, corrigiu e salvou de novo: fica uma linha só, com o valor certo')
  ok(!rascunho(CHAVE)?.pendente, 'e não sobra rascunho por salvar')
  cel.recusarRascunho(true)
  await cel.preencher(cel.campo('Valor da compra 2'), '14')
  await cel.page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await cel.esperar('Relatório salvo.')
  ok(paes(db.relatorios.find((r) => r.data === DIA).sangrias) === '14', 'a nuvem recusou só o rascunho: dá para salvar mesmo assim')
  cel.recusarRascunho(false)

  console.log('6. Turno da noite: o login da noite no PC e no celular ao mesmo tempo')
  const npc = await aparelho('PC noite', { width: 1280, height: 900 }, 'noite@teste.com', 'senha-noite-123')
  const ncel = await aparelho('celular noite', { width: 390, height: 844 }, 'noite@teste.com', 'senha-noite-123')
  const telas = [npc, ncel].map((a) => telaDaNoite(a.page))
  await Promise.all([npc, ncel].map((a, i) => a.page.goto(`${BASE}/relatorios/novo`).then(() => telas[i].parte('Relatório').waitFor())))
  await npc.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Brenner', exact: true }).click()
  await npc.abrir('Consumo dos motoboys')
  await npc.page.getByRole('button', { name: /Adicionar/ }).first().click()
  await npc.page.getByLabel('Motoboy da linha 1').fill('Carlos')
  await ncel.page.getByRole('button', { name: 'Brenner', exact: true, pressed: true }).waitFor({ timeout: 20000 })
  ok(true, 'noite: o nome escolhido no PC aparece marcado no celular')
  await ncel.abrir('Estoque quente')
  await ncel.preencher(ncel.page.getByLabel('Quantidade de Coca KS'), '9')
  await npc.abrir('Estoque quente')
  await npc.page.waitForFunction(() => document.querySelector('[aria-label="Quantidade de Coca KS"]')?.value === '9', null, { timeout: 20000 })
  ok(true, 'noite: estoque do celular chega no PC (rascunho da noite separado do da manhã)')
  ok(rascunho(`${CHAVE}-noite`)?.conteudo?.estoqueQuente?.itens?.some((i) => i.produto === 'Coca KS' && i.quantidade === 9) &&
    !rascunho(CHAVE)?.conteudo?.estoqueQuente?.itens?.some((i) => i.quantidade === 9), 'o rascunho da noite não mistura com o da manhã')
  await telas[0].soSalvar('Relatório salvo.')
  const noite = db.relatorios.find((r) => r.data === DIA && r.turno === 'noite')
  ok(db.fechamentos.every((f) => f.turno !== 'noite'), 'só o relatório foi preenchido: não cria um fechamento vazio')
  ok(noite && noite.responsavel === 'Brenner' && noite.consumo_loja_motoboys.some((c) => c.pessoa === 'Carlos') && noite.estoque_quente.itens.some((i) => i.produto === 'Coca KS' && i.quantidade === 9), 'noite salva com o que foi feito nos dois aparelhos')
  ok(db.relatorios.find((r) => r.data === DIA && r.turno === 'manha').estoque_quente.itens.some((i) => i.produto === 'Coca KS' && i.quantidade === 15),
    'o relatório da manhã continua igual (a noite não mexeu nele)')

  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  if (falhas) { console.log(`${falhas} verificação(ões) falharam`); process.exit(1) }
})().catch((e) => { console.error(e); process.exit(1) })
