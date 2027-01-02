import { expect, test, type Page } from '@playwright/test';

import type { AvisoEnviado, AvisosDaFichaDoAluno, PaginaDeAvisosEnviados } from '../src/servicos/whatsapp';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Histórico dos avisos pelo WhatsApp (`docs/planos/whatsapp-historico-dos-avisos.md`): o cartão "Avisos enviados" da tela
 * do WhatsApp e a linha "Avisos pelo WhatsApp" da ficha. 390 e 1280 px, claro e escuro, API simulada, só dados fictícios.
 * Capturas em `E2E_CAPTURAS`, se definida; senão na pasta de resultados do teste.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-000000000001';
const TODAS = [...PERMISSOES_TREINADOR, 'WHATSAPP_ALTERAR', 'FINANCEIRO_LER'];
const NOME_LONGO = 'Maria Fernanda de Albuquerque Cavalcanti Fictícia';

const aviso = (n: number, p: Partial<AvisoEnviado>): AvisoEnviado => ({
  id: `f0000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, alunoId: ID, alunoNome: 'Aluna Fictícia', tipo: 'COMPROMISSO_NOVO',
  situacao: 'LIDO', motivo: null, criadoEm: '2026-12-28T13:45:00Z', enviadoEm: null, ...p,
});
/** As seis situações, com motivo nas duas que não saíram. O primeiro cai no dia anterior em Brasília. */
const AVISOS: AvisoEnviado[] = [
  aviso(1, { situacao: 'PENDENTE', tipo: 'ANTES', criadoEm: '2026-12-29T01:30:00Z' }),
  aviso(2, { situacao: 'ENVIADO', tipo: 'NO_DIA', alunoNome: 'Bruno Exemplo' }),
  aviso(3, { situacao: 'ENTREGUE', tipo: 'COMPROMISSO_REMARCADO', alunoNome: NOME_LONGO }),
  aviso(4, { situacao: 'LIDO' }),
  aviso(5, { situacao: 'CANCELADO', motivo: 'Aluno sem telefone', alunoNome: 'Carla Modelo' }),
  aviso(6, { situacao: 'FALHOU', tipo: 'DEPOIS', motivo: 'A Meta recusou o acesso: confira a conexão do WhatsApp', alunoNome: 'Diego Amostra' }),
];
const MES = { enviados: 1284, lidos: 962, comFalha: 7 };
const VAZIO: PaginaDeAvisosEnviados = { itens: [], total: 0, mes: { enviados: 0, lidos: 0, comFalha: 0 } };

const conexao = (configurada: boolean): RespostasApi => ({
  'GET /whatsapp/conexao': { corpo: { habilitado: true, configurada, phoneNumberId: configurada ? '100000000000001' : null, wabaId: configurada ? '200000000000002' : null, tokenGravadoEm: configurada ? '2026-11-20T13:45:00Z' : null, versao: configurada ? 1 : null } },
  'GET /whatsapp/modelos': { corpo: { modelos: [] } },
});

type Tema = 'CLARO' | 'ESCURO';

function captura(nome: string): string {
  const arquivo = `avisos-${nome}.png`;
  return process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${arquivo}` : test.info().outputPath(arquivo);
}

async function entrar(page: Page, largura: number, tema: Tema, rotas: RespostasApi, extra: object = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: TODAS, whatsappHabilitado: true, ...extra })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...rotas,
  });
}

