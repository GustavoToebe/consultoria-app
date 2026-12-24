import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, ConsultoriaResponse, EuResponse, MeusDadosRequest, MeusDadosResponse } from '../src/api/tipos';
import { ALUNO, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje, MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Telefone com país (14/12, `ui/CampoDeTelefone`): bandeira + seta à esquerda, lista com busca (nome sem acento e DDI),
 * Brasil padrão com a máscara de sempre, outro país gravado `+595 981123456`, reaberto com o país certo e o WhatsApp com o DDI.
 * Cada formulário com o campo: ficha do aluno (cadastro e edição), Meus dados do aluno, Configurações › Contato e Meus dados
 * do treinador. A linha E-mail · Telefone do cartão "Contato e endereço" divide a largura do cartão: a borda direita do
 * Telefone fica na do conteúdo do cartão (2 px) em 1280, 1366, 1920, 2560 e 3440, e em 390 um campo por linha.
 * Só dados fictícios; o WhatsApp não abre de verdade (o `window.open` só anota o endereço).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const PARAGUAI = '+595 981123456';
const WA_PARAGUAI = 'https://wa.me/595981123456';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 99810-8716', objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

async function anotarLinksAbertos(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __abertas: string[] };
    w.__abertas = [];
    window.open = ((url?: string | URL) => { w.__abertas.push(String(url)); return null; }) as typeof window.open;
  });
  return () => page.evaluate(() => (window as unknown as { __abertas: string[] }).__abertas);
}

const botaoDoPais = (escopo: Page | Locator, nome: RegExp | string) => escopo.getByRole('button', { name: nome });

/** Abre a lista do país, busca e escolhe; o foco volta à caixa do número. */
async function escolherPais(page: Page, botao: Locator, busca: string, opcao: string, numero: Locator) {
  await botao.click();
  const campoDaBusca = page.getByRole('textbox', { name: 'Buscar país ou código' });
  await expect(campoDaBusca).toBeFocused();
  await campoDaBusca.fill(busca);
  await page.getByRole('option', { name: opcao }).click();
  await expect(numero).toBeFocused();
}

/**
 * As bordas do conteúdo do cartão (o mais de dentro com o título): o recuo da direita é o mesmo da esquerda, e a esquerda é a
 * do E-mail, o primeiro campo da linha (o recuo pode estar no cartão ou num corpo dentro dele).
 */
async function bordaDoConteudo(page: Page, titulo: string) {
  const cartao = await caixa(page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).last());
  const recuo = (await caixa(email(page))).x - cartao.x;
  return { direita: cartao.x + cartao.width - recuo, largura: cartao.width - 2 * recuo, recuo };
}

async function caixa(l: Locator) {
  const c = await caixaParada(l);
  if (!c) throw new Error('sem caixa');
  return c;
}

/** Ficha com o servidor falso que guarda o PUT e o devolve no GET (recarregar mostra o que foi salvo). */
async function abrirFicha(page: Page, largura: number, altura = 900, inicial: AlunoDetalhe = FICHA) {
  await page.setViewportSize({ width: largura, height: altura });
  const estado = { atual: inicial };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, estado.atual),
    [`PUT /alunos/${ALUNO_ID}`]: (p, route) => {
      estado.atual = { ...estado.atual, ...(p.corpo as object), versao: estado.atual.versao + 1 };
      return json(route, estado.atual);
    },
  });
  return { ...api, estado };
}

const telefone = (page: Page) => page.getByRole('textbox', { name: 'Telefone (opcional)', exact: true });
const email = (page: Page) => page.getByRole('textbox', { name: 'E-mail (opcional)', exact: true });

