// Noite que passa da meia-noite: até as 5h vale o dia em que a noite começou,
// e a tela que ficou aberta não perde nem troca de dia o que foi digitado.
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
const SHOTS = process.argv[2]
const BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) falhas++ }
// Belém = UTC-3
const NOITE_2350 = '2026-11-04T02:50:00Z' // 03/11 23:50
const MADRUGADA = '2026-11-04T03:20:00Z' // 04/11 00:20
const NOITE_SEGUINTE = '2026-11-05T02:00:00Z' // 04/11 23:00

;(async () => {
  const browser = await chromium.launch()
  const erros = []

  async function aparelho(db, email, senha, quando) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date(quando))
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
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
    const data = () => page.locator('input[type=date]').first().inputValue()
    const hora = (q) => context.clock.setFixedTime(new Date(q))
    // A pessoa voltou para a tela (desbloqueou o celular): a tela confere o dia na hora.
    const voltar = async () => { await page.waitForTimeout(1600); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(1500) }
    const fechar = async () => {
      await page.getByRole('link', { name: 'Fechar' }).last().click()
      await campo('Dinheiro no fechamento').waitFor()
    }
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Senha', { exact: true }).fill(senha)
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()
    return { page, texto, esperar, campo, preencher, data, hora, voltar, fechar, tela: telaDaNoite(page) }
  }

  async function telaAberta() {
    const linhas = []; const v = (c, m) => linhas.push([c, m])
    const db = criarDb2()
    const n = await aparelho(db, 'noite@teste.com', 'senha-noite-123', NOITE_2350)
    await n.fechar()
    await n.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Neto', exact: true }).click()
    await n.preencher(n.campo('Dinheiro no fechamento'), '300')
    await n.hora(MADRUGADA); await n.voltar()
    v(await n.data() === '2026-11-03' && await n.campo('Dinheiro no fechamento').inputValue() === '300,00', 'passou da meia-noite: a data e o que foi digitado continuam')
    await n.hora(NOITE_SEGUINTE); await n.voltar()
    v(await n.data() === '2026-11-03' && await n.campo('Dinheiro no fechamento').inputValue() === '300,00', 'até na noite seguinte, o que não foi salvo não some nem muda de dia')
    await n.preencher(n.campo('Total LC Sistema'), '300')
    await n.preencher(n.campo('Total de vendas (LC)'), '300')
    v((await n.texto()).includes('Você está na noite de 03/11/2026, não na de hoje.'), 'e avisa que a noite aberta não é a de hoje')
    await n.tela.ir('Enviar')
    await n.tela.botao('Salvar e enviar').click()
    await n.tela.pergunta.waitFor()
    v((await n.tela.lista()).includes('Este fechamento é de 03/11/2026, não de hoje. Confira a data.') && db.fechamentos.length === 0, 'salvar a noite passada no dia seguinte pede para conferir a data')

    const vazio = await aparelho(criarDb2(), 'noite@teste.com', 'senha-noite-123', NOITE_2350)
    await vazio.fechar()
    await vazio.hora(MADRUGADA); await vazio.voltar()
    v(await vazio.data() === '2026-11-03', 'tela vazia na madrugada: continua na noite em andamento')
    await vazio.hora(NOITE_SEGUINTE); await vazio.voltar()
    v(await vazio.data() === '2026-11-04', 'tela vazia esquecida aberta: na noite seguinte já está no dia novo')
    return linhas
  }

  async function telaComDiaSalvo() {
    const linhas = []; const v = (c, m) => linhas.push([c, m])
    const db = criarDb2()
    const n = await aparelho(db, 'noite@teste.com', 'senha-noite-123', MADRUGADA)
    await n.esperar('Fazer o fechamento da noite')
    v((await n.texto()).includes('Noite de terça-feira, 03/11/2026') && (await n.texto()).includes('NOITE DE TERÇA, 03/11'), 'início mostra a noite de 03/11')
    await n.page.screenshot({ path: `${SHOTS}/70-madrugada-inicio.png`, fullPage: true })
    await n.fechar()
    v(await n.data() === '2026-11-03' && (await n.texto()).includes('até as 5h vale a noite que começou em 03/11/2026'), '"Fechar" às 00h20 abre a noite de 03/11 e explica')
    await n.page.screenshot({ path: `${SHOTS}/71-madrugada-fechamento.png` })
    await n.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Neto', exact: true }).click()
    await n.preencher(n.campo('Dinheiro no fechamento'), '300')
    await n.preencher(n.campo('Total LC Sistema'), '300')
    await n.preencher(n.campo('Total de vendas (LC)'), '300')
    const { perguntou } = await n.tela.soSalvar('Fechamento salvo.')
    v(!perguntou && db.fechamentos.length === 1 && db.fechamentos[0].data === '2026-11-03' && db.fechamentos[0].turno === 'noite', 'salvou na noite de 03/11, sem aviso de data')
    await n.tela.ir('Relatório')
    const doCaixa = (await n.page.getByLabel('Dados do fechamento do dia').innerText()).replace(/\u00a0/g, ' ')
    v(await n.data() === '2026-11-03' && /Fechamento\s*R\$ 300,00/.test(doCaixa), 'e o relatório é o da mesma noite (03/11), com o fechamento dela')
    // Noite já salva, com a tela aberta na aba Enviar quando o dia vira: a noite nova começa vazia, pelo fechamento.
    await n.page.goto(`${BASE}/enviar`); await n.tela.esperarSituacao('Fechamento', 'Salvo')
    await n.hora(NOITE_SEGUINTE); await n.voltar()
    await n.tela.esperarSituacao('Fechamento', 'Falta preencher')
    v((await n.tela.aqui()) === 'Fechamento' && await n.data() === '2026-11-04' && await n.campo('Dinheiro no fechamento').inputValue() === '', 'noite seguinte começa em 04/11 e vazia (sem os valores da noite anterior)')
    await n.page.waitForTimeout(1500)
    v(db.fechamentos.length === 1 && db.fechamentos[0].dinheiro_fechamento === 300 && !db.rascunhos.some((r) => r.chave.includes('2026-11-04')), 'o fechamento salvo não mudou e nada foi levado para o dia novo')
    return linhas
  }

  async function dono() {
    const linhas = []; const v = (c, m) => linhas.push([c, m])
    const d = await aparelho(criarDb2(), 'dono@teste.com', 'senha-forte-123', MADRUGADA)
    await d.esperar('NOITE DE TERÇA, 03/11')
    await d.fechar()
    v(await d.data() === '2026-11-03', 'dono: "Fechar" de madrugada também abre a noite de 03/11')
    await d.page.goto(`${BASE}/novo?data=2026-10-20&turno=manha`); await d.campo('Dinheiro no fechamento').waitFor()
    v(await d.data() === '2026-10-20' && (await d.page.getByRole('heading', { level: 1 }).innerText()).includes('manhã'), 'dono: um dia antigo da manhã continua abrindo como manhã')
    return linhas
  }

  /** Uma noite já fechada, só com o que os resumos somam. */
  const fechada = (data, total, dif = 0) => ({
    id: uid(), data, turno: 'noite', created_at: `${data}T23:50:00Z`, updated_at: `${data}T23:50:00.000001+00:00`, dinheiro_abertura: 0, dinheiro_fechamento: total,
    pix_lc: 0, debito_lc: 0, credito_lc: 0, consumo_loja: 0, a_prazo: 0, ticket: 0, pix_brendi: 0, debito_brendi: 0, credito_brendi: 0, credito_online_brendi: 0, dinheiro_brendi: 0,
    total_lc: total, total_brendi: 0, total_caixa: total, total_lc_sistema: total - dif, total_sistema: total - dif, total_vendas_lc: total, diferenca_original: dif, ajuste_tipo: null,
    ajuste_valor: 0, ajuste_aplicado: 0, diferenca_final: dif, status: dif === 0 ? 'fechou' : dif > 0 ? 'sobrou' : 'faltou', observacoes: null, marmitas: [], suprimento: 0, suprimento_obs: null,
    brendi_obs: null, responsavel: 'Neto', imagem1: null, imagem2: null,
  })

  async function viradaDoMes() {
    const linhas = []; const v = (c, m) => linhas.push([c, m])
    const db = criarDb2()
    db.fechamentos = [fechada('2026-10-01', 200), fechada('2026-10-02', 300), fechada('2026-10-30', 250), fechada('2026-10-31', 250, -5)]
    const d = await aparelho(db, 'dono@teste.com', 'senha-forte-123', '2026-11-01T22:00:00Z') // 01/11 19:00, domingo
    const mesNoInicio = async () => (await d.page.getByRole('region', { name: 'Resumo do mês' }).innerText()).replace(/\u00a0/g, ' ')
    await d.esperar('Os números de novembro aparecem aqui depois do primeiro fechamento.')
    v(!(await mesNoInicio()).includes('%'), 'dia 1º, antes de fechar: o início não compara um mês vazio (daria -100%)')
    await d.page.screenshot({ path: `${SHOTS}/72-dia-1-inicio.png`, fullPage: true })
    await d.page.getByRole('link', { name: 'Ver todas' }).click()
    await d.esperar('Sobras e faltas somadas')
    v(/Em 2 dias, o caixa fechou certinho em 1 e faltou em 1\./.test(await d.texto()), 'o Histórico começa pelos últimos 7 dias, e não por um mês vazio')
    await d.page.goto(`${BASE}/mensal`)
    await d.page.getByRole('link', { name: 'Ver outubro' }).click()
    await d.esperar('Em 4 dias, o caixa fechou certinho em 3 e faltou em 1.')
    v(true, 'resumo do mês vazio: um botão leva para o mês que terminou')

    // Dia 2, antes de fechar: só o dia 1º entra na conta (200 → 220), igual nas duas telas.
    db.fechamentos.push(fechada('2026-11-01', 220))
    await d.hora('2026-11-02T22:00:00Z')
    await d.page.goto(`${BASE}/hoje`); await d.esperar('comparado aos mesmos dias de outubro')
    const noInicio = (await mesNoInicio()).includes('+10%')
    await d.page.getByRole('link', { name: 'Ver o mês' }).click(); await d.esperar('Comparado com outubro')
    v(noInicio && (await d.texto()).includes('Total do caixa 10% maior que no mesmo período de outubro (até o dia 1)'), 'início e resumo do mês dão a mesma porcentagem, só com as noites já fechadas')
    // Segunda-feira: a semana nova ainda está vazia.
    await d.page.goto(`${BASE}/hoje`); await d.page.getByRole('link', { name: 'Ver a semana' }).click()
    await d.esperar('26/10 a 01/11/2026')
    v(true, 'segunda-feira, antes de fechar: "Ver a semana" abre a última que tem noites')
    return linhas
  }

  const partes = [
    ['Tela que ficou aberta na virada do dia', telaAberta],
    ['Abrir e salvar depois da meia-noite', telaComDiaSalvo],
    ['Dono de madrugada', dono],
    ['Virada do mês e da semana', viradaDoMes],
  ]
  const resultados = await Promise.all(partes.map(([, f]) => f()))
  partes.forEach(([titulo], i) => { console.log(`${i + 1}. ${titulo}`); resultados[i].forEach(([c, m]) => ok(c, m)) })
  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  if (falhas) { console.log(`${falhas} verificação(ões) falharam`); process.exit(1) }
  console.log('\nTUDO OK')
})().catch((e) => { console.error(e); process.exit(1) })
