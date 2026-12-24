// editar perfil em página própria (11/12)
import { expect, test, type Page } from '@playwright/test';

import type { PerfilEquipe, PerfilEquipeRequest } from '../src/api/equipeTipos';
import { CATALOGO_DE_EXEMPLO } from '../src/dominio/catalogoDePermissoes.exemplo';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Configurações › Equipe › Perfis e permissões › Editar perfil numa página própria (plano
 * `docs/planos/editar-perfil-pagina-11-12.md`): rota com link direto (`/treinador/equipe/perfis/<id>` e `/novo`), cabeçalho dos
 * editores, resumo, índice das seções com filtro, "—" onde a ação não existe, cadeado, "Outras", "Marcar toda a seção",
 * salvar e recarregar, e sair sem salvar. O comportamento da matriz em si fica em `permissoes-em-matriz.spec.ts`. Só perfis
 * e nomes fictícios.
 */
const ADMIN = { perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER', 'USUARIO_ALTERAR', 'PERFIL_ALTERAR'] };
const ESTAGIO: PerfilEquipe = { id: 'p-est', nome: 'Estagiário', descricao: 'Perfil de exemplo.', acessoTotal: false, sistema: false, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER'], usuarios: 3, versao: 3 };
const SISTEMA: PerfilEquipe = { id: 'p-adm', nome: 'Administrador', descricao: null, acessoTotal: true, sistema: true, ativo: true, permissoes: [], usuarios: 1, versao: 1 };

/** API com estado: o PUT e o POST gravam na lista, e o GET seguinte (recarregar) devolve o que foi salvo. */
async function abrir(page: Page, largura: number, caminho: string, extra: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  let perfis: PerfilEquipe[] = [SISTEMA, { ...ESTAGIO }];
  const gravar = (id: string, corpo: PerfilEquipeRequest, base: PerfilEquipe) => {
    const salvo: PerfilEquipe = { ...base, ...corpo, id, versao: base.versao + 1, soAlunosProprios: corpo.soAlunosProprios };
    perfis = [...perfis.filter((p) => p.id !== id), salvo];
    return salvo;
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMIN)),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /usuarios': { corpo: [] },
    'GET /perfis': (_p, route) => json(route, perfis),
    'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
    'PUT /perfis/{id}': (p, route) => {
      const id = p.caminho.split('/').at(-1)!;
      return json(route, gravar(id, p.corpo as PerfilEquipeRequest, perfis.find((x) => x.id === id)!));
    },
    'POST /perfis': (p, route) => json(route, gravar('p-novo', p.corpo as PerfilEquipeRequest, { ...ESTAGIO, id: 'p-novo', usuarios: 0, versao: 0 })),
    ...extra,
  });
  await page.goto(caminho);
  return api;
}
const caixa = (page: Page, nome: string) => page.getByRole('checkbox', { name: nome, exact: true });
const titulo = (page: Page, texto: string) => page.getByRole('heading', { name: texto, level: 1 });
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar perfil' });
const indice = (page: Page) => page.getByRole('navigation', { name: 'Seções das permissões' });
const naLista = /\/treinador\/(configuracoes\/equipe-perfis|equipe\?aba=perfis)$/;