test('ficha: busca "para", escolhe Paraguai, salva, recarrega com o país e abre o WhatsApp com +595', async ({ page }) => {
  const abertas = await anotarLinksAbertos(page);
  const { pedidos, errosDaPagina } = await abrirFicha(page, 1280);
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();

  // Brasil: o padrão, com a máscara de sempre.
  await expect(botaoDoPais(page, 'País: Brasil +55. Escolher.')).toBeVisible();
  await expect(telefone(page)).toHaveValue('(45) 99810-8716');

  await escolherPais(page, botaoDoPais(page, 'País: Brasil +55. Escolher.'), 'para', 'Paraguai, +595', telefone(page));
  await expect(botaoDoPais(page, 'País: Paraguai +595. Escolher.')).toBeVisible();
  await telefone(page).fill('981 123 456');
  await expect(telefone(page)).toHaveValue('981123456');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  expect((pedidos.find((p) => p.metodo === 'PUT')?.corpo as { telefone: string }).telefone).toBe(PARAGUAI);

  await page.reload();
  await expect(page.getByText(PARAGUAI)).toBeVisible();
  await page.getByRole('button', { name: `Abrir WhatsApp de ${ALUNO.nome}` }).click();
  await expect.poll(abertas).toEqual([WA_PARAGUAI]);

  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await expect(botaoDoPais(page, 'País: Paraguai +595. Escolher.')).toBeVisible();
  await expect(telefone(page)).toHaveValue('981123456');
  expect(errosDaPagina).toEqual([]);
});

