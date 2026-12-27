// Entrega da noite: a mesma pessoa preenche o fechamento e o relatório ao mesmo tempo, indo e voltando
// entre as abas, e no fim confere, salva e envia o PDF com um botão só, antes de ir embora (às vezes já
// passou da meia-noite). Além do PDF, dá para copiar o relatório escrito e colar no WhatsApp.
// As partes são independentes (cada uma com o seu banco) e rodam juntas.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const { telaDaNoite } = require('./noite.cjs')
const SHOTS = process.argv[2], BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++ }
const NOITE = '2026-11-03', ANTIGA = '2026-10-20'
const LC = 'Print monitor LC', BRENDI = 'Print resumo Brendi'
const PNG = { name: 'print.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }

const fech = (extra = {}) => ({ id: uid(), created_at: `${NOITE}T23:00:00Z`, updated_at: `${NOITE}T23:00:00Z`, data: NOITE, turno: 'noite', dinheiro_abertura: 150, dinheiro_fechamento: 300, pix_lc: 0, debito_lc: 0, credito_lc: 0, consumo_loja: 0, a_prazo: 0, ticket: 0,
  pix_brendi: 0, debito_brendi: 0, credito_brendi: 0, credito_online_brendi: 0, dinheiro_brendi: 0, total_lc: 300, total_brendi: 0, total_caixa: 300, total_lc_sistema: 300, total_sistema: 300, total_vendas_lc: 300,
  diferenca_original: 0, ajuste_tipo: null, ajuste_valor: 0, ajuste_aplicado: 0, diferenca_final: 0, status: 'fechou', observacoes: null, marmitas: [], responsavel: 'Brenner', imagem1: null, imagem2: null, ...extra })
const relat = (extra = {}) => ({ id: uid(), data: NOITE, turno: 'noite', created_at: `${NOITE}T23:00:00Z`, updated_at: `${NOITE}T23:00:00Z`, abertura_caixa: 150, fechamento_caixa: 300, quantidade_vendida: 0, estragou: [], funcionarios_que_comeram: [],
  consumo_loja_mensal: [], consumo_loja_motoboys: [], cortesia_clientes: [], sangrias: [], estoque_quente: { itens: [] }, imagem1: null, imagem2: null, responsavel: 'Brenner', ...extra })

;(async () => {
  const browser = await chromium.launch()
  const erros = []

  // 04/11 00:40 em Belém: a loja já fechou, mas a noite ainda é a de 03/11.
  async function aparelho(db, { filtro, preparar, viewport = { width: 390, height: 844 }, agora = '2026-11-04T03:40:00Z', email = 'noite@teste.com' } = {}) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date(agora))
    if (preparar) await context.addInitScript(preparar)
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (await filtro?.(req, url)) return route.fulfill({ status: 500, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'fora do ar' }) })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
      db.sessaoEmail = email
      const r = handle2(db, req.method(), url.pathname, [...url.searchParams.entries()], body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'))
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: cors, body: r.body === null ? '' : JSON.stringify(r.body) })
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => erros.push(e.message))
    let baixados = 0
    page.on('download', () => baixados++)
    const tela = telaDaNoite(page)
    const a = {
      page, tela,
      baixados: () => baixados,
      texto: async (loc = page.locator('body')) => (await loc.innerText()).replace(/\u00a0/g, ' '),
      esperar: (t, timeout = 20000) => page.waitForFunction((x) => document.body.innerText.replace(/\u00a0/g, ' ').includes(x), t, { timeout }),
      campo: (nome) => page.getByRole('textbox', { name: nome, exact: true }),
      preencher: async (loc, v) => { await loc.fill(v); await loc.press('Tab') },
      quem: (nome) => page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: nome, exact: true }),
      laranja: async (nome) => /\bbotao-primario\b/.test(await tela.botao(nome).getAttribute('class')),
      /** O último texto copiado, para quem usa `guardaCopia`. */
      copiado: async () => ((await page.evaluate(() => window.__copiou)) ?? '').replace(/\u00a0/g, ' '),
      noTopo: () => page.waitForFunction(() => window.scrollY < 200, null, { timeout: 5000 }).then(() => true, () => false),
      shot: (nome, tudo = false) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: tudo }),
      situacoes: async () => Promise.all(['Fechamento', 'Relatório', 'Enviar'].map(tela.situacao)).then((l) => l.join(' | ')),
      estoque: async (produto, n) => {
        const b = page.getByRole('button', { name: /^Estoque quente/ })
        if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
        await a.preencher(page.getByLabel(`Quantidade de ${produto}`), String(n))
      },
      pdf: async (download, arquivo) => {
        await download.saveAs(`${SHOTS}/${arquivo}`)
        return execSync(`pdftotext -layout ${SHOTS}/${arquivo} -`).toString().replace(/\u00a0/g, ' ')
      },
    }
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill(email); await page.getByLabel('Senha', { exact: true }).fill(email.startsWith('noite') ? 'senha-noite-123' : 'senha-forte-123')
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()
    return a
  }
  // A área de transferência é uma só para o navegador inteiro: só uma das partes copia de verdade.
  const guardaCopia = () => { if (navigator.clipboard) navigator.clipboard.writeText = async (t) => { window.__copiou = t } }
  const estoqueDe = (r, produto) => r?.estoque_quente.itens.find((i) => i.produto === produto)?.quantidade

  async function osDoisAoMesmoTempo() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const n = await aparelho(db)
    await n.esperar('Para entregar antes de ir embora: fechamento, relatório e o envio do PDF.')
    v((await n.texto()).includes('NOITE DE TERÇA, 03/11'), 'início, às 00h40: diz o que entregar antes de ir embora (noite de 03/11)')
    await n.shot('95-inicio-falta-tudo')
    await n.page.getByRole('link', { name: /Fazer o fechamento da noite/ }).click()
    await n.tela.parte('Fechamento').waitFor()
    await n.esperar('Preencha na ordem que quiser')
    await n.tela.esperarSituacao('Enviar', 'Falta enviar')
    v((await n.situacoes()) === 'Falta preencher | Falta preencher | Falta enviar', 'as três partes ficam no topo, com o que falta em cada uma')
    await n.tela.ir('Enviar')
    v((await n.texto()).includes('Aqui você confere e envia a noite') && (await n.tela.opcao('Só salvar').count()) === 0, 'Enviar tem a sua tela, mesmo sem nada preenchido (e leva para o fechamento)')
    await n.tela.botao('Começar pelo fechamento').click()

    // Um pouco de cada, indo e voltando, sem salvar nada.
    await n.quem('Diogo').click()
    await n.preencher(n.campo('Dinheiro no fechamento'), '290')
    v(await n.laranja('Ir para o relatório'), 'com o relatório vazio, o botão laranja leva para ele')
    await n.tela.botao('Ir para o relatório').click()
    await n.esperar('Feito por Diogo, que está no caixa.')
    v(/Fechamento\s*R\$ 290,00/.test(await n.texto(n.page.getByLabel('Dados do fechamento do dia'))), 'no relatório, o nome e o dinheiro do fechamento já aparecem, antes de salvar')
    await n.estoque('Coca KS', 12)
    await n.tela.botao('Fechamento').click()
    await n.preencher(n.campo('Total LC Sistema'), '300')
    await n.preencher(n.campo('Total de vendas (LC)'), '300')
    await n.tela.colocarPrint(LC, PNG)
    await n.tela.print(LC).waitFor()
    const altura = await n.page.evaluate(() => window.scrollY)
    await n.tela.ir('Relatório')
    v((await n.page.getByLabel('Quantidade de Coca KS').inputValue()) === '12' && (await n.situacoes()) === 'Preenchendo | Preenchendo | Falta enviar', 'de volta ao relatório: a contagem continua aberta e preenchida')
    await n.page.getByRole('button', { name: /^Sangrias e vales/ }).click()
    await n.page.getByRole('button', { name: 'Adicionar compra', exact: true }).click()
    await n.preencher(n.campo('Valor da compra 1'), '12,50')
    await n.campo('Motivo da compra 1').fill('gelo')
    await n.page.getByRole('button', { name: 'Lançar vale', exact: true }).click()
    await n.page.getByRole('group', { name: 'Para quem é o vale?' }).getByRole('button', { name: 'Neto', exact: true }).click()
    await n.preencher(n.campo('Valor do vale'), '20')
    await n.tela.ir('Fechamento')
    await n.page.waitForTimeout(300)
    v(altura > 300 && Math.abs((await n.page.evaluate(() => window.scrollY)) - altura) < 5 && (await n.campo('Dinheiro no fechamento').inputValue()) === '290,00', 'e o fechamento volta para o lugar da tela em que estava')
    await n.tela.botao('Conferir e enviar').click()
    await n.tela.parte('Enviar').waitFor()
    let lista = await n.tela.lista()
    v(lista.includes('Tem um vale preenchido que ainda não foi lançado') && lista.includes(`Sem o ${BRENDI}.`) && !lista.includes(LC) && db.vales.length === 0, 'Enviar mostra o que ficou para trás: um vale não lançado e o print do Brendi (só ele)')
    await n.tela.resolver('Tem um vale preenchido')
    await n.tela.parte('Relatório').waitFor()
    v((await n.campo('Valor do vale').inputValue()) === '20,00', 'o botão ao lado leva até o vale, que continuou preenchido')
    await n.page.getByRole('button', { name: 'Lançar vale', exact: true }).last().click()
    await n.esperar('Vale de Neto (R$ 20,00) lançado')

    // Recarregou a página (ou o celular fechou o app): continua de onde parou, na mesma aba.
    await n.page.waitForTimeout(1800) // manda o rascunho para a nuvem
    await n.page.reload()
    await n.esperar('Continuando de onde você parou')
    await n.tela.esperarSituacao('Enviar', 'Falta enviar')
    v((await n.tela.aqui()) === 'Relatório' && (await n.situacoes()) === 'Preenchendo | Preenchendo | Falta enviar' && db.fechamentos.length + db.relatorios.length === 0, 'recarregar a página no meio não perde nada, nem a aba (e nada foi salvo ainda)')

    await n.tela.ir('Enviar')
    const caixa = await n.texto(n.page.getByRole('region', { name: 'Resumo do fechamento' }))
    const relatorio = await n.texto(n.page.getByRole('region', { name: 'Resumo do relatório' }))
    v(/FALTOU DINHEIRO\s+R\$ 10,00/.test(caixa) && /Vendas da noite\s+R\$ 300,00/.test(caixa) && /Sangrias R\$ 32,50 · 1 vale\b/.test(relatorio) && relatorio.includes('1 de 4 contados'), 'Enviar mostra o resumo das duas partes na mesma tela')
    lista = await n.tela.lista()
    v(!lista.includes('vale') && lista.includes(`Sem o ${BRENDI}.`) && (await n.laranja('Salvar e enviar')), 'o vale lançado sai da lista; falta o print do Brendi')
    await n.shot('96-enviar', true)
    await n.tela.colocarPrint(BRENDI, PNG)
    await n.tela.print(BRENDI).waitFor()
    v(!(await n.tela.lista()).includes('Print'), 'dá para colocar o print que faltou ali mesmo')
    const pdf = await n.pdf(await n.tela.enviar(/^Salvar e enviar$/), 'entrega.pdf')
    await n.esperar('Bom descanso!')
    v((await n.situacoes()) === 'Salvo | Salvo | Enviado' && (await n.noTopo()) && !(await n.laranja('Enviar de novo')), 'um botão só salva as duas partes e baixa o PDF; no fim diz que a noite está entregue')
    v(pdf.includes(LC) && pdf.includes(BRENDI) && /FALTOU/i.test(pdf) && pdf.includes('gelo') && /Vale\s+Neto\s+R\$ 20,00/.test(pdf) && /Coca KS\s+12/.test(pdf), 'PDF com o fechamento, o relatório, o vale e os dois prints')
    v(db.fechamentos.length === 1 && db.relatorios.length === 1 && [db.fechamentos[0], db.relatorios[0]].every((x) => x.data === NOITE && x.turno === 'noite' && x.responsavel === 'Diogo'), 'tudo gravado em 03/11, no nome do Diogo')
    await n.shot('97-noite-entregue')
    await n.page.getByRole('link', { name: 'Voltar ao início' }).click()
    await n.esperar('Noite completa: tudo salvo e enviado.')
    v(/Enviar\s+PDF baixado às 00:40 · por Diogo/.test(await n.texto()), 'início: noite completa, com a hora do envio e quem estava no caixa')
    await n.shot('98-inicio-noite-entregue')

    // No computador da loja: também aparece entregue. Uma correção pede para enviar de novo.
    const pc = await aparelho(db, { viewport: { width: 1280, height: 900 } })
    await pc.page.goto(`${BASE}/enviar`)
    await pc.esperar('Noite entregue')
    for (const parte of ['Fechamento', 'Relatório']) await pc.tela.esperarSituacao(parte, 'Salvo')
    v((await pc.situacoes()) === 'Salvo | Salvo | Enviado', 'no outro aparelho a noite também aparece enviada')
    await pc.tela.ir('Relatório')
    await pc.estoque('Coca KS', 15)
    await pc.tela.esperarSituacao('Enviar', 'Envie de novo')
    v((await pc.tela.situacao('Relatório')) === 'Falta salvar', 'mudou depois de enviar: diz que falta salvar e enviar de novo')
    const pdf2 = await pc.pdf(await pc.tela.enviar(/^Salvar e enviar$/), 'entrega-de-novo.pdf')
    await pc.esperar('Noite entregue')
    v(/Coca KS\s+15/.test(pdf2) && db.relatorios.length === 1 && db.fechamentos.length === 1 && estoqueDe(db.relatorios[0], 'Coca KS') === 15, 'corrige o mesmo relatório e o PDF novo sai com a correção')
    return l
  }

  async function naoSalvou() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    db.fechamentos.push(fech())
    let caiu = true
    const n = await aparelho(db, {
      filtro: async (req, url) => {
        if (!caiu || !url.pathname.endsWith('/relatorios') || !['POST', 'PATCH'].includes(req.method())) return false
        await new Promise((r) => setTimeout(r, 1200)) // internet ruim: demora e falha
        return true
      },
    })
    await n.esperar('Falta o relatório para entregar a noite.')
    const cartao = n.page.getByRole('link', { name: /Fazer o relatório da noite/ })
    v(/\bbotao-primario\b/.test(await cartao.getAttribute('class')), 'só com o fechamento, o relatório fica em laranja no início')
    await cartao.click()
    await n.esperar('Feito por Brenner')
    await n.estoque('Coca KS', 7)
    await n.tela.ir('Enviar')
    v((await n.tela.lista()).includes('Sem os dois prints (monitor LC e resumo Brendi).'), 'sem nenhum print: um aviso só para os dois')
    await n.tela.botao('Salvar e enviar').click()
    await n.tela.botao('Está certo, enviar').click()
    // Saiu da aba enquanto salvava: o resultado não se perde.
    await n.tela.ir('Relatório')
    await n.esperar('Salvando...')
    await n.esperar('Não terminou de salvar: veja em Enviar')
    await n.tela.ir('Enviar')
    const erro = await n.texto(n.page.getByRole('alert').first())
    v(n.baixados() === 0 && db.relatorios.length === 0 && erro.length > 10 && (await n.situacoes()) === 'Salvo | Preenchendo | Falta enviar', 'se não conseguir salvar, o PDF não sai; e quem trocou de aba no meio é avisado: ' + erro)
    caiu = false
    const pdf = await n.pdf(await n.tela.enviar(), 'entrega-segunda-tentativa.pdf')
    await n.esperar('Noite entregue')
    v(db.fechamentos.length === 1 && db.relatorios.length === 1 && estoqueDe(db.relatorios[0], 'Coca KS') === 7 && /Coca KS\s+7/.test(pdf), 'tentando de novo: salva (sem duplicar) e o PDF sai igual ao que ficou no sistema')
    return l
  }

  async function relatorioPrimeiroECompartilhar() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    // Celular que compartilha (abre a lista de aplicativos). Na primeira vez a pessoa desiste; na segunda
    // o navegador recusa porque demorou; na terceira vai.
    const n = await aparelho(db, { preparar: () => {
      window.__compartilhou = []
      navigator.canShare = () => true
      navigator.share = async (d) => {
        window.__compartilhou.push(`${d.files[0].name} | ${d.title}`)
        const vez = window.__compartilhou.length
        if (vez < 3) throw new DOMException('x', vez === 1 ? 'AbortError' : 'NotAllowedError')
      }
    } })
    await n.page.goto(`${BASE}/relatorios/novo`)
    await n.estoque('Coca KS', 5)
    await n.tela.ir('Enviar')
    await n.tela.botao('Salvar e enviar').click()
    await n.esperar('Toque no nome de quem está fechando o caixa.')
    let lista = await n.tela.lista()
    v(db.relatorios.length === 0 && lista.includes('Falta dizer quem está fechando o caixa.') && lista.includes('O fechamento do caixa está vazio.'), 'começou pelo relatório: pede o nome e avisa que o fechamento está vazio')
    await n.quem('Neto').click()
    await n.tela.pergunta.waitFor()
    lista = await n.tela.lista()
    v(lista.includes('Confira antes de enviar') && !lista.includes('Falta dizer quem'), 'com o nome, só pergunta se está certo mandar sem o fechamento')
    await n.tela.botao('Vou corrigir').click()
    await n.tela.resolver('O fechamento do caixa está vazio.')
    await n.tela.parte('Fechamento').waitFor()
    await n.preencher(n.campo('Dinheiro no fechamento'), '300')
    await n.preencher(n.campo('Total LC Sistema'), '300')
    await n.preencher(n.campo('Total de vendas (LC)'), '300')
    await n.tela.ir('Enviar')
    await n.tela.botao('Salvar e enviar').click()
    await n.tela.botao('Está certo, enviar').click()
    await n.esperar('Tudo salvo, mas o PDF ainda não foi enviado.')
    v((await n.situacoes()) === 'Salvo | Salvo | Falta enviar' && db.fechamentos.length === 1 && db.relatorios.length === 1 && db.relatorios[0].fechamento_caixa === 300, 'desistiu de compartilhar: está tudo salvo e continua faltando enviar')
    await n.tela.botao('Enviar o PDF').click()
    await n.esperar('Toque em Enviar o PDF para abrir o WhatsApp.')
    v((await n.tela.situacao('Enviar')) === 'Falta enviar', 'se o celular não abrir a lista de aplicativos, pede mais um toque (sem baixar nem marcar como enviado)')
    await n.tela.botao('Enviar o PDF').click()
    await n.esperar('Tudo salvo e PDF enviado às 00:40.')
    const nomes = await n.page.evaluate(() => window.__compartilhou)
    v((await n.tela.situacao('Enviar')) === 'Enviado' && n.baixados() === 0 && nomes.length === 3 && nomes.every((x) => x.startsWith('Mapa-Burger_relatorio-da-noite_03-11-2026.pdf | ')), 'compartilhou: noite entregue')
    return l
  }

  async function outrosDias() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const f = fech(), r = relat({ consumo_loja_motoboys: [{ pessoa: 'Carlos', item: 'Coca', valor: 6 }] })
    const antigo = relat({ data: ANTIGA })
    db.fechamentos.push(f, fech({ data: ANTIGA })); db.relatorios.push(r, antigo)
    const n = await aparelho(db)
    await n.esperar('Fechamento e relatório salvos. Falta enviar o PDF.')
    v(/\bbotao-primario\b/.test(await n.page.getByRole('link', { name: /Conferir e enviar/ }).getAttribute('class')), 'tudo salvo e não enviado: no início, o próximo passo (laranja) é enviar')
    // Os registros de hoje, abertos pelo Histórico ou por um link antigo, caem na tela da noite.
    await n.page.goto(`${BASE}/fechamento/${f.id}/editar`)
    await n.page.waitForURL(`**/novo?data=${NOITE}`)
    await n.page.goto(`${BASE}/relatorios/${r.id}`)
    await n.page.waitForURL(`**/relatorios/novo?data=${NOITE}`)
    await n.tela.parte('Relatório').waitFor()
    await n.tela.esperarSituacao('Fechamento', 'Salvo'); await n.tela.esperarSituacao('Relatório', 'Salvo')
    v((await n.tela.situacao('Enviar')) === 'Falta enviar' && (await n.page.getByRole('button', { name: /^Consumo dos motoboys/ }).innerText()).includes('R$'), 'no login da noite, o fechamento e o relatório de hoje abrem sempre nas abas')
    // Um dia que já passou abre na tela dele, sem as abas.
    await n.page.goto(`${BASE}/relatorios/${antigo.id}`)
    await n.page.getByRole('heading', { name: 'Relatório da noite de 20/10/2026' }).waitFor()
    await n.esperar('Tudo salvo')
    v((await n.tela.abas.count()) === 0, 'abrir um relatório antigo não mostra as abas')
    // Mandar de novo o PDF de uma noite que passou.
    await n.page.goto(`${BASE}/enviar?data=${ANTIGA}`)
    await n.esperar('Você está na noite de 20/10/2026, não na de hoje.')
    await n.tela.esperarSituacao('Fechamento', 'Salvo')
    v((await n.tela.situacao('Enviar')) === 'Mandar o PDF', 'noite que já passou: não cobra o envio, mas dá para mandar o PDF')
    const antes = JSON.stringify([db.fechamentos, db.relatorios])
    const pdf = await n.pdf(await n.tela.enviar(/^Enviar$/), 'entrega-dia-antigo.pdf')
    v(pdf.includes('20/10/2026') && JSON.stringify([db.fechamentos, db.relatorios]) === antes, 'o PDF do dia antigo sai sem mexer no que está salvo')
    await n.page.getByRole('link', { name: 'Ir para a de hoje' }).click()
    await n.page.waitForFunction(() => document.querySelector('input[type=date]')?.value === '2026-11-03', null, { timeout: 15000 })
    v((await n.tela.aqui()) === 'Fechamento' && !(await n.texto()).includes('não na de hoje'), '"Ir para a de hoje" volta para a noite em andamento')

    // Preencheu na noite errada: trocar a data leva as duas partes juntas para o outro dia.
    const db2 = criarDb2()
    const t = await aparelho(db2)
    await t.page.goto(`${BASE}/novo`)
    await t.quem('Luciano').click()
    await t.preencher(t.campo('Dinheiro no fechamento'), '123')
    await t.tela.ir('Relatório')
    await t.estoque('Coca KS', 8)
    await t.page.waitForTimeout(1800)
    await t.page.getByLabel('Data', { exact: true }).fill('2026-11-01')
    await t.esperar('Você está na noite de 01/11/2026')
    await t.tela.esperarSituacao('Relatório', 'Preenchendo')
    const ficou = db2.rascunhos.filter((x) => x.chave.includes(NOITE))
    v((await t.tela.situacao('Fechamento')) === 'Preenchendo' && (await t.texto()).includes('Luciano') && ficou.length === 0, 'trocar a data leva junto o fechamento e o relatório preenchidos (e não deixa cópia na noite de hoje)')
    return l
  }

  async function internetLenta() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    db.fechamentos.push(fech({ imagem1: 'data:image/jpeg;base64,/9j/AA', imagem2: 'data:image/jpeg;base64,/9j/BB' }))
    db.relatorios.push(relat({ estoque_quente: { itens: [{ produto: 'Coca KS', quantidade: 3 }] } }))
    db.rascunhos.push({ chave: `mapa-burger-rascunho-envio-do-dia-${NOITE}-noite`, salvo_em: '2026-11-04T03:30:00Z',
      dados: { dia: NOITE, em: '2026-11-04T03:30:00Z', como: 'compartilhado', por: 'Brenner', fechamento: db.fechamentos[0].updated_at, relatorio: db.relatorios[0].updated_at, vales: '' } })
    let lenta = false
    const n = await aparelho(db, { filtro: async (req) => { if (lenta && req.method() === 'GET') await new Promise((r) => setTimeout(r, 700)); return false } })
    await n.esperar('Noite completa: tudo salvo e enviado.')
    lenta = true
    // Tudo o que as abas e a tela disseram, do momento em que abriu até aparecer "Enviado".
    const vistas = new Set()
    await n.page.goto(`${BASE}/enviar`)
    for (const fim = Date.now() + 15000; Date.now() < fim && (await n.situacoes().catch(() => '')) !== 'Salvo | Salvo | Enviado';) {
      if (await n.tela.abas.isVisible()) vistas.add(await n.texto())
      await n.page.waitForTimeout(40)
    }
    await n.esperar('Tudo salvo e PDF enviado às 00:30.')
    const tudo = [...vistas].join('\n')
    v(tudo.includes('Buscando') && !/Falta preencher|Falta enviar|Ainda não tem nada preenchido|Falta só enviar/.test(tudo) && (await n.situacoes()) === 'Salvo | Salvo | Enviado',
      'internet lenta, noite já entregue por outro aparelho: diz que está buscando, e nunca que falta preencher ou enviar')
    v((await n.quem('Brenner').count()) === 0, 'e não pergunta de novo quem está fechando o caixa')

    // O celular só contou as bebidas; o resto foi preenchido no computador. De volta ao celular para copiar
    // a mensagem, o que está guardado nele é só a contagem: o botão espera chegar o resto.
    const db2 = criarDb2()
    let devagar = false
    const c = await aparelho(db2, { preparar: guardaCopia, filtro: async (req) => { if (devagar && req.method() === 'GET') await new Promise((r) => setTimeout(r, 900)); return false } })
    await c.page.goto(`${BASE}/relatorios/novo`)
    await c.estoque('Coca KS', 5)
    await c.page.waitForTimeout(1800) // manda o rascunho para a nuvem
    await c.page.goto('about:blank')
    const pc = await aparelho(db2, { viewport: { width: 1366, height: 768 } })
    await pc.page.goto(`${BASE}/novo`)
    await pc.quem('Diogo').click()
    await pc.preencher(pc.campo('Dinheiro no fechamento'), '410')
    await pc.preencher(pc.campo('Total LC Sistema'), '410')
    await pc.page.waitForTimeout(1800)
    devagar = true
    await c.page.goto(`${BASE}/enviar`)
    await c.tela.botao('Copiar mensagem').waitFor()
    const esperou = (await c.tela.botao('Copiar mensagem').isDisabled()) && (await c.texto()).includes('Buscando tudo o que vai na mensagem...')
    await c.tela.botao('Copiar mensagem').click()
    await c.tela.confirmarSePerguntar(c.page.waitForFunction(() => window.__copiou, null, { timeout: 20000 }), 'copiar')
    const texto = await c.copiado()
    v(esperou && ['Caixa fechado por Diogo', 'Total do caixa: R$ 410,00', '- Coca KS: 5', 'Não contado: Sprite 350ml, Monster Azul, Água S/G 330ml'].every((x) => texto.includes(x)),
      'copiar espera chegar o que foi preenchido no outro aparelho (e a lista de bebidas)')
    return l
  }

  async function foiEmboraSemEnviar() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    db.fechamentos.push(fech({ data: ANTIGA })); db.relatorios.push(relat({ data: ANTIGA }))
    const n = await aparelho(db)
    await n.page.goto(`${BASE}/novo`)
    await n.quem('Diogo').click()
    await n.preencher(n.campo('Dinheiro no fechamento'), '410')
    await n.preencher(n.campo('Total LC Sistema'), '410')
    await n.tela.ir('Relatório')
    await n.estoque('Coca KS', 5)
    await n.page.waitForTimeout(1800)
    await n.page.context().close()

    // No outro dia, em outro aparelho e no login do dono.
    const AVISO = 'Ontem (03/11): a noite foi preenchida, mas não foi salva nem enviada.'
    const amanha = '2026-11-04T22:00:00Z'
    const [caixa, dono] = await Promise.all([aparelho(db, { agora: amanha }), aparelho(db, { agora: amanha, email: 'dono@teste.com' })])
    await Promise.all([caixa.esperar(AVISO), dono.esperar(AVISO)])
    v(!(await dono.texto()).includes('ficou sem fechamento') && (await dono.page.getByRole('button', { name: 'Loja fechada', exact: true }).count()) === 0,
      'foi embora sem enviar: no outro dia, o início (do caixa e do dono) diz que a noite está preenchida, e não que faltou fazer')
    await caixa.shot('87-entrega-ontem-por-terminar', true)
    await caixa.page.getByRole('link', { name: 'Terminar', exact: true }).click()
    await caixa.esperar('Você está na noite de 03/11/2026, não na de hoje.')
    await caixa.tela.esperarSituacao('Relatório', 'Preenchendo')
    await caixa.esperar('1 de 4 contados')
    v((await caixa.tela.aqui()) === 'Enviar' && (await caixa.texto()).includes('Fechado por Diogo'), '"Terminar" abre em Enviar, com tudo o que tinha sido preenchido')
    await caixa.tela.enviar()
    await caixa.esperar('Noite entregue')
    v(db.fechamentos.some((x) => x.data === NOITE && x.responsavel === 'Diogo') && db.relatorios.some((x) => x.data === NOITE && estoqueDe(x, 'Coca KS') === 5), 'e salva na noite certa')
    await caixa.page.goto(`${BASE}/hoje`)
    await caixa.esperar('Para entregar antes de ir embora')
    v(!(await caixa.texto()).includes('Ontem (03/11)'), 'depois de terminar, o aviso some')
    return l
  }

  async function mensagemEscrita() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const n = await aparelho(db)
    // Aqui copia e lê de verdade, como quem cola no WhatsApp.
    await n.page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const colar = async () => (await n.page.evaluate(() => navigator.clipboard.readText())).replace(/\u00a0/g, ' ')
    await n.page.goto(`${BASE}/enviar`)
    await n.tela.botao('Começar pelo fechamento').waitFor()
    v((await n.tela.botao('Copiar mensagem').count()) === 0, 'sem nada preenchido, não tem o que copiar')
    await n.tela.ir('Fechamento')
    await n.quem('Diogo').click()
    await n.preencher(n.campo('Dinheiro de abertura'), '150')
    await n.preencher(n.campo('Dinheiro no fechamento'), '290')
    await n.preencher(n.campo('Total LC Sistema'), '300')
    await n.preencher(n.campo('Total de vendas (LC)'), '300')
    await n.tela.ir('Relatório')
    const secao = (nome) => n.page.getByRole('button', { name: new RegExp(`^${nome}`) })
    await secao('Consumo de funcionários').click()
    await n.page.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await n.page.getByLabel('Funcionário da linha 1').selectOption({ label: 'Pâmela' })
    await n.page.getByLabel('Item da linha 1').fill('X-Burger ')
    await n.preencher(n.campo('Valor da linha 1'), '20')
    await secao('Consumo de funcionários').click()
    await secao('Consumo dos motoboys').click()
    await n.page.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await n.page.getByLabel('Motoboy da linha 1').fill('Carlos')
    await n.page.getByLabel('Item da linha 1').fill('Coca')
    await n.preencher(n.campo('Valor da linha 1'), '6')
    await secao('Sangrias e vales').click()
    await n.page.getByRole('button', { name: 'Adicionar compra', exact: true }).click()
    await n.preencher(n.campo('Valor da compra 1'), '12,50')
    await n.campo('Motivo da compra 1').fill(' gelo  ')
    await n.page.getByRole('button', { name: 'Adicionar compra no PIX', exact: true }).click()
    await n.preencher(n.campo('Valor do PIX 1'), '80')
    await n.campo('Motivo do PIX 1').fill('pão')
    await n.page.getByRole('button', { name: 'Lançar vale', exact: true }).click()
    await n.page.getByRole('group', { name: 'Para quem é o vale?' }).getByRole('button', { name: 'Neto', exact: true }).click()
    await n.preencher(n.campo('Valor do vale'), '20')
    await n.page.getByRole('button', { name: 'Lançar vale', exact: true }).last().click()
    await n.esperar('Vale de Neto (R$ 20,00) lançado')
    await n.estoque('Coca KS', 12)
    await n.estoque('Monster Azul', 0)

    await n.tela.ir('Enviar')
    await n.tela.botao('Copiar mensagem').click()
    await n.tela.pergunta.waitFor()
    const lista = await n.tela.lista()
    v(lista.includes('Confira antes de copiar') && lista.includes('Falta contar no estoque: Sprite 350ml, Água S/G 330ml.') && !/print/i.test(lista), 'copiar pergunta o mesmo que enviar, menos os prints (que não vão na mensagem)')
    await n.tela.botao('Está certo, copiar').click()
    await n.esperar('Mensagem copiada: agora é só colar no WhatsApp.')
    const texto = await colar()
    const esperado = `*MAPA BURGER*
*Relatório da noite*
Terça-feira, 03/11/2026
Caixa fechado por Diogo

*FALTOU R$ 10,00 NO CAIXA*
Total do caixa: R$ 290,00
Total do sistema: R$ 300,00

*Total de vendas: R$ 300,00*
LC: R$ 300,00
Brendi: R$ 0,00

*Dinheiro no caixa*
Abertura: R$ 150,00
Fechamento: R$ 290,00

*Consumo de funcionários: R$ 20,00*
- Pâmela: X-Burger (R$ 20,00)

*Consumo dos motoboys: R$ 6,00*
- Carlos: Coca (R$ 6,00)

*Cortesia a clientes:* nenhuma

*Sangrias e vales: R$ 32,50*
- Compra: gelo (R$ 12,50)
- Vale: Neto (R$ 20,00)

*Compras no PIX do patrão: R$ 80,00*
Não saíram do caixa.
- pão: R$ 80,00

*Estoque de bebidas*
- Coca KS: 12
- Monster Azul: 0 (acabou)
Não contado: Sprite 350ml, Água S/G 330ml`
    v(texto === esperado, texto === esperado ? 'o que se cola no WhatsApp é o relatório inteiro, escrito' : `a mensagem saiu diferente:\n${texto}`)
    await n.esperar('Fechamento e relatório salvos.')
    v(db.fechamentos.length === 1 && estoqueDe(db.relatorios[0], 'Coca KS') === 12 && (await n.situacoes()) === 'Salvo | Salvo | Falta enviar' && n.baixados() === 0, 'copiar também salva a noite; o PDF continua por enviar')
    v(db.relatorios[0].sangrias[0].motivo === 'gelo' && !(await n.texto()).includes('A mensagem mudou'), 'e o que foi salvo é o mesmo que foi copiado')
    await n.page.getByRole('button', { name: /^Mensagem para o WhatsApp/ }).click()
    v((await n.texto()).includes('Sangrias e vales: R$ 32,50\n- Compra: gelo (R$ 12,50)'), 'e dá para ver na tela como a mensagem fica')
    await n.shot('99-mensagem-copiada', true)

    // Lembrou de mais uma coisa depois de copiar.
    await n.tela.ir('Relatório')
    await n.estoque('Coca KS', 15)
    await n.tela.ir('Enviar')
    await n.esperar('A mensagem mudou depois de copiar: copie de novo.')
    await n.tela.botao('Copiar de novo').click()
    await n.esperar('Mensagem copiada: agora é só colar no WhatsApp.')
    v((await colar()) === esperado.replace('KS: 12', 'KS: 15') && db.relatorios.length === 1 && estoqueDe(db.relatorios[0], 'Coca KS') === 15, 'mudou alguma coisa: avisa, e copiar de novo já leva a correção (sem perguntar tudo outra vez)')
    await n.pdf(await n.tela.enviar(/^Enviar$/), 'entrega-e-mensagem.pdf')
    await n.esperar('Bom descanso!')
    v((await n.tela.situacao('Enviar')) === 'Enviado' && !(await n.texto()).includes('Quer mandar também'), 'depois manda o PDF, e a noite fica entregue')
    // Em outra hora, já com tudo entregue: copia direto, sem perguntar nada.
    await n.page.reload()
    await n.esperar('Quer mandar também o relatório escrito?')
    await n.tela.esperarSituacao('Relatório', 'Salvo')
    await n.tela.botao('Copiar mensagem').click()
    await n.esperar('Mensagem copiada: agora é só colar no WhatsApp.')
    v((await n.tela.situacao('Enviar')) === 'Enviado' && !(await n.texto()).includes('Quer mandar também'), 'com a noite entregue, copia direto e ela continua entregue')

    // Navegador antigo, sem o jeito novo de copiar.
    const velho = await aparelho(db, { preparar: () => { Object.defineProperty(navigator, 'clipboard', { value: undefined }) } })
    await velho.page.goto(`${BASE}/enviar`)
    await velho.esperar('Noite entregue')
    await velho.tela.esperarSituacao('Relatório', 'Salvo')
    await n.page.evaluate(() => navigator.clipboard.writeText('outra coisa'))
    await velho.tela.botao('Copiar mensagem').click()
    await velho.esperar('Mensagem copiada: agora é só colar no WhatsApp.')
    v((await colar()) === esperado.replace('KS: 12', 'KS: 15'), 'navegador antigo: copia do mesmo jeito')
    return l
  }

  async function copiarDeuErrado() {
    const l = []; const v = (c, m) => l.push([c, m])
    const fotos = { imagem1: 'data:image/jpeg;base64,/9j/AA', imagem2: 'data:image/jpeg;base64,/9j/BB' }
    const contado = { estoque_quente: { itens: ['Coca KS', 'Sprite 350ml', 'Monster Azul', 'Água S/G 330ml'].map((produto) => ({ produto, quantidade: 3 })) } }

    // O navegador não deixa copiar de jeito nenhum: o texto aparece para copiar na mão.
    const db = criarDb2(); db.fechamentos.push(fech(fotos)); db.relatorios.push(relat(contado))
    const n = await aparelho(db, { preparar: () => { navigator.clipboard.writeText = async () => { throw new DOMException('x', 'NotAllowedError') }; document.execCommand = () => false } })
    await n.page.goto(`${BASE}/enviar`)
    await n.tela.esperarSituacao('Relatório', 'Salvo')
    await n.tela.botao('Copiar mensagem').click()
    await n.esperar('Não deu para copiar: copie do texto aqui em cima.')
    const campo = n.page.getByLabel('Mensagem para copiar')
    await campo.click()
    v(await campo.evaluate((t) => t.value.startsWith('*MAPA BURGER*') && t.selectionStart === 0 && t.selectionEnd === t.value.length), 'navegador que não deixa copiar: mostra o texto, e um toque já seleciona tudo')
    await n.shot('99-mensagem-nao-copiou')

    // Copiou, mas a internet caiu na hora de salvar. E antes disso, os vales do dia não chegavam.
    const db2 = criarDb2()
    let semVales = true, semSalvar = true
    const r = await aparelho(db2, { preparar: guardaCopia, filtro: (req, url) => (semVales && url.pathname.endsWith('/vales')) || (semSalvar && req.method() !== 'GET' && /\/(fechamentos|relatorios)$/.test(url.pathname)) })
    await r.page.goto(`${BASE}/novo`)
    await r.quem('Neto').click()
    await r.preencher(r.campo('Dinheiro no fechamento'), '300')
    await r.preencher(r.campo('Total LC Sistema'), '300')
    await r.preencher(r.campo('Total de vendas (LC)'), '300')
    await r.tela.ir('Relatório')
    await r.estoque('Coca KS', 4)
    await r.tela.ir('Enviar')
    await r.tela.botao('Copiar mensagem').click()
    await r.tela.botao('Está certo, copiar').click()
    await r.esperar('Não consegui buscar os vales do dia, e eles vão na mensagem.')
    v((await r.copiado()) === '' && db2.fechamentos.length === 0, 'sem saber os vales do dia, não copia uma mensagem errada')
    semVales = false
    await r.page.waitForResponse((x) => x.url().includes('/vales') && x.ok(), { timeout: 25000 })
    await r.page.waitForTimeout(200)
    await r.tela.botao('Copiar mensagem').click()
    await r.tela.confirmarSePerguntar(r.esperar('A mensagem foi copiada, mas não deu para salvar tudo.'), 'copiar')
    v((await r.copiado()).includes('- Coca KS: 4') && db2.fechamentos.length === 0 && (await r.situacoes()) === 'Preenchendo | Preenchendo | Falta enviar', 'copiou e não conseguiu salvar: diz as duas coisas')
    semSalvar = false
    await r.tela.botao('Copiar de novo').click()
    await r.esperar('Fechamento e relatório salvos.')
    v(db2.fechamentos.length === 1 && db2.relatorios.length === 1 && (await r.texto()).includes('Mensagem copiada'), 'tentando de novo: copia e salva')
    return l
  }

  async function mensagemDoRelatorioSalvo() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const antigo = relat({ data: ANTIGA, consumo_loja_motoboys: [{ pessoa: 'Carlos', item: 'Coca', valor: 6 }] })
    const manha = relat({ data: ANTIGA, turno: 'manha', responsavel: null, marmitas: [], quantidade_vendida: 41, estragou: ['2 pães'], fechamento_caixa: 90 })
    db.fechamentos.push(fech({ data: ANTIGA })); db.relatorios.push(antigo, manha)
    const antes = JSON.stringify(db.relatorios)
    const d = await aparelho(db, { preparar: guardaCopia, email: 'dono@teste.com', viewport: { width: 1280, height: 900 } })
    const copiada = () => d.esperar('Mensagem copiada: agora é só colar no WhatsApp.')
    const botao = (nome) => d.page.getByRole('button', { name: nome, exact: true })
    await d.page.goto(`${BASE}/relatorios/${antigo.id}`)
    await d.page.getByRole('button', { name: /^Mensagem para o WhatsApp/ }).waitFor()
    await botao('Copiar mensagem').click()
    await copiada()
    let texto = await d.copiado()
    v(texto.startsWith('*MAPA BURGER*\n*Relatório da noite*\nTerça-feira, 20/10/2026\nCaixa fechado por Brenner\n\n*CAIXA FECHOU CERTINHO*\n') && texto.includes('- Carlos: Coca (R$ 6,00)') && JSON.stringify(db.relatorios) === antes,
      'dono: no relatório salvo de outro dia também dá para copiar (sem mexer no que está salvo)')
    await d.page.getByRole('button', { name: /^Cortesia a clientes/ }).click()
    await botao('Adicionar').click()
    await d.page.getByLabel('Cliente da linha 1').fill('Dona Maria')
    await d.preencher(d.campo('Valor da linha 1'), '12')
    await d.esperar('A mensagem mudou depois de copiar: copie de novo.')
    await botao('Copiar de novo').click()
    await d.esperar('Relatório salvo.')
    await copiada()
    v((await d.copiado()).includes('*Cortesia a clientes: R$ 12,00*\n- Dona Maria: R$ 12,00') && db.relatorios[0].cortesia_clientes[0]?.pessoa === 'Dona Maria', 'mudou alguma coisa: copiar de novo leva a mudança e salva')
    texto = await d.copiado()
    await d.page.getByRole('button', { name: /^Sangrias e vales/ }).click()
    await botao('Adicionar compra').click()
    await d.preencher(d.campo('Valor da compra 1'), '9')
    await botao('Copiar de novo').click()
    await d.esperar('Toda sangria (compra, pagamento ou PIX) com valor precisa ter um motivo escrito.')
    v((await d.copiado()) === texto && db.relatorios[0].sangrias.length === 0, 'com sangria sem motivo, não copia nem salva')
    await d.shot('99-mensagem-relatorio-salvo')
    await d.page.goto(`${BASE}/relatorios/${manha.id}`)
    await d.page.getByRole('heading', { name: 'Relatório da manhã de 20/10/2026' }).waitFor()
    await d.page.getByRole('button', { name: /^Mensagem para o WhatsApp/ }).waitFor()
    await botao('Copiar mensagem').click()
    await copiada()
    texto = await d.copiado()
    v(['*Relatório do dia*', '*SEM FECHAMENTO DE CAIXA*', 'Abertura: R$ 150,00\nFechamento: R$ 90,00', '*Marmitas vendidas: 41*', '*Estragou*\n- 2 pães'].every((x) => texto.includes(x)), 'dia antigo da manhã: leva as marmitas e o que estragou')
    return l
  }

  const partes = [['Fechamento e relatório ao mesmo tempo, às 00h40', osDoisAoMesmoTempo], ['Não conseguiu salvar', naoSalvou], ['Começando pelo relatório, e compartilhar pelo celular', relatorioPrimeiroECompartilhar], ['Outros dias', outrosDias], ['Internet lenta ao abrir', internetLenta], ['Foi embora sem enviar', foiEmboraSemEnviar],
    ['Relatório escrito, para copiar e colar', mensagemEscrita], ['Copiar deu errado', copiarDeuErrado], ['Copiar de um relatório salvo', mensagemDoRelatorioSalvo]]
  const resultados = await Promise.all(partes.map(([, f]) => f().catch((e) => [[false, `parou: ${e.stack}`]])))
  partes.forEach(([titulo], i) => { console.log(`${i + 1}. ${titulo}`); resultados[i].forEach(([c, m]) => ok(c, m)) })
  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK')
  process.exit(falhas ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
