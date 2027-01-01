import { expect, test, type Page } from '@playwright/test';

import type { PerfilEquipe } from '../src/api/equipeTipos';
import type { AlunoDetalhe, ConteudoMobilidadeApi, EuResponse, PlanoDetalhe, Receita } from '../src/api/tipos';
import { CATALOGO_DE_EXEMPLO } from '../src/dominio/catalogoDePermissoes.exemplo';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { botaoDaConta, menuDaConta } from './menuDaConta';
import { fixarHoje } from './aluno';
import { nomesDasAcoesDoLote } from './barra-de-selecao';
import { focarPeloTecladoComAnel } from './anelDeFoco';
import {
  COBRANCA_ATRASADA, CONFERENCIA_VALOR_DIFERENTE, estadoFinanceiro, PERMISSOES_FINANCEIRO, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro,
} from './financeiro-falso';

/**
 * Permissões da equipe (01/12, reuniões de 28 e 30/11): ver abre em leitura (R1130-C26), a permissão nova vale ao trocar de
 * tela sem F5 (R1130-C27/C28), o perfil típico "Treinador" percorre as telas principais (R1128-C36), o nível de cada
 * recurso em palavras no editor de perfil (R1128-C42) e a opção "Só os próprios alunos" (R1128-C38). Só dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000p1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000p1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000p1';

const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Faça antes do treino, sem pressa.',
  secoes: [{ uid: 's1', titulo: 'Aquecimento', itens: [
    { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
    { uid: 'i2', nome: 'Rotação torácica', prescricao: '2 x 8 cada lado', videoUrl: null },
  ] }],
};
const MODELO: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Mobilidade de quadril', descricao: 'Modelo fictício.', conteudo: MOBILIDADE, ordem: 0, pastaId: null, versao: 1 };
const PLANO: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: { id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1 },
  rascunho: MOBILIDADE,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000p1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

/** Perfil típico "Treinador" (R1128-C36): atualizações, feedback, anamnese, planos; modelos, biblioteca e dados sensíveis só ver; sem financeiro, equipe nem pagamentos. */
const TREINADOR_TIPICO = [
  'PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'ALUNO_CONVITE', 'ALUNO_SENSIVEL_LER', 'REGISTRO_LER', 'REGISTRO_REAGIR', 'INSCRICAO_LER',
  'PASTA_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR',
  'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'ANAMNESE_LER', 'ANAMNESE_ALTERAR', 'QUESTIONARIO_LER', 'BIBLIOTECA_LER', 'MODELO_LER',
];

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: 'Aluna Fictícia', email: 'aluna@exemplo.test', telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: 'aluna@exemplo.test', aguardandoPrimeiroAcesso: false,
};

