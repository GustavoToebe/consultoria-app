import { expect, test, type Page } from '@playwright/test';

import type { Marca } from '../src/api/tipos';
import { CONSULTORIA, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ACESSO_TOTAL } from './sem-faixa-vazia/base';

/**
 * Teste grátis (hotfix de 15/12): com `emTeste` no `GET /eu`, a Marca (logo), a Importação assistida e "Trazer dieta de PDF"
 * mostram "Disponível depois de assinar um plano." no aviso pintado (`aviso-fora-do-teste`) e no `motivo` dos botões
 * desabilitados, "Ver planos" só para quem tem `CONTA_LER` e nenhum pedido sai; o 403 `RECURSO_FORA_DO_TESTE` que chega
 * mesmo assim mostra o mesmo aviso, não o erro genérico. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const AVISO = 'Disponível depois de assinar um plano.';
const RECUSA = { status: 403, corpo: { status: 403, codigo: 'RECURSO_FORA_DO_TESTE', message: AVISO } };
const LOGO_URL = '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const BASE = '/importacoes/assistidas/sessoes';
const DIETA_PLANO_ID = 'p0000000-0000-4000-8000-0000000003d1';
const DIETA_ALUNO_ID = 'a0000000-0000-4000-8000-0000000003d2';

async function abrirMarca(page: Page, emTeste: boolean) {
  const marca: Marca = { ...MARCA, logoUrl: LOGO_URL };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, emTeste })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /consultoria': (_p, r) => json(r, { ...CONSULTORIA, marca }),
    'PUT /consultoria/marca/logo': RECUSA,
    'DELETE /consultoria/marca/logo': (_p, r) => json(r, { ...marca, logoUrl: null }),
    [`GET ${LOGO_URL}`]: (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  });
  await page.goto('/treinador/configuracoes/marca');
  await expect(page.getByRole('heading', { name: 'Marca', level: 1 })).toBeVisible();
  return api;
}

async function soltar(page: Page, testId: string, nome: string, tipo: string) {
  const dados = await page.evaluateHandle(([n, t]) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(64)], n, { type: t }));
    return dt;
  }, [nome, tipo] as const);
  const area = page.getByTestId(testId);
  await area.dispatchEvent('dragenter', { dataTransfer: dados });
  await area.dispatchEvent('dragover', { dataTransfer: dados });
  await area.dispatchEvent('drop', { dataTransfer: dados });
}

async function abrirImportacao(page: Page, o: { emTeste: boolean; permissoes: string[] }) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes, emTeste: o.emTeste })),
    [`GET ${BASE}`]: (_p, r) => json(r, []),
    [`POST ${BASE}`]: RECUSA,
  });
  await page.goto('/treinador/importacao/assistida');
  await expect(page.getByTestId('area-de-soltar')).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`teste grátis, ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('Marca: aviso pintado com "Ver planos", trocar desabilitado com motivo, soltar desligado e remover segue', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrirMarca(page, true);
      const aviso = page.getByTestId('aviso-fora-do-teste');
      await expect(aviso).toContainText(AVISO);
      await expect(aviso.getByRole('link', { name: 'Ver planos' })).toHaveAttribute('href', '/treinador/minha-conta');
      await expect(page.getByRole('button', { name: 'Trocar logo' })).toBeDisabled();
      // Aviso pintado + motivo sob "Trocar logo".
      await expect(page.getByText(AVISO)).toHaveCount(2);
      await soltar(page, 'logo-nos-fundos', 'logo.png', 'image/png');
      await expect(page.getByRole('button', { name: 'Remover logo' })).toBeEnabled();
      expect(pedidos.some((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca/logo')).toBe(false);
      expect(errosDaPagina).toEqual([]);
    });

    test('Importação assistida: aviso sem "Ver planos" para quem não vê a conta, botões desabilitados com motivo', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrirImportacao(page, { emTeste: true, permissoes: [...PERMISSOES_TREINADOR, 'DIETA_ALTERAR'] });
      const aviso = page.getByTestId('aviso-fora-do-teste');
      await expect(aviso).toContainText(AVISO);
      await expect(aviso.getByRole('link', { name: 'Ver planos' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Escolher arquivos' })).toBeDisabled();
      await expect(page.getByRole('button', { name: 'Colar texto' })).toBeDisabled();
      // Aviso pintado + motivo sob "Escolher arquivos" e "Colar texto".
      await expect(page.getByText(AVISO)).toHaveCount(3);
      await soltar(page, 'area-de-soltar', 'plano.csv', 'text/csv');
      await expect(page.getByRole('list', { name: 'Arquivos do último envio' })).toHaveCount(0);
      expect(pedidos.some((p) => p.metodo === 'POST' && p.caminho.startsWith(BASE))).toBe(false);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('Trazer pronto da dieta: abre em "Colar texto"; na aba Arquivo, aviso pintado e "Escolher arquivo" desabilitado com motivo', async ({ page }) => {
  const { errosDaPagina } = await (async () => {
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, emTeste: true, migracaoAssistidaHabilitada: true })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /alimentos': { corpo: [] },
      'GET /consultoria': { corpo: CONSULTORIA },
      [`GET /alunos/${DIETA_ALUNO_ID}`]: { corpo: { id: DIETA_ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /planos-dieta/${DIETA_PLANO_ID}`]: {
        corpo: {
          plano: { id: DIETA_PLANO_ID, alunoId: DIETA_ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true, versaoPublicada: null, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1 },
          rascunho: { objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, refeicoes: [], variacoes: [], suplementacao: [], ergogenicos: null },
          versoes: [],
        },
      },
    });
    await page.goto(`/treinador/dietas/${DIETA_PLANO_ID}/editar`);
    await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
    return api;
  })();
  const folha = page.getByRole('dialog', { name: 'Trazer dieta pronta' });
  await expect(folha.getByRole('textbox', { name: 'Texto da dieta', exact: true })).toBeVisible();
  await folha.getByRole('radio', { name: 'Arquivo', exact: true }).click();
  await expect(folha.getByTestId('aviso-fora-do-teste')).toContainText(AVISO);
  await expect(folha.getByTestId('aviso-fora-do-teste').getByRole('link', { name: 'Ver planos' })).toHaveAttribute('href', '/treinador/minha-conta');
  await expect(folha.getByRole('button', { name: 'Escolher arquivo' })).toBeDisabled();
  await expect(folha.getByText(AVISO)).toHaveCount(2);
  expect(errosDaPagina).toEqual([]);
});

test('o 403 do teste grátis vira o aviso na Marca', async ({ page }) => {
  await abrirMarca(page, false);
  await expect(page.getByTestId('aviso-fora-do-teste')).toHaveCount(0);
  await expect(page.getByText(AVISO)).toHaveCount(0);
  await soltar(page, 'logo-nos-fundos', 'logo.png', 'image/png');
  await expect(page.getByTestId('aviso-fora-do-teste')).toContainText(AVISO);
  await expect(page.getByRole('button', { name: 'Trocar logo' })).toBeDisabled();
  await expect(page.getByText(AVISO)).toHaveCount(2);
});

test('o 403 do teste grátis vira o aviso na Importação assistida', async ({ page }) => {
  await abrirImportacao(page, { emTeste: false, permissoes: [...ACESSO_TOTAL] });
  await expect(page.getByTestId('aviso-fora-do-teste')).toHaveCount(0);
  await expect(page.getByText(AVISO)).toHaveCount(0);
  await soltar(page, 'area-de-soltar', 'plano.csv', 'text/csv');
  const aviso = page.getByTestId('aviso-fora-do-teste');
  await expect(aviso).toContainText(AVISO);
  await expect(aviso.getByRole('link', { name: 'Ver planos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Escolher arquivos' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Colar texto' })).toBeDisabled();
  await expect(page.getByText(AVISO)).toHaveCount(3);
});