async function abrirTela(page: Page, largura: number, tema: Tema, rotas: RespostasApi, extra: object = {}) {
  const api = await entrar(page, largura, tema, { ...conexao(true), ...rotas }, extra);
  await page.goto('/treinador/whatsapp');
  await expect(page.getByRole('heading', { name: 'WhatsApp oficial', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Conexão com a Meta' })).toBeVisible();
  return api;
}

const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Avisos enviados', exact: true }) });

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`lista: situações, motivos, data de Brasília e totais do mês (${largura}, ${tema})`, async ({ page }) => {
      const { errosDaPagina } = await abrirTela(page, largura, tema, { 'GET /whatsapp/avisos': { corpo: { itens: AVISOS, total: 6, mes: MES } } });
      const c = cartao(page);
      for (const situacao of ['Na fila', 'Enviado', 'Entregue', 'Lido', 'Não enviado', 'Falhou']) await expect(c.getByText(situacao, { exact: true })).toBeVisible();
      await expect(c.getByText('Aluno sem telefone')).toBeVisible();
      await expect(c.getByText('A Meta recusou o acesso: confira a conexão do WhatsApp')).toBeVisible();
      await expect(c.getByText('28/12/2026 22:30')).toBeVisible();
      await expect(c.getByLabel('Enviados: 1.284')).toBeVisible();
      await expect(c.getByLabel('Lidos: 962')).toBeVisible();
      await expect(c.getByLabel('Com falha: 7')).toBeVisible();
      await expect(c.getByText('6 avisos', { exact: true })).toBeVisible();
      await expect(c.getByRole('link', { name: 'Bruno Exemplo' })).toHaveAttribute('href', `/treinador/alunos/${ID}`);
      await semRolagemHorizontal(page);
      await page.screenshot({ path: captura(`lista-${largura}-${tema}`), fullPage: true });

      await c.getByRole('button', { name: /^Filtros/ }).click();
      await expect(page.getByRole('dialog', { name: 'Filtros de avisos' })).toBeVisible();
      await page.screenshot({ path: captura(`filtros-${largura}-${tema}`) });
      expect(errosDaPagina).toEqual([]);
    });

    test(`ficha: ligado com o último aviso (${largura}, ${tema})`, async ({ page }) => {
      const { errosDaPagina } = await abrirFicha(page, largura, tema, { ligado: true, ultimoAviso: AVISOS[4] });
      await expect(page.getByLabel(/^Avisos pelo WhatsApp: Ligados pelo aluno/)).toBeVisible();
      const ultimo = page.getByText('Último: Compromisso marcado, 28/12/2026 10:45 · Não enviado: Aluno sem telefone');
      await expect(ultimo).toBeVisible();
      await semRolagemHorizontal(page);
      await ultimo.evaluate((no) => no.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: captura(`ficha-${largura}-${tema}`) });
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`filtros e página vão à API; a etiqueta sai e a página volta à primeira (${largura})`, async ({ page }) => {
    const muitos = Array.from({ length: 20 }, (_, i) => aviso(i + 10, {}));
    const { pedidos, errosDaPagina } = await abrirTela(page, largura, 'ESCURO', {
      'GET /whatsapp/avisos': (p, route) => json(route, p.busca.has('alunoId') ? { ...VAZIO, mes: MES } : { itens: muitos, total: 45, mes: MES }),
      'GET /alunos': { corpo: { itens: [{ id: ID, nome: 'Aluna Fictícia', ativo: false, temAcesso: false }], total: 1 } },
    });
    const c = cartao(page);
    const ultimo = () => Object.fromEntries(pedidos.filter((p) => p.caminho === '/whatsapp/avisos' && p.busca.get('tamanho') === '20').at(-1)!.busca);
    expect(ultimo()).toEqual({ pagina: '0', tamanho: '20' });
    await c.getByRole('button', { name: 'Próxima', exact: true }).click();
    await expect.poll(ultimo).toEqual({ pagina: '1', tamanho: '20' });

    await c.getByRole('button', { name: /^Filtros/ }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de avisos' });
    await painel.getByRole('button', { name: /^Aluno: Todos os alunos/ }).click();
    await page.getByRole('radio', { name: /Aluna Fictícia/ }).click();
    // Os inativos também: "Aluno inativo" é um dos motivos.
    expect(pedidos.filter((p) => p.caminho === '/alunos').at(-1)!.busca.get('situacao')).toBe('TODOS');
    await painel.getByRole('radio', { name: 'Não enviado' }).click();
    await painel.getByRole('radio', { name: 'Compromisso marcado' }).click();
    await painel.getByLabel('De', { exact: true }).fill('01122026');
    await painel.getByRole('button', { name: /^Mostrar/ }).click();
    await expect.poll(ultimo).toEqual({ situacao: 'CANCELADO', tipo: 'COMPROMISSO_NOVO', alunoId: ID, de: '2026-12-01', pagina: '0', tamanho: '20' });

    await expect(c.getByRole('heading', { name: 'Sem avisos neste filtro' })).toBeVisible();
    await expect(c.getByText('0 avisos neste filtro')).toBeVisible();
    await c.scrollIntoViewIfNeeded();
    await page.screenshot({ path: captura(`vazio-filtro-${largura}`) });
    await c.getByRole('button', { name: 'Tirar filtro: Aluno: Aluna Fictícia' }).click();
    await expect.poll(ultimo).toEqual({ situacao: 'CANCELADO', tipo: 'COMPROMISSO_NOVO', de: '2026-12-01', pagina: '0', tamanho: '20' });
    await c.getByRole('button', { name: 'Limpar filtros aplicados' }).click();
    await expect.poll(ultimo).toEqual({ pagina: '0', tamanho: '20' });
    expect(errosDaPagina).toEqual([]);
  });

  test(`sem FINANCEIRO_LER o filtro não oferece aviso de cobrança (${largura})`, async ({ page }) => {
    await abrirTela(page, largura, 'CLARO', { 'GET /whatsapp/avisos': { corpo: { itens: [AVISOS[3]], total: 1, mes: MES } } }, { permissoes: TODAS.filter((p) => p !== 'FINANCEIRO_LER') });
    await cartao(page).getByRole('button', { name: /^Filtros/ }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de avisos' });
    await expect(painel.getByRole('radiogroup', { name: 'Aviso' }).getByRole('radio')).toHaveText(['Compromisso marcado', 'Compromisso remarcado', 'Compromisso cancelado']);
    await expect(painel.getByText(/vencimento/)).toHaveCount(0);
    await page.screenshot({ path: captura(`filtros-sem-financeiro-${largura}`) });
  });

  test(`sem conexão explica o que falta; conectada sem histórico, o vazio simples (${largura})`, async ({ page }) => {
    await abrirTela(page, largura, 'CLARO', { ...conexao(false), 'GET /whatsapp/avisos': { corpo: VAZIO } });
    const c = cartao(page);
    await expect(c.getByRole('heading', { name: 'Falta conectar o WhatsApp' })).toBeVisible();
    await expect(c.getByRole('listitem')).toHaveCount(3);
    await expect(c.getByRole('button', { name: /^Filtros/ })).toHaveCount(0);
    await expect(c.getByText('Este mês')).toHaveCount(0);
    await page.screenshot({ path: captura(`sem-conexao-${largura}`), fullPage: true });
  });

  test(`erro da API: a mensagem fica no cartão, a conexão segue usável e "Tentar de novo" recupera (${largura})`, async ({ page }) => {
    let falhar = true;
    await abrirTela(page, largura, 'ESCURO', {
      'GET /whatsapp/avisos': (_p, route) => (falhar ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, VAZIO)),
    });
    const alerta = cartao(page).getByRole('alert').filter({ hasText: 'Não foi possível carregar os avisos. Falha fictícia.' });
    await expect(alerta).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar conexão' })).toBeVisible();
    await page.screenshot({ path: captura(`erro-${largura}`) });
    falhar = false;
    await alerta.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(cartao(page).getByRole('heading', { name: 'Nenhum aviso ainda' })).toBeVisible();
  });

  test(`ficha: desligado e sem aviso; sem a permissão ou com a chave desligada, nem consulta (${largura})`, async ({ page }) => {
    await abrirFicha(page, largura, 'CLARO', { ligado: false, ultimoAviso: null });
    await expect(page.getByLabel(/^Avisos pelo WhatsApp: Desligados; só o aluno pode ligar/)).toBeVisible();
    await expect(page.getByText('Nenhum aviso nos últimos 180 dias.')).toBeVisible();
  });

  for (const [nome, extra] of [['chave desligada', { whatsappHabilitado: false }], ['sem WHATSAPP_ALTERAR', { permissoes: TODAS.filter((p) => p !== 'WHATSAPP_ALTERAR') }]] as const) {
    test(`ficha, ${nome}: a linha não aparece nem consulta a API (${largura})`, async ({ page }) => {
      const { pedidos } = await abrirFicha(page, largura, 'CLARO', { ligado: true, ultimoAviso: null }, extra);
      await expect(page.getByText('Contato e endereço')).toBeVisible();
      await expect(page.getByText('Avisos pelo WhatsApp')).toHaveCount(0);
      expect(pedidos.filter((p) => p.caminho.endsWith('/avisos-pelo-whatsapp'))).toHaveLength(0);
    });
  }
}

for (const [largura, altura, destino] of [[1280, 1700, '/treinador/configuracoes/whatsapp-oficial'], [768, 1700, '/treinador/whatsapp']] as const) {
  test(`área estreita: a lista cabe sem rolagem horizontal (${largura}, ${destino})`, async ({ page }) => {
    await entrar(page, largura, 'CLARO', { ...conexao(true), 'GET /whatsapp/avisos': { corpo: { itens: AVISOS, total: 6, mes: MES } } });
    await page.setViewportSize({ width: largura, height: altura });
    await page.goto(destino);
    const c = cartao(page);
    await expect(c.getByText('Aluno sem telefone')).toBeVisible();
    await semRolagemHorizontal(page);
    await page.screenshot({ path: captura(`area-estreita-${largura}`) });
  });
}

test('sem ALUNO_LER o cartão não aparece nem consulta a API', async ({ page }) => {
  const { pedidos } = await abrirTela(page, 1280, 'CLARO', { 'GET /whatsapp/avisos': { corpo: VAZIO } }, { permissoes: TODAS.filter((p) => p !== 'ALUNO_LER') });
  await expect(cartao(page)).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho === '/whatsapp/avisos')).toHaveLength(0);
});