const BASE: RespostasApi = {
  'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  'GET /pastas-modelos': { corpo: [] },
  'GET /receitas': { corpo: [MODELO] },
  [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
  [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
  [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
  [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: PLANO },
};

/**
 * Sessão com o `/eu` vivo: `permissoes` é a lista que o servidor devolve agora (o teste muda no meio). Uma marca na
 * `window` some se a página recarregar (F5), para provar que a permissão chegou sem recarga.
 */
async function abrir(page: Page, permissoes: string[], extra: RespostasApi = {}, perfil?: EuResponse['perfil']) {
  const base = await sessao(page, TREINADOR, { permissoes, ...(perfil ? { perfil } : {}) });
  const eu = (base['GET /eu'] as { corpo: EuResponse }).corpo;
  const api = await simularApi(page, { ...base, ...BASE, 'GET /eu': (_p, route) => json(route, { ...eu, permissoes }), ...extra });
  const eus = () => api.pedidos.filter((p: PedidoFalso) => p.metodo === 'GET' && p.caminho === '/eu').length;
  return { ...api, eus };
}

/** Pedidos que gravam algo (a renovação da sessão é POST e não conta). */
const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh').map((p) => `${p.metodo} ${p.caminho}`);
const semAcesso = (page: Page) => page.getByText('Sem acesso a esta tela', { exact: true });

test.describe('ver abre em leitura (R1130-C26)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('modelo de mobilidade só com MODELO_LER: o nome na lista abre a leitura, sem nenhum controle de escrita', async ({ page }) => {
    const { errosDaPagina, pedidos } = await abrir(page, [...PERMISSOES_TREINADOR, 'MODELO_LER']);
    await page.goto('/treinador/planejamento?aba=mobilidade');
    await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
    // Frente 4 (D6): o botão "Ver" saiu; o nome do modelo é o link "Ver <nome>" e abre a visualização no `/:id`.
    await expect(page.getByRole('button', { name: `Ver ${MODELO.nome}` })).toHaveCount(0);
    await page.getByRole('link', { name: `Ver ${MODELO.nome}` }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO_ID}$`));
    // Frente 4, passo 5: a visualização própria do modelo de mobilidade, com o selo "Somente leitura" no lugar da frase.
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    // 15/12 (61a31a85b): a visualização é o editor em leitura (lista + item aberto); o item aberto tem o nome no título.
    await expect(page.getByRole('heading', { name: 'Gato-vaca', exact: true })).toBeVisible();
    // 14/12: as orientações ficam no "Sobre o modelo", que nasce recolhido (como no editor).
    await page.getByRole('button', { name: 'Sobre o modelo, recolhido' }).click();
    await expect(page.getByText('Faça antes do treino, sem pressa.', { exact: true })).toBeVisible();
    for (const nome of ['Salvar modelo', 'Aplicar ao aluno', 'Editar nome', 'Novo item', 'Nova seção']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    expect(escritas(pedidos)).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('plano de mobilidade do aluno só com TREINO_LER: abre em leitura, sem Salvar, Publicar nem Modelos', async ({ page }) => {
    const { errosDaPagina, pedidos } = await abrir(page, [...PERMISSOES_TREINADOR, 'TREINO_LER']);
    await page.goto(`/treinador/mobilidades/${MOB_ID}`);
    // Frente 4, passo 5: a visualização própria da mobilidade, com o selo "Somente leitura" no lugar da frase.
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    await expect(page.getByText('Rotação torácica', { exact: true })).toBeVisible();
    await expect(semAcesso(page)).toHaveCount(0);
    for (const nome of [/^Salvar/, /^Publicar/, /^Modelos$/, /^Novo item/]) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    expect(escritas(pedidos)).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('treino do aluno só com TREINO_LER: abre a visualização, com "Ver como o aluno" e sem escrita', async ({ page }) => {
    const TREINO_ID = 'p0000000-0000-4000-8000-0000000000t1';
    const treino = { ...PLANO, plano: { ...PLANO.plano, id: TREINO_ID, titulo: 'Treino de teste' },
      rascunho: { sessoes: [{ uid: 't1', nome: 'Treino A', exercicios: [] }] } };
    const { errosDaPagina, pedidos } = await abrir(page, [...PERMISSOES_TREINADOR, 'TREINO_LER'], { [`GET /planos-treino/${TREINO_ID}`]: { corpo: treino } });
    await page.goto(`/treinador/treinos/${TREINO_ID}`);
    // Frente 4, passo 2: a visualização própria do treino, com o selo "Somente leitura" no lugar da frase de leitura.
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    await expect(semAcesso(page)).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /Treino A/ })).toBeVisible();
    await expect(page.getByText('Nenhum exercício nesta sessão.', { exact: true })).toBeVisible();
    for (const nome of [/^Salvar/, /^Publicar/, /^Modelos$/, /^Editar$/]) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Ver como o aluno' })).toBeVisible();
    expect(escritas(pedidos)).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('com MODELO_ALTERAR o modelo abre no editor de sempre', async ({ page }) => {
    await abrir(page, [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR']);
    // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
    await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
    await expect(page.getByRole('button', { name: 'Salvar modelo' }).first()).toBeVisible();
    await expect(page.getByText('Você pode ver este modelo, mas não alterá-lo.')).toHaveCount(0);
  });
});

test.describe('visualização × editor (Frente 4, modo somente leitura)', () => {
  for (const largura of [390, 1280]) {
    test(`quem só vê e abre o …/editar vai à visualização, sem "sem acesso" nem escrita (D4, ${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const TREINO_ID = 'p0000000-0000-4000-8000-0000000000t1';
      const treino = { ...PLANO, plano: { ...PLANO.plano, id: TREINO_ID, titulo: 'Treino de teste' },
        rascunho: { sessoes: [{ uid: 't1', nome: 'Treino A', exercicios: [] }] } };
      const { errosDaPagina, pedidos } = await abrir(page, [...PERMISSOES_TREINADOR, 'TREINO_LER', 'MODELO_LER'], { [`GET /planos-treino/${TREINO_ID}`]: { corpo: treino } });
      // Treino (passo 2), mobilidade e modelo de mobilidade (passo 5): a visualização própria, com o selo "Somente leitura".
      for (const [ver, aviso] of [[`/treinador/treinos/${TREINO_ID}`, 'Somente leitura'], [`/treinador/mobilidades/${MOB_ID}`, 'Somente leitura'], [`/treinador/planejamento/modelo/${MODELO_ID}`, 'Somente leitura']] as const) {
        await page.goto(`${ver}/editar`);
        await expect(page, ver).toHaveURL(new RegExp(`${ver}$`));
        await expect(page.getByText(aviso, { exact: true }), ver).toBeVisible();
        await expect(semAcesso(page), ver).toHaveCount(0);
        for (const nome of [/^Salvar/, /^Publicar/, /^Editar$/]) await expect(page.getByRole('button', { name: nome }), ver).toHaveCount(0);
        await expect(page.getByRole('textbox'), ver).toHaveCount(0);
      }
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`quem edita: o link direto abre a visualização, com "Editar" que leva ao …/editar (${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { errosDaPagina, pedidos } = await abrir(page, [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR']);
      await page.goto(`/treinador/mobilidades/${MOB_ID}`);
      await expect(page.getByText('Rotação torácica', { exact: true })).toBeVisible();
      await expect(page.getByText('Você pode ver este plano, mas não alterá-lo.')).toHaveCount(0);
      // Recarregar continua na visualização (link direto, nada de troca automática para o editor).
      await page.reload();
      await expect(page).toHaveURL(new RegExp(`/treinador/mobilidades/${MOB_ID}$`));
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/mobilidades/${MOB_ID}/editar$`));

      // No Planejamento: o nome abre a visualização e "Editar", na linha, abre o editor. O nome é link de teclado também:
      // o anel de foco aparece inteiro e o Enter abre.
      await page.goto('/treinador/planejamento?aba=mobilidade');
      const nome = page.getByRole('link', { name: `Ver ${MODELO.nome}` });
      await focarPeloTecladoComAnel(page, nome);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO_ID}$`));
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toBeVisible();
      await page.goBack();
      await page.getByRole('button', { name: 'Editar', exact: true }).first().click();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO_ID}/editar$`));
      await expect(page.getByRole('button', { name: 'Salvar modelo' }).first()).toBeVisible();
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
});

