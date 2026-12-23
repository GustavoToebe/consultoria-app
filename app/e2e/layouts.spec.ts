import { expect, test, type Page } from '@playwright/test';

import type { CatalogoMetaWhatsAppResponse, LayoutDeEnvio, LayoutRequest } from '../src/api/layouts';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Módulo de Layouts de Comunicação (`Negócio › Layouts`, `/treinador/layouts`):
 * - Listagem de layouts ativos com selo Padrão/Ativo.
 * - Criação de Novo Layout (a edição, o filtro, o conflito e o só leitura ficam em `layouts-e-contratos.spec.ts`) modo WhatsApp com inserção de `#TAG#` pelo painel e balão de prévia ao vivo.
 * - Modo WhatsApp Oficial (Meta Cloud API) carregando templates aprovados e mapeando Variável 1 / Variável 2.
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PERMISSOES = [...PERMISSOES_TREINADOR, 'LAYOUT_LER', 'LAYOUT_ALTERAR', 'WHATSAPP_ALTERAR'];

const LAYOUT_EXISTENTE: LayoutDeEnvio = {
  id: 'lay-0000-0000-4000-8000-000000000001',
  nome: 'Parabéns padrão',
  tipoLayout: 'ANIVERSARIO',
  tipoEnvio: 'WHATSAPP',
  assunto: null,
  conteudo: 'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#! Tudo de bom!',
  metaModeloNome: null,
  metaModeloIdioma: null,
  metaVariaveis: null,
  ativo: true,
  padrao: true,
  versao: 1,
  atualizadoEm: '2026-12-08T10:00:00Z',
};

const CATALOGO_META: CatalogoMetaWhatsAppResponse = {
  whatsappHabilitado: true,
  conectado: true,
  phoneNumberId: '100200300',
  numeroExibicao: '+55 11 91234-5678',
  nomeVerificado: 'Consultoria Fictícia',
  metaIndisponivel: false,
  templates: [
    {
      nome: 'boas_vindas_v1',
      idioma: 'pt_BR',
      categoria: 'UTILITY',
      cabecalho: 'Bem-vindo!',
      corpo: 'Olá {{1}}, seja bem-vindo à {{2}}!',
      rodape: 'Equipe',
      quantidadeVariaveis: 2,
    },
  ],
};

