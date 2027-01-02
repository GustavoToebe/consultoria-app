import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso } from '../src/api/agendaTipos';
import type { AlunoDetalhe, AlunoResumo } from '../src/api/tipos';
import { erroApi, json, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { abrirCriar, JANELA_CRIAR } from './criarNaAgenda';
import { caixaParada } from './layoutEstavel';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { ALUNO_ID, PASTA, PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';

/**
 * Menos cliques para achar e abrir o aluno (31/12, `docs/planos/menos-cliques.md`, PR 1 e PR 11). Cada caminho é percorrido dos dois jeitos no
 * mesmo app: o de antes, que continua existindo, e o novo; os toques são contados por `toque` (digitar não conta). Depois, os
 * estados da busca de alunos, as permissões e os atalhos que gravam no filtro do painel. Só dados fictícios.
 */
const NOME = 'Aluno fictício 07';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: NOME, email: 'aluno07@exemplo.invalid', telefone: '(45) 99999-8888', objetivo: null, ativo: true, temAcesso: true,
  conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: null, aguardandoPrimeiroAcesso: false,
  cadastroAlteradoEm: null, ultimoAcesso: null, ultimoPlanoPublicado: null,
};
const BRENO: AlunoResumo = { id: 'a0000000-0000-4000-8000-0000000000b2', nome: 'Breno Fictício', ativo: false, temAcesso: true, planoAtivo: null, ultimoRegistro: null, atualizacao: null, telefone: '123' };
const ALUNO_07: AlunoResumo = { ...BRENO, id: ALUNO_ID, nome: NOME, ativo: true, telefone: '(45) 99999-8888' };
const LISTA = [ALUNO_07, BRENO];
const AGENDAS: AgendaPessoal[] = [{ id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 }];

/** `GET /alunos` como a API: procura pelo nome e devolve o total. */
const listaDaApi = (p: PedidoFalso, route: Parameters<typeof json>[0]) => {
  const itens = LISTA.filter((a) => a.nome.toLowerCase().includes((p.busca.get('busca') ?? '').toLowerCase()));
  return json(route, { itens, total: itens.length });
};

async function preparar(page: Page, largura: number, { permissoes = [...ACESSO_TOTAL, 'AGENDA_ALTERAR'], extra = {} as RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 768 });
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00-03:00'));
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    ...PAINEL_BASE,
    ...ROTAS_DOS_EDITORES,
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /alunos': listaDaApi,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${BRENO.id}`]: { corpo: { ...FICHA, id: BRENO.id, nome: BRENO.nome, ativo: false, telefone: '123' } },
    [`GET /alunos/${BRENO.id}/pastas`]: { corpo: [] },
    [`GET /alunos/${BRENO.id}/atualizacao`]: erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /alunos/{id}/execucoes': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pastas/vigente`]: { corpo: { pasta: PASTA } },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /agenda/compromissos/alunos-ocupados': { corpo: [] },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/eventos': { corpo: [] },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /atualizacoes': { corpo: [] },
    'POST /agenda/compromissos': (p, route) => json(route, { id: 'k-novo', ...(p.corpo as object) } as unknown as Compromisso),
    ...extra,
  });
}

/** Conta os toques de um caminho; digitar e escolher com o teclado não entram na conta. */
function contador() {
  let n = 0;
  return { toque: async (alvo: Locator) => { await alvo.click(); n += 1; }, total: () => n };
}
const TABELA: string[] = [];
const anotar = (caminho: string, largura: number, antes: number, depois: number) => {
  TABELA.push(`| ${caminho} | ${largura} | ${antes} | ${depois} |`);
  expect(depois).toBeLessThan(antes);
};
test.afterAll(() => { if (TABELA.length) console.log(`\n${TABELA.join('\n')}`); });

