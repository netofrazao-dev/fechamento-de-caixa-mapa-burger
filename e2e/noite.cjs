// Jeitos de andar na tela da noite (abas Fechamento, Relatório e Enviar), usados pelos roteiros.
// As três partes ficam montadas juntas: só a da aba aberta aparece. Por isso os roteiros procuram
// pelo que está na tela (getByRole já ignora o que está escondido) ou dentro de uma parte.

/** O que dá para fazer na tela da noite aberta em `page`. */
function telaDaNoite(page) {
  const abas = page.getByRole('navigation', { name: 'Entrega da noite' })
  const parte = (nome) => page.getByRole('region', { name: nome, exact: true })
  const botao = (nome) => page.getByRole('button', { name: nome, exact: true })
  const aba = (nome) => abas.getByRole('link', { name: new RegExp(`^${nome}`) })
  const texto = async (loc) => (await loc.innerText()).replace(/\u00a0/g, ' ')
  /** A pergunta "Está tudo certo assim?", quando tem algo para conferir antes de salvar. */
  const pergunta = page.getByRole('group', { name: 'Está tudo certo assim?' })

  const n = {
    abas, parte, botao, pergunta,
    /** Troca de aba e espera ela aparecer. */
    async ir(nome) {
      await aba(nome).click()
      await parte(nome).waitFor()
    },
    /** Em qual aba está. */
    aqui: async () => (await abas.locator('[aria-current="step"]').innerText()).replace(/\d/g, '').trim().split('\n')[0],
    /** O que aparece embaixo do nome da aba: "Preenchendo", "Salvo", "Falta enviar"... */
    situacao: async (nome) => (await aba(nome).innerText()).trim().split('\n').at(-1),
    esperarSituacao: (nome, situacao, timeout = 20000) => aba(nome).filter({ hasText: situacao }).waitFor({ timeout }),
    /** A lista do que falta ou precisa conferir (aba Enviar). */
    lista: async () => texto(page.getByRole('region', { name: 'Enviar', exact: true }).locator('section').first()),
    /** Coloca uma foto num dos dois prints da aba aberta. */
    colocarPrint: (nome, foto) => page.locator('[role="region"]:not([hidden])').getByLabel(`Escolher ${nome} da galeria`).setInputFiles(foto),
    print: (nome) => page.getByAltText(nome, { exact: true }).filter({ visible: true }),
    /** O botão ao lado de um item da lista (leva até o lugar dele): "Arrumar", "Conferir", "Colocar"... */
    resolver: (texto) => page.getByRole('listitem').filter({ hasText: texto }).getByRole('button').click(),
    /** Botão de "Outras opções" (o nome vem com a explicação embaixo). */
    opcao: (nome) => page.getByRole('button', { name: new RegExp(`^${nome}`) }),
    /** Espera `fim`; se antes disso perguntar "Está tudo certo assim?", confirma. Diz se perguntou. */
    async confirmarSePerguntar(fim, acao) {
      const sim = botao(`Está certo, ${acao}`)
      await Promise.race([fim, sim.waitFor()])
      const perguntou = await sim.isVisible()
      if (perguntou) await sim.click()
      return { resultado: await fim, perguntou }
    },
    /** "Só salvar": grava o que foi preenchido, sem enviar. A mensagem diz o que foi salvo. */
    async soSalvar(mensagem) {
      if ((await n.aqui()) !== 'Enviar') await n.ir('Enviar')
      const salvou = page.getByRole('status').filter({ hasText: mensagem }).filter({ hasText: 'toque em Enviar' }).waitFor({ timeout: 20000 })
      await n.opcao('Só salvar').click()
      return n.confirmarSePerguntar(salvou, 'salvar')
    },
    /** O botão laranja: salva o que falta e baixa o PDF. Devolve o arquivo baixado. */
    async enviar(botaoDeEnviar = /^(Salvar e enviar|Enviar|Enviar de novo|Enviar o PDF)$/) {
      if ((await n.aqui()) !== 'Enviar') await n.ir('Enviar')
      const baixou = page.waitForEvent('download', { timeout: 20000 })
      await page.getByRole('button', { name: botaoDeEnviar }).click()
      return (await n.confirmarSePerguntar(baixou, 'enviar')).resultado
    },
  }
  return n
}

module.exports = { telaDaNoite }
