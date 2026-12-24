// Entrega da noite: a mesma pessoa faz o fechamento, o relatório e manda o PDF, em seguida, antes de ir
// embora (às vezes já passou da meia-noite). As partes são independentes (cada uma com o seu banco) e rodam juntas.
const { execSync } = require('child_process')
const { chromium } = require('playwright')
const { criarDb2, handle2, uid } = require('./simulacao.cjs')
const SHOTS = process.argv[2], BASE = process.env.BASE_URL || 'http://localhost:4173'
let falhas = 0
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++ }
const NOITE = '2026-11-03'
const LC = 'Print monitor LC', BRENDI = 'Print resumo Brendi'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

const fech = (extra = {}) => ({ id: uid(), created_at: `${NOITE}T23:00:00Z`, data: NOITE, turno: 'noite', dinheiro_abertura: 150, dinheiro_fechamento: 300, pix_lc: 0, debito_lc: 0, credito_lc: 0, consumo_loja: 0, a_prazo: 0, ticket: 0,
  pix_brendi: 0, debito_brendi: 0, credito_brendi: 0, credito_online_brendi: 0, dinheiro_brendi: 0, total_lc: 300, total_brendi: 0, total_caixa: 300, total_lc_sistema: 300, total_sistema: 300, total_vendas_lc: 300,
  diferenca_original: 0, ajuste_tipo: null, ajuste_valor: 0, ajuste_aplicado: 0, diferenca_final: 0, status: 'fechou', observacoes: null, marmitas: [], responsavel: 'Brenner', imagem1: null, imagem2: null, ...extra })
const relat = (extra = {}) => ({ id: uid(), data: NOITE, turno: 'noite', created_at: '', updated_at: '', abertura_caixa: 0, fechamento_caixa: 0, quantidade_vendida: 0, estragou: [], funcionarios_que_comeram: [],
  consumo_loja_mensal: [], consumo_loja_motoboys: [], cortesia_clientes: [], sangrias: [], estoque_quente: { itens: [] }, imagem1: null, imagem2: null, responsavel: 'Brenner', ...extra })

