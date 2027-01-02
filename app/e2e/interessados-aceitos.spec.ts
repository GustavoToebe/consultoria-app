import { expect, test, type Page } from '@playwright/test';

import type { InscricaoDetalhe, InscricaoResumo } from '../src/api/inscricoesTipos';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { ALUNO_FINANCEIRO_ID } from './financeiro-falso';
import { contagensFalsas, detalheFalso, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Aceitos à vista (`docs/planos/interessados-crm-v3.md`, passo 1): a faixa Em atendimento · Aceitos · Encerrados · Todos na
 * Lista, a data do aceite e "Abrir ficha", "Ver aceitos" no Kanban e "Respostas da inscrição" na ficha › Dados. API
 * simulada; só dados fictícios. Capturas com `E2E_CAPTURAS`: `<base>/aceitos-<caso>-<largura>-<tema>.png`.
 */

const ID = ALUNO_FINANCEIRO_ID;
const SEM_FICHA = PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_LER');
const SEM_SENSIVEL = PERMISSOES_TREINADOR.filter((p) => !p.startsWith('ALUNO_SENSIVEL_'));

const NOVA = resumoFalso(1, { nome: 'Ana Nova' });
const CONTATO = resumoFalso(2, { nome: 'Caio Contato', situacao: 'EM_CONTATO' });
// 02h30 de 13/10 em UTC ainda é 12/10 em Brasília.
const ACEITA = resumoFalso(3, { nome: 'Bruna Aceita', situacao: 'ACEITA', alunoId: ID, aceitaEm: '2026-10-13T02:30:00Z' });
const ACEITA_LONGA = resumoFalso(4, { nome: 'Maximiliano Alexandre Fictício de Albuquerque Cavalcanti', situacao: 'ACEITA', aceitaEm: null });
const RECUSADA = resumoFalso(5, { nome: 'Davi Recusado', situacao: 'RECUSADA' });
const TODAS = [NOVA, CONTATO, ACEITA, ACEITA_LONGA, RECUSADA];

const GRUPOS: Record<string, (i: InscricaoResumo) => boolean> = {
  ABERTAS: (i) => ['NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO'].includes(i.situacao),
  ENCERRADAS: (i) => ['RECUSADA', 'DESISTIU'].includes(i.situacao),
  TODAS: () => true,
};

const captura = async (page: Page, nome: string) => {
  if (!process.env.E2E_CAPTURAS) return;
  // O indicador da aba termina de deslizar antes da foto.
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/aceitos-${nome}.png` });
};

async function preparar(page: Page, largura: number, respostas: RespostasApi = {}, { permissoes = PERMISSOES_TREINADOR, tema = 'CLARO' }: { permissoes?: string[]; tema?: string } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  await fixarHoje(page);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 1, EM_CONTATO: 1, ACEITA: 2, RECUSADA: 1 }) },
    'GET /inscricoes': (p, route) => {
      const situacao = p.busca.get('situacao') ?? 'ABERTAS';
      const itens = TODAS.filter(GRUPOS[situacao] ?? ((i) => i.situacao === situacao));
      return json(route, { itens, total: itens.length });
    },
    ...respostas,
  });
}

const grupo = (page: Page, nome: string) => page.getByRole('tab', { name: nome });
const linha = (page: Page, i: InscricaoResumo) => page.getByRole('button', { name: `Abrir inscrição de ${i.nome}` });

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test('faixa: contagens, uma linha só, endereço que aguenta atualizar e link direto, e a situação fina marca o grupo', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await preparar(page, largura);
      await page.goto('/treinador/interessados');
      const faixa = ['Em atendimento (2)', 'Aceitos (2)', 'Encerrados (1)', 'Todos (5)'];
      for (const nome of faixa) await expect(grupo(page, nome)).toHaveCount(1);
      await expect(grupo(page, faixa[0])).toHaveAttribute('aria-selected', 'true');
      await expect(linha(page, NOVA)).toBeVisible();
      await expect(linha(page, ACEITA)).toHaveCount(0);
      // Uma linha: mesmo topo e mesma altura nas quatro; a página não rola na horizontal.
      const caixas = await Promise.all(faixa.map(async (n) => (await grupo(page, n).boundingBox())!));
      for (const c of caixas) {
        expect(Math.abs(c.y - caixas[0].y)).toBeLessThanOrEqual(1);
        expect(Math.abs(c.height - caixas[0].height)).toBeLessThanOrEqual(1);
        expect(c.height).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await captura(page, `atendimento-${largura}-claro`);

      await grupo(page, faixa[2]).click();
      await expect(page).toHaveURL(/situacao=ENCERRADAS/);
      await expect(linha(page, RECUSADA)).toBeVisible();
      await expect(linha(page, ACEITA)).toHaveCount(0);
      await page.reload();
      await expect(grupo(page, faixa[2])).toHaveAttribute('aria-selected', 'true');
      await expect(linha(page, RECUSADA)).toBeVisible();

      // Link direto com situação fina: o grupo fica marcado e o ✕ do chip volta ao grupo.
      await page.goto('/treinador/interessados?situacao=RECUSADA');
      await expect(grupo(page, faixa[2])).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('Situação: Recusadas')).toBeVisible();
      await page.getByRole('button', { name: /Situação: Recusadas/ }).click();
      await expect(page).toHaveURL(/situacao=ENCERRADAS/);
      await expect(page.getByText('Situação: Recusadas')).toHaveCount(0);

      // O painel de filtros mostra o grupo escolhido entre as situações.
      await page.getByRole('button', { name: /^Filtros/ }).click();
      await expect(page.getByRole('dialog', { name: 'Filtros de inscrições' }).getByRole('radio', { name: 'Encerradas · 1' })).toBeChecked();
      await captura(page, `painel-${largura}-claro`);
      await page.keyboard.press('Escape');
      await grupo(page, faixa[0]).click();
      await expect(page).not.toHaveURL(/situacao=/);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Aceitos: a data do aceite no lugar do retorno e "Abrir ficha" só de quem tem ficha para abrir', async ({ page }) => {
      await preparar(page, largura, { [`GET /alunos/${ID}`]: { corpo: FICHA } });
      await page.goto('/treinador/interessados');
      await grupo(page, 'Aceitos (2)').click();
      await expect(linha(page, ACEITA)).toBeVisible();
      await expect(page.getByText('Aceito em').first()).toBeVisible();
      await expect(page.getByText('12/10/2026')).toBeVisible();
      await expect(page.getByText('Próximo retorno')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Abrir ficha de/ })).toHaveCount(1);
      await captura(page, `lista-${largura}-claro`);
      await page.getByRole('button', { name: 'Abrir ficha de Bruna Aceita' }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}`));
      // Voltar da ficha cai de novo em Aceitos.
      await page.goBack();
      await expect(grupo(page, 'Aceitos (2)')).toHaveAttribute('aria-selected', 'true');
      await expect(linha(page, ACEITA)).toBeVisible();
    });

    test('sem ALUNO_LER não há "Abrir ficha"; lista vazia e erro da API dizem o que houve', async ({ page }) => {
      let falhar = false;
      await preparar(page, largura, {
        'GET /inscricoes/contagens': { corpo: contagensFalsas() },
        'GET /inscricoes': (p, route) => (falhar ? json(route, erroApi(500, 'Erro interno.').corpo, 500)
          : json(route, p.busca.get('situacao') === 'ACEITA' ? { itens: [{ ...ACEITA, alunoId: null }], total: 1 } : { itens: [], total: 0 })),
      }, { permissoes: SEM_FICHA, tema: 'ESCURO' });
      await page.goto('/treinador/interessados?situacao=ACEITA');
      await expect(linha(page, ACEITA)).toBeVisible();
      await expect(page.getByRole('button', { name: /^Abrir ficha de/ })).toHaveCount(0);
      await grupo(page, 'Encerrados (0)').click();
      await expect(page.getByText('Quem for recusado ou desistir aparece aqui.')).toBeVisible();
      await captura(page, `vazio-${largura}-escuro`);
      falhar = true;
      await grupo(page, 'Todos (0)').click();
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await expect(grupo(page, 'Todos (0)')).toHaveAttribute('aria-selected', 'true');
    });

    test('Kanban: "Ver aceitos (2)" leva à Lista em Aceitos e mantém o responsável', async ({ page }) => {
      await preparar(page, largura);
      await page.goto('/treinador/interessados?visao=kanban&meus=true');
      await expect(page.getByRole('checkbox', { name: 'Mostrar aceitas e encerradas' })).toBeVisible();
      await expect(grupo(page, 'Aceitos (2)')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ver aceitos (2)' })).toBeVisible();
      await captura(page, `kanban-${largura}-claro`);
      await page.getByRole('button', { name: 'Ver aceitos (2)' }).click();
      await expect(grupo(page, 'Aceitos (2)')).toHaveAttribute('aria-selected', 'true');
      await expect(page).toHaveURL(/situacao=ACEITA/);
      await expect(page).toHaveURL(/meus=true/);
      await expect(linha(page, ACEITA)).toBeVisible();
    });

    test('ficha › Dados: "Respostas da inscrição" abre as respostas, só leitura', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await preparar(page, largura, { ...DA_FICHA, [`GET /alunos/${ID}/inscricao`]: { corpo: INSCRICAO } });
      await abrirFicha(page);
      await expect(page.getByLabel('Respostas da inscrição: Enviadas em 18/10/2026')).toBeVisible();
      await page.getByRole('button', { name: 'Ver respostas' }).scrollIntoViewIfNeeded();
      await captura(page, `ficha-${largura}-claro`);
      await page.getByRole('button', { name: 'Ver respostas' }).click();
      const folha = page.getByRole('dialog', { name: 'Respostas da inscrição' });
      await expect(folha.getByText('Ganhar massa')).toBeVisible();
      await expect(folha.getByRole('textbox')).toHaveCount(0);
      await captura(page, `respostas-${largura}-claro`);
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ver respostas' })).toBeFocused();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('ficha › Dados: quem não veio de inscrição não vê a linha; outra falha mostra o erro e "Tentar de novo"', async ({ page }) => {
  let vezes = 0;
  await preparar(page, 1280, { ...DA_FICHA, [`GET /alunos/${ID}/inscricao`]: (_p, route) => {
    vezes += 1;
    return vezes === 1 ? json(route, erroApi(500, 'Erro interno.').corpo, 500) : json(route, erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
  } });
  await abrirFicha(page);
  await page.getByRole('listitem').filter({ hasText: 'Respostas da inscrição' }).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Respostas da inscrição')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Objetivo e observações' })).toBeVisible();
});

test('ficha › Dados: sem ALUNO_SENSIVEL_LER nem se pergunta pela inscrição', async ({ page }) => {
  const { pedidos } = await preparar(page, 1280, DA_FICHA, { permissoes: SEM_SENSIVEL });
  await abrirFicha(page);
  await expect(page.getByRole('heading', { name: 'Identificação' })).toBeVisible();
  await expect(page.getByText('Respostas da inscrição')).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho.endsWith('/inscricao'))).toEqual([]);
});

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, ultimoAcesso: { tipo: 'LOGIN', em: '2026-10-17T15:30:00Z' },
};
const DA_FICHA: RespostasApi = {
  [`GET /alunos/${ID}`]: { corpo: FICHA },
  [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
  [`GET /alunos/${ID}/cuidados`]: { corpo: [] },
  [`GET /alunos/${ID}/pastas`]: { corpo: [] },
  [`GET /alunos/${ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
};
const INSCRICAO: InscricaoDetalhe = detalheFalso(ACEITA, { objetivo: 'Ganhar massa', origemInformada: 'INSTAGRAM' });

async function abrirFicha(page: Page) {
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Dados do aluno' })).toBeVisible();
}
