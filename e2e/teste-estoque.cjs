// Contagem das bebidas com o celular na mão enquanto o PC continua o resto da noite:
// o teclado próprio, os números chegando no outro aparelho sem mexer na tela dele, os dois na mesma
// bebida, celular sem sinal, nuvem com erro e login vencido sem internet.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
const SHOTS = process.argv[2], BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++ }
const DIA = '2026-11-03'
const CHAVE = `mapa-burger-rascunho-relatorio-do-dia-${DIA}-noite`
const BEBIDAS = ['Coca KS', 'Mini energético', 'Coca Normal 350ml', 'Coca Zero 350ml', 'Fanta Laranja 350ml', 'Tuchaua 350ml', 'Fanta Uva 350ml', 'Sprite 350ml']

;(async () => {
  const db = criarDb2()
  db.produtos_estoque = BEBIDAS.map((nome, i) => ({ id: uid(), nome, ativo: true, ordem: i + 1 }))
  const browser = await chromium.launch()
  const erros = []

  async function aparelho(nome, opcoes, email = 'noite@teste.com', senha = 'senha-noite-123') {
    const context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true, ...opcoes })
    await context.clock.setFixedTime(new Date('2026-11-04T02:40:00Z')) // 03/11/2026 23:40 (Belém)
    /** 'normal', 'sem-sinal' (nada chega na nuvem) ou 'erro' (a nuvem responde com erro). */
    const rede = { estado: 'normal' }
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`))
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      if (rede.estado === 'sem-sinal') return route.abort('internetdisconnected')
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (rede.estado === 'erro') return route.fulfill({ status: 500, contentType: 'application/json', headers: cors, body: '{"message":"erro de teste"}' })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch {}
      db.sessaoEmail = email
      const r = handle2(db, req.method(), url.pathname, [...url.searchParams.entries()], body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'))
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: cors, body: r.body === null ? '' : JSON.stringify(r.body) })
    })
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email); await page.getByLabel('Senha', { exact: true }).fill(senha)
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()

    const contagem = page.getByRole('dialog', { name: 'Contar o estoque' })
    const teclado = contagem.getByRole('group', { name: 'Teclado' })
    return {
      nome, page, rede, contagem, noite: telaDaNoite(page),
      /** Toca nas teclas da contagem: "2 4 Próximo", "3 Vezes 1 2 Mais 5". */
      async teclas(texto) {
        for (const t of texto.split(' ')) await teclado.getByRole('button', { name: t.replace('_', ' '), exact: true }).tap()
      },
      /** O produto da vez, em cima do teclado. */
      daVez: () => contagem.locator('[data-visor] p').first().innerText(),
      linha: (bebida) => contagem.getByRole('list', { name: 'Produtos' }).getByRole('button', { name: new RegExp(`^${bebida}`) }),
      contados: async () => (await contagem.getByLabel(/^\d+ de \d+ contados$/).getAttribute('aria-label')),
      texto: async () => (await page.locator('body').innerText()).replace(/ /g, ' '),
      shot: (n) => page.screenshot({ path: `${SHOTS}/${n}.png` }),
    }
  }

  async function esperarAte(cond, msg, timeout = 20000) {
    const ate = Date.now() + timeout
    while (Date.now() < ate) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 100)) }
    console.log('    (esperou demais: ' + msg + ')')
    return false
  }
  const itens = () => db.rascunhos.find((r) => r.chave === CHAVE)?.dados?.conteudo?.estoqueQuente?.itens ?? []
  const naNuvem = (bebida) => itens().find((i) => i.produto === bebida)
  /** Onde um elemento está na tela (para saber se a página pulou). */
  const altura = (loc) => loc.evaluate((e) => Math.round(e.getBoundingClientRect().top))

  const cel = await aparelho('celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const pc = await aparelho('PC', { viewport: { width: 1280, height: 800 } })

  console.log('1. No celular: do Início para a contagem, um toque por número')
  await cel.page.getByRole('link', { name: /^Contar o estoque/ }).tap()
  await cel.contagem.waitFor()
  ok(await cel.daVez() === 'Coca KS' && await cel.contados() === '0 de 8 contados', 'abre direto na primeira bebida, com o teclado pronto')
  await cel.teclas('2 4')
  ok(await cel.linha('Coca KS').getAttribute('aria-label') === 'Coca KS: 24', 'o número aparece na lista na hora')
  await cel.teclas('Próximo')
  ok(await cel.daVez() === 'Mini energético', 'Próximo passa para a bebida seguinte')
  await cel.teclas('3 Vezes 1 2 Mais 5')
  ok((await cel.contagem.locator('[data-visor]').innerText()).includes('3 × 12 + 5 =') && await cel.linha('Mini').getAttribute('aria-label') === 'Mini energético: 41', 'conta de fardos: 3 × 12 + 5 = 41')
  await cel.shot('estoque-1-conta')
  await cel.teclas('Próximo Não_tem')
  ok(await cel.linha('Coca Normal').getAttribute('aria-label') === 'Coca Normal 350ml: não tem' && await cel.daVez() === 'Coca Zero 350ml', '"Não tem" conta zero e já passa para a próxima')
  await cel.teclas('Pular')
  ok(await cel.daVez() === 'Fanta Laranja 350ml' && await cel.contados() === '3 de 8 contados', '"Pular" deixa a bebida sem contar')
  const alvo = await cel.contagem.getByRole('button', { name: '5', exact: true }).boundingBox()
  const campos = await cel.contagem.locator('input').count()
  ok(alvo.height >= 48 && alvo.width >= 48 && campos === 0, `teclas grandes (${Math.round(alvo.width)}×${Math.round(alvo.height)}) e sem abrir o teclado do aparelho`)

  console.log('2. No PC, ao mesmo tempo: os números chegam sozinhos e a tela não sai do lugar')
  ok(await esperarAte(() => naNuvem('Mini energético')?.quantidade === 41 && naNuvem('Coca Normal 350ml')?.contado === true, 'contagem na nuvem'), 'cada número vai para a nuvem sem salvar (o "não tem" também)')
  await pc.page.goto(`${BASE}/relatorios/novo`)
  await pc.noite.abas.waitFor()
  await pc.page.getByRole('button', { name: /^Estoque quente/ }).click()
  const campo = (bebida) => pc.page.getByLabel(`Quantidade de ${bebida}`)
  await esperarAte(async () => await campo('Coca KS').inputValue() === '24', 'a contagem aparecer no PC')
  ok(await campo('Coca KS').inputValue() === '24' && await campo('Coca Normal 350ml').inputValue() === '0' && await campo('Coca Zero 350ml').inputValue() === '', 'PC mostra o contado, o zero e o que ainda falta contar')
  // O PC vai preenchendo outra coisa enquanto o celular continua contando.
  await pc.page.getByRole('button', { name: /^Cortesia a clientes/ }).click()
  await pc.page.getByRole('button', { name: /Adicionar/ }).first().click()
  const cliente = pc.page.getByLabel('Cliente da linha 1')
  await cliente.fill('Maria')
  await pc.page.waitForTimeout(400)
  const antes = await altura(cliente)
  await cel.teclas('7 Próximo')
  const chegou = pc.page.getByLabel('Chegou do outro aparelho')
  await chegou.waitFor()
  ok((await chegou.innerText()).includes('Estoque') && await altura(cliente) === antes, 'PC avisa "Chegou do outro aparelho: Estoque" no rodapé, sem empurrar a página')
  ok(await campo('Fanta Laranja 350ml').inputValue() === '7' && await cliente.inputValue() === 'Maria', 'chega o número novo e o que estava sendo digitado continua')
  await pc.shot('estoque-2-pc')
  ok(await esperarAte(async () => (await cel.page.evaluate((k) => localStorage.getItem(k), CHAVE)).includes('Maria'), 'cortesia no celular'), 'e o que o PC preencheu chega no celular')

  console.log('3. Os dois na mesma bebida, com números diferentes')
  // (Sem sinal por um instante, para os dois mudarem antes de um ver o outro.)
  cel.rede.estado = 'sem-sinal'
  await cel.linha('Coca KS').tap()
  await cel.teclas('3 0')
  await campo('Coca KS').fill('20')
  await esperarAte(() => naNuvem('Coca KS')?.quantidade === 20, 'número do PC na nuvem')
  cel.rede.estado = 'normal'
  ok(await cel.contagem.getByText('Contado também no PC, com outro número (ficou o daqui): Estoque (Coca KS).').waitFor({ timeout: 25000 }).then(() => true, () => false), 'celular avisa qual bebida foi contada nos dois')
  ok(await esperarAte(async () => (await campo('Coca KS').inputValue()) === '30', 'o PC receber o número do celular'), 'e os dois terminam com o mesmo número')

  console.log('4. Celular longe do Wi-Fi: continua contando e vai sozinho quando volta')
  cel.rede.estado = 'sem-sinal'
  await cel.linha('Tuchaua').tap()
  await cel.teclas('1 2 Próximo 9')
  ok(await cel.contagem.getByText('Sem internet: pode contar').waitFor({ timeout: 25000 }).then(() => true, () => false), 'avisa que está sem internet e que pode continuar')
  ok(await cel.contados() === '6 de 8 contados', 'nada some da tela')
  await cel.shot('estoque-3-sem-sinal')
  cel.rede.estado = 'normal'
  ok(await esperarAte(() => naNuvem('Tuchaua 350ml')?.quantidade === 12 && naNuvem('Fanta Uva 350ml')?.quantidade === 9, 'o que ficou esperando', 40000), 'quando o sinal volta, vai sozinho')

  console.log('5. Nuvem com erro passageiro')
  cel.rede.estado = 'erro'
  await cel.linha('Fanta Uva').tap()
  await cel.teclas('1 8')
  await cel.page.waitForTimeout(5000)
  ok(await cel.linha('Fanta Uva').getAttribute('aria-label') === 'Fanta Uva 350ml: 18' && await cel.contados() === '6 de 8 contados', 'o que já foi contado não some enquanto a nuvem responde com erro')
  cel.rede.estado = 'normal'
  ok(await esperarAte(() => naNuvem('Fanta Uva 350ml')?.quantidade === 18, 'número depois do erro', 40000), 'e o número vai quando ela volta')

  console.log('6. Fechar no meio e continuar depois')
  await cel.page.goBack()
  await cel.page.getByRole('link', { name: /^Contar o estoque/ }).waitFor()
  ok((await cel.page.getByRole('link', { name: /^Contar o estoque/ }).innerText()).includes('6 de 8 contados'), '"voltar" do celular fecha a contagem; o Início mostra quanto já foi')
  await cel.page.goto(`${BASE}/enviar`)
  await cel.noite.abas.waitFor()
  await cel.page.getByRole('button', { name: /^Salvar e enviar/ }).click()
  const falta = cel.page.getByRole('listitem').filter({ hasText: 'Falta contar no estoque: Coca Zero 350ml, Sprite 350ml.' })
  ok(await falta.waitFor().then(() => true, () => false), 'aba Enviar diz quais bebidas faltam')
  await falta.getByRole('button', { name: 'Contar' }).click()
  await cel.contagem.waitFor()
  ok(await cel.daVez() === 'Coca Zero 350ml', 'e o botão "Contar" leva direto na que falta')
  await cel.teclas('6 Próximo 5')
  ok(await cel.contagem.getByRole('button', { name: 'Terminar', exact: true }).count() === 1, 'na última, o botão vira "Terminar"')
  await cel.teclas('Terminar')
  const pronta = cel.contagem.getByRole('heading', { name: 'Contagem pronta' })
  await pronta.waitFor()
  ok(await cel.contagem.getByText('8 produtos · 119 unidades').count() === 1, 'no fim mostra o total: 8 produtos, 119 unidades')
  ok(await cel.contagem.getByText('Já está no PC').waitFor({ timeout: 15000 }).then(() => true, () => false), 'e diz quando já chegou no PC')
  await cel.shot('estoque-4-pronta')
  await cel.contagem.getByRole('button', { name: 'Pronto', exact: true }).tap()
  await cel.contagem.waitFor({ state: 'detached' })
  ok(await cel.noite.aqui() === 'Enviar', 'fecha e volta para onde estava (aba Enviar)')

  console.log('7. No PC: teclado comum, sem mouse')
  await pc.page.goto(`${BASE}/estoque`)
  await pc.contagem.waitFor()
  await pc.contagem.getByRole('heading', { name: 'Contagem pronta' }).waitFor()
  await pc.contagem.getByRole('list', { name: 'Produtos' }).getByRole('button', { name: /^Sprite/ }).click()
  await pc.page.keyboard.type('2*6+1')
  ok(await pc.linha('Sprite').getAttribute('aria-label') === 'Sprite 350ml: 13', 'no teclado do PC, 2*6+1 = 13')
  await pc.page.keyboard.press('ArrowUp')
  ok(await pc.daVez() === 'Fanta Uva 350ml', 'as setas andam na lista')
  await pc.page.keyboard.press('Escape')
  await pc.contagem.waitFor({ state: 'detached' })
  ok(/\/relatorios\/novo/.test(pc.page.url()), 'Esc fecha (aberta direto, vai para o relatório)')

  console.log('8. Salvar e PDF: o zero contado fica guardado e sai como "Acabou"')
  await pc.noite.ir('Fechamento')
  await pc.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Diogo', exact: true }).click()
  for (const [c, v] of [['Dinheiro no fechamento', '100'], ['Total LC Sistema', '100']]) { const x = pc.page.getByRole('textbox', { name: c, exact: true }); await x.fill(v); await x.press('Tab') }
  const pdf = await pc.noite.enviar()
  const arquivo = await pdf.path()
  const texto = execSync(`pdftotext -layout "${arquivo}" -`).toString().replace(/\s+/g, ' ')
  ok(texto.includes('Acabou (contado zero): Coca Normal 350ml.') && /Sprite 350ml\s+13/.test(texto), 'PDF lista as quantidades e o que acabou')
  const salvo = db.relatorios[0].estoque_quente.itens
  ok(salvo.length === 8 && salvo.find((i) => i.produto === 'Coca Normal 350ml').contado === true && salvo.find((i) => i.produto === 'Coca Normal 350ml').quantidade === 0, 'e o relatório salvo guarda a contagem inteira')
  await cel.noite.esperarSituacao('Relatório', 'Salvo')
  ok(true, 'o celular percebe que o PC salvou')

  console.log('9. Celular com o login vencido e sem internet: abre na hora, com tudo')
  await cel.page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('mapa-burger-sessao'))
    s.expires_at = Math.floor(Date.now() / 1000) - 600
    localStorage.setItem('mapa-burger-sessao', JSON.stringify(s))
    // Cópias de dias antigos: a do que já foi salvo sai do aparelho; a do que falta salvar fica.
    const antiga = (pendente) => JSON.stringify({ v: 2, conteudo: { data: '2026-10-20', estragou: ['pão'] }, base: null, versaoRascunho: null, banco: null, pendente, salvoEm: '2026-10-20T23:00:00.000Z' })
    localStorage.setItem('mapa-burger-rascunho-relatorio-do-dia-2026-10-20-noite', antiga(false))
    localStorage.setItem('mapa-burger-rascunho-relatorio-do-dia-2026-10-21-noite', antiga(true))
  })
  cel.rede.estado = 'sem-sinal'
  const inicio = Date.now()
  await cel.page.goto(`${BASE}/estoque`)
  ok(await cel.contagem.waitFor({ timeout: 6000 }).then(() => true, () => false), `a contagem abre em ${((Date.now() - inicio) / 1000).toFixed(1)} s, sem pedir a senha`)
  ok(await cel.linha('Coca KS').getAttribute('aria-label') === 'Coca KS: 30' && await cel.contados() === '8 de 8 contados', 'com os números da noite, mesmo ela já estando salva')
  const guardados = await cel.page.evaluate(() => Object.keys(localStorage).filter((k) => /2026-10-2[01]-noite$/.test(k)))
  ok(guardados.length === 1 && guardados[0].includes('2026-10-21'), 'o aparelho apaga as cópias antigas do que já foi salvo, e só elas')
  await cel.linha('Coca KS').tap()
  await cel.teclas('3 1')
  await cel.page.waitForTimeout(3000)
  ok(await cel.linha('Coca KS').getAttribute('aria-label') === 'Coca KS: 31' && await cel.page.getByLabel('E-mail').count() === 0, 'dá para continuar contando')
  cel.rede.estado = 'normal'

  console.log('10. O dono põe os produtos na ordem em que se conta (freezer, prateleira...)')
  const dono = await aparelho('dono', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 'dono@teste.com', 'senha-forte-123')
  await dono.page.goto(`${BASE}/cadastros`)
  const produtos = dono.page.getByRole('region', { name: 'Produtos do estoque' })
  await produtos.getByRole('button', { name: 'Mudar a ordem' }).tap()
  ok(await produtos.getByRole('button', { name: 'Salvar ordem' }).isDisabled(), 'sem tocar em nenhum produto, não tem o que salvar')
  for (const p of ['Sprite 350ml', 'Coca Zero 350ml', 'Tuchaua 350ml', 'Tuchaua 350ml']) await produtos.getByRole('button', { name: new RegExp(p) }).tap() // o último toque tira o Tuchaua
  await dono.shot('estoque-5-ordem')
  dono.rede.estado = 'erro'
  await produtos.getByRole('button', { name: 'Salvar ordem' }).tap()
  await produtos.getByRole('alert').waitFor()
  await dono.shot('estoque-6-ordem-nao-salvou')
  ok(await produtos.getByRole('alert').count() === 1 && await produtos.getByRole('button', { name: /Sprite 350ml/ }).getAttribute('aria-pressed') === 'true', 'se não conseguir salvar, avisa ali mesmo, e a ordem escolhida continua na tela')
  dono.rede.estado = 'normal'
  await produtos.getByRole('button', { name: 'Salvar ordem' }).tap()
  await produtos.getByRole('button', { name: 'Mudar a ordem' }).waitFor()
  const ordem = [...db.produtos_estoque].sort((a, b) => a.ordem - b.ordem).map((p) => p.nome).join(', ')
  ok(ordem === 'Sprite 350ml, Coca Zero 350ml, Coca KS, Mini energético, Coca Normal 350ml, Fanta Laranja 350ml, Tuchaua 350ml, Fanta Uva 350ml', 'os tocados vêm primeiro, na sequência dos toques; o resto continua como estava')
  await cel.page.goto(`${BASE}/estoque`)
  await cel.contagem.waitFor()
  const lista = cel.contagem.getByRole('list', { name: 'Produtos' }).getByRole('button')
  ok(await esperarAte(async () => (await lista.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label').split(':')[0]))).join(', ') === ordem, 'a ordem nova na contagem'), 'e a contagem no celular passa a seguir essa ordem')
  ok(await cel.linha('Sprite').getAttribute('aria-label') === 'Sprite 350ml: 13', 'cada bebida continua com o número dela')

  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK')
  process.exit(falhas ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