test('cadastro: Brasil mascarado, telefone inválido mostra a mensagem, busca pelo DDI e Esc devolve o foco ao botão', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: 30 } },
  });
  await page.goto('/treinador/alunos/novo');
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Aluno Fictício');
  await telefone(page).pressSequentially('45998108716');
  await expect(telefone(page)).toHaveValue('(45) 99810-8716');

  await telefone(page).fill('459');
  await expect(page.getByText('Telefone inválido. Informe o DDD e o número.')).toBeVisible();
  await expect(telefone(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('button', { name: 'Salvar aluno', exact: true }).first()).toBeDisabled();

  // Busca pelo DDI ("+351"), Esc fecha sem escolher e o foco volta ao botão do país.
  const brasil = botaoDoPais(page, 'País: Brasil +55. Escolher.');
  await brasil.click();
  await page.getByRole('textbox', { name: 'Buscar país ou código' }).fill('+351');
  await expect(page.getByRole('option')).toHaveText([/Portugal/]);
  await page.keyboard.press('Escape');
  await expect(brasil).toBeFocused();

  // De outro país: o número curto demais diz o formato de fora.
  await escolherPais(page, brasil, 'paraguai', 'Paraguai, +595', telefone(page));
  await telefone(page).fill('98');
  await expect(page.getByText('Telefone inválido. Informe o código do país e o número, como +351 912345678.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// A linha E-mail · Telefone divide o cartão: a borda direita do Telefone na do conteúdo do cartão, em toda largura de PC.
for (const [largura, altura] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [3440, 1440]] as const) {
  for (const tela of ['cadastro', 'ficha'] as const) {
    test(`${tela}: o Telefone vai até a borda direita do cartão Contato e endereço (${largura}×${altura})`, async ({ page }) => {
      if (tela === 'ficha') {
        await abrirFicha(page, largura, altura);
        await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha&editar=1`);
      } else {
        await page.setViewportSize({ width: largura, height: altura });
        await simularApi(page, { ...(await sessao(page, TREINADOR)), 'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: 30 } } });
        await page.goto('/treinador/alunos/novo');
      }
      await expect(telefone(page)).toBeVisible();
      const conteudo = await bordaDoConteudo(page, 'Contato e endereço');
      const t = await caixa(telefone(page));
      const e = await caixa(email(page));
      // O recuo é o do cartão (16 a 24 px), não uma sobra; e a borda direita do Telefone é a do conteúdo.
      expect(conteudo.recuo).toBeLessThanOrEqual(32);
      expect(Math.abs(t.x + t.width - conteudo.direita)).toBeLessThanOrEqual(2);
      // Lado a lado quando o endereço está em grade (conteúdo de 680 px ou mais, `GRADE_A_PARTIR_DE`); no cartão estreito da
      // coluna do PC de 1280/1366, um por linha como o endereço, os dois até a borda direita.
      if (conteudo.largura >= 680) {
        expect(Math.abs(t.y - e.y)).toBeLessThanOrEqual(2);
        // O E-mail termina na metade (duas colunas da grade do endereço, vão de 12 px).
        expect(Math.abs(e.x + e.width - (conteudo.direita - (conteudo.largura + 12) / 2))).toBeLessThanOrEqual(2);
      } else {
        expect(t.y).toBeGreaterThan(e.y + e.height);
        expect(Math.abs(e.x + e.width - conteudo.direita)).toBeLessThanOrEqual(2);
      }
    });
  }
}

test('cadastro em 390: E-mail e Telefone um por linha, na largura do cartão', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await simularApi(page, { ...(await sessao(page, TREINADOR)), 'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: 30 } } });
  await page.goto('/treinador/alunos/novo');
  const e = await caixa(email(page));
  const t = await caixa(telefone(page));
  expect(t.y).toBeGreaterThan(e.y + e.height);
  const conteudo = await bordaDoConteudo(page, 'Contato e endereço');
  expect(Math.abs(t.x + t.width - conteudo.direita)).toBeLessThanOrEqual(2);
  expect(Math.abs(e.x + e.width - conteudo.direita)).toBeLessThanOrEqual(2);
  const rolagem = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(rolagem).toBeLessThanOrEqual(0);
});

for (const largura of [390, 1280]) {
  test(`Meus dados do aluno: escolhe Paraguai, salva e reabre com o país (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const estado = { atual: { ...MEUS_DADOS_VAZIOS, telefone: '(45) 99810-8716', versao: 3 } as MeusDadosResponse };
    const rotas = await sessaoDeAluno(page);
    const eu = (rotas['GET /eu'] as { corpo: EuResponse }).corpo;
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...rotas,
      'GET /eu': { corpo: { ...eu, aluno: { id: ALUNO_ID, nome: ALUNO.nome } } },
      'GET /aluno/foto-perfil': { status: 404, corpo: { codigo: 'NAO_ENCONTRADO', mensagem: 'Sem foto.' } },
      'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
      'GET /aluno/meus-dados': (_p, route) => json(route, estado.atual),
      'PUT /aluno/meus-dados': (p, route) => {
        const corpo = p.corpo as MeusDadosRequest;
        estado.atual = { ...estado.atual, telefone: corpo.telefone, versao: estado.atual.versao + 1 };
        return json(route, estado.atual);
      },
    });
    await page.goto('/aluno/conta');
    await page.getByRole('button', { name: /^Meus dados/ }).click();
    const folha = page.getByRole('dialog', { name: 'Meus dados' });
    await folha.getByRole('button', { name: 'Editar' }).click();
    await expect(telefone(page)).toHaveValue('(45) 99810-8716');
    await escolherPais(page, botaoDoPais(folha, 'País: Brasil +55. Escolher.'), 'para', 'Paraguai, +595', telefone(page));
    await telefone(page).fill('981123456');
    await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Seus dados foram salvos.')).toBeVisible();
    expect((pedidos.find((p) => p.metodo === 'PUT')?.corpo as MeusDadosRequest).telefone).toBe(PARAGUAI);
    await expect(folha.getByText(PARAGUAI)).toBeVisible();
    await folha.getByRole('button', { name: 'Editar' }).click();
    await expect(botaoDoPais(folha, 'País: Paraguai +595. Escolher.')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('Configurações › Contato: WhatsApp do Paraguai, o "Testar" abre com +595 e o salvo volta com o país', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const abertas = await anotarLinksAbertos(page);
  const base: ConsultoriaResponse = { marca: MARCA, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR', whatsapp: '(45) 99810-8716' };
  const estado = { atual: base };
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': (_p, route) => json(route, estado.atual),
    'PUT /consultoria/marca': (p, route) => {
      estado.atual = { ...estado.atual, whatsapp: (p.corpo as { whatsapp: string }).whatsapp || null, versao: estado.atual.versao + 1 };
      return json(route, estado.atual);
    },
  });
  await page.goto('/treinador/configuracoes/contato');
  const numero = page.getByRole('textbox', { name: 'WhatsApp da consultoria', exact: true });
  await expect(numero).toHaveValue('(45) 99810-8716');
  await escolherPais(page, botaoDoPais(page, 'País do WhatsApp: Brasil +55. Escolher.'), 'para', 'Paraguai, +595', numero);
  await numero.fill('981123456');
  await page.getByRole('button', { name: /^Testar: abrir conversa no WhatsApp/ }).click();
  await expect.poll(abertas).toEqual([WA_PARAGUAI]);
  await page.getByRole('button', { name: 'Salvar contato' }).click();
  await expect(page.getByText('Contato salvo.')).toBeVisible();
  expect((pedidos.find((p) => p.metodo === 'PUT')?.corpo as { whatsapp: string }).whatsapp).toBe(PARAGUAI);
  await page.reload();
  await expect(botaoDoPais(page, 'País do WhatsApp: Paraguai +595. Escolher.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'WhatsApp da consultoria', exact: true })).toHaveValue('981123456');
  expect(errosDaPagina).toEqual([]);
});

test('Meus dados do treinador: telefone de Portugal colado com o DDI troca o país sozinho e salva', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const base = await sessao(page, { ...TREINADOR, telefone: '(45) 99810-8716' }, { perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true } });
  const eu = (base['GET /eu'] as { corpo: EuResponse }).corpo;
  const extra: RespostasApi = {
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'PUT /eu': (p, route) => {
      const corpo = p.corpo as { nome: string; telefone: string | null };
      eu.usuario = { ...eu.usuario, nome: corpo.nome, telefone: corpo.telefone };
      return json(route, eu);
    },
  };
  const { pedidos, errosDaPagina } = await simularApi(page, { ...base, ...extra });
  await page.goto('/treinador/meus-dados');
  await telefone(page).fill('+351 912 345 678');
  await expect(botaoDoPais(page, 'País: Portugal +351. Escolher.')).toBeVisible();
  await expect(telefone(page)).toHaveValue('912345678');
  await page.getByRole('button', { name: 'Salvar seus dados' }).click();
  await expect(page.getByText('Seus dados foram salvos.')).toBeVisible();
  expect((pedidos.find((p) => p.metodo === 'PUT')?.corpo as { telefone: string }).telefone).toBe('+351 912345678');
  expect(errosDaPagina).toEqual([]);
});

test('Responsável financeiro: telefone do Paraguai gravado com o DDI e reaberto com o país', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixarHoje(page);
  const estado = estadoDoResponsavel();
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { pagamentosHabilitados: true, recebimentoOnlineHabilitado: false, permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'] })),
    ...rotasDoFinanceiro(estadoFinanceiro()), ...rotasDoResponsavel(estado),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } }, [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, telefone: null } },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByRole('button', { name: 'Adicionar responsável' }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar responsável financeiro' });
  await folha.getByLabel('Nome', { exact: true }).fill('Responsável Teste');
  const numero = folha.getByRole('textbox', { name: 'Telefone (opcional)' });
  await escolherPais(page, botaoDoPais(folha, 'País: Brasil +55. Escolher.'), 'para', 'Paraguai, +595', numero);
  await numero.fill('981123456');
  await folha.getByRole('button', { name: 'Salvar responsável' }).click();
  await expect(page.getByText('Responsável financeiro salvo.')).toBeVisible();
  expect(estado.puts.at(-1)?.telefone).toBe(PARAGUAI);
  await page.getByRole('button', { name: 'Mais ações do responsável financeiro' }).click();
  await page.getByRole('dialog', { name: 'Responsável financeiro' }).getByRole('button', { name: 'Editar responsável' }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar responsável financeiro' });
  await expect(botaoDoPais(edicao, 'País: Paraguai +595. Escolher.')).toBeVisible();
  await expect(edicao.getByRole('textbox', { name: 'Telefone (opcional)' })).toHaveValue('981123456');
  expect(errosDaPagina).toEqual([]);
});
