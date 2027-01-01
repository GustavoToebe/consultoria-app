import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import type { AlunoSemRegistroCompleto, TelaSemRegistro } from '../src/api/semRegistro';
import type { AlunoResumo } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { conferirLayoutEstavel, conferirVaosEntreCartoes, esperarAssentar, vigiarConsole } from './layoutEstavel';

/**
 * Tela "Sem registro" (`/treinador/sem-registro`; 15/12: o mesmo desenho da lista de Alunos): barra de Alunos (busca,
 * "Filtros" com responsável, tag e aviso, "Ordenar por"), cartões de grupo por faixa (do mais urgente), a linha de Alunos com
 * o WhatsApp ao lado da seta, o "Selecionar" de Alunos com a barra de lote, "Voltaram a registrar", o ⓘ com a lista, o
 * teste-guarda nas larguras de PC e a estrutura comparada com a de Alunos. Dados fictícios; relógio em 19/10/2026.
 */

const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MARIA = { id: 'u-maria', nome: 'Maria Treinadora' };
const item = (n: number, nome: string, dias: number, extra: Partial<AlunoSemRegistroCompleto> = {}): AlunoSemRegistroCompleto => ({
  id: idDe(n), nome, dias, ultimoRegistro: null, ultimaSessao: null, planoDesde: null, avisoEnviadoEm: null, telefone: null,
  pasta: null, responsavel: null, tags: [], motivo: extra.ultimoRegistro ? 'PAROU' : 'NAO_REGISTROU', ...extra,
});
const TELA: TelaSemRegistro = {
  dias: 3, total: 3, avisosEnviados7Dias: 1, mensagem: 'Oi, {primeiro_nome}! Sentimos sua falta.',
  itens: [
    item(1, 'Bia Fictícia', 20, {
      ultimoRegistro: '2026-09-29', ultimaSessao: 'Treino A', avisoEnviadoEm: '2026-10-07T13:00:00Z', telefone: '(45) 99999-0001',
      pasta: { id: 'p1', titulo: 'Pasta de setembro' }, responsavel: MARIA, tags: [{ id: 't1', nome: 'Online', cor: '#2B6CD0' }],
    }),
    item(2, 'Ana Fictícia', 10, { ultimoRegistro: '2026-10-09' }),
    item(3, 'Caio Fictício', 5, { planoDesde: '2026-10-14', telefone: '(45) 99999-0003', responsavel: MARIA }),
  ],
  voltaram: [{ id: idDe(9), nome: 'Duda Fictícia', voltouEm: '2026-10-18', diasParado: 12 }],
};
/** Muitos em cada faixa, para as duas colunas e o teste-guarda. */
const MUITOS: TelaSemRegistro = {
  ...TELA, total: 18,
  itens: Array.from({ length: 18 }, (_, i) => item(i + 1, `Aluno Fictício ${String(i + 1).padStart(2, '0')}`, [20, 15, 9, 8, 5, 4][i % 6], {
    ultimoRegistro: i % 4 ? '2026-10-01' : null, pasta: i % 2 ? { id: `p${i}`, titulo: 'Pasta de outubro' } : null,
    responsavel: i % 3 ? MARIA : null, avisoEnviadoEm: i % 5 ? null : '2026-10-12T13:00:00Z', telefone: i % 2 ? '(45) 99999-0001' : null,
  })),
};
const TODAS = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'TREINO_LER', 'ATUALIZACAO_LER'];

async function abrir(page: Page, largura: number, o: { permissoes?: string[]; tela?: TelaSemRegistro; altura?: number } = {}) {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`treinos:${TREINADOR.id}:preferencias`, JSON.stringify({ diasSemRegistro: 3, larguraConteudo: 'AUTOMATICA' })] as const);
  await page.setViewportSize({ width: largura, height: o.altura ?? 900 });
  await fixarHoje(page);
  const tela = o.tela ?? TELA;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS })),
    'GET /painel/sem-registro': { corpo: tela },
    'GET /painel/contadores-menu': { corpo: { atualizacoesParaRevisar: 0, inscricoesNovas: 0, semRegistro: tela.total } },
    'GET /tags-de-alunos': { corpo: [{ id: 't1', nome: 'Online', cor: '#2B6CD0', totalAlunos: 1, versao: 0 }] },
    'GET /responsaveis': { corpo: [{ id: MARIA.id, nome: MARIA.nome }, { id: TREINADOR.id, nome: TREINADOR.nome }] },
  });
  await page.goto('/treinador/sem-registro?meus=false');
  return api;
}