test('desconectar busca o histórico de novo (os avisos na fila foram cancelados)', async ({ page }) => {
  let situacao: AvisoEnviado['situacao'] = 'PENDENTE';
  await abrirTela(page, 1280, 'CLARO', {
    'GET /whatsapp/avisos': (_p, route) => json(route, { itens: [aviso(1, { situacao, motivo: situacao === 'CANCELADO' ? 'A conexão com o WhatsApp foi removida' : null })], total: 1, mes: MES }),
    'DELETE /whatsapp/conexao': (_p, route) => { situacao = 'CANCELADO'; return route.fulfill({ status: 204 }); },
  });
  await expect(cartao(page).getByText('Na fila', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Desconectar', exact: true }).click();
  await expect(cartao(page).getByText('A conexão com o WhatsApp foi removida')).toBeVisible();
});

const FICHA: AlunoDetalhe = {
  id: ID, nome: 'Aluna Fictícia', email: ALUNO.email, telefone: '(45) 99999-8888', objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, ultimoAcesso: { tipo: 'LOGIN', em: '2026-12-17T15:30:00Z' },
};

async function abrirFicha(page: Page, largura: number, tema: Tema, avisos: AvisosDaFichaDoAluno, extra: object = {}) {
  const api = await entrar(page, largura, tema, {
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/avisos-pelo-whatsapp`]: { corpo: avisos },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/cuidados`]: { corpo: [] },
  }, extra);
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Dados do aluno' })).toBeVisible();
  return api;
}