for (const largura of [390, 1280]) {
  test.describe(`página do perfil em ${largura} px`, () => {
    test('link direto: cabeçalho, resumo com o uso, "Como funciona" e Cancelar volta para a lista', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, '/treinador/equipe/perfis/p-est');
      await expect(titulo(page, 'Editar perfil')).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Nome do perfil' })).toHaveValue('Estagiário');
      if (largura === 1280) {
        const trilha = page.getByRole('navigation', { name: 'Trilha' });
        await expect(trilha).toContainText('Configurações');
        await expect(trilha).toContainText('Equipe');
        await expect(trilha).toContainText('Perfis e permissões');
        await expect(trilha).toContainText('Estagiário');
      }
      // Salvar perfil no alto e de novo no fim da página.
      await expect(salvar(page)).toHaveCount(2);
      await expect(page.getByText('2 permissões · 0 com dado sensível')).toBeVisible();
      await expect(page.getByText('Usado por 3 membros')).toBeVisible();
      await expect(page.getByText('Ver deixa consultar; Criar e editar deixa mudar. Permissões necessárias para outra ficam travadas com cadeado.')).toBeVisible();
      const completo = page.getByText('Desmarcar só “Criar e editar” mantém a pessoa vendo.', { exact: false });
      await expect(completo).toHaveCount(0);
      await page.getByRole('button', { name: 'Como funciona' }).click();
      await expect(completo).toBeVisible();
      // Sem alteração não há "Alterações não salvas" e Cancelar sai sem perguntar (sem histórico: vai para a lista).
      await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
      await page.getByRole('button', { name: 'Cancelar' }).first().click();
      await expect(page).toHaveURL(naLista);
      await expect(page.getByRole('button', { name: 'Editar Estagiário' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('novo perfil pela lista: Ver, Criar e editar, Publicar e Outras, cadeado, selo e contador; criar manda o POST', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura, '/treinador/equipe?aba=perfis');
      await page.getByRole('button', { name: 'Novo perfil' }).click();
      await expect(page).toHaveURL(/\/treinador\/equipe\/perfis\/novo$/);
      await expect(titulo(page, 'Novo perfil')).toBeVisible();
      await expect(page.getByText('0 permissões · 0 com dado sensível')).toBeVisible();
      await expect(salvar(page).first()).toBeDisabled();
      await page.getByRole('textbox', { name: 'Nome do perfil' }).fill('Recepção');
      await expect(salvar(page).first()).toBeEnabled();
      await expect(page.getByText('Alterações não salvas')).toBeVisible();

      await page.getByRole('button', { name: 'Planos, recolhido' }).click();
      const ver = caixa(page, 'Treino: ver');
      const editar = caixa(page, 'Treino: criar e editar');
      // Criar e editar leva o Ver junto e o trava, com o motivo; desmarcar libera.
      await editar.click();
      await expect(ver).toHaveAttribute('aria-checked', 'true');
      await expect(ver).toHaveAttribute('aria-disabled', 'true');
      await expect(ver).toHaveAccessibleDescription(/Necessária para Treino: criar e editar\.$/);
      await expect(page.getByTestId('nivel-Treino').filter({ visible: true })).toHaveText('Vê e edita');
      await editar.click();
      await expect(ver).not.toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('nivel-Treino').filter({ visible: true })).toHaveText('Só vê');
      await ver.click();
      await expect(ver).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByTestId('nivel-Treino').filter({ visible: true })).toHaveText('Sem acesso');
      // Publicar marca e desmarca (e leva Ver e Criar e editar, travados).
      const publicar = caixa(page, 'Dieta: publicar');
      await publicar.click();
      await expect(caixa(page, 'Dieta: criar e editar')).toHaveAttribute('aria-disabled', 'true');
      await publicar.click();
      await expect(publicar).toHaveAttribute('aria-checked', 'false');
      // Pastas tem só "Criar e editar": o nível existe também nele.
      await expect(page.getByTestId('nivel-Pastas').filter({ visible: true })).toHaveText('Sem acesso');

      // Outras: caixa com o nome, marca e desmarca.
      await page.getByRole('button', { name: 'Alunos, recolhido' }).click();
      const convite = caixa(page, 'Cadastro: gerar convite');
      await expect(convite.filter({ hasText: 'Gerar convite' })).toHaveCount(1);
      await convite.click();
      await expect(convite).toHaveAttribute('aria-checked', 'true');
      await convite.click();
      await expect(convite).toHaveAttribute('aria-checked', 'false');
      // Dado sensível: o selo está no recurso "Dados sensíveis" e o contador do resumo sobe.
      await expect(page.getByText('Dados sensíveis', { exact: true }).filter({ visible: true }).locator('xpath=..').getByText('Dado sensível', { exact: true })).toHaveCount(1);
      await caixa(page, 'Dados sensíveis: ver').click();
      // Dieta: ver e criar e editar ficaram do Publicar; o cadastro, do convite e dos dados sensíveis.
      await expect(page.getByText('4 permissões · 1 com dado sensível')).toBeVisible();

      await salvar(page).last().click();
      await expect(page).toHaveURL(/\/treinador\/equipe\?aba=perfis$/);
      await expect(page.getByText('Perfil salvo.')).toBeVisible();
      const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/perfis')!;
      const corpo = post.corpo as PerfilEquipeRequest;
      expect(corpo).toMatchObject({ nome: 'Recepção', versao: null, ativo: true, soAlunosProprios: false });
      expect([...corpo.permissoes].sort()).toEqual(['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'DIETA_ALTERAR', 'DIETA_LER']);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Marcar toda a seção" nos três estados', async ({ page }) => {
      await abrir(page, largura, '/treinador/equipe/perfis/p-est');
      const conteudo = caixa(page, 'Marcar toda a seção Conteúdo');
      const alunos = caixa(page, 'Marcar toda a seção Alunos');
      await expect(conteudo).toHaveAttribute('aria-checked', 'false');
      await expect(alunos).toHaveAttribute('aria-checked', 'mixed');
      await conteudo.click();
      await expect(conteudo).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText('10 de 10')).toBeVisible();
      await conteudo.click();
      await expect(conteudo).toHaveAttribute('aria-checked', 'false');
      await alunos.click();
      await expect(alunos).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText('15 de 15')).toBeVisible();
    });

    test('salvar, recarregar e conferir; sair com alteração pergunta antes', async ({ page }) => {
      await abrir(page, largura, '/treinador/equipe?aba=perfis');
      await page.getByRole('button', { name: 'Editar Estagiário' }).click();
      await page.getByRole('textbox', { name: 'Nome do perfil' }).fill('Estagiário sênior');
      await caixa(page, 'Marcar toda a seção Conteúdo').click();
      await salvar(page).first().click();
      await expect(page).toHaveURL(/\/treinador\/equipe\?aba=perfis$/);
      await expect(page.getByRole('button', { name: 'Editar Estagiário sênior' })).toBeVisible();

      await page.goto('/treinador/equipe/perfis/p-est');
      await expect(page.getByRole('textbox', { name: 'Nome do perfil' })).toHaveValue('Estagiário sênior');
      await expect(caixa(page, 'Marcar toda a seção Conteúdo')).toHaveAttribute('aria-checked', 'true');

      // Alteração pendente: a seta de voltar pergunta; "Continuar editando" fica; "Sair sem salvar" sai.
      await caixa(page, 'Marcar toda a seção Conteúdo').click();
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      const aviso = page.getByRole('alertdialog', { name: 'Sair sem salvar?' }).or(page.getByRole('dialog', { name: 'Sair sem salvar?' }));
      await expect(aviso).toBeVisible();
      await aviso.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(titulo(page, 'Editar perfil')).toBeVisible();
      await page.getByRole('button', { name: 'Cancelar' }).first().click();
      await aviso.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
      await expect(page).toHaveURL(naLista);
    });
  });
}