const grupo = (page: Page, titulo: string) => page.locator('[data-testid="cartao"]').filter({ has: page.getByText(titulo, { exact: true }) });
const nomesDosLinks = (page: Page) => page.locator('[data-testid="cartao"] a[href^="/treinador/alunos/"]')
  .evaluateAll((ls) => ls.map((l) => (l.getAttribute('aria-label') ?? '').split(',')[0]));
const painel = (page: Page) => page.getByRole('dialog', { name: 'Filtros de alunos sem registro' });

test('grupos por faixa (do mais urgente), colunas de Alunos, sem números nem "Dias sem registro" (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  await expect(page.getByRole('heading', { name: 'Sem registro', level: 1 })).toBeVisible();
  const menu = page.getByRole('menubar');
  await expect(menu.getByRole('link', { name: 'Sem registro, 3 alunos sem registro', exact: true })).toHaveAttribute('href', '/treinador/sem-registro');
  // Ordem de urgência, com o subtítulo "N alunos · frase".
  await expect(page.locator('[data-testid="cartao"]').getByRole('heading', { level: 2 })).toHaveText(['14 dias ou mais', '7 a 13 dias', '4 a 6 dias']);
  await expect(page.getByText('1 aluno · Sem registrar há duas semanas ou mais.')).toBeVisible();
  // Cabeçalho das colunas em cada cartão; a linha é o link da ficha.
  for (const coluna of ['Aluno', 'Último treino', 'Pasta', 'Aviso automático', 'Responsável']) await expect(page.getByText(coluna, { exact: true })).toHaveCount(3);
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);
  const bia = grupo(page, '14 dias ou mais');
  await expect(bia.getByRole('link').first()).toHaveAttribute('href', `/treinador/alunos/${idDe(1)}`);
  await expect(bia.getByText('20 dias', { exact: true })).toBeVisible();
  await expect(bia.getByText('Pasta de setembro')).toBeVisible();
  await expect(bia.getByText('Enviado em 07/10')).toBeVisible();
  await expect(page.getByText('Não enviado', { exact: true })).toHaveCount(2);
  await expect(bia.getByText('Maria', { exact: true })).toBeVisible();
  await expect(grupo(page, '4 a 6 dias').getByText('Entrou, nunca registrou')).toBeVisible();
  // O WhatsApp ao lado da seta, com o motivo quando não há telefone.
  await expect(page.getByRole('button', { name: 'Lembrar Ana Fictícia no WhatsApp (sem telefone no cadastro)', exact: true })).toBeDisabled();
  // Saíram: os números do topo, o "Dias sem registro", os chips de faixa e as caixas sempre à vista.
  await expect(page.getByRole('button', { name: /Filtrar a lista$/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Dias sem registro/ })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  // As abas com o selo de contagem.
  await expect(page.getByRole('tab', { name: /^Sem registro/ })).toHaveAttribute('aria-selected', 'true');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('ⓘ ao lado do título: a lista com ícones (registro, faixas, aviso), dentro da janela', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('button', { name: 'Sobre esta tela' }).click();
  const balao = page.getByRole('dialog', { name: 'Sobre esta tela' });
  await expect(balao.getByText(/^Registro é qualquer série que o aluno lança no app/)).toBeVisible();
  await expect(balao.getByText(/^Faixas de dias sem registro: 4 a 6, 7 a 13 e 14 ou mais/)).toBeVisible();
  await expect(balao.getByText(/^O aviso automático/)).toBeVisible();
  const c = (await balao.boundingBox())!;
  expect(c.x).toBeGreaterThanOrEqual(0);
  expect(c.x + c.width).toBeLessThanOrEqual(1280);
  expect(c.y + c.height).toBeLessThanOrEqual(900);
});

