import { expect, test, type Page } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { COM_FINANCEIRO, servidorDasNovidades } from './novidades-apoio';
import { ALUNO_ID as ALUNO_DA_FICHA, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { vazaParaOLado } from './sem-faixa-vazia/medida';
import { aviso, comunicado, haMinutos, painel, servidorDoSino } from './sino-apoio';

/**
 * Sino do treinador (N4 de `docs/planos/central-de-notificacoes-21-12.md`): no canto de cima à direita de toda tela do
 * treinador (o `ui/Cabecalho` e a ficha), em toda largura; o menu não repete o número (`menu-do-treinador.spec.ts`). Painel (folha lateral no PC, folha de baixo no celular) com Todas e Não lidas, "Marcar
 * todas como lidas", grupos por dia, folha do comunicado (Fechar e Marcar como lido) e "Ver todas as novidades". Erro da API e
 * lista vazia. Novidades fictícias todas vistas (o padrão da API falsa), salvo no teste que as conta.
 */
const PERMISSOES = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'];

async function abrir(page: Page, largura: number, api: RespostasApi, permissoes = PERMISSOES) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 800 });
  const simulada = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...api,
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  return simulada;
}

const sino = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome, exact: typeof nome === 'string' });

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('caminho feliz: número no sino, Não lidas, comunicado na folha, aviso abre a tela e "Marcar todas" zera', async ({ page }) => {
      const servidor = servidorDoSino([
        aviso('a1', { tipo: 'ATUALIZACAO_ATENCAO', titulo: 'Atualização pede atenção', texto: 'Um aluno enviou uma atualização com um ponto para ver.', destino: '/treinador/atualizacoes', criadaEm: haMinutos(10) }),
        aviso('a2', { tipo: 'NOTA_NO_TREINO', titulo: 'Nota no treino', texto: 'Um aluno deixou uma nota no treino.', criadaEm: haMinutos(90), lida: true }),
        comunicado('c1'),
      ]);
      const { errosDaPagina } = await abrir(page, largura, servidor.api);
      await expect(sino(page, '2 notificações não lidas')).toBeVisible();
      await sino(page, '2 notificações não lidas').click();
      const p = painel(page);
      await expect(p).toBeVisible();
      await expect(p.getByRole('heading', { name: 'Hoje' })).toBeVisible();
      await expect(p.getByRole('heading', { name: 'Ontem' })).toBeVisible();
      await expect(p.getByRole('button', { name: /^Atualização pede atenção\..*não lida$/ })).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-painel-${largura}.png`) });

      // Não lidas: sai o que já foi lido.
      await p.getByRole('tab', { name: /Não lidas/ }).click();
      await expect(p.getByRole('button', { name: /^Nota no treino\./ })).toHaveCount(0);
      await p.getByRole('tab', { name: 'Todas' }).click();

      // Comunicado: a folha com o corpo (título, lista, link; a imagem fica de fora) e "Marcar como lido".
      await p.getByRole('button', { name: /^Manutenção programada fictícia\./ }).click();
      const folha = page.getByRole('dialog', { name: 'Manutenção programada fictícia' });
      await expect(folha.getByRole('heading', { name: 'O que muda' })).toBeVisible();
      await expect(folha.getByRole('link', { name: 'nosso site' })).toBeVisible();
      await expect(folha.getByText('Imagem fictícia')).toHaveCount(0);
      // O X do cabeçalho e o "Fechar" do rodapé (o pedido da captura de 21/12) têm o mesmo nome.
      await expect(folha.getByRole('button', { name: 'Fechar', exact: true }).last()).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-comunicado-${largura}.png`) });
      await folha.getByRole('button', { name: 'Marcar como lido' }).click();
      await expect.poll(() => servidor.marcadas).toEqual(['c1']);
      await expect(folha).toHaveCount(0);
      await expect(sino(page, '1 notificação não lida')).toBeAttached();

      // Aviso com destino: marca e abre a tela, com o painel fechado.
      await p.getByRole('button', { name: /^Atualização pede atenção\./ }).click();
      await expect(page).toHaveURL(/\/treinador\/atualizacoes/);
      await expect(painel(page)).toHaveCount(0);
      await expect.poll(() => servidor.marcadas).toEqual(['c1', 'a1']);

      // "Marcar todas como lidas" (nada mais por ler: o botão sai).
      servidor.itens.push(aviso('a3', { titulo: 'Compromisso atualizado', tipo: 'COMPROMISSO', criadaEm: haMinutos(1) }));
      await page.goto('/treinador');
      await sino(page, '1 notificação não lida').click();
      await painel(page).getByRole('button', { name: 'Marcar todas como lidas' }).click();
      await expect.poll(() => servidor.todas()).toBe(1);
      await expect(sino(page, 'Notificações')).toBeAttached();
      await expect(painel(page).getByRole('button', { name: 'Marcar todas como lidas' })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('erro da API: o sino fica sem número e o painel diz o que houve, com "Tentar de novo"', async ({ page }) => {
      const servidor = servidorDoSino([aviso('a1')], { lista: true, contagem: true });
      const { errosDaPagina } = await abrir(page, largura, servidor.api);
      await sino(page, 'Notificações').click();
      await expect(painel(page).getByText('Não deu para carregar os avisos agora. Confira a conexão e tente de novo.')).toBeVisible();
      await expect(painel(page).getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-erro-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });

    // Sem aviso, Todas ainda lista as novidades (já vistas, o padrão da API falsa): o vazio de verdade é o de Não lidas.
    test('nada por ler: sem "Marcar todas", novidades sem ponto e, em Não lidas, "Tudo lido"', async ({ page }) => {
      const servidor = servidorDoSino([]);
      const { errosDaPagina } = await abrir(page, largura, servidor.api);
      await sino(page, 'Notificações').click();
      await expect(painel(page).getByRole('heading', { level: 3 }).first()).toBeVisible();
      await expect(painel(page).getByRole('button', { name: /não lida$/ })).toHaveCount(0);
      await expect(painel(page).getByRole('button', { name: 'Marcar todas como lidas' })).toHaveCount(0);
      await painel(page).getByRole('tab', { name: /Não lidas/ }).click();
      await expect(painel(page).getByText('Tudo lido')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-vazio-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('1280 px: as novidades não vistas contam no sino, entram no painel e "Ver todas as novidades" abre a página', async ({ page }) => {
  const servidor = servidorDoSino([]);
  const novidades = servidorDasNovidades({ adiadoHoje: true });
  const { errosDaPagina } = await abrir(page, 1280, { ...servidor.api, ...novidades.api }, COM_FINANCEIRO);
  await sino(page, '4 notificações não lidas').click();
  const p = painel(page);
  await expect(p.getByRole('button', { name: /^Agenda fictícia com lembretes\./ })).toBeVisible();
  await p.getByRole('button', { name: /^Agenda fictícia com lembretes\./ }).click();
  await page.getByRole('dialog', { name: 'Agenda fictícia com lembretes' }).getByRole('button', { name: 'Marcar como lido' }).click();
  await expect(sino(page, '3 notificações não lidas')).toBeAttached();
  await expect.poll(() => novidades.enviadas.flat()).toEqual(['nov-teste-agenda-nova']);
  await p.getByRole('button', { name: 'Ver todas as novidades' }).click();
  await expect(page).toHaveURL(/\/treinador\/novidades$/);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`${largura} px, tema escuro: o número no sino e o ponto do não lido continuam legíveis (captura)`, async ({ page }) => {
    await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id] as const);
    const servidor = servidorDoSino([aviso('a1', { titulo: 'Atualização pede atenção', criadaEm: haMinutos(10) }), comunicado('c1')]);
    const { errosDaPagina } = await abrir(page, largura, servidor.api);
    await expect(page.getByTestId('contador-do-sino')).toHaveText('2');
    await page.screenshot({ path: test.info().outputPath(`sino-treinador-escuro-inicio-${largura}.png`) });
    await sino(page, '2 notificações não lidas').click();
    await expect(painel(page).getByTestId('nao-lida-a1')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`sino-treinador-escuro-painel-${largura}.png`) });
    expect(errosDaPagina).toEqual([]);
  });
}

/** Telas de padrões diferentes do cabeçalho: lista com ação (Alunos), sem ação (Números, Ajuda), ficha e editor (trilha e seta pequena), da mesma aluna. */
const TELAS_COM_SINO = [
  { caminho: '/treinador/alunos', titulo: 'Alunos' },
  { caminho: '/treinador/numeros', titulo: 'Números' },
  { caminho: '/treinador/ajuda', titulo: 'Ajuda' },
  { caminho: `/treinador/alunos/${ALUNO_DA_FICHA}`, titulo: 'Aluna Fictícia' },
  { caminho: `/treinador/treinos/${PLANO_ID}/editar`, titulo: null },
];

for (const largura of [360, 390, 430, 1280]) {
  test(`${largura} px: o sino fica no canto de cima à direita de cada tela do treinador, uma vez só, e abre o mesmo painel, sem rolagem para o lado`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 800 });
    const servidor = servidorDoSino([aviso('a1', { titulo: 'Atualização pede atenção', criadaEm: haMinutos(10) }), comunicado('c1')]);
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES, 'AGENDA_LER', 'BIBLIOTECA_LER', 'MODELO_LER', 'FINANCEIRO_LER', 'EQUIPE_LER', 'TREINO_LER', 'TREINO_ALTERAR', 'PASTA_LER'], pagamentosHabilitados: true })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      [`GET /alunos/${ALUNO_DA_FICHA}`]: { corpo: { id: ALUNO_DA_FICHA, nome: 'Aluna Fictícia', email: 'aluna@exemplo.test', ativo: true, temAcesso: true, versao: 1, anonimizado: false } },
      'GET /exercicios': { corpo: BIBLIOTECA },
      [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
      ...servidor.api,
    });
    for (const { caminho, titulo } of TELAS_COM_SINO) {
      await page.goto(caminho);
      const h1 = titulo ? page.getByRole('heading', { level: 1, name: titulo, exact: true }) : page.getByRole('heading', { level: 1 }).first();
      await expect(h1).toBeVisible();
      const botao = sino(page, '2 notificações não lidas');
      await expect(botao, caminho).toHaveCount(1);
      await expect(botao).toBeVisible();
      // No alto (antes do fim da primeira linha do título) e na borda direita, dentro da janela; o título não passa por baixo.
      const [c, t] = [(await botao.boundingBox())!, (await h1.boundingBox())!];
      expect(c.y, caminho).toBeLessThan(t.y + t.height);
      expect(c.x + c.width, caminho).toBeLessThanOrEqual(largura);
      expect(c.x, caminho).toBeGreaterThanOrEqual(t.x + t.width - 1);
      expect(await vazaParaOLado(page), caminho).toBeNull();
      const nome = caminho.split('/').slice(2, 4).join('-').replace(/[^a-z-]/gi, '');
      await page.screenshot({ path: test.info().outputPath(`sino-em-${nome || 'tela'}-${largura}.png`) });
      await botao.click();
      await expect(painel(page).getByRole('button', { name: /^Atualização pede atenção\..*não lida$/ })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(painel(page)).toHaveCount(0);
      // Fechar a folha volta a entrada dela no histórico (`history.go(-1)`, assíncrono): o `goto` seguinte no meio é cancelado (ERR_ABORTED).
      await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
    }
    expect(errosDaPagina).toEqual([]);
  });
}