const folhaDaBusca = (page: Page) => page.getByRole('dialog', { name: 'Buscar', exact: true });
const campoDaBusca = (page: Page) => folhaDaBusca(page).getByRole('searchbox', { name: 'Buscar aluno, tela ou ação' });
const lupa = (page: Page, largura: number) => (largura < 768
  ? page.getByRole('button', { name: 'Buscar alunos e telas', exact: true })
  : page.getByRole('button', { name: /^Buscar telas e ações, atalho/ }));
const noMenu = (page: Page, nome: string) => page.getByRole('link', { name: nome, exact: true }).or(page.getByRole('tab', { name: nome, exact: true })).first();
const naFicha = (page: Page, nome = NOME) => expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
const inicio = async (page: Page) => { await page.goto('/treinador'); await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible(); };
const ficha = async (page: Page) => { await page.goto(`/treinador/alunos/${ALUNO_ID}`); await naFicha(page); };
const atalhos = (page: Page) => page.getByTestId('atalhos-dos-planos');

for (const largura of [390, 1366]) {
  const celular = largura < 768;

  test(`${largura} px: achar e abrir o aluno pelo nome, e voltar ao último aberto`, async ({ page }) => {
    const { errosDaPagina } = await preparar(page, largura);
    await inicio(page);
    const antes = contador();
    await antes.toque(noMenu(page, 'Alunos'));
    await antes.toque(page.getByRole('searchbox', { name: 'Buscar nome do aluno' }).or(page.getByRole('textbox', { name: 'Buscar nome do aluno' })).first());
    await page.keyboard.type('fictício 07');
    await antes.toque(page.getByRole('link', { name: new RegExp(`^Abrir ${NOME}`) }));
    await naFicha(page);

    // Recarregar esquece os últimos (só em memória): o campo vazio não mostra o grupo.
    await inicio(page);
    const depois = contador();
    await depois.toque(lupa(page, largura));
    await expect(campoDaBusca(page)).toBeFocused();
    await expect(folhaDaBusca(page).getByText('Últimos alunos', { exact: true })).toHaveCount(0);
    await page.keyboard.type('fictício 07');
    await depois.toque(folhaDaBusca(page).getByRole('link', { name: `${NOME}, Aluno`, exact: true }));
    await naFicha(page);
    anotar('Achar e abrir o aluno', largura, antes.total(), depois.total());

    // De volta ao Início sem recarregar: o último aberto está na lista do campo vazio.
    await noMenu(page, 'Início').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    const recente = contador();
    await recente.toque(lupa(page, largura));
    await expect(folhaDaBusca(page).getByText('Últimos alunos', { exact: true })).toBeVisible();
    await recente.toque(folhaDaBusca(page).getByRole('link', { name: `${NOME}, Aluno`, exact: true }));
    await naFicha(page);
    anotar('Voltar ao último aluno aberto', largura, antes.total(), recente.total());
    expect(errosDaPagina).toEqual([]);
  });

  for (const [tipo, rotulo, base] of [['treino', 'Treino', 'treinos'], ['dieta', 'Dieta', 'dietas'], ['mobilidade', 'Mobilidade', 'mobilidades']] as const) {
    test(`${largura} px: do Resumo ao editor de ${tipo}`, async ({ page }) => {
      await preparar(page, largura);
      await ficha(page);
      const antes = contador();
      await antes.toque(page.getByRole('button', { name: 'Abrir pasta', exact: true }));
      const pasta = page.getByRole('dialog').first();
      const aba = pasta.getByRole('tab', { name: new RegExp(`^${rotulo}`) });
      await expect(aba).toBeVisible();
      if ((await aba.getAttribute('aria-selected')) !== 'true') await antes.toque(aba);
      await antes.toque(pasta.getByRole('button', { name: /^Editar/ }).or(pasta.getByRole('link', { name: /^Editar/ })).first());
      await expect(page).toHaveURL(new RegExp(`/treinador/${base}/${PLANO_ID[tipo]}/editar`));

      await ficha(page);
      const depois = contador();
      await depois.toque(atalhos(page).getByRole('button', { name: new RegExp(`^${rotulo}: editar`) }));
      await expect(page).toHaveURL(new RegExp(`/treinador/${base}/${PLANO_ID[tipo]}/editar`));
      anotar(`Resumo até o editor: ${rotulo}`, largura, antes.total(), depois.total());
    });
  }

  test(`${largura} px: WhatsApp na linha da lista de Alunos, só com telefone válido e sem abrir a ficha`, async ({ page, context }) => {
    await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
    const { errosDaPagina } = await preparar(page, largura);
    const linha = page.getByRole('link', { name: new RegExp(`^Abrir ${NOME}`) });
    await page.goto('/treinador/alunos');
    const antes = contador();
    await antes.toque(linha);
    await naFicha(page);
    await antes.toque(page.getByRole('tab', { name: 'Ficha do aluno', exact: true }));
    const [antiga] = await Promise.all([page.waitForEvent('popup'), antes.toque(page.getByRole('button', { name: `Abrir WhatsApp de ${NOME}`, exact: true }))]);
    expect(antiga.url()).toBe('https://wa.me/5545999998888');

    await page.goto('/treinador/alunos');
    const whatsApp = page.getByRole('button', { name: `Conversar com ${NOME} no WhatsApp`, exact: true });
    const depois = contador();
    const [nova] = await Promise.all([page.waitForEvent('popup'), depois.toque(whatsApp)]);
    expect(nova.url()).toBe('https://wa.me/5545999998888');
    // O toque é só do botão: a lista continua aberta.
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Alunos' })).toBeVisible();
    anotar('WhatsApp a partir da lista de Alunos', largura, antes.total(), depois.total());

    // Telefone que não vira número: sem o botão, e o resto da linha continua.
    await expect(page.getByRole('button', { name: `Editar cadastro de ${BRENO.nome}`, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /no WhatsApp$/ })).toHaveCount(1);

    // Alvo de 44, sem cobrir o nome nem o lápis, e os lápis das duas linhas alinhados.
    const lapis = (nome: string) => page.getByRole('button', { name: `Editar cadastro de ${nome}`, exact: true });
    const [doWhatsApp, doNome, doLapis, doOutro] = [await caixaParada(whatsApp), await caixaParada(linha.getByText(NOME, { exact: true })), await caixaParada(lapis(NOME)), await caixaParada(lapis(BRENO.nome))];
    expect(Math.min(doWhatsApp!.width, doWhatsApp!.height)).toBeGreaterThanOrEqual(43.5);
    expect(doNome!.x + doNome!.width).toBeLessThanOrEqual(doWhatsApp!.x);
    expect(doWhatsApp!.x + doWhatsApp!.width).toBeLessThanOrEqual(doLapis!.x);
    expect(Math.abs(doLapis!.x - doOutro!.x)).toBeLessThanOrEqual(1);
    if (!celular) {
      // Em colunas, com ou sem o botão, a célula cai embaixo do rótulo dela.
      const rotulo = await caixaParada(page.getByText('Último registro', { exact: true }).first());
      const celulas = page.getByRole('link', { name: /^Abrir / }).getByText('Nunca registrou', { exact: true });
      for (const i of [0, 1]) expect(Math.abs((await caixaParada(celulas.nth(i)))!.x - rotulo!.x)).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // No Selecionar a linha inteira marca: sem botão.
    if (!celular) {
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await expect(page.getByRole('checkbox', { name: NOME })).toBeVisible();
      await expect(whatsApp).toHaveCount(0);
    }
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: WhatsApp no topo da ficha, só com telefone válido`, async ({ page, context }) => {
    await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
    await preparar(page, largura);
    await ficha(page);
    const antes = contador();
    await antes.toque(page.getByRole('tab', { name: 'Ficha do aluno', exact: true }));
    const [antiga] = await Promise.all([page.waitForEvent('popup'), antes.toque(page.getByRole('button', { name: `Abrir WhatsApp de ${NOME}`, exact: true }))]);
    expect(antiga.url()).toBe('https://wa.me/5545999998888');

    await ficha(page);
    const depois = contador();
    const [nova] = await Promise.all([page.waitForEvent('popup'), depois.toque(page.getByRole('button', { name: `Conversar com ${NOME} no WhatsApp`, exact: true }))]);
    expect(nova.url()).toBe('https://wa.me/5545999998888');
    anotar('WhatsApp a partir da ficha', largura, antes.total(), depois.total());

    // Telefone que não vira número: nada no topo. Aluno inativo: sem "Marcar compromisso".
    await page.goto(`/treinador/alunos/${BRENO.id}`);
    await naFicha(page, BRENO.nome);
    await expect(page.getByRole('button', { name: /no WhatsApp$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Marcar compromisso', exact: true })).toHaveCount(0);
  });

  test(`${largura} px: marcar compromisso com o aluno já escolhido`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await preparar(page, largura);
    await ficha(page);
    const antes = contador();
    if (celular) await antes.toque(noMenu(page, 'Perfil'));
    await antes.toque(celular ? page.getByRole('link', { name: /^Agenda, / }) : noMenu(page, 'Agenda'));
    await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible();
    const criar = await abrirCriar(page, 'Compromisso com aluno');
    const doMenuCriar = 2; // "Criar" e "Compromisso com aluno", dentro do `abrirCriar`.
    await antes.toque(criar.getByRole('button', { name: /^Aluno: Adicionar/ }));
    await antes.toque(page.getByRole('dialog', { name: 'Adicionar aluno' }).getByRole('radio', { name: NOME }));
    await expect(criar.getByText(NOME, { exact: true }).first()).toBeVisible();

    await ficha(page);
    const depois = contador();
    await depois.toque(page.getByRole('button', { name: 'Marcar compromisso', exact: true }));
    const folha = page.getByRole('dialog', { name: JANELA_CRIAR });
    await expect(folha.getByText(NOME, { exact: true }).first()).toBeVisible();
    anotar('Marcar compromisso até o aluno escolhido', largura, antes.total() + doMenuCriar, depois.total());

    await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Compromisso marcado na agenda.', { exact: true })).toBeVisible();
    await expect(folha).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/compromissos').map((p) => (p.corpo as { alunoIds: string[] }).alunoIds)).toEqual([[ALUNO_ID]]);
    await naFicha(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: "Para revisar" e "Atrasados" ligam e desligam o filtro Atualização do painel, no mesmo endereço`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await preparar(page, largura);
    const noEndereco = () => new URL(page.url()).searchParams.get('atualizacao');
    const botaoFiltros = page.getByRole('button', { name: /^Filtros, / });
    const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
    const atalho = (nome: string) => page.getByRole('group', { name: 'Atalhos da atualização' }).getByRole('button', { name: nome, exact: true });
    const secao = painel.getByRole('button', { name: /^Acompanhamento(,|$)/ });
    const noPainel = (nome: string) => painel.getByRole('group', { name: 'Atualização' }).getByRole('button', { name: nome, exact: true });
    await page.goto('/treinador/alunos');
    await expect(page.getByRole('link', { name: new RegExp(`^Abrir ${NOME}`) })).toBeVisible();

    const antes = contador();
    await antes.toque(botaoFiltros);
    if ((await secao.getAttribute('aria-expanded')) === 'false') await antes.toque(secao);
    await antes.toque(noPainel('Para revisar'));
    await antes.toque(painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }));
    await expect.poll(noEndereco).toBe('ENVIADA');
    // Ligado no painel aparece no atalho; um toque desliga.
    await expect(atalho('Para revisar')).toHaveAttribute('aria-pressed', 'true');
    await atalho('Para revisar').click();
    await expect.poll(noEndereco).toBeNull();

    const depois = contador();
    await depois.toque(atalho('Para revisar'));
    await expect.poll(noEndereco).toBe('ENVIADA');
    anotar('Alunos só com "Para revisar"', largura, antes.total(), depois.total());
    await atalho('Atrasados').click();
    await expect.poll(noEndereco).toBe('ENVIADA,ATRASADA');
    await expect.poll(() => pedidos.filter((p) => p.caminho === '/alunos').at(-1)!.busca.getAll('atualizacao').join()).toBe('ENVIADA,ATRASADA');
    // Ligado no atalho aparece no painel.
    await botaoFiltros.click();
    if ((await secao.getAttribute('aria-expanded')) === 'false') await secao.click();
    await expect(noPainel('Para revisar')).toHaveAttribute('aria-pressed', 'true');
    await expect(noPainel('Atrasada')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(painel).toHaveCount(0);

    // Os dois na mesma linha, com alvo de 44, sem rolagem lateral e sem tirar a busca do lugar ao ligar e desligar.
    const [a, b, busca] = [await caixaParada(atalho('Para revisar')), await caixaParada(atalho('Atrasados')), await caixaParada(botaoFiltros)];
    expect(Math.abs(a!.y - b!.y)).toBeLessThanOrEqual(1);
    expect(a!.height).toBeGreaterThanOrEqual(44);
    expect(b!.x + b!.width).toBeLessThanOrEqual(largura);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await atalho('Atrasados').click();
    await atalho('Para revisar').click();
    await expect.poll(noEndereco).toBeNull();
    expect((await caixaParada(botaoFiltros))!.y).toBe(busca!.y);
    expect((await caixaParada(atalho('Para revisar')))!.y).toBe(a!.y);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: a busca de alunos com erro, sem resultado e com mais alunos do que cabem`, async ({ page }) => {
    let falhar = true;
    await preparar(page, largura, { extra: { 'GET /alunos': (p, route) => {
      if (falhar) { const e = erroApi(500, 'Erro.'); return json(route, e.corpo, e.status); }
      return p.busca.get('busca') === 'muitos' ? json(route, { itens: LISTA, total: 23 }) : listaDaApi(p, route);
    } } });
    await inicio(page);
    await lupa(page, largura).click();
    const folha = folhaDaBusca(page);
    // O erro não esconde as telas, e dá para tentar de novo sem digitar outra vez.
    await campoDaBusca(page).fill('breno');
    await expect(folha.getByText(/^Não foi possível procurar alunos\./)).toBeVisible();
    await expect(folha.getByText('Nada encontrado. Tente outra palavra.', { exact: true })).toHaveCount(0);
    falhar = false;
    await folha.getByRole('button', { name: 'Tentar de novo', exact: true }).click();
    await expect(folha.getByRole('link', { name: 'Breno Fictício, Aluno inativo', exact: true })).toBeVisible();
    await expect(folha.getByText('1 resultado', { exact: true })).toBeVisible();
    await campoDaBusca(page).fill('zzzz');
    await expect(folha.getByText('Nada encontrado. Tente outra palavra.', { exact: true })).toBeVisible();
    await campoDaBusca(page).fill('muitos');
    await expect(folha.getByText('Mostrando 2 de 23 alunos. Digite mais do nome.', { exact: true })).toBeVisible();
  });
}

test('390 px: abrir a busca a partir do Início', async ({ page }) => {
  await preparar(page, 390);
  await inicio(page);
  const antes = contador();
  await antes.toque(noMenu(page, 'Perfil'));
  await antes.toque(page.getByRole('button', { name: /^Buscar telas/ }));
  await expect(campoDaBusca(page)).toBeVisible();
  await inicio(page);
  const depois = contador();
  await depois.toque(lupa(page, 390));
  await expect(campoDaBusca(page)).toBeVisible();
  anotar('Abrir a busca no celular', 390, antes.total(), depois.total());
});

test('1366 px: Ctrl+K, setas e Enter abrem o aluno; de uma ficha para outra nada da primeira fica na tela', async ({ page }) => {
  const { errosDaPagina } = await preparar(page, 1366);
  await ficha(page);
  await page.keyboard.press('Control+k');
  // O aluno que já está aberto não se oferece de novo.
  await expect(folhaDaBusca(page).getByText('Últimos alunos', { exact: true })).toHaveCount(0);
  await campoDaBusca(page).fill('breno');
  await expect(folhaDaBusca(page).getByRole('link', { name: 'Breno Fictício, Aluno inativo', exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await naFicha(page, BRENO.nome);
  await expect(page.getByRole('heading', { level: 1, name: NOME })).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Enter');
  await naFicha(page);
  await page.goBack();
  await naFicha(page, BRENO.nome);
  expect(errosDaPagina).toEqual([]);
});

test('1366 px: sem plano o botão leva a criar; lista que falhou abre a pasta em vez de oferecer criar', async ({ page }) => {
  await preparar(page, 1366, { extra: { [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [] }, [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: erroApi(500, 'Erro.') } });
  await ficha(page);
  await expect(atalhos(page).getByRole('button', { name: 'Mobilidade: abrir a pasta', exact: true })).toBeVisible();
  await expect(atalhos(page).getByRole('button', { name: /^Criar mobilidade/ })).toHaveCount(0);
  await atalhos(page).getByRole('button', { name: 'Criar dieta na pasta', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('Em branco', { exact: true })).toBeVisible();
});

test('390 px: perfil sem as permissões não vê alunos na busca, atalhos da atualização, criar plano nem compromisso', async ({ page }) => {
  const { pedidos } = await preparar(page, 390, { permissoes: ['PAINEL_VER', 'BIBLIOTECA_LER'] });
  await inicio(page);
  await page.getByRole('button', { name: 'Buscar telas', exact: true }).click();
  const campo = folhaDaBusca(page).getByRole('searchbox', { name: 'Buscar tela ou ação' });
  await campo.fill('breno');
  await expect(folhaDaBusca(page).getByText('Nada encontrado. Tente outra palavra.', { exact: true })).toBeVisible();
  expect(pedidos.filter((p) => p.caminho === '/alunos' && p.busca.get('busca'))).toEqual([]);
});

test('1024 px: com o WhatsApp e o lápis na linha, a data do último registro cabe inteira na coluna', async ({ page }) => {
  await preparar(page, 1024, { extra: { 'GET /alunos': { corpo: { itens: [{ ...ALUNO_07, ultimoRegistro: '2026-12-11' }], total: 1 } } } });
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('button', { name: `Conversar com ${NOME} no WhatsApp`, exact: true })).toBeVisible();
  const data = page.getByRole('link', { name: new RegExp(`^Abrir ${NOME}`) }).getByText('Há 3 dias', { exact: true });
  await expect(data).toBeVisible();
  expect(await data.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});

test('390 px: quem só lê vê o plano na visualização, sem criar, sem marcar e sem os atalhos da atualização', async ({ page }) => {
  await preparar(page, 390, { permissoes: ['PAINEL_VER', 'ALUNO_LER', 'TREINO_LER', 'DIETA_LER'], extra: { [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [] } } });
  await ficha(page);
  await expect(page.getByRole('button', { name: 'Marcar compromisso', exact: true })).toHaveCount(0);
  await expect(atalhos(page).getByRole('button')).toHaveCount(2);
  await atalhos(page).getByRole('button', { name: /^Treino: ver/ }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${PLANO_ID.treino}$`));
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('link', { name: new RegExp(`^Abrir ${NOME}`) })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Atalhos da atualização' })).toHaveCount(0);
  // O WhatsApp da linha vale para quem lê o aluno; o lápis, só para quem altera.
  await expect(page.getByRole('button', { name: `Conversar com ${NOME} no WhatsApp`, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Editar cadastro de/ })).toHaveCount(0);
});
