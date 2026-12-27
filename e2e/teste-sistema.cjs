const fs = require('fs')
const { chromium } = require('playwright')
const { criarDb2, handle2 } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
const SHOTS = process.argv[2]
const BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) falhas++ }

// Mesma política da Vercel, trocando o Supabase real pela API simulada.
const vercel = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
const CSP = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value
  .replace('https://*.supabase.co wss://*.supabase.co', 'http://supabase.test').replace('; upgrade-insecure-requests', '')

;(async () => {
  const db = criarDb2()
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
  await context.clock.setFixedTime(new Date('2026-11-03T15:15:00Z')) // 03/11/2026 12:15 (Belém): resultado igual em qualquer dia
  const page = await context.newPage()
  const erros = [], violacoesCsp = []
  page.on('pageerror', (e) => erros.push(e.message))
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) violacoesCsp.push(m.text()) })

  await context.route(`${BASE}/**`, async (route) => {
    const resp = await route.fetch({ maxRetries: 3 }) // o servidor local às vezes derruba uma conexão parada
    const headers = { ...resp.headers() }
    if ((headers['content-type'] || '').includes('text/html')) headers['content-security-policy'] = CSP
    await route.fulfill({ response: resp, headers })
  })
  await context.route('http://supabase.test/**', async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    const params = [...url.searchParams.entries()]
    let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
    const wantsObject = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
    const r = handle2(db, req.method(), url.pathname, params, body, wantsObject)
    await route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.body === null ? '' : JSON.stringify(r.body) })
  })
  const campo = (nome) => page.getByRole('textbox', { name: nome, exact: true })
  const tela = telaDaNoite(page) // abas Fechamento, Relatório e Enviar
  const texto = async () => (await page.locator('body').innerText()).replace(/ /g, ' ')
  const shot = (nome) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: true })
  const esperarTexto = (t) => page.waitForFunction((x) => document.body.innerText.replace(/ /g, ' ').includes(x), t, { timeout: 10000 })

  console.log('1. Login')
  await page.goto(`${BASE}/novo`)
  await page.getByRole('button', { name: /Entrar/ }).waitFor()
  await shot('10-login')
  await page.getByLabel('E-mail').fill('dono@teste.com')
  await page.getByLabel('Senha', { exact: true }).fill('errada')
  await page.getByRole('button', { name: /Entrar/ }).click()
  await esperarTexto('E-mail ou senha incorretos')
  ok(true, 'senha errada: "E-mail ou senha incorretos"')
  await page.getByLabel('Senha', { exact: true }).fill('senha-forte-123')
  await page.getByRole('button', { name: /Entrar/ }).click()
  await page.getByRole('heading', { name: 'Noite de terça' }).waitFor()
  ok((await tela.aqui()) === 'Fechamento', 'login certo abre o fechamento')

  console.log('2. Fechamento: vírgula, sem sangrias (ficam no relatório), avisos, salvar + recibo')
  // Digita e sai do campo; confere que o valor ficou (se não ficar, avisa no log e digita de novo).
  const preencher = async (loc, valor, formatado) => {
    for (let i = 0; i < 3; i++) {
      await loc.fill(valor)
      await loc.press('Tab')
      if ((await loc.inputValue()) === formatado) return
      console.log(`  ⚠ campo ficou "${await loc.inputValue()}" em vez de "${formatado}"; digitando de novo`)
    }
  }
  // Tocar dois campos de dinheiro em seguida (no mesmo instante) não pode fazer um roubar o foco do outro.
  const focoFicou = await page.evaluate(async () => {
    const [a, b] = [...document.querySelectorAll('input[inputmode="decimal"]')]
    let trocas = 0
    a.focus(); b.focus()
    const contar = () => trocas++
    document.addEventListener('focusin', contar, true)
    await new Promise((r) => setTimeout(r, 300))
    document.removeEventListener('focusin', contar, true)
    b.blur()
    return trocas === 0 && document.activeElement !== a
  })
  ok(focoFicou, 'campos de dinheiro tocados em seguida: o foco fica no último (sem vai e vem)')
  // Digitado tecla por tecla com ponto de milhar (jeito comum no PC): antes virava R$ 1,44.
  await campo('Débito').first().click()
  await campo('Débito').first().pressSequentially('1.446,50')
  await campo('Débito').first().press('Tab')
  ok((await campo('Débito').first().inputValue()) === '1.446,50', 'campo de dinheiro: "1.446,50" digitado com ponto de milhar fica R$ 1.446,50')
  // Aparelho lento, e a pessoa digita assim que entra no campo: troca o valor todo e não perde nenhum número.
  await page.evaluate(() => { window.__quadro = window.requestAnimationFrame; window.requestAnimationFrame = (f) => setTimeout(() => window.__quadro(f), 150) })
  await campo('Débito').first().click()
  await page.keyboard.type('2345,67', { delay: 60 })
  await page.keyboard.press('Tab')
  ok((await campo('Débito').first().inputValue()) === '2.345,67', 'aparelho lento: o que se digita logo ao entrar no campo não se perde')
  await page.evaluate(() => { window.requestAnimationFrame = window.__quadro })
  // Apaga do jeito de uma pessoa (selecionar tudo e apagar).
  await campo('Débito').first().click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.press('Backspace')
  await campo('Débito').first().press('Tab')
  ok((await campo('Débito').first().inputValue()) === '', 'apagar o campo deixa R$ 0,00')
  await page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Luciano', exact: true }).click()
  await preencher(campo('Dinheiro no fechamento'), '150,50', '150,50')
  await preencher(campo('PIX').first(), '200', '200,00')
  await esperarTexto('Caixa R$ 350,50\nFalta o Total LC Sistema')
  await esperarTexto('Falta o Total LC Sistema')
  ok(!(await texto()).includes('SOBROU') && (await texto()).includes('Falta o Total LC Sistema para saber se o caixa fechou.'), 'ao vivo: sem o total do sistema, diz o que falta (em vez de "sobrou" tudo)')
  await preencher(campo('Total LC Sistema'), '300', '300,00')
  await esperarTexto('SOBROU DINHEIRO R$ 50,50')
  ok(true, 'com o total do sistema, resultado ao vivo no rodapé: SOBROU DINHEIRO R$ 50,50')
  await preencher(campo('Total LC Sistema'), '', '')
  ok(!(await texto()).includes('Sangrias') && (await page.getByRole('button', { name: 'Adicionar sangria' }).count()) === 0, 'fechamento não tem mais a parte de sangrias')
  ok((await texto()).includes('3. Conferência com o sistema') && (await page.getByRole('button', { name: /Marmitas vendidas/ }).count()) === 0,
    'fechamento sem o contador de marmitas (fica no relatório); seções renumeradas (3. Conferência)')
  // Suprimento: só informação (não entra no total), com observação obrigatória.
  await preencher(campo('Suprimento'), '50', '50,00')
  await esperarTexto('Caixa R$ 350,50\nFalta o Total LC Sistema')
  await tela.ir('Enviar')
  await tela.botao('Salvar e enviar').click()
  await page.getByRole('alert').getByText('Falta isto para poder salvar').waitFor()
  ok(db.fechamentos.length === 0 && (await tela.lista()).includes('O suprimento precisa de uma observação'), 'suprimento sem observação não salva e não mexe no total do caixa')
  await tela.resolver('O suprimento precisa de uma observação')
  await tela.parte('Fechamento').waitFor()
  ok(await page.getByLabel(/Observação do suprimento/).isVisible(), '"Arrumar" leva até a observação do suprimento')
  await page.getByLabel(/Observação do suprimento/).fill('troco trazido pelo patrão')
  await tela.ir('Enviar')
  await tela.botao('Salvar e enviar').click()
  await page.getByRole('alert').getByText('Confira antes de enviar').waitFor()
  ok((await tela.lista()).includes('Total LC Sistema" está zerado'), 'avisa Total LC Sistema zerado')
  ok((await tela.lista()).includes('"Total de vendas" do LC está zerado'), 'avisa Total de vendas do LC zerado')
  await shot('11-fechamento-avisos')
  await tela.botao('Vou corrigir').click()
  await tela.resolver('Total LC Sistema" está zerado')
  await tela.parte('Fechamento').waitFor()
  await campo('Total LC Sistema').fill('350,50')
  await esperarTexto('CAIXA FECHOU')
  // Total de vendas do dia = "Total de vendas" do LC (já sem a abertura) + tudo do Brendi, com o dinheiro.
  await preencher(campo('Total de vendas (LC)'), '300', '300,00')
  ok((await texto()).includes('Total de vendas do dia') && (await texto()).includes('R$ 300,00'), 'mostra o total de vendas do dia no fechamento')
  // Observação do Brendi: só um texto, sem ajuste.
  await page.getByLabel('Observação do Brendi (opcional)').fill('comanda 1234 fechada no Brendi, paga no balcão')
  await esperarTexto('CAIXA FECHOU')
  ok(true, 'observação do Brendi não mexe no resultado do caixa')
  const { perguntou } = await tela.soSalvar('Fechamento salvo. Quando terminar o relatório')
  ok(!perguntou && db.fechamentos.length === 1 && db.relatorios.length === 0, '"Só salvar" grava só o fechamento (o relatório ainda está vazio), sem perguntar nada')
  const [pdf] = await Promise.all([page.waitForEvent('download'), tela.opcao('Recibo do caixa').click()])
  ok(/^fechamento_\d{4}-\d{2}-\d{2}_noite\.pdf$/.test(pdf.suggestedFilename()), 'PDF do fechamento baixado: ' + pdf.suggestedFilename())
  await pdf.saveAs(`${SHOTS}/recibo-fechamento.pdf`)
  {
    const bruto = fs.readFileSync(`${SHOTS}/recibo-fechamento.pdf`).toString('latin1')
    const info = require('child_process').execSync(`pdfinfo ${SHOTS}/recibo-fechamento.pdf`).toString()
    const alturaMm = Number(/Page size:\s+[\d.]+ x ([\d.]+)/.exec(info)[1]) * 25.4 / 72
    ok(/Pages:\s+1\b/.test(info) && alturaMm < 280, `recibo: 1 página da altura do conteúdo (${Math.round(alturaMm)} mm, não 297)`)
    ok(/\(PIX +R\$ 200,00\) Tj/.test(bruto) && /\(Dinheiro fechamento +R\$ 150,50\) Tj/.test(bruto), 'recibo: nome e valor na mesma linha, separados por espaços')
    ok(/\(Suprimento +R\$ 50,00\) Tj/.test(bruto) && bruto.includes('troco trazido pelo patr'), 'recibo: suprimento com a observação')
    ok(/\(TOTAL DE VENDAS +R\$ 300,00\) Tj/.test(bruto), 'recibo: total de vendas do dia')
    ok(bruto.includes('Obs. Brendi:') && bruto.includes('comanda 1234'), 'recibo: observação do Brendi')
  }
  const f = db.fechamentos[0]
  await page.goto(`${BASE}/fechamento/${f.id}`)
  await page.getByRole('heading', { name: f.data.split('-').reverse().join('/') }).waitFor()
  ok(f && f.dinheiro_fechamento === 150.5 && f.total_lc === 350.5 && f.status === 'fechou', 'gravado: 150,50 + 200 = 350,50, CAIXA FECHOU')
  ok(f && f.turno === 'noite' && f.responsavel === 'Luciano', 'gravado: noite, fechada por Luciano')
  ok(f && f.total_vendas_lc === 300, 'gravado: total de vendas do LC R$ 300,00')
  ok(f && f.brendi_obs === 'comanda 1234 fechada no Brendi, paga no balcão' && !f.ajuste_tipo, 'gravado: observação do Brendi (sem ajuste)')
  ok(/observação do brendi/i.test(await texto()) && (await texto()).includes('comanda 1234 fechada no Brendi'), 'detalhe do fechamento mostra a observação do Brendi')
  ok(f && f.suprimento === 50 && f.suprimento_obs === 'troco trazido pelo patrão', 'suprimento gravado com a observação (fora do total)')
  ok(db.sangrias.length === 0, 'fechamento salvo sem sangrias')
  await shot('12-detalhe')

  console.log('2b. Fechamento antigo com sangrias: aviso para lançar no relatório')
  db.sangrias.push({ id: 'sg-antiga', fechamento_id: f.id, valor: 12, motivo: 'troco' })
  await page.goto(`${BASE}/fechamento/${f.id}/editar`)
  await esperarTexto('1 sangria lançada antes')
  ok((await texto()).includes('troco') && (await texto()).includes('Relatório do dia'), 'mostra a sangria antiga e onde lançar agora')
  await page.getByRole('button', { name: /Tirar do fechamento/ }).click()
  ok(!(await texto()).includes('sangria lançada antes'), '"Tirar do fechamento" some com o aviso')
  const pngTransparente = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await page.getByLabel('Escolher Print monitor LC da galeria').setInputFiles({ name: 'print.png', mimeType: 'image/png', buffer: pngTransparente })
  await page.getByAltText('Print monitor LC', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await esperarTexto('Alterações salvas.')
  ok(db.fechamentos.length === 1 && db.fechamentos[0].imagem1?.startsWith('data:image/jpeg') && db.sangrias.length === 0, 'print da galeria salvo no fechamento (comprimido em JPEG)')
  db.sangrias = []

  console.log('3. Dia que já tem fechamento: "Novo" abre o salvo para continuar (não duplica)')
  await page.goto(`${BASE}/novo`)
  await tela.esperarSituacao('Fechamento', 'Salvo')
  await tela.ir('Enviar')
  ok(await page.getByRole('link', { name: 'Ver o fechamento salvo' }).getAttribute('href') === `/fechamento/${f.id}`,
    'abrir "Novo" num dia que já tem fechamento mostra o salvo para continuar (com link), em vez de começar outro')
  await tela.ir('Fechamento')
  ok((await campo('Dinheiro no fechamento').inputValue()) === '150,50', 'mostra os valores já salvos')
  await preencher(campo('PIX').first(), '10', '10,00')
  await tela.esperarSituacao('Fechamento', 'Falta salvar')
  await esperarTexto('Guardado sozinho')
  ok(db.fechamentos.length === 1, 'mudança fica como "falta salvar" no mesmo fechamento (nada duplicado)')

  console.log('3b. Rascunho de outro dia não se mistura com o de hoje')
  await page.goto(`${BASE}/novo?data=2026-11-02`)
  await page.getByRole('heading', { name: 'Noite de segunda' }).waitFor()
  await page.waitForTimeout(400) // tempo de restaurar, se fosse restaurar
  ok(!(await texto()).includes('Continuando de onde você parou') && (await texto()).includes('Você está na noite de 02/11/2026, não na de hoje.') && (await campo('PIX').first().inputValue()) === '' &&
    (await page.locator('input[type="date"]').inputValue()) === '2026-11-02',
    'fechamento de 02/11 (pelo link) abre limpo e com a data certa, sem pegar o rascunho de hoje')
  await preencher(campo('PIX').first(), '7', '7,00')
  ok(await page.evaluate((dia) => JSON.parse(localStorage.getItem(`mapa-burger-rascunho-fechamento-do-dia-${dia}-noite`) || 'null')?.conteudo?.lc?.pix, f.data) === 10,
    'rascunho de hoje continua guardado (não foi sobrescrito)')
  await page.goto(`${BASE}/novo`)
  await esperarTexto('Continuando de onde você parou')
  ok((await campo('PIX').first().inputValue()) === '10,00' && (await page.locator('input[type="date"]').inputValue()) === f.data,
    'voltando ao fechamento de hoje, o rascunho de hoje volta')
  await preencher(campo('PIX').first(), '200', '200,00')
  await tela.esperarSituacao('Fechamento', 'Salvo')
  ok(true, 'voltou ao valor que estava salvo: não falta salvar mais nada')
  await page.goto(`${BASE}/novo?data=2026-11-02`)
  await esperarTexto('Continuando de onde você parou')
  ok((await campo('PIX').first().inputValue()) === '7,00', 'e o rascunho de 02/11 fica separado')
  await page.getByRole('button', { name: 'Começar do zero' }).click()
  await Promise.all([page.waitForEvent('load'), page.getByRole('alertdialog').getByRole('button', { name: 'Sim, apagar' }).click()])
  await tela.esperarSituacao('Fechamento', 'Falta preencher')
  ok(!(await texto()).includes('Continuando de onde') && (await campo('PIX').first().inputValue()) === '' && (await tela.situacao('Fechamento')) === 'Falta preencher' && !db.rascunhos.some((r) => r.chave.includes('fechamento-do-dia-2026-11-02')),
    '"Começar do zero" (com confirmação) apaga o rascunho daquela noite, aqui e na nuvem')

  console.log('4. Histórico')
  await page.goto(`${BASE}/historico`)
  await esperarTexto('O caixa fechou certinho.')
  ok((await texto()).includes('sem fechamento no período'), 'mostra dias sem fechamento')
  await shot('13-historico')
  await page.goto(`${BASE}/historico?de=2026-11-10&ate=2026-11-01`)
  await esperarTexto('está depois da data')
  ok(true, 'período invertido: explica o erro')

  console.log('4b. Loja fechada (folga/feriado)')
  await page.goto(`${BASE}/hoje`)
  await esperarTexto('Ontem (02/11) ficou sem fechamento')
  await page.getByRole('button', { name: 'Loja fechada', exact: true }).click()
  await page.waitForFunction(() => !document.body.innerText.includes('Ontem (02/11) ficou sem fechamento'))
  ok(db.dias_loja_fechada.some((d) => d.data === '2026-11-02'), 'Hoje: "ontem ficou sem fechamento" → "Loja fechada" marca o dia e o aviso some')
  await page.goto(`${BASE}/historico?de=2026-11-01&ate=2026-11-03`)
  await esperarTexto('Loja fechada em 1 dia')
  ok((await texto()).includes('1 dia sem fechamento no período'), 'Histórico: dia de loja fechada não conta como "sem fechamento"')
  await page.getByRole('button', { name: '01/11', exact: true }).click()
  await page.getByRole('button', { name: 'A loja não abriu em 01/11' }).click()
  await esperarTexto('Loja fechada em 2 dias')
  ok(!(await texto()).includes('sem fechamento no período'), 'marca loja fechada pelo Histórico também')
  await page.getByRole('button', { name: 'Desfazer loja fechada em 01/11' }).click()
  await esperarTexto('1 dia sem fechamento no período')
  ok(!db.dias_loja_fechada.some((d) => d.data === '2026-11-01'), 'desfazer volta o dia para "sem fechamento"')
  await shot('13b-loja-fechada')

  console.log('5. Mensal + PDF')
  await page.goto(`${BASE}/mensal?mes=${f.data.slice(0, 7)}`)
  await esperarTexto('Pratos mais vendidos').catch(() => {})
  await esperarTexto('Total do caixa')
  ok((await texto()).includes('R$ 350,50'), 'total do mês R$ 350,50')
  await shot('14-mensal')
  const [pdfMes] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF' }).click()])
  await pdfMes.saveAs(`${SHOTS}/mensal.pdf`)
  ok(pdfMes.suggestedFilename().startsWith('Mapa-Burger_relatorio-mensal_'), 'PDF mensal: ' + pdfMes.suggestedFilename())

  console.log('6. Relatório do dia: puxar do fechamento, salvar, duplicado')
  await page.goto(`${BASE}/relatorios/novo?data=${f.data}`)
  // Abertura e fechamento do dinheiro vêm sozinhos do fechamento do dia (não se digita de novo).
  await esperarTexto('Vem do fechamento, sem digitar de novo')
  const dinheiroDia = (await page.getByLabel('Dados do fechamento do dia').innerText()).replace(/\u00a0/g, ' ')
  ok(/Fechamento\s*R\$ 150,50/.test(dinheiroDia) && /Abertura\s*R\$ 0,00/.test(dinheiroDia) && /Suprimento\s*R\$ 50,00/.test(dinheiroDia) &&
    dinheiroDia.includes('troco trazido pelo patrão'),
  'relatório mostra abertura, suprimento (com a observação) e fechamento do fechamento do dia')
  ok(await page.getByRole('textbox', { name: 'Fechamento do caixa', exact: true }).count() === 0 &&
    await page.getByRole('textbox', { name: 'Quantidade vendida' }).count() === 0, 'relatório não pede de novo abertura/fechamento')
  await page.getByRole('button', { name: /^Sangrias/ }).click()
  // Pagamento sem motivo: não salva.
  await page.getByRole('button', { name: 'Adicionar pagamento' }).click()
  await preencher(campo('Valor do pagamento 1'), '30', '30,00')
  await tela.ir('Enviar')
  await tela.botao('Salvar e enviar').click()
  await page.getByRole('alert').getByText('Falta isto para poder salvar').waitFor()
  ok(db.relatorios.length === 0 && (await tela.lista()).includes('com valor precisa ter um motivo'), 'sangria sem motivo no relatório: não salva')
  await tela.resolver('com valor precisa ter um motivo')
  await tela.parte('Relatório').waitFor()
  await campo('Motivo do pagamento 1').fill('pagamento do gás')
  // Compra com dinheiro do caixa + compra no PIX do patrão.
  await page.getByRole('button', { name: 'Adicionar compra', exact: true }).click()
  await preencher(campo('Valor da compra 1'), '12,50', '12,50')
  await campo('Motivo da compra 1').fill('pão')
  await page.getByRole('button', { name: 'Adicionar compra no PIX' }).click()
  await preencher(campo('Valor do PIX 1'), '80', '80,00')
  await campo('Motivo do PIX 1').fill('carne no açougue')
  // Vale tirado do caixa: lançado pelas sangrias, já vai para os vales da pessoa.
  const lancarVale = async (nome, valor, formatado) => {
    await page.getByRole('button', { name: 'Lançar vale', exact: true }).click()
    await page.getByRole('group', { name: 'Para quem é o vale?' }).getByRole('button', { name: nome, exact: true }).click()
    await preencher(page.getByRole('textbox', { name: 'Valor do vale' }), valor, formatado)
    await page.getByRole('button', { name: 'Lançar vale', exact: true }).click()
    await esperarTexto(`Vale de ${nome} (R$ ${formatado}) lançado`)
  }
  await lancarVale('Neto', '100', '100,00')
  ok(db.vales.some((v) => v.funcionario === 'Neto' && v.valor === 100 && v.data === f.data && !v.excluido_em), 'vale lançado nas sangrias foi para os vales do Neto (mesmo dia)')
  await lancarVale('Pâmela', '20', '20,00')
  await page.getByRole('button', { name: 'Excluir vale de Pâmela' }).click()
  await page.getByLabel('Motivo para excluir o vale de Pâmela').fill('lançado errado')
  await page.getByRole('button', { name: 'Excluir', exact: true }).click()
  await esperarTexto('Vale de Pâmela excluído')
  ok(db.vales.find((v) => v.funcionario === 'Pâmela' && v.valor === 20)?.motivo_exclusao === 'lançado errado' && !(await page.getByLabel('Vales do dia').innerText()).includes('Pâmela'),
    'excluir vale pelas sangrias pede motivo e tira da lista (fica no histórico)')
  const totais = (await page.getByLabel('Totais das sangrias').innerText()).replace(/\u00a0/g, ' ')
  ok(/Total de sangrias \(saiu do caixa\)\s*R\$ 142,50/.test(totais) && /Pago no PIX \(não entra no total\)\s*R\$ 80,00/.test(totais),
    'tela: total de sangrias R$ 142,50 (compra + pagamento + vale); PIX R$ 80,00 à parte')
  await shot('15a-sangrias')
  // O print colocado no fechamento (parte 2b) aparece em Enviar sozinho.
  await tela.ir('Enviar')
  await tela.print('Print monitor LC').waitFor()
  await shot('15b-enviar')
  await tela.soSalvar('Relatório salvo.')
  ok(db.relatorios.length === 1 && db.relatorios[0].fechamento_caixa === 150.5, 'relatório gravado')
  ok(db.relatorios[0].turno === 'noite' && db.relatorios[0].responsavel === 'Luciano', 'relatório da noite no nome de quem fechou o caixa (Luciano), sem escolher de novo')
  const gravadas = db.relatorios[0].sangrias.map((x) => `${x.tipo}:${x.motivo}:${x.valor}`).sort().join(' | ')
  ok(gravadas === 'compra:pão:12.5 | pagamento:pagamento do gás:30 | pix:carne no açougue:80', 'sangrias gravadas com o tipo: ' + gravadas)
  await shot('15-relatorio')
  const pdfDia = await tela.enviar(/^Enviar$/)
  await pdfDia.saveAs(`${SHOTS}/dia.pdf`)
  const textoDia = require('child_process').execSync(`pdftotext -layout ${SHOTS}/dia.pdf -`).toString().replace(/\u00a0/g, ' ')
  ok(/TOTAL DE VENDAS DA NOITE/i.test(textoDia) && /= Total de vendas do dia\s+R\$ 300,00/.test(textoDia), 'PDF do dia: total de vendas do dia (LC + Brendi)')
  ok(textoDia.includes('Observação do Brendi: comanda 1234'), 'PDF do dia: observação do Brendi nos destaques')
  ok(!db.relatorios[0].imagem1 && textoDia.includes('Print monitor LC') && /Pages:\s+3\b/.test(require('child_process').execSync(`pdfinfo ${SHOTS}/dia.pdf`).toString()),
    'print do fechamento vira página extra no PDF do WhatsApp do relatório')
  ok(/RETIRADAS \(SANGRIAS\)/.test(textoDia) && textoDia.includes('R$ 142,50'), 'PDF do dia: card de retiradas R$ 142,50 (com o vale, sem o PIX)')
  ok(textoDia.includes('pagamento do gás') && textoDia.includes('Pagamentos') && textoDia.includes('Compras ($)') && /Vale\s+Neto\s+R\$ 100,00/.test(textoDia) &&
    /Total retirado do caixa\s+R\$ 142,50/.test(textoDia) && !/Vale\s+Pâmela/.test(textoDia),
    'PDF do dia: sangrias por tipo (compras, pagamentos e vale) com total; vale excluído não aparece')
  ok(/COMPRAS NO PIX DO PATRÃO/i.test(textoDia) && textoDia.includes('carne no açougue') && /Total no PIX \(fora do total de sangrias\)\s+R\$ 80,00/.test(textoDia),
    'PDF do dia: compras no PIX separadas, fora do total')
  ok(textoDia.includes('Caixa LC') && textoDia.includes('150,50'), 'PDF do dia: fechamento completo junto')
  ok(!/VENDAS NO CAIXA|REGISTRADO NO SISTEMA/.test(textoDia) && /Total do caixa \(Caixa LC \+ Brendi\)/.test(textoDia) && textoDia.includes('Dinheiro em espécie'),
    'PDF do dia: sem "vendas no caixa"/"registrado no sistema"; totais só na conferência e "dinheiro na gaveta"')
  ok(!/MARMITAS/i.test(textoDia) && textoDia.includes('Suprimento no caixa: R$ 50,00'), 'PDF da noite: sem marmitas e com o suprimento nos destaques')
  await page.goto(`${BASE}/relatorios/novo?data=${f.data}`)
  await tela.esperarSituacao('Relatório', 'Salvo')
  ok(await page.getByRole('button', { name: /^Sangrias e vales.*142,50/s }).waitFor().then(() => true, () => false), 'relatório: "novo" num dia que já tem relatório abre o salvo para continuar')
  await page.getByRole('button', { name: /^Cortesia a clientes/ }).click()
  await page.getByRole('button', { name: /^Adicionar/ }).first().click()
  await page.getByLabel('Cliente da linha 1').fill('Maria')
  await tela.soSalvar('Relatório salvo.')
  ok(db.relatorios.length === 1 && db.relatorios[0].cortesia_clientes[0].pessoa === 'Maria', 'salvar ali atualiza o mesmo relatório (não cria outro)')
  await page.getByRole('link', { name: 'Ver o relatório salvo' }).click()
  await page.getByRole('heading', { name: `Relatório da noite de ${f.data.split('-').reverse().join('/')}` }).waitFor()
  ok(page.url().endsWith(`/relatorios/${db.relatorios[0].id}`), 'dono: dali abre o relatório salvo (onde dá para excluir)')

  console.log('6b. Resumo do mês: retiradas do caixa (sangrias + vales)')
  {
    const mesAtual = f.data.slice(0, 7)
    const reais = (v) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const valesMes = db.vales.filter((v) => !v.excluido_em && v.data.startsWith(mesAtual)).reduce((a, v) => a + Math.round(v.valor * 100), 0) / 100
    const esperado = 12.5 + 30 + valesMes
    await page.goto(`${BASE}/mensal?mes=${mesAtual}`)
    await esperarTexto('Retiradas do caixa (sangrias)')
    const ret = (await page.getByRole('region', { name: 'Retiradas do caixa (sangrias)' }).innerText()).replace(/\u00a0/g, ' ')
    ok(ret.includes('Total retirado do caixa') && ret.includes(reais(esperado)) && /PIX do patrão[\s\S]*R\$ 80,00/.test(ret),
      `mensal mostra retiradas do caixa ${reais(esperado)} (compras + pagamentos + vales) e o PIX à parte`)
    const [pdfMesRet] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()])
    await pdfMesRet.saveAs(`${SHOTS}/mensal-retiradas.pdf`)
    const txt = require('child_process').execSync(`pdftotext -layout ${SHOTS}/mensal-retiradas.pdf -`).toString().replace(/\u00a0/g, ' ')
    ok(/RETIRADAS DO CAIXA \(SANGRIAS\)/.test(txt) && new RegExp('Total retirado do caixa\\s+' + reais(esperado).replace(/[$.]/g, '\\$&')).test(txt) && txt.includes('PIX do patrão'),
      'PDF do mês também traz as retiradas do caixa')
  }

  console.log('6c. Totais na lista de relatórios, detalhe do fechamento e busca no Histórico')
  {
    const norm = (t) => t.replace(/\u00a0/g, ' ')
    await page.goto(`${BASE}/relatorios?mes=${f.data.slice(0, 7)}`)
    await page.getByRole('link', { name: /Luciano/ }).waitFor()
    ok(/sangrias R\$ 42,50 · vales R\$ 100,00 · PIX R\$ 80,00/i.test(norm(await texto())), 'lista de relatórios mostra sangrias, vales e PIX do dia')
    await page.goto(`${BASE}/fechamento/${f.id}`)
    await page.getByLabel('Sangrias e vales do dia').waitFor()
    const doDia = norm(await page.getByLabel('Sangrias e vales do dia').innerText())
    ok(doDia.includes('pagamento do gás') && doDia.includes('Neto') && /Total retirado do caixa\s*R\$ 142,50/.test(doDia) && doDia.includes('carne no açougue'),
      'detalhe do fechamento mostra as sangrias e vales do relatório do dia (total R$ 142,50, PIX à parte)')
    await page.goto(`${BASE}/historico?de=2026-11-01&ate=2026-11-03`)
    await page.getByLabel('Buscar no período').fill('gas')
    await esperarTexto('1 dia com “gas” no período')
    ok(norm(await texto()).includes('pagamento do gás'), 'busca no Histórico acha "gás" sem acento (sangria do relatório)')
    await page.getByLabel('Buscar no período').fill('vale neto')
    await esperarTexto('Neto')
    await page.waitForFunction(() => !document.body.innerText.includes('Procurando também nos vales'))
    ok(norm(await page.getByLabel('Resultado da busca').innerText()).includes('R$ 100,00'), 'busca acha o vale do Neto')
    await page.getByLabel('Buscar no período').fill('xyzw')
    await esperarTexto('Nada com “xyzw” neste período')
    ok(true, 'busca sem resultado explica e sugere aumentar o período')
    await shot('13c-busca')
  }

  console.log('7. Cadastros')
  await page.goto(`${BASE}/cadastros`)
  await page.getByLabel('Adicionar em Funcionários').fill('Carlos')
  await page.getByRole('button', { name: 'Adicionar' }).first().click()
  await page.getByText('Carlos').waitFor()
  await page.getByLabel('Adicionar em Funcionários').fill('  carlos ')
  await page.getByRole('button', { name: 'Adicionar' }).first().click()
  await esperarTexto('já está cadastrado')
  ok(db.funcionarios.filter((x) => x.nome.toLowerCase() === 'carlos').length === 1, 'não cadastra "carlos" duplicado')
  // Um toque no nome abre o que dá para mudar nele.
  await page.getByRole('button', { name: /^Diogo/ }).click()
  await page.locator('li', { hasText: 'Diogo' }).getByRole('button', { name: 'Desativar' }).click()
  await page.getByText('Desativados (1)').waitFor()
  await shot('16-cadastros')
  await page.goto(`${BASE}/vales/novo`)
  await page.getByRole('button', { name: 'Carlos', exact: true }).waitFor()
  ok(await page.getByRole('button', { name: 'Diogo', exact: true }).count() === 0, 'Diogo desativado some do seletor de vales')

  console.log('7b. Produtos do estoque: adicionar, desativar, relatório')
  await page.goto(`${BASE}/cadastros#produtos-estoque`)
  const secaoProdutos = page.locator('#produtos-estoque')
  await secaoProdutos.getByText('Monster Azul').waitFor()
  await secaoProdutos.getByLabel('Adicionar em Produtos do estoque').fill('  Pepsi   Lata ')
  await secaoProdutos.getByRole('button', { name: 'Adicionar' }).click()
  await secaoProdutos.getByText('Pepsi Lata').waitFor()
  ok(db.produtos_estoque.at(-1).nome === 'Pepsi Lata', 'produto novo cadastrado (vai para o fim da lista)')
  await secaoProdutos.getByRole('button', { name: 'Monster Azul' }).click()
  await secaoProdutos.getByRole('button', { name: 'Desativar' }).click()
  await secaoProdutos.getByText('Desativados (1)').waitFor()
  ok(db.produtos_estoque.find((p) => p.nome === 'Monster Azul').ativo === false, 'Monster Azul desativado')
  await page.goto(`${BASE}/relatorios/novo?data=2026-11-02`)
  await esperarTexto('aparecem aqui quando o fechamento for preenchido')
  ok(await tela.botao('Ir para o fechamento').isVisible(), 'dia sem fechamento: avisa e leva para fazer o fechamento')
  await page.getByRole('button', { name: /Estoque quente/ }).click()
  await page.getByLabel('Quantidade de Pepsi Lata').waitFor()
  ok(await page.getByLabel('Quantidade de Monster Azul').count() === 0, 'relatório novo: desativado não aparece, novo aparece')
  await page.getByLabel('Quantidade de Pepsi Lata').fill('7')
  await page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Brenner', exact: true }).click()
  await tela.soSalvar('Relatório salvo. Quando terminar o fechamento')
  ok(db.fechamentos.every((x) => x.data !== '2026-11-02'), 'noite só com relatório: não cria um fechamento vazio')
  const relNovo = db.relatorios.find((r) => r.data === '2026-11-02')
  ok(relNovo && relNovo.responsavel === 'Brenner' && relNovo.estoque_quente.itens.some((i) => i.produto === 'Pepsi Lata' && i.quantidade === 7), 'contagem do produto novo gravada')
  // Relatório antigo com contagem de um produto que foi desativado depois: não perde a contagem.
  relNovo.estoque_quente = { itens: [{ produto: 'Monster Azul', quantidade: 3 }, { produto: 'Coca KS', quantidade: 5 }] }
  await page.goto(`${BASE}/relatorios/${relNovo.id}`)
  await page.getByRole('button', { name: /Estoque quente/ }).click()
  await page.getByLabel('Quantidade de Monster Azul').waitFor()
  ok(await page.getByLabel('Quantidade de Monster Azul').inputValue() === '3' && (await texto()).includes('desativado'), 'relatório antigo mantém a contagem do produto desativado')
  await shot('16b-estoque')

  console.log('7b. Cópia de segurança')
  await page.goto(`${BASE}/cadastros`)
  const [copia] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar cópia completa agora' }).click()])
  await copia.saveAs(`${SHOTS}/copia.json`)
  const conteudo = JSON.parse(fs.readFileSync(`${SHOTS}/copia.json`, 'utf8'))
  ok(/^copia-mapa-burger_.*\.json$/.test(copia.suggestedFilename()), 'cópia baixada: ' + copia.suggestedFilename())
  ok(conteudo.fechamentos.length === 1 && conteudo.relatorios.length === 2 && conteudo.produtos_estoque?.length === 5 && conteudo.funcionarios.length >= 6 && conteudo.relatorios[0].imagem1 === undefined && conteudo.fechamentos[0].dinheiro_fechamento === 150.5 && conteudo.fechamentos[0].imagem1 === undefined && Array.isArray(conteudo.dias_loja_fechada),
    'cópia tem fechamentos, relatórios (sem prints), funcionários, produtos do estoque e dias de loja fechada')
  await esperarTexto('Cópia baixada:')
  ok((await texto()).includes('Em dia: a última foi baixada hoje.'), 'mostra quando foi a última cópia')
  await page.locator('summary').filter({ hasText: 'Cópias automáticas' }).click()
  const [auto] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Baixar cópia de/ }).click()])
  ok(auto.suggestedFilename().startsWith('copia-automatica-mapa-burger_'), 'baixa cópia automática: ' + auto.suggestedFilename())
  await shot('18-copias')

  console.log('8. Página inexistente')
  await page.goto(`${BASE}/nao-existe`)
  await page.getByText('Página não encontrada').waitFor()
  ok(true, '404 amigável')

  console.log('9. Excluir fechamento com confirmação na tela')
  await page.goto(`${BASE}/fechamento/${f.id}`)
  await page.getByRole('button', { name: 'Excluir fechamento' }).click()
  ok(db.fechamentos.length === 1, 'primeiro toque só pede confirmação')
  await page.getByRole('button', { name: 'Sim, excluir' }).click()
  await page.waitForURL(/\/historico/)
  ok(db.fechamentos.length === 0, 'fechamento excluído')

  console.log('10. Sem internet')
  await context.setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await page.getByText(/Sem internet/).waitFor()
  ok(true, 'aviso de sem internet aparece')
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))

  console.log('11. Menu: tema e sair (apaga rascunhos do aparelho)')
  await page.evaluate(() => localStorage.setItem('mapa-burger-rascunho-teste', '{"dados":{},"salvoEm":"x"}'))
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: /Tema escuro/ }).click()
  ok(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'tema escuro aplicado')
  await page.goto(`${BASE}/novo`)
  await tela.parte('Fechamento').waitFor()
  await shot('17-fechamento-escuro')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await page.getByRole('button', { name: /Entrar/ }).waitFor()
  ok(await page.evaluate(() => localStorage.getItem('mapa-burger-rascunho-teste')) === null, 'saiu e apagou rascunhos do aparelho')

  console.log('12. Login válido, mas e-mail fora da lista de autorizados')
  await page.getByLabel('E-mail').fill('intruso@teste.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-forte-123')
  await page.getByRole('button', { name: /Entrar/ }).click()
  await page.getByText('Acesso não autorizado').waitFor()
  ok(await page.getByRole('navigation').count() === 0, 'não vê o sistema; só o aviso e "Sair"')

  ok(violacoesCsp.length === 0, 'nenhuma violação da política de segurança (CSP) ' + violacoesCsp.join(' | '))
  ok(erros.length === 0, 'nenhum erro de JavaScript ' + erros.join(' | '))
  await browser.close()
  console.log(falhas === 0 ? '\nTUDO OK' : `\n${falhas} FALHA(S)`)
  process.exit(falhas ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
