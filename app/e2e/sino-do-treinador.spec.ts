import { expect, test, type Page } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { COM_FINANCEIRO, servidorDasNovidades } from './novidades-apoio';
import { ALUNO_ID as ALUNO_DA_FICHA, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { vazaParaOLado } from './sem-faixa-vazia/medida';
import { aviso, comunicado, haMinutos, painel, servidorDoSino } from './sino-apoio';
import { caixaParada } from './layoutEstavel';

/**
 * Sino do treinador (`docs/planos/central-de-notificacoes-21-12.md`): no canto de cima à direita de toda tela do treinador (o
 * `ui/Cabecalho` e a ficha), em toda largura; o menu não repete o número (`menu-do-treinador.spec.ts`). Painel (folha lateral no PC,
 * folha de baixo no celular) com "Para você" e "Novidades", "Só não lidas", "Marcar todas como lidas" da aba aberta, períodos, avisos iguais
 * numa linha, "…" com "Marcar como não lida" e o texto aberto por cima da lista (← volta ao mesmo ponto, ✕ fecha tudo). Erro da API
 * e lista vazia. Novidades fictícias todas vistas (o padrão da API falsa), salvo nos testes delas.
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
    test('caminho feliz: número, avisos iguais numa linha, comunicado, "…", aviso abre o lugar e "Marcar todas" zera', async ({ page }) => {
      const servidor = servidorDoSino([
        aviso('a1', { tipo: 'NOTA_NO_TREINO', titulo: 'Nota no treino', texto: 'Um aluno deixou uma nota no treino e ela é longa o bastante para não caber em uma linha só.', destino: '/treinador/alunos', criadaEm: haMinutos(5) }),
        aviso('p1', { tipo: 'ATUALIZACAO_ATENCAO', titulo: 'Atualização pede atenção', texto: 'Um aluno enviou uma atualização com um ponto para ver.', destino: '/treinador/atualizacoes/11111111-1111-4111-8111-111111111111', criadaEm: haMinutos(8) }),
        aviso('p2', { tipo: 'ATUALIZACAO_ATENCAO', titulo: 'Atualização pede atenção', texto: 'Um aluno enviou uma atualização com um ponto para ver.', destino: '/treinador/atualizacoes/22222222-2222-4222-8222-222222222222', criadaEm: haMinutos(9) }),
        aviso('e1', { tipo: 'EXAME_ENVIADO', titulo: 'Exame enviado', texto: 'Um aluno enviou um exame.', criadaEm: haMinutos(10), lida: true }),
        comunicado('c1'),
        aviso('v1', { tipo: 'COBRANCA_ATRASADA', titulo: 'Pagamento atrasado', texto: 'Um pagamento passou do vencimento.', criadaEm: haMinutos(60 * 24 * 20), lida: true }),
      ]);
      const { errosDaPagina } = await abrir(page, largura, servidor.api);
      await sino(page, '4 notificações não lidas').click();
      const p = painel(page);
      await expect(p.getByRole('tab', { name: 'Para você (4)' })).toHaveAttribute('aria-selected', 'true');
      await expect(p.getByRole('heading', { name: 'Hoje' })).toBeVisible();
      await expect(p.getByRole('heading', { name: 'Mais antigas' })).toBeVisible();
      const atualizacoes = p.getByRole('button', { name: /^2 atualizações com pontos de atenção\..*não lida$/ });
      await expect(atualizacoes).toBeVisible();
      expect(await vazaParaOLado(page)).toBeNull();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-painel-${largura}.png`) });

      // "Só não lidas": sai o que já foi lido.
      await p.getByRole('button', { name: 'Só não lidas' }).click();
      await expect(p.getByRole('button', { name: /^Exame enviado\./ })).toHaveCount(0);
      await expect(atualizacoes).toBeVisible();
      await p.getByRole('button', { name: 'Só não lidas' }).click();

      // Comunicado: abrir já conta como lido; o ← volta à lista.
      await p.getByRole('button', { name: /^Manutenção programada fictícia\./ }).click();
      const folha = page.getByRole('dialog', { name: 'Manutenção programada fictícia' });
      await expect(folha.getByRole('heading', { name: 'O que muda' })).toBeVisible();
      await expect(folha.getByRole('link', { name: 'nosso site' })).toBeVisible();
      await expect(folha.getByText('Imagem fictícia')).toHaveCount(0);
      await expect(folha.getByRole('button', { name: 'Fechar', exact: true })).toHaveCount(1);
      await expect.poll(() => servidor.marcadas).toEqual(['c1']);
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-comunicado-${largura}.png`) });
      await folha.getByRole('button', { name: 'Voltar à lista' }).click();
      await expect(folha).toHaveCount(0);
      await expect(p.getByRole('tab', { name: 'Para você (3)' })).toBeVisible();

      // "…": a lida volta a não lida, e o número acompanha.
      await p.getByRole('button', { name: 'Mais ações: Manutenção programada fictícia' }).click();
      await page.getByRole('dialog', { name: 'Manutenção programada fictícia' }).getByRole('button', { name: 'Marcar como não lida' }).click();
      await expect.poll(() => servidor.desmarcadas).toEqual(['c1']);
      await expect(p.getByRole('button', { name: /^Manutenção programada fictícia\..*não lida$/ })).toBeVisible();
      await expect(p.getByRole('tab', { name: 'Para você (4)' })).toBeVisible();

      // Na não lida, o mesmo menu marca sem abrir (aqui só confere e fecha).
      await p.getByRole('button', { name: 'Mais ações: Nota no treino' }).click();
      const menuDaNota = page.getByRole('dialog', { name: 'Nota no treino' });
      await expect(menuDaNota.getByRole('button', { name: 'Marcar como lida' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menuDaNota).toHaveCount(0);

      // Vários iguais: marca todos e abre a lista já filtrada, com o painel fechado.
      await atualizacoes.click();
      await expect(page).toHaveURL(/\/treinador\/atualizacoes\?comAtencao=true/);
      await expect(painel(page)).toHaveCount(0);
      await expect.poll(() => servidor.marcadas).toEqual(['c1', 'p1', 'p2']);

      await page.goto('/treinador');
      await sino(page, '2 notificações não lidas').click();
      await painel(page).getByRole('button', { name: 'Marcar todas como lidas' }).click();
      await expect.poll(() => servidor.todas()).toBe(1);
      await expect(sino(page, 'Notificações')).toBeAttached();
      await expect(painel(page).getByRole('button', { name: 'Marcar todas como lidas' })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('Novidades: fora do número, por semana, destaque com Anterior e Próxima, e "Marcar todas" só da aba', async ({ page }) => {
      const servidor = servidorDoSino([aviso('a1', { titulo: 'Atualização pede atenção', tipo: 'ATUALIZACAO_ATENCAO' })]);
      const novidades = servidorDasNovidades({ adiadoHoje: true });
      const { errosDaPagina } = await abrir(page, largura, { ...servidor.api, ...novidades.api }, COM_FINANCEIRO);
      // Só o aviso conta, mesmo com quatro novidades por ver.
      await sino(page, '1 notificação não lida').click();
      const p = painel(page);
      await p.getByRole('tab', { name: 'Novidades (4)' }).click();
      await expect(p.getByRole('button', { name: /^Novidades da semana\. 30\/11 a 06\/12 · 1 melhoria\..*não lida$/ })).toBeVisible();
      await expect(p.getByText('Novidade interna fictícia')).toHaveCount(0);
      await expect(p.getByText('Novidade fictícia só do aluno')).toHaveCount(0);
      expect(await vazaParaOLado(page)).toBeNull();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-novidades-${largura}.png`) });

      await p.getByRole('button', { name: /^Agenda fictícia com lembretes\./ }).click();
      const agenda = page.getByRole('dialog', { name: 'Agenda fictícia com lembretes' });
      await expect(agenda.getByRole('button', { name: 'Anterior' })).toBeDisabled();
      await expect(agenda.getByRole('button', { name: 'Ver no app: Agenda fictícia com lembretes' })).toBeVisible();
      expect(await vazaParaOLado(page)).toBeNull();
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-novidade-${largura}.png`) });
      await agenda.getByRole('button', { name: 'Próxima' }).click();
      const pix = page.getByRole('dialog', { name: 'Cobrança fictícia por Pix' });
      await expect(pix).toBeVisible();
      await expect.poll(() => novidades.enviadas.flat().sort()).toEqual(['nov-teste-agenda-nova', 'nov-teste-financeiro-pix']);
      await pix.getByRole('button', { name: 'Voltar à lista' }).click();
      await expect(p.getByRole('tab', { name: 'Novidades (2)' })).toHaveAttribute('aria-selected', 'true');

      await p.getByRole('button', { name: 'Marcar todas como lidas' }).click();
      await expect(p.getByRole('tab', { name: 'Novidades', exact: true })).toBeVisible();
      await expect.poll(() => new Set(novidades.enviadas.flat()).size).toBe(4);
      expect(servidor.todas()).toBe(0);
      await expect(p.getByRole('tab', { name: 'Para você (1)' })).toBeVisible();

      // A semana abre a página já no período.
      await p.getByRole('button', { name: /^Novidades da semana\. 16 a 22\/11/ }).click();
      await expect(page).toHaveURL(/\/treinador\/novidades\?semana=2026-11-16$/);
      await expect(page.getByTestId('novidade-nov-teste-correcao-dieta')).toBeVisible();
      await expect(page.getByTestId('novidade-nov-teste-agenda-nova')).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('voltar do texto cai no mesmo ponto da lista, e o ✕ dele fecha o painel também', async ({ page }) => {
      const muitos = Array.from({ length: 24 }, (_, i) => comunicado(`c${String(i).padStart(2, '0')}`, { titulo: `Comunicado fictício ${i + 1}`, criadaEm: haMinutos(60 * 24 * 3 + i), lida: true }));
      const servidor = servidorDoSino(muitos);
      const { errosDaPagina } = await abrir(page, largura, servidor.api);
      await sino(page, 'Notificações').click();
      const linha = painel(page).getByRole('button', { name: /^Comunicado fictício 20\./ });
      await linha.scrollIntoViewIfNeeded();
      const rolagem = () => linha.evaluate((el) => {
        let pai = el.parentElement;
        while (pai && pai.scrollTop === 0) pai = pai.parentElement;
        return pai?.scrollTop ?? 0;
      });
      const antes = await rolagem();
      expect(antes).toBeGreaterThan(0);
      await linha.click();
      const texto = page.getByRole('dialog', { name: 'Comunicado fictício 20' });
      await texto.getByRole('button', { name: 'Voltar à lista' }).click();
      await expect(texto).toHaveCount(0);
      expect(await rolagem()).toBe(antes);
      await linha.click();
      await texto.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(texto).toHaveCount(0);
      await expect(painel(page)).toHaveCount(0);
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

    test('nada por ler: sem "Marcar todas" e "Tudo em dia por aqui."; só com novidade, o sino mostra o ponto sem número', async ({ page }) => {
      const servidor = servidorDoSino([]);
      const novidades = servidorDasNovidades({ adiadoHoje: true });
      const { errosDaPagina } = await abrir(page, largura, { ...servidor.api, ...novidades.api });
      await expect(page.getByTestId('contador-do-sino')).toHaveCount(0);
      await sino(page, 'Notificações, novidade do app não lida').click();
      await expect(painel(page).getByText('Tudo em dia por aqui.')).toBeVisible();
      await expect(painel(page).getByRole('button', { name: 'Marcar todas como lidas' })).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`sino-treinador-vazio-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('1280 px: "Ver todas as novidades" abre a página', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, servidorDoSino([]).api, COM_FINANCEIRO);
  await sino(page, 'Notificações').click();
  await painel(page).getByRole('button', { name: 'Ver todas as novidades' }).click();
  await expect(page).toHaveURL(/\/treinador\/novidades$/);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`${largura} px, tema escuro: o número no sino e o ponto do não lido continuam legíveis (captura)`, async ({ page }) => {
    await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id] as const);
    const servidor = servidorDoSino([aviso('a1', { tipo: 'ATUALIZACAO_ATENCAO', titulo: 'Atualização pede atenção', criadaEm: haMinutos(10) }), comunicado('c1'),
      aviso('b1', { tipo: 'COBRANCA_ATRASADA', titulo: 'Pagamento atrasado', texto: 'Um pagamento passou do vencimento.', criadaEm: haMinutos(12), lida: true })]);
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
      const [c, t] = [(await caixaParada(botao))!, (await caixaParada(h1))!];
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