test('índice das seções (1280): contagem, filtro que filtra o índice, toque que abre e rola até a seção marcada', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, '/treinador/equipe/perfis/p-est');
  const nav = indice(page);
  const itens = nav.getByRole('listitem');
  await expect(nav.getByRole('button', { name: 'Início, 1/1' })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Alunos, 1/15' })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Planos, 0/7' })).toBeVisible();

  // O índice fica à esquerda das seções, com o filtro acima dele.
  const filtro = page.getByRole('textbox', { name: 'Filtrar permissões' });
  const [f, n, s] = [(await caixaParada(filtro))!, (await caixaParada(nav))!, (await caixaParada(page.getByRole('button', { name: 'Alunos, recolhido' })))!];
  expect(f.y).toBeLessThan(n.y);
  expect(n.x + n.width).toBeLessThan(s.x);

  // Tocar abre a seção e rola até ela; o item fica marcado.
  const consultoria = nav.getByRole('button', { name: /^Consultoria, / });
  await consultoria.click();
  const faixa = page.getByRole('button', { name: 'Consultoria, aberto' });
  await expect(faixa).toBeInViewport();
  await expect(page.getByRole('table', { name: 'Permissões da seção Consultoria' })).toBeVisible();
  await expect(consultoria).toHaveAttribute('aria-current', 'location');
  // Marcar no corpo atualiza a contagem do índice.
  await caixa(page, 'Marcar toda a seção Consultoria').click();
  await expect(nav.getByRole('button', { name: /^Consultoria, (\d+)\/\1$/ })).toBeVisible();

  // O filtro filtra as seções e o índice.
  await filtro.fill('anonimizar');
  await expect(itens).toHaveCount(1);
  await expect(nav.getByRole('button', { name: /^Alunos, / })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Planos, recolhido' })).toHaveCount(0);
  await filtro.fill('xyz');
  await expect(nav).toHaveCount(0);
  await expect(page.getByText('Nenhuma permissão com “xyz”.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtro' }).click();
  await expect(itens).toHaveCount(6);
  expect(errosDaPagina).toEqual([]);
});

test('matriz alinhada (1280): as colunas no mesmo x em todas as seções, "—" onde a ação não existe e cadeado sem deslocar a caixa', async ({ page }) => {
  await abrir(page, 1280, '/treinador/equipe/perfis/p-est?secao=Alunos,Planos');
  const colunas = async (secao: string) => Promise.all(['Ver', 'Criar e editar', 'Publicar', 'Outras'].map(async (c) =>
    (await caixaParada(page.getByRole('table', { name: `Permissões da seção ${secao}` }).getByRole('columnheader', { name: c, exact: true })))!.x));
  expect(await colunas('Alunos')).toEqual(await colunas('Planos'));
  // Privacidade só tem "Outras": Ver, Criar e editar e Publicar com "—".
  const privacidade = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /^Privacidade/ }) });
  for (const i of [0, 1, 2]) await expect(privacidade.getByRole('cell').nth(i)).toHaveText('—');
  await expect(page.getByTestId('nivel-Privacidade')).toHaveText('Sem acesso');
  // O cadeado entra por cima da caixa: o "Ver" travado fica no mesmo x do "Ver" livre da linha de baixo.
  await caixa(page, 'Treino: criar e editar').click();
  const [travado, livre] = [(await caixaParada(caixa(page, 'Treino: ver')))!, (await caixaParada(caixa(page, 'Dieta: ver')))!];
  expect(Math.abs(travado.x - livre.x)).toBeLessThan(1);
  expect(Math.abs(travado.width - livre.width)).toBeLessThan(1);
});

test('link direto para perfil que não existe ou do sistema: o motivo e a volta à lista', async ({ page }) => {
  await abrir(page, 1280, '/treinador/equipe/perfis/nao-existe');
  await expect(page.getByText('Perfil não encontrado')).toBeVisible();
  await page.goto('/treinador/equipe/perfis/p-adm');
  await expect(page.getByText('Não dá para editar Administrador')).toBeVisible();
  await expect(page.getByText('Perfil do sistema: não pode ser editado nem excluído.')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar para os perfis' }).click();
  await expect(page).toHaveURL(naLista);
});