test.describe('a permissão nova vale ao trocar de tela, sem F5 (R1130-C27/C28)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('Biblioteca › Outros aparece quando o perfil ganha ERGOGENICO_LER, na próxima tela', async ({ page }) => {
    const permissoes = [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'MODELO_LER'];
    const { eus, errosDaPagina } = await abrir(page, permissoes, { 'GET /ergogenicos': { corpo: [] } });
    await page.goto('/treinador/biblioteca');
    await page.evaluate(() => { (window as unknown as { semRecarga: boolean }).semRecarga = true; });
    await expect(page.getByRole('tab', { name: 'Exercícios' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Outros' })).toHaveCount(0);
    const antes = eus();

    // O administrador dá a permissão ao perfil. Passado o piso de 10 s, trocar de tela relê o /eu.
    permissoes.push('ERGOGENICO_LER');
    await page.waitForTimeout(10_500);
    await page.getByRole('link', { name: 'Planejamento', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Planejamento' }).first()).toBeVisible();
    await expect.poll(eus).toBe(antes + 1);
    await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Outros' })).toBeVisible();
    // A volta à Biblioteca veio antes do piso: não relê de novo.
    expect(eus()).toBe(antes + 1);
    expect(await page.evaluate(() => (window as unknown as { semRecarga?: boolean }).semRecarga)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test('sem passar o piso de 10 s, trocar de tela não relê o /eu', async ({ page }) => {
    const { eus } = await abrir(page, [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'MODELO_LER']);
    await page.goto('/treinador/biblioteca');
    await expect(page.getByRole('tab', { name: 'Exercícios' })).toBeVisible();
    const antes = eus();
    await page.getByRole('link', { name: 'Planejamento', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Planejamento' }).first()).toBeVisible();
    await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Exercícios' })).toBeVisible();
    expect(eus()).toBe(antes);
  });
});

test.describe('perfil típico "Treinador" percorre as telas principais (R1128-C36)', () => {
  for (const largura of [390, 1280]) {
    test(`em ${largura} px: cada tela abre e a escrita só aparece com *_ALTERAR`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { errosDaPagina } = await abrir(page, TREINADOR_TIPICO, {
        'GET /comunidade/configuracao': { corpo: { quemPublica: 'EQUIPE' } },
        'GET /comunidade/aulas': { corpo: [] },
        'GET /comunidade/mural': { corpo: { itens: [], total: 0, pagina: 0 } },
      });
      const telas: [string, string][] = [
        ['/treinador', 'Início'], ['/treinador/alunos', 'Alunos'], [`/treinador/alunos/${ALUNO_ID}`, 'Aluna Fictícia'],
        ['/treinador/planejamento', 'Planejamento'], ['/treinador/biblioteca', 'Biblioteca'], ['/treinador/atualizacoes', 'Atualizações'],
        // A mobilidade vai ao `…/editar` (Frente 4, D5): é ali que o editor abre para quem tem TREINO_ALTERAR.
        ['/treinador/comunidade', 'Comunidade'], [`/treinador/planejamento/modelo/${MODELO_ID}`, MODELO.nome], [`/treinador/mobilidades/${MOB_ID}/editar`, 'Mobilidade'],
      ];
      for (const [caminho, titulo] of telas) {
        await page.goto(caminho);
        // Qualquer nível: no celular o h1 de algumas telas é a marca (`mostrarMarca="celular"`).
        await expect(page.getByRole('heading').filter({ hasText: titulo }).first(), caminho).toBeVisible();
        await expect(semAcesso(page), caminho).toHaveCount(0);
        if (caminho === '/treinador/planejamento') {
          await expect(page.getByRole('button', { name: /^Novo/ })).toHaveCount(0);
          await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
        }
        if (caminho === '/treinador/biblioteca') {
          await expect(page.getByRole('button', { name: 'Novo exercício' })).toHaveCount(0);
          // Outros pede ERGOGENICO_LER, que o perfil não tem.
          await expect(page.getByRole('tab', { name: 'Outros' })).toHaveCount(0);
        }
        if (caminho === '/treinador/comunidade') {
          // Publicar pede COMUNIDADE_MODERAR (a API também, `@PreAuthorize`).
          await expect(page.getByRole('button', { name: 'Novo vídeo' })).toHaveCount(0);
        }
        // O modelo de mobilidade tem a visualização própria desde o passo 5 da Frente 4: o selo, e "Editar" só com MODELO_ALTERAR.
        if (caminho.includes('/planejamento/modelo/')) {
          await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
          await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
        }
        // Com TREINO_ALTERAR, a mobilidade do aluno abre no editor.
        if (caminho.includes('/mobilidades/')) await expect(page.getByText('Você pode ver este plano, mas não alterá-lo.')).toHaveCount(0);
      }
      // Sem financeiro nem equipe: a rota direta mostra o aviso, sem montar a tela.
      for (const caminho of ['/treinador/financeiro', '/treinador/equipe']) {
        await page.goto(caminho);
        await expect(semAcesso(page).or(page.getByText('Recurso desativado', { exact: true })), caminho).toBeVisible();
      }
      expect(errosDaPagina).toEqual([]);
    });
  }
});

const ADMIN = { id: 'p-adm', nome: 'Administrador', acessoTotal: true };
const ESTAGIO: PerfilEquipe = { id: 'p-est', nome: 'Estagiário', descricao: 'Perfil de exemplo.', acessoTotal: false, sistema: false, ativo: true,
  permissoes: ['PAINEL_VER', 'ALUNO_LER', 'TREINO_LER', 'TREINO_ALTERAR'], usuarios: 0, versao: 3 };
const SO_PROPRIOS: PerfilEquipe = { ...ESTAGIO, id: 'p-sp', nome: 'Treinador júnior', soAlunosProprios: true, versao: 1 };

for (const largura of [390, 1280]) {
  test.describe(`editor de perfil em ${largura} px (R1128-C42 e C38)`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('nível em palavras por recurso, ajuda de Ver × Criar e editar e "Só os próprios alunos" no corpo salvo', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, [...PERMISSOES_TREINADOR, 'EQUIPE_LER', 'USUARIO_ALTERAR', 'PERFIL_ALTERAR', ...CATALOGO_DE_EXEMPLO.map((p) => p.codigo)], {
        'GET /usuarios': { corpo: [] },
        'GET /perfis': { corpo: [ESTAGIO, SO_PROPRIOS] },
        'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
        'PUT /perfis/{id}': { corpo: ESTAGIO },
      }, ADMIN);
      await page.goto('/treinador/equipe?aba=perfis');
      // A lista diz quem tem a trava.
      await expect(page.getByText('Só os próprios alunos', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Editar Estagiário' }).click();
      // Página do perfil (11/12): a explicação inteira fica em "Como funciona".
      await expect(page.getByRole('heading', { name: 'Editar perfil', level: 1 })).toBeVisible();
      const folha = page.locator('body');
      await folha.getByRole('button', { name: 'Como funciona' }).click();
      await expect(folha.getByText('Desmarcar só “Criar e editar” mantém a pessoa vendo. Para tirar o acesso, desmarque também “Ver”.', { exact: false })).toBeVisible();

      await folha.getByRole('button', { name: 'Planos, recolhido' }).click();
      const nivel = folha.getByTestId('nivel-Treino').filter({ visible: true });
      await expect(nivel).toHaveText('Vê e edita');
      await expect(folha.getByTestId('nivel-Dieta').filter({ visible: true })).toHaveText('Sem acesso');
      // Desmarcar "Criar e editar" deixa "Só vê", não "Sem acesso" (o caso do Saraiva).
      await folha.getByRole('checkbox', { name: 'Treino: criar e editar', exact: true }).click();
      await expect(nivel).toHaveText('Só vê');
      await folha.getByRole('checkbox', { name: 'Treino: ver', exact: true }).click();
      await expect(nivel).toHaveText('Sem acesso');

      const opcao = folha.getByRole('checkbox', { name: 'Só os próprios alunos' });
      await expect(opcao).toHaveAttribute('aria-checked', 'false');
      await expect(folha.getByText('Vê e edita só os alunos de quem ele é responsável. Os outros alunos não aparecem nem abrem.')).toBeVisible();
      await opcao.click();
      await expect(folha.getByText(/· só os próprios alunos$/)).toBeVisible();
      await folha.getByRole('button', { name: 'Salvar perfil' }).first().click();
      await expect(page).toHaveURL(/\/treinador\/equipe\?aba=perfis$/);
      const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/perfis/p-est')!;
      expect(put.corpo).toMatchObject({ soAlunosProprios: true, versao: 3 });
      expect((put.corpo as { permissoes: string[] }).permissoes).not.toContain('TREINO_LER');
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('lista de alunos do perfil "Só os próprios alunos" sem aluno: frase amigável, sem "Ver todos"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, TREINADOR_TIPICO, {
    'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0 } },
    'GET /responsaveis': { corpo: [] },
  }, { id: 'p-sp', nome: 'Treinador júnior', acessoTotal: false, soAlunosProprios: true } as EuResponse['perfil']);
  await page.goto('/treinador/alunos');
  await expect(page.getByText('Nenhum aluno seu ainda', { exact: true })).toBeVisible();
  await expect(page.getByText('Seu perfil mostra só os alunos de quem você é responsável.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver todos os alunos' })).toHaveCount(0);
});

test.describe('perfil com a trava "Só os próprios alunos": o que a API fecha some (decisão de 01/12)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  const TRAVADO = { id: 'p-sp-eu', nome: 'Treinador júnior', acessoTotal: false, soAlunosProprios: true } as EuResponse['perfil'];
  const PERMISSOES = [...TREINADOR_TIPICO, 'EQUIPE_LER', 'USUARIO_ALTERAR', 'PERFIL_ALTERAR', 'AUDITORIA_LER'];

  test('menu sem Números, Auditoria e Importação; sem convidar nem editar perfil sem a trava; rota direta bloqueada', async ({ page }) => {
    const { errosDaPagina } = await abrir(page, PERMISSOES, {
      'GET /usuarios': { corpo: [] },
      // Só um perfil sem a trava: nada que ele possa atribuir (o caso positivo está no jest de `perfilEquipe`).
      // Com a trava o servidor não conta quem usa cada perfil (`usuarios` nulo).
      'GET /perfis': { corpo: [{ ...ESTAGIO, usuarios: null }] },
      'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
    }, TRAVADO);
    await page.goto('/treinador/equipe?aba=membros');
    await expect(page.getByRole('tab', { name: 'Membros' })).toBeVisible();
    for (const nome of ['Números', 'Auditoria', 'Importação']) await expect(page.getByRole('link', { name: nome, exact: true })).toHaveCount(0);
    // 10/12: a Equipe mora em Configurações; desde 14/12 ela fica no menu da conta e continua lá para este perfil.
    await botaoDaConta(page).click();
    await expect(menuDaConta(page).getByRole('menuitem', { name: 'Configurações', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    // Nenhum perfil com a trava que ele possa dar: "Convidar membro" some (a API recusaria com 403).
    await expect(page.getByRole('button', { name: 'Convidar membro' })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Perfis' }).click();
    await expect(page.getByRole('button', { name: 'Editar Estagiário' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Excluir Estagiário' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Duplicar Estagiário' })).toHaveCount(0);
    await expect(page.getByText('Não tem a opção “Só os próprios alunos”', { exact: false })).toBeVisible();
    await expect(page.getByText(/^(\d+|null)? ?usuários?$/)).toHaveCount(0);

    for (const caminho of ['/treinador/numeros', '/treinador/auditoria', '/treinador/importacao']) {
      await page.goto(caminho);
      await expect(semAcesso(page), caminho).toBeVisible();
    }
    expect(errosDaPagina).toEqual([]);
  });

  test('Financeiro: sem Conferências, "Exportar CSV" nem "Exportar selecionadas", e nenhum pedido às rotas que a API fecha', async ({ page }) => {
    await fixarHoje(page);
    const base = await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: true, permissoes: [...PERMISSOES_TREINADOR, ...PERMISSOES_FINANCEIRO], perfil: TRAVADO,
    });
    const estado = estadoFinanceiro({ conferencias: [{ ...CONFERENCIA_VALOR_DIFERENTE }], cobrancas: [{ ...COBRANCA_ATRASADA }], recebimento: { ...RECEBIMENTO_CONFIGURADO } });
    const { pedidos, errosDaPagina } = await simularApi(page, { ...base, ...rotasDoFinanceiro(estado) });
    await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de / }).first().click();
    // Lote 1D (14/12): o "Mais ações" do lote virou a barra de seleção, com as ações à vista e o excedente no "Mais"; o
    // "Cancelar" segue e o "Exportar" (antes "Exportar selecionadas") não aparece em nenhum dos dois lugares.
    const acoes = await nomesDasAcoesDoLote(page);
    expect(acoes).toContain('Cancelar');
    expect(acoes.filter((a) => a.startsWith('Exportar'))).toEqual([]);
    await expect(page.getByText(/Pagamentos para conferir/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Exportar( CSV)?$/ })).toHaveCount(0);
    // Movimentações (o caixa da consultoria) fica fechada: o endereço da aba cai na Visão geral.
    await page.goto('/treinador/financeiro?aba=lancamentos');
    await expect(page.getByRole('tab', { name: 'Visão geral' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Movimentações' })).toHaveCount(0);
    const fechadas = ['/financeiro/conferencias', '/financeiro/exportacao', '/financeiro/numeros', '/financeiro/alunos-em-atraso', '/financeiro/lancamentos'];
    expect(pedidos.filter((p) => fechadas.some((r) => p.caminho === r || p.caminho.startsWith(`${r}/`))).map((p) => p.caminho)).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('Interessados: sem a visão de Indicadores (soma a consultoria inteira), nem pelo endereço', async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, [...PERMISSOES, 'INSCRICAO_LER'], {
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    }, TRAVADO);
    await page.goto('/treinador/interessados?visao=indicadores');
    await expect(page.getByRole('tab', { name: 'Lista' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Indicadores' })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho === '/inscricoes/indicadores')).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
});