;(async () => {
  const browser = await chromium.launch()
  const erros = []

  // 04/11 00:40 em Belém: a loja já fechou, mas a noite ainda é a de 03/11.
  async function celular(db, { filtro, preparar } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Belem', acceptDownloads: true })
    await context.clock.setFixedTime(new Date('2026-11-04T03:40:00Z'))
    if (preparar) await context.addInitScript(preparar)
    await context.route('http://supabase.test/**', async (route) => {
      const req = route.request(); const url = new URL(req.url())
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (filtro?.(req, url)) return route.fulfill({ status: 500, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'fora do ar' }) })
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null } catch { body = null }
      db.sessaoEmail = 'noite@teste.com'
      const r = handle2(db, req.method(), url.pathname, [...url.searchParams.entries()], body, (req.headers()['accept'] || '').includes('vnd.pgrst.object'))
      await route.fulfill({ status: r.status, contentType: 'application/json', headers: cors, body: r.body === null ? '' : JSON.stringify(r.body) })
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => erros.push(e.message))
    let baixados = 0
    page.on('download', () => baixados++)
    const a = {
      page,
      baixados: () => baixados,
      texto: async () => (await page.locator('body').innerText()).replace(/\u00a0/g, ' '),
      esperar: (t, timeout = 20000) => page.waitForFunction((x) => document.body.innerText.replace(/\u00a0/g, ' ').includes(x), t, { timeout }),
      campo: (nome) => page.getByRole('textbox', { name: nome, exact: true }),
      preencher: async (loc, v) => { await loc.fill(v); await loc.press('Tab') },
      botao: (nome) => page.getByRole('button', { name: nome, exact: true }),
      entrega: page.getByRole('region', { name: 'Entrega da noite' }),
      passo: () => page.getByRole('region', { name: 'Entrega da noite' }).locator('[aria-current="step"]').allInnerTexts().then((l) => l.map((t) => t.replace(/\d|\n/g, '').trim()).join()),
      laranja: async (nome) => /\bbg-marca-700\b/.test(await page.getByRole('button', { name: nome, exact: true }).getAttribute('class')),
      noTopo: () => page.waitForFunction(() => window.scrollY === 0, null, { timeout: 5000 }).then(() => true, () => false),
      shot: (nome, tudo = false) => page.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: tudo }),
      pdf: async (arquivo) => {
        const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('button', { name: 'PDF WhatsApp', exact: true }).click()])
        await d.saveAs(`${SHOTS}/${arquivo}`)
        return execSync(`pdftotext -layout ${SHOTS}/${arquivo} -`).toString().replace(/\u00a0/g, ' ')
      },
    }
    await page.goto(`${BASE}/hoje`)
    await page.getByLabel('E-mail').fill('noite@teste.com'); await page.getByLabel('Senha', { exact: true }).fill('senha-noite-123')
    await page.getByRole('button', { name: /Entrar/ }).click()
    await page.getByRole('navigation', { name: 'Navegação principal' }).waitFor()
    return a
  }

  async function caminhoInteiro() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    const n = await celular(db)
    await n.esperar('Para entregar antes de ir embora: o fechamento e, em seguida, o relatório.')
    v((await n.texto()).includes('NOITE DE 03/11'), 'início, às 00h40: diz o que entregar antes de ir embora (noite de 03/11)')
    await n.shot('95-inicio-falta-tudo')
    await n.page.getByRole('link', { name: /Fazer o fechamento da noite/ }).click()
    await n.entrega.waitFor()
    v((await n.passo()) === 'Fechamento' && (await n.entrega.innerText()).includes('o relatório abre sozinho'), 'fechamento: mostra que é o passo 1 de 3')
    await n.shot('96-passo-1')
    await n.page.getByRole('group', { name: 'Quem está fechando o caixa?' }).getByRole('button', { name: 'Diogo', exact: true }).click()
    await n.preencher(n.campo('Dinheiro no fechamento'), '290')
    await n.preencher(n.campo('Total LC Sistema'), '300')
    await n.preencher(n.campo('Total de vendas (LC)'), '300')
    await n.page.getByLabel(`Escolher ${LC} da galeria`).setInputFiles({ name: 'lc.png', mimeType: 'image/png', buffer: PNG })
    await n.page.getByAltText(LC, { exact: true }).waitFor()
    const recibo = n.page.waitForEvent('download', { timeout: 20000 })
    await n.botao('Salvar e ir para o relatório').click()
    const confirmar = n.botao('Está certo, salvar')
    await Promise.race([recibo, confirmar.waitFor()])
    if (await confirmar.isVisible()) await confirmar.click()
    v((await recibo).suggestedFilename() === `fechamento_${NOITE}_noite.pdf`, 'ao salvar, o recibo é baixado')
    await n.page.waitForURL(`**/relatorios/novo?data=${NOITE}`)
    await n.esperar('Fechamento salvo. FALTOU DINHEIRO R$ 10,00. O recibo foi baixado.')
    await n.esperar('Feito por Diogo, que fechou o caixa.')
    v((await n.passo()) === 'Relatório' && (await n.noTopo()), 'e o relatório da mesma noite abre sozinho, no topo, com o resultado do caixa e no nome do Diogo')
    v((await n.laranja('Salvar')) && !(await n.laranja('PDF WhatsApp')), 'botão laranja = próximo passo: Salvar')
    await n.shot('97-passo-2')
    await n.page.reload()
    await n.esperar('Agora o relatório')
    v(!(await n.texto()).includes('Fechamento salvo.') && (await n.passo()) === 'Relatório', 'recarregar a página não repete o "Fechamento salvo", mas o passo continua')

    await n.page.getByRole('button', { name: /^Estoque quente/ }).click()
    await n.preencher(n.page.getByLabel('Quantidade de Coca KS'), '12')
    await n.botao('Salvar').click()
    await n.esperar('Relatório salvo.')
    await n.esperar('Falta mandar: toque em PDF WhatsApp')
    v((await n.passo()) === 'Enviar' && (await n.noTopo()) && (await n.laranja('PDF WhatsApp')) && !(await n.laranja('Salvar')), 'relatório salvo: falta mandar, e o laranja passa para o PDF WhatsApp')
    v((await n.entrega.innerText()).includes(`Sem ${BRENDI}.`) && !(await n.entrega.innerText()).includes(LC), 'avisa que ficou sem o print do Brendi (só ele)')
    await n.shot('98-passo-3')

    // Coloca o print que faltou e volta sozinho para o relatório.
    await n.page.getByRole('link', { name: 'Colocar no fechamento' }).click()
    await n.page.waitForURL(/\/fechamento\/.*\/editar/)
    await n.page.getByLabel(`Escolher ${BRENDI} da galeria`).setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG })
    await n.page.getByAltText(BRENDI, { exact: true }).waitFor()
    await n.botao('Salvar alterações').click()
    if (await confirmar.waitFor({ timeout: 1500 }).then(() => true, () => false)) await confirmar.click()
    await n.page.waitForURL(`**/relatorios/${db.relatorios[0].id}`)
    await n.esperar('Alterações do fechamento salvas.')
    await n.page.waitForFunction((t) => !document.querySelector('[aria-label="Entrega da noite"]').innerText.includes(t), 'Sem Print')
    v((await n.passo()) === 'Enviar', 'colocar o print no fechamento volta direto para o relatório, sem o aviso')
    const pdf = await n.pdf('entrega.pdf')
    await n.esperar('Bom descanso!')
    v(pdf.includes(LC) && pdf.includes(BRENDI) && /FALTOU/i.test(pdf) && (await n.passo()) === '' && (await n.noTopo()) && !(await n.entrega.innerText()).includes('Alterações do fechamento'), 'PDF com os dois prints; no fim diz que a noite está pronta')
    await n.shot('99-noite-entregue')
    await n.page.goto(`${BASE}/hoje`)
    await n.esperar('Noite completa: fechamento e relatório salvos.')
    v(db.fechamentos.length === 1 && db.relatorios.length === 1 && db.relatorios[0].data === NOITE && db.relatorios[0].responsavel === 'Diogo', 'início: noite completa. Tudo gravado em 03/11, no nome do Diogo')
    return l
  }

  async function esqueceuDeSalvar() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    let caiu = true
    db.fechamentos.push(fech())
    const n = await celular(db, { filtro: (req, url) => caiu && url.pathname.endsWith('/relatorios') && ['POST', 'PATCH'].includes(req.method()) })
    await n.esperar('Falta o relatório para entregar a noite.')
    const cartao = n.page.getByRole('link', { name: /Fazer o relatório da noite/ })
    v(/\bbg-marca-700\b/.test(await cartao.getAttribute('class')), 'só com o fechamento, o relatório fica em laranja no início')
    await n.shot('95b-inicio-falta-relatorio')
    await cartao.click()
    await n.esperar('Feito por Brenner')
    await n.page.getByRole('button', { name: /^Estoque quente/ }).click()
    await n.preencher(n.page.getByLabel('Quantidade de Coca KS'), '7')
    await n.botao('PDF WhatsApp').click()
    await n.page.getByRole('alert').first().waitFor()
    v(n.baixados() === 0 && db.relatorios.length === 0, 'se o relatório não conseguir salvar, o PDF não sai (avisa o erro)')
    caiu = false
    const pdf = await n.pdf('entrega-sem-salvar.pdf')
    await n.esperar('Relatório salvo. PDF baixado.')
    v(db.relatorios.length === 1 && db.relatorios[0].estoque_quente.itens.some((i) => i.produto === 'Coca KS' && i.quantidade === 7) && /Coca KS\s+7/.test(pdf), 'tocou em PDF WhatsApp sem salvar: salva sozinho e o PDF sai igual ao que ficou no sistema')
    // Mudou depois de mandar: volta para "Salvar" e pede para mandar de novo.
    await n.preencher(n.page.getByLabel('Quantidade de Coca KS'), '9')
    await n.esperar('Tem alteração que ainda não foi salva.')
    v((await n.passo()) === 'Relatório' && (await n.laranja('Salvar')), 'mudou depois de mandar: avisa que não está salvo e pede para mandar de novo')
    await n.botao('Salvar').click()
    await n.esperar('Falta mandar')
    v(db.relatorios.length === 1 && db.relatorios[0].estoque_quente.itens.some((i) => i.quantidade === 9), 'salva no mesmo relatório')
    return l
  }

  async function relatorioPrimeiro() {
    const l = []; const v = (c, m) => l.push([c, m])
    const db = criarDb2()
    db.fechamentos.push(fech({ data: '2026-10-20' })); db.relatorios.push(relat({ data: '2026-10-20' }))
    // Celular que compartilha (abre a lista de aplicativos). A primeira vez a pessoa desiste.
    const n = await celular(db, { preparar: () => {
      window.__compartilhou = []
      navigator.canShare = () => true
      navigator.share = async (d) => { window.__compartilhou.push(d.files[0].name); if (window.__compartilhou.length === 1) throw new DOMException('x', 'AbortError') }
    } })
    await n.page.goto(`${BASE}/relatorios/novo`)
    await n.botao('PDF WhatsApp').click()
    await n.esperar('Toque no nome de quem está fazendo o relatório')
    v(db.relatorios.length === 1 && n.baixados() === 0, 'sem fechamento e sem nome: pede o nome antes de salvar e mandar')
    await n.page.getByRole('group', { name: 'Quem está fazendo o relatório?' }).getByRole('button', { name: 'Neto', exact: true }).click()
    await n.botao('Salvar').click()
    await n.esperar('Ainda falta o fechamento do caixa desta noite.')
    v(await n.page.getByRole('link', { name: 'Fazer agora' }).getAttribute('href') === `/novo?data=${NOITE}`, 'relatório feito antes do fechamento: avisa que falta o fechamento e leva até ele')
    db.fechamentos.push(fech({ responsavel: 'Neto' }))
    await n.page.reload()
    await n.botao('PDF WhatsApp').click()
    await n.page.waitForFunction(() => window.__compartilhou.length === 1)
    await n.page.waitForTimeout(300)
    v((await n.passo()) === 'Enviar', 'desistiu de compartilhar: continua faltando mandar')
    await n.botao('PDF WhatsApp').click()
    await n.esperar('PDF enviado para o aplicativo que você escolheu.')
    v((await n.passo()) === '' && n.baixados() === 0, 'compartilhou: os três passos ficam feitos')
    await n.page.goto(`${BASE}/relatorios/${db.relatorios[0].id}`)
    await n.page.getByRole('heading', { name: 'Relatório da noite de 20/10/2026' }).waitFor()
    await n.esperar('Tudo salvo')
    v((await n.entrega.count()) === 0, 'abrir um relatório antigo não mostra os passos')
    return l
  }

  const partes = [['Do fechamento ao WhatsApp, às 00h40', caminhoInteiro], ['Mandar sem ter salvado', esqueceuDeSalvar], ['Relatório antes do fechamento, compartilhar e dias antigos', relatorioPrimeiro]]
  const resultados = await Promise.all(partes.map(([, f]) => f().catch((e) => [[false, `parou: ${e.stack}`]])))
  partes.forEach(([titulo], i) => { console.log(`${i + 1}. ${titulo}`); resultados[i].forEach(([c, m]) => ok(c, m)) })
  ok(erros.length === 0, 'sem erros de JavaScript: ' + (erros.join(' | ') || 'nenhum'))
  await browser.close()
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK')
  process.exit(falhas ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