test('busca, Filtros (responsável, tag, aviso) com chips removíveis e "Ordenar por"', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('textbox', { name: 'Buscar nome do aluno' }).fill('caio');
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Caio Fictício']);
  await page.getByRole('textbox', { name: 'Buscar nome do aluno' }).fill('');

  await page.getByRole('button', { name: /^Filtros/ }).click();
  await painel(page).getByRole('button', { name: 'Responsável: Todos. Escolher.' }).click();
  await page.getByRole('dialog', { name: 'Responsável' }).getByRole('checkbox', { name: 'Sem responsável' }).click();
  await page.keyboard.press('Escape');
  await painel(page).getByRole('button', { name: /^Mostrar / }).click();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Ana Fictícia']);
  await page.getByRole('button', { name: 'Tirar filtro: Responsável: Sem responsável' }).click();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);

  await page.getByRole('button', { name: /^Filtros/ }).click();
  await painel(page).getByRole('button', { name: /^Aviso automático/ }).click();
  await painel(page).getByRole('radio', { name: 'Já enviado', exact: true }).click();
  await painel(page).getByRole('button', { name: /^Mostrar / }).click();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Bia Fictícia']);
  await page.getByRole('button', { name: 'Tirar filtro: Aviso automático: Já enviado' }).click();

  // Ordenar por nome: cada grupo na ordem do nome (aqui, um por grupo; a ordem dos grupos não muda).
  await page.getByRole('radiogroup', { name: 'Ordenar por' }).getByRole('radio', { name: 'Nome', exact: true }).click();
  await expect(page.getByRole('radiogroup', { name: 'Ordenar por' }).getByRole('radio', { name: 'Nome', exact: true })).toBeChecked();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);
});

test('Selecionar: caixas só no modo, barra de lote, exportar e lembrar no WhatsApp um por vez', async ({ page }) => {
  await abrir(page, 1280);
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sair da seleção' })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Exportar' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Marcar visíveis' }).click();
  await expect(page.getByText('3 alunos marcados')).toBeVisible();

  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  const csv = await readFile((await (await baixando).path())!, 'utf8');
  expect(csv).toContain('aluno;dias_sem_registro');
  expect(csv).toContain('Bia Fictícia;20;2026-09-29;Treino A');
  expect(csv).not.toContain('99999');

  await page.getByRole('button', { name: 'Lembrar no WhatsApp' }).click();
  const folha = page.getByRole('dialog', { name: 'Lembrar no WhatsApp' });
  await expect(folha.getByText('Abertos: 0 de 2 · Sem telefone: 1')).toBeVisible();
  const [primeiro] = await Promise.all([page.waitForEvent('popup'), folha.getByRole('button', { name: 'Abrir WhatsApp de Bia Fictícia' }).click()]);
  await primeiro.waitForLoadState();
  expect(new URL(primeiro.url()).searchParams.get('text')).toBe('Oi, Bia! Sentimos sua falta.');
  await primeiro.close();
  const [segundo] = await Promise.all([page.waitForEvent('popup'), folha.getByRole('button', { name: 'Abrir WhatsApp de Caio Fictício' }).click()]);
  await segundo.waitForLoadState();
  expect(new URL(segundo.url()).pathname).toBe('/5545999990003');
  // Caio entrou e não registrou: o texto é o desse motivo, não o de quem parou.
  expect(new URL(segundo.url()).searchParams.get('text')).toBe('Oi, Caio! Vi que você já entrou no app, mas ainda não registrou nenhum treino. Ficou alguma dúvida?');
  await segundo.close();
  await expect(folha.getByRole('button', { name: 'Fechar' }).last()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sair da seleção' }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test('aba "Voltaram a registrar": o mesmo cartão e a mesma linha, com a busca', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('tab', { name: /^Voltaram a registrar/ }).click();
  const link = page.getByRole('link', { name: 'Duda Fictícia. Voltou em 18/10 · depois de 12 dias sem registro. Abrir a ficha' });
  await expect(link).toHaveAttribute('href', `/treinador/alunos/${idDe(9)}`);
  await expect(page.getByText('1 aluno · Registraram treino de novo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Buscar nome do aluno' }).fill('zzz');
  await expect(page.getByText('Nenhum aluno com essa busca.')).toBeVisible();
});

test('chips de motivo: contam, filtram e cada motivo leva o próprio texto de WhatsApp', async ({ page }) => {
  const itens = [TELA.itens[0]!, item(4, 'Duda Fictícia', 30, { motivo: 'NUNCA_ENTROU', planoDesde: '2026-09-19', telefone: '(45) 99999-0004' }), TELA.itens[2]!];
  await abrir(page, 1280, { tela: { ...TELA, itens, total: 3 } });
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  for (const chip of ['Todos · 3', 'Nunca entrou · 1', 'Entrou e não registrou · 1', 'Parou · 1']) await expect(page.getByRole('radio', { name: chip, exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Nunca entrou · 1', exact: true }).click();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Duda Fictícia']);
  await expect(page.getByText('Nunca entrou no app', { exact: true })).toBeVisible();
  const [aba] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Lembrar Duda Fictícia no WhatsApp', exact: true }).click()]);
  await aba.waitForLoadState();
  expect(new URL(aba.url()).searchParams.get('text')).toBe('Oi, Duda! Seu treino já está no app, mas você ainda não entrou. Quer ajuda para acessar?');
  await aba.close();
  await page.getByRole('radio', { name: 'Parou · 1', exact: true }).click();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Bia Fictícia']);
});

test('vazio: ninguém sem registro', async ({ page }) => {
  await abrir(page, 1280, { tela: { ...TELA, total: 0, itens: [], voltaram: [], avisosEnviados7Dias: 0 } });
  await expect(page.getByText('Todos os alunos registraram treino nos últimos 3 dias ✓')).toBeVisible();
});

test('perfil sem REGISTRO_LER: sem acesso e sem o item no menu', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280, { permissoes: PERMISSOES_TREINADOR });
  await expect(page.getByRole('heading', { name: 'Sem acesso a esta tela' })).toBeVisible();
  await expect(page.getByRole('menubar').getByRole('link', { name: /^Sem registro/ })).toHaveCount(0);
  expect(pedidos.some((p) => p.caminho === '/painel/sem-registro')).toBe(false);
});