async function abrirLayouts(page: Page, largura: number, rotasExtra: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  let layouts: LayoutDeEnvio[] = [LAYOUT_EXISTENTE];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, whatsappHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /layouts': (_p, r) => json(r, layouts),
    'GET /layouts/whatsapp-oficial/templates': { corpo: CATALOGO_META },
    'POST /layouts': (p, r) => {
      const c = p.corpo as LayoutRequest;
      const criado: LayoutDeEnvio = {
        id: `lay-0000-0000-4000-8000-00000000000${layouts.length + 1}`,
        nome: c.nome,
        tipoLayout: c.tipoLayout,
        tipoEnvio: c.tipoEnvio,
        assunto: c.assunto ?? null,
        conteudo: c.conteudo,
        metaModeloNome: c.metaModeloNome ?? null,
        metaModeloIdioma: c.metaModeloIdioma ?? null,
        metaVariaveis: c.metaVariaveis ?? null,
        ativo: c.ativo,
        padrao: c.padrao,
        versao: 1,
        atualizadoEm: '2026-12-08T12:00:00Z',
      };
      layouts = [criado, ...layouts];
      return json(r, criado, 201);
    },
    ...rotasExtra,
  });
  await page.goto('/treinador/layouts');
  await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`Layouts em ${largura}px`, () => {
    test('lista layouts ativos, cria Novo Layout WhatsApp com tag #PESSOA.PRIMEIRO_NOME# e prévia ao vivo', async ({ page }) => {
      const api = await abrirLayouts(page, largura);
      await expect(page.getByText('Parabéns padrão')).toBeVisible();
      await expect(page.getByText('Padrão', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Novo layout', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Novo layout' })).toBeVisible();

      await page.getByLabel('Nome do layout').fill('Parabéns animado');
      const campoMensagem = page.getByLabel('Mensagem do WhatsApp');
      await campoMensagem.fill('Olá ');
      await campoMensagem.press('End');
      // 11/12: no celular a coluna de tags vira o "Inserir tag" da barra, que abre a mesma lista numa folha.
      if (largura < 1000) await page.getByRole('button', { name: 'Inserir tag', exact: true }).click();
      await page.getByRole('button', { name: 'Inserir tag #PESSOA.PRIMEIRO_NOME#: Primeiro nome da pessoa' }).click();

      await expect(campoMensagem).toHaveValue('Olá #PESSOA.PRIMEIRO_NOME#');
      // Balão de prévia ao vivo substitui a tag pelo exemplo fictício ("Mariana").
      await expect(page.getByText('Prévia no WhatsApp')).toBeVisible();
      await expect(page.getByText('Olá Mariana', { exact: false })).toBeVisible();

      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByText('Layout criado.')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();

      const post = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/layouts');
      expect(post?.corpo).toMatchObject({
        nome: 'Parabéns animado',
        tipoLayout: 'ANIVERSARIO',
        tipoEnvio: 'WHATSAPP',
        conteudo: 'Olá #PESSOA.PRIMEIRO_NOME#',
      });
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('"Respostas prontas" em Interessados abre os Layouts já filtrados em Interessado', async ({ page }) => {
      const api = await abrirLayouts(page, largura);
      await page.goto('/treinador/interessados');
      await page.getByRole('button', { name: 'Respostas prontas' }).click();
      await expect(page).toHaveURL(/\/treinador\/layouts\?tipo=INTERESSADO$/);
      await expect(page.getByRole('button', { name: /Remover filtro Tipo: Interessado/ })).toBeVisible();
      await expect.poll(() => api.pedidos.filter((p) => p.caminho === '/layouts').at(-1)?.busca.get('tipoLayout')).toBe('INTERESSADO');
      expect(api.errosDaPagina).toEqual([]);
    });

    test('modo WhatsApp Oficial: escolhe template aprovado da Meta e mapeia Variável 1 e Variável 2', async ({ page }) => {
      const api = await abrirLayouts(page, largura);
      await page.getByRole('button', { name: 'Novo layout', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Novo layout' })).toBeVisible();

      await page.getByLabel('Nome do layout').fill('Boas-vindas oficial Meta');
      // Troca o Tipo de Envio para WhatsApp Oficial.
      await page.getByRole('button', { name: /^Tipo de envio \*: / }).click();
      await page.getByRole('dialog').getByRole('radio', { name: 'WhatsApp Oficial', exact: true }).click();

      await expect(page.getByText('Consultoria Fictícia · +55 11 91234-5678')).toBeVisible();
      await page.getByRole('button', { name: /^Template aprovado \*: / }).click();
      await page.getByRole('dialog').getByRole('radio', { name: /boas_vindas_v1 \(pt_BR\)/ }).click();

      // Clica nas tags do painel para preencher Variável 1 e Variável 2 em sequência.
      await page.getByRole('button', { name: 'Inserir tag #PESSOA.PRIMEIRO_NOME#: Primeiro nome da pessoa' }).click();
      await page.getByRole('button', { name: 'Inserir tag #CONSULTORIA.NOME#: Nome da consultoria' }).click();

      await expect(page.getByText('Olá #PESSOA.PRIMEIRO_NOME#, seja bem-vindo à #CONSULTORIA.NOME#!')).toBeVisible();

      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByText('Layout criado.')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();

      const post = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/layouts');
      expect(post?.corpo).toMatchObject({
        nome: 'Boas-vindas oficial Meta',
        tipoEnvio: 'WHATSAPP_OFICIAL',
        metaModeloNome: 'boas_vindas_v1',
        metaModeloIdioma: 'pt_BR',
        metaVariaveis: ['#PESSOA.PRIMEIRO_NOME#', '#CONSULTORIA.NOME#'],
      });
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}