test('celular (390px): a linha empilhada de Alunos, sem cabeçalho de colunas e sem rolagem lateral', async ({ page }) => {
  await abrir(page, 390);
  await expect(page.getByRole('heading', { name: 'Sem registro', level: 1 })).toBeVisible();
  await expect.poll(() => nomesDosLinks(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);
  await expect(page.getByText('Sem registro há 20 dias · Último treino 29/09 · Maria Treinadora')).toBeVisible();
  await expect(page.getByText('Último treino', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lembrar Ana Fictícia no WhatsApp (sem telefone no cadastro)', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// Teste-guarda (15/12): gap fixo de 24 entre cartões, nada se mexe em 2 s, sem rolagem lateral, ⓘ dentro da janela.
for (const [largura, altura] of [[1280, 900], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
  test(`guarda ${largura}px: cartões estáveis, vão fixo, sem rolagem lateral e o ⓘ na janela`, async ({ page }) => {
    const console = vigiarConsole(page);
    await abrir(page, largura, { tela: MUITOS, altura });
    await esperarAssentar(page, 'css:[data-testid="cartao"]', 3);
    await conferirLayoutEstavel(page, 'css:[data-testid="cartao"]');
    const colunas = await conferirVaosEntreCartoes(page, 'css:[data-testid="cartao"]', 24);
    // Duas colunas só quando cabem duas listas inteiras (a regra de Alunos); nunca cartão espalhado.
    expect(colunas.length).toBe(largura >= 2560 ? 2 : 1);
    if (colunas.length === 2) {
      // O último de cada coluna estica até a base da mais alta: as duas terminam na mesma linha.
      const fins = await page.locator('[data-testid="cartao"]').evaluateAll((els) => {
        const porColuna = new Map<number, number>();
        for (const e of els) { const r = e.getBoundingClientRect(); const k = Math.round(r.left); porColuna.set(k, Math.max(porColuna.get(k) ?? 0, r.bottom)); }
        return [...porColuna.values()];
      });
      expect(Math.abs(fins[0] - fins[1])).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Sobre esta tela' }).click();
    const c = (await page.getByRole('dialog', { name: 'Sobre esta tela' }).boundingBox())!;
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(largura);
    expect(console.resizeObserver).toEqual([]);
  });
}

// A mesma estrutura de Alunos: barra (busca, Filtros, Ordenar por), cartão de grupo (faixa do título, bolinha, cabeçalho das
// colunas), linha (link com a seta e o botão ao lado, recuo da primeira coluna) e o Selecionar (caixa à esquerda e barra de lote).
const ALUNOS: AlunoResumo[] = Array.from({ length: 3 }, (_, i) => ({
  id: idDe(i + 1), nome: `Aluno Fictício ${i + 1}`, ativo: true, temAcesso: true, planoAtivo: { id: `pl${i}`, titulo: 'Treino de outubro' },
  ultimoRegistro: '2026-10-18', responsavelId: TREINADOR.id, atualizacao: null,
}));

async function assinatura(page: Page) {
  await expect(page.locator('[data-testid="cartao"] a[href^="/treinador/alunos/"]').first()).toBeVisible();
  const estrutura = await page.evaluate(() => {
    const cartao = document.querySelector<HTMLElement>('[data-testid="cartao"]')!;
    const link = cartao.querySelector<HTMLElement>('a[href^="/treinador/alunos/"]')!;
    const linha = link.parentElement!;
    const cabecalho = [...cartao.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].find((e) => e.textContent?.startsWith('Aluno'))!;
    const r = (e: Element) => e.getBoundingClientRect();
    return {
      // O título do grupo (h2) com a bolinha ao lado, na faixa do cartão.
      faixaDoTitulo: !!cartao.querySelector('h2, [role="heading"][aria-level="2"]'),
      cabecalhoDasColunas: !!cabecalho,
      seta: !!link.querySelector('[data-testid="seta-da-linha"]'),
      botaoAoLado: !!linha.querySelector(':scope > div button, :scope > div [role="button"]'),
      // Recuo da primeira coluna dentro do cartão: o cabeçalho e a célula começam no mesmo lugar nas duas telas.
      recuoDoCabecalho: Math.round(r(cabecalho.firstElementChild!).left - r(cartao).left),
      recuoDaLinha: Math.round(r(link).left - r(cartao).left),
    };
  });
  const barra = {
    busca: await page.getByRole('textbox', { name: 'Buscar nome do aluno' }).count(),
    filtros: await page.getByRole('button', { name: /^Filtros/ }).count(),
    ordenar: await page.getByRole('radiogroup', { name: 'Ordenar por' }).count(),
  };
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
  const caixa = page.getByRole('checkbox').first();
  await expect(caixa).toBeVisible();
  // A caixa à esquerda, no mesmo lugar da linha dentro do cartão, e a linha deixa de ser link.
  const selecao = await caixa.evaluate((el) => ({
    recuo: Math.round(el.getBoundingClientRect().left - el.closest('[data-testid="cartao"]')!.getBoundingClientRect().left),
    linksNoCartao: el.closest('[data-testid="cartao"]')!.querySelectorAll('a[href^="/treinador/alunos/"]').length,
  }));
  const lote = await page.getByText('Nenhum aluno marcado.').count();
  return { estrutura, barra, selecao, lote };
}

test('Sem registro tem a mesma estrutura da lista de Alunos (barra, cartão, linha e seleção)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixarHoje(page);
  await simularApi(page, {
    // O "Ordenar por" de Alunos só existe com o financeiro (a ordem por atraso): a mesma barra pede a mesma sessão.
    ...(await sessao(page, TREINADOR, { permissoes: [...TODAS, 'FINANCEIRO_LER'], pagamentosHabilitados: true })),
    'GET /painel/sem-registro': { corpo: TELA },
    'GET /painel/contadores-menu': { corpo: { atualizacoesParaRevisar: 0, inscricoesNovas: 0, semRegistro: 3 } },
    'GET /tags-de-alunos': { corpo: [] },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /alunos': { corpo: { itens: ALUNOS, total: ALUNOS.length } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  });
  await page.goto('/treinador/alunos?meus=false');
  const alunos = await assinatura(page);
  await page.goto('/treinador/sem-registro?meus=false');
  const semRegistro = await assinatura(page);
  expect(semRegistro).toEqual(alunos);
  expect(alunos.estrutura.faixaDoTitulo && alunos.estrutura.cabecalhoDasColunas && alunos.estrutura.seta && alunos.estrutura.botaoAoLado).toBe(true);
  expect(alunos.lote).toBe(1);
});
