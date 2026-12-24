import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PostDoMural } from '../src/api/comunidadeTipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { caixaParada, colunasDosCartoes, conferirLayoutEstavel, conferirVaosEntreCartoes, esperarAssentar, lerCartoes, vigiarConsole } from './layoutEstavel';
import { fotoFalsa, grupoFalso, muralDaEquipeFalso, postFalso } from './mural-falso';

/**
 * Mural da equipe de 22/12: publicações em colunas independentes (cada uma com a própria altura), avisos uma vez só à
 * direita (no celular, em cima e recolhidos), foto com o espaço reservado, barra numa linha, carregar mais ao rolar e
 * "N novas publicações". API simulada nos formatos reais; só dados fictícios.
 */
const diasAtras = (dias: number, minutos = 0) => new Date(Date.now() - dias * 86_400_000 - minutos * 60_000).toISOString();

const AVISO: PostDoMural = postFalso('a1', { tipo: 'AVISO', fixado: true, texto: 'Sexta a academia fecha mais cedo.', criadoEm: diasAtras(6), totalComentarios: 1, reacoes: { CURTIR: 2 } });
const AVISO_LONGO: PostDoMural = postFalso('a2', {
  tipo: 'AVISO', fixado: true, criadoEm: diasAtras(9), texto: `${'Orientação de teste para a semana. '.repeat(14)}Fim do recado.`,
});
const AVISO_SOLTO: PostDoMural = postFalso('a3', { tipo: 'AVISO', texto: 'Aviso que não está fixado.', criadoEm: diasAtras(2) });
const ALUNO = { autorId: 'u2', autorNome: 'Aluno Fictício da Silva', autorApelido: 'Fictí', autorEhAluno: true } as const;
const TREINO: PostDoMural = postFalso('p1', {
  ...ALUNO, tipo: 'RESULTADO', criadoEm: diasAtras(4), reacoes: { FOGO: 3 }, minhasReacoes: ['FOGO'],
  texto: 'Treino concluído: Dia 3 - Upper, fiz tudo. Bati 5 recordes pessoais hoje! Hoje rendeu muito.',
});
const EM_PE = postFalso('p2', { ...ALUNO, texto: 'Foto em pé.', criadoEm: diasAtras(5), ...fotoFalsa('f-em-pe', 900, 1600) });
const DEITADA = postFalso('p3', { ...ALUNO, texto: 'Foto deitada.', criadoEm: diasAtras(6), ...fotoFalsa('f-deitada', 1600, 900) });
const QUADRADA = postFalso('p4', { ...ALUNO, texto: 'Foto quadrada.', criadoEm: diasAtras(7), ...fotoFalsa('f-quadrada', 1000, 1000) });
const QUATRO = postFalso('p5', { ...ALUNO, texto: 'Quatro fotos.', criadoEm: diasAtras(8), fotos: ['q1', 'q2', 'q3', 'q4'] });
const CURTA = postFalso('p6', { ...ALUNO, tipo: 'DUVIDA', texto: 'Dúvida curta?', criadoEm: diasAtras(9), respondida: true });
const FIXADA = postFalso('p7', { tipo: 'VIDEO', texto: 'Vídeo fixado.', videoUrl: 'https://youtu.be/abcdefghijk', fixado: true, criadoEm: diasAtras(20) });
const POSTS = [AVISO, AVISO_LONGO, AVISO_SOLTO, TREINO, EM_PE, DEITADA, QUADRADA, QUATRO, CURTA, FIXADA];
const GRUPOS = [grupoFalso(1, 'Powerlifting'), grupoFalso(2, 'Turma teste')];

/** O teto da foto no pedido. */
const ALTURA_MAXIMA_DAS_FOTOS = 480;
const CAPTURAS = process.env.CAPTURAS_DIR;
const CARTOES = '[data-testid^="coluna-livre-"] > *';
const cartoes = `css:${CARTOES}`;
const publicacao = (page: Page, texto: string) => page.locator(CARTOES).filter({ hasText: texto });
const caixa = async (l: Locator) => (await caixaParada(l))!;
const FOTO = pngDeCor(8, [90, 120, 160]);

async function abrirMural(page: Page, posts: readonly PostDoMural[] = POSTS, rotas: RespostasApi = {}, permissoes = ['TREINO_LER', 'COMUNIDADE_MODERAR']) {
  if (process.env.CAPTURAS_TEMA) {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, contraste: 'PADRAO' })), [TREINADOR.id, process.env.CAPTURAS_TEMA]);
  }
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR.filter((p) => p !== 'COMUNIDADE_MODERAR'), ...permissoes] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /comunidade/aulas': { corpo: [] },
    'GET /comunidade/configuracao': { corpo: { alunosPublicam: true, alunosAnexamFotos: false } },
    'GET /comunidade/pods': { corpo: GRUPOS },
    'GET /comunidade/mural': (p, route) => json(route, muralDaEquipeFalso(posts, p)),
    'GET /comunidade/mural/fotos/{id}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: FOTO }),
    ...rotas,
  });
  await page.goto('/treinador/comunidade?aba=mural');
  return api;
}
const semErros = (api: Awaited<ReturnType<typeof simularApi>>) => {
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
};

for (const [largura, altura, colunas] of [[390, 844, 1], [1280, 800, 1], [1366, 768, 2], [1920, 1080, 2], [2560, 1300, 3], [3440, 1300, 3]] as const) {
  test.describe(`mural da equipe em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });
    const celular = largura === 390;

    test('colunas independentes, cada publicação na própria altura, e nada se mexe por 2 s', async ({ page }) => {
      const noConsole = vigiarConsole(page);
      const api = await abrirMural(page);
      await esperarAssentar(page, cartoes, 7);
      const lidos = await lerCartoes(page, cartoes);
      expect(lidos).toHaveLength(7);
      expect(colunasDosCartoes(lidos)).toHaveLength(colunas);
      await conferirVaosEntreCartoes(page, cartoes, 24);
      // A altura é a do conteúdo: embaixo dos comentários só sobra o respiro do cartão (a curta não estica até a vizinha com foto).
      for (const texto of ['Dúvida curta?', 'Foto em pé.', 'Hoje rendeu muito.']) {
        const c = publicacao(page, texto);
        const fim = await caixa(c.getByRole('button', { name: /(Comentar|comentários?), publicação de/ }));
        const inteiro = await caixa(c);
        expect(inteiro.y + inteiro.height - (fim.y + fim.height)).toBeLessThanOrEqual(22);
      }
      expect((await caixa(publicacao(page, 'Dúvida curta?'))).height).toBeLessThan((await caixa(publicacao(page, 'Foto em pé.'))).height / 2);
      // Fixada primeiro, no alto da primeira coluna.
      await expect(page.locator('[data-testid="coluna-livre-0"] > *').first()).toContainText('Vídeo fixado.');

      if (!celular) {
        const principal = await caixa(page.getByTestId('publicacoes-do-mural'));
        const avisos = await caixa(page.getByTestId('coluna-dos-avisos'));
        expect(Math.round(avisos.x - (principal.x + principal.width))).toBe(24);
        expect(principal.width / (principal.width + avisos.width)).toBeGreaterThan(0.65);
        if (largura >= 1920) expect(Math.round(avisos.width)).toBe(380);
        // As publicações enchem a área principal, sem faixa vazia à direita.
        const direita = Math.max(...lidos.map((c) => c.left + c.width));
        expect(Math.abs(direita - (principal.x + principal.width))).toBeLessThan(2);
      }
      await conferirLayoutEstavel(page, cartoes);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/mural-${largura}.png` });
      expect(noConsole.resizeObserver).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      semErros(api);
    });

    test('cada aviso aparece uma vez, fixados primeiro; texto longo em 4 linhas com "Ver mais"', async ({ page }) => {
      const api = await abrirMural(page);
      await expect(publicacao(page, 'Dúvida curta?')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Fixados' })).toHaveCount(0);
      if (celular) {
        // Em cima das publicações e recolhidos: um toque abre.
        const abrir = page.getByRole('button', { name: '2 avisos fixados e mais 1' });
        await expect(abrir).toHaveAttribute('aria-expanded', 'false');
        await expect(page.getByText(AVISO.texto)).toHaveCount(0);
        expect((await caixa(abrir)).y).toBeLessThan((await caixa(page.getByTestId('publicacoes-do-mural'))).y);
        await abrir.click();
        await expect(abrir).toHaveAttribute('aria-expanded', 'true');
      }
      const avisos = page.getByRole(celular ? 'region' : 'complementary', { name: 'Avisos', exact: true });
      for (const a of [AVISO, AVISO_SOLTO]) await expect(page.getByText(a.texto)).toHaveCount(1);
      await expect(page.getByTestId('publicacoes-do-mural').getByText(AVISO.texto)).toHaveCount(0);
      // O alfinete de cada fixado (no celular, mais o da linha que abre os avisos).
      await expect(avisos.getByRole('img', { name: 'Fixado' })).toHaveCount(celular ? 3 : 2);
      const y = async (texto: string) => (await caixa(avisos.getByText(texto))).y;
      expect(await y(AVISO.texto)).toBeLessThan(await y('Fim do recado.'));
      expect(await y('Fim do recado.')).toBeLessThan(await y(AVISO_SOLTO.texto));
      await expect(avisos.getByText('há 6 dias')).toBeVisible();
      await expect(avisos.getByRole('button', { name: '1 comentário, publicação de Treinadora Teste' })).toBeVisible();

      const longo = avisos.getByText('Fim do recado.');
      await expect(avisos.getByRole('button', { name: 'Ver mais do aviso' })).toHaveCount(1);
      expect((await caixa(longo)).height).toBeLessThanOrEqual(4 * 21 + 1);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/avisos-${largura}.png` });
      await avisos.getByRole('button', { name: 'Ver mais do aviso' }).click();
      await expect.poll(async () => (await caixa(longo)).height).toBeGreaterThan(5 * 21);
      await avisos.getByRole('button', { name: 'Ver menos do aviso' }).click();
      await expect.poll(async () => (await caixa(longo)).height).toBeLessThanOrEqual(4 * 21 + 1);
      semErros(api);
    });

    test('foto em pé, deitada, quadrada e quatro: o espaço já está reservado e nada pula quando elas chegam', async ({ page }) => {
      let soltar: () => void = () => undefined;
      const segura = new Promise<void>((r) => { soltar = r; });
      const api = await abrirMural(page, POSTS, {
        'GET /comunidade/mural/fotos/{id}': async (_p, route) => {
          await segura;
          await route.fulfill({ status: 200, contentType: 'image/png', body: FOTO });
        },
      });
      await esperarAssentar(page, cartoes, 7);
      const antes = await lerCartoes(page, cartoes);
      const foto = (texto: string) => publicacao(page, texto).getByRole('button', { name: /^Ver foto/ });
      const cartao = await caixa(publicacao(page, 'Foto em pé.'));
      for (const [texto, natural] of [['Foto em pé.', 4 / 5], ['Foto quadrada.', 1], ['Foto deitada.', 16 / 9]] as const) {
        const f = await caixa(foto(texto));
        expect(f.height).toBeLessThanOrEqual(ALTURA_MAXIMA_DAS_FOTOS + 1);
        expect(cartao.width - f.width).toBeLessThanOrEqual(44);
        expect(f.width / f.height).toBeCloseTo(Math.max(natural, f.width / ALTURA_MAXIMA_DAS_FOTOS), 1);
      }
      const quatro = await Promise.all((await foto('Quatro fotos.').all()).map(caixa));
      expect(quatro).toHaveLength(4);
      expect(Math.max(...quatro.map((c) => c.y + c.height)) - Math.min(...quatro.map((c) => c.y))).toBeLessThanOrEqual(ALTURA_MAXIMA_DAS_FOTOS + 1);

      soltar();
      await foto('Foto quadrada.').scrollIntoViewIfNeeded();
      await expect(foto('Foto quadrada.').locator('img')).toBeVisible();
      const semARolagem = (cs: typeof antes) => {
        const topo = Math.min(...cs.map((c) => c.top));
        return cs.map((c) => [Math.round(c.left), Math.round(c.top - topo), Math.round(c.width), Math.round(c.height)]);
      };
      expect(semARolagem(await lerCartoes(page, cartoes))).toEqual(semARolagem(antes));
      // A da lista vem reduzida; tocar abre a original.
      const larguras = () => api.pedidos.filter((p) => p.caminho === '/comunidade/mural/fotos/f-quadrada').map((p) => p.busca.get('largura'));
      expect(larguras()).toEqual([expect.stringMatching(/^(480|800|1200)$/)]);
      await foto('Foto quadrada.').click();
      await expect(page.getByRole('dialog', { name: /Foto da publicação de Aluno Fictício/ })).toBeVisible();
      await expect.poll(larguras).toContain(null);
      semErros(api);
    });

    test('carregar mais ao rolar: 30 publicações sem repetir, sem voltar ao topo; foto só perto da tela', async ({ page }) => {
      const trinta = Array.from({ length: 30 }, (_, i) => postFalso(`t${i}`, {
        ...ALUNO, texto: `Publicação número ${i + 1}. ${'Texto de teste. '.repeat((i % 6) + 4)}`, criadoEm: diasAtras(1, i),
        ...(i % 3 === 0 ? fotoFalsa(`f${i}`, 1000, 1000) : {}),
      }));
      const api = await abrirMural(page, trinta);
      await expect(publicacao(page, 'Publicação número 1.')).toBeVisible();
      if (largura <= 1366) {
        await expect(publicacao(page, 'Publicação número 21.')).toHaveCount(0);
        // A foto lá de baixo ainda não foi pedida.
        expect(api.pedidos.some((p) => p.caminho === '/comunidade/mural/fotos/f18')).toBe(false);
      }
      const rolagem = await page.getByTestId('publicacoes-do-mural').evaluateHandle((el) => {
        let p = el.parentElement!;
        while (!/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
        return p;
      });
      await rolagem.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(publicacao(page, 'Publicação número 30.')).toHaveCount(1);
      await expect(page.locator(CARTOES)).toHaveCount(30);
      expect(await rolagem.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
      await expect(page.getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
      const segundas = api.pedidos.filter((p) => p.caminho === '/comunidade/mural' && p.busca.get('pagina') === '1');
      expect(segundas).toHaveLength(1);
      // A segunda página é da mesma leitura da primeira: o que chegar no meio não empurra a lista.
      expect(segundas[0].busca.get('ate')).toBeTruthy();
      semErros(api);
    });

    test('sem avisos nem publicações: "Nenhum aviso" com "Novo aviso", e o vazio diz por quê', async ({ page }) => {
      const api = await abrirMural(page, []);
      const avisos = page.getByRole(celular ? 'region' : 'complementary', { name: 'Avisos', exact: true });
      await expect(avisos.getByText('Nenhum aviso', { exact: true })).toBeVisible();
      await expect(page.getByText('Nenhuma publicação ainda.')).toBeVisible();
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/vazio-${largura}.png` });
      await avisos.getByRole('button', { name: 'Novo aviso' }).click();
      const folha = page.getByRole('dialog', { name: 'Nova publicação' });
      await expect(folha.getByRole('radio', { name: 'Aviso', exact: true })).toHaveAttribute('aria-checked', 'true');
      semErros(api);
    });
  });
}

test.describe('mural da equipe', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('uma publicação só fica na largura da coluna, sem esticar', async ({ page }) => {
    await abrirMural(page, [CURTA]);
    await esperarAssentar(page, cartoes, 1);
    const [c] = await lerCartoes(page, cartoes);
    const principal = await caixa(page.getByTestId('publicacoes-do-mural'));
    expect(Math.abs(c.width - (principal.width - 24) / 2)).toBeLessThan(2);
    expect(c.height).toBeLessThan(240);
  });

  test('cabeçalho: nome e apelido sem «», tipo e tempo relativo com a data na dica; treino em chips com o comentário', async ({ page }) => {
    const api = await abrirMural(page);
    const c = publicacao(page, 'Hoje rendeu muito.');
    await expect(c.getByRole('heading', { name: 'Aluno Fictício da Silva · Fictí' })).toBeVisible();
    await expect(c.getByText('🏆 Resultado')).toBeVisible();
    await expect(c.getByText('Dia 3 - Upper', { exact: true })).toBeVisible();
    await expect(c.getByText('5 recordes', { exact: true })).toBeVisible();
    await expect(c.getByText(/Treino concluído/)).toHaveCount(0);
    const tempo = c.getByText('há 4 dias', { exact: true });
    expect(await tempo.evaluate((el) => getComputedStyle(el).fontFamily)).not.toMatch(/mono/i);
    const completa = /^\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}$/;
    await expect(page.getByText(completa)).toHaveCount(0);
    await tempo.hover();
    await expect(page.getByText(completa)).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(page.getByText(completa)).toHaveCount(0);
    await expect(publicacao(page, 'Dúvida curta?').getByText('Respondida', { exact: true })).toBeVisible();
    semErros(api);
  });

  test('reações: só as com contagem; "Reagir" abre as cinco sem mexer no cartão, pelo mouse e pelo teclado', async ({ page }) => {
    const api = await abrirMural(page, POSTS, {
      'PUT /comunidade/mural/{id}/reacoes/{codigo}': { status: 204 }, 'DELETE /comunidade/mural/{id}/reacoes/{codigo}': { status: 204 },
    });
    const c = publicacao(page, 'Hoje rendeu muito.');
    await expect(c.getByRole('button', { name: 'Fogo, 3 reações, você reagiu' })).toHaveAttribute('aria-pressed', 'true');
    await expect(c.getByRole('button', { name: /reaç(ão|ões)/ })).toHaveCount(1);
    await expect(c.getByRole('button', { name: /^Comentar, / })).toBeVisible();
    const altura = (await caixa(c)).height;
    const reagir = c.getByRole('button', { name: /^Reagir/ });
    await reagir.click();
    const opcoes = page.getByRole('group', { name: 'Escolher a reação' });
    await expect(opcoes.getByRole('button')).toHaveCount(5);
    expect((await caixa(c)).height).toBe(altura);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/reagir.png` });
    await page.keyboard.press('Escape');
    await expect(opcoes).toHaveCount(0);
    await expect(reagir).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(opcoes.getByRole('button', { name: 'Força' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(opcoes).toHaveCount(0);
    await expect(c.getByRole('button', { name: 'Força, 1 reação, você reagiu' })).toBeVisible();
    await expect(reagir).toBeFocused();
    // Tirar a única: a pílula some e o foco fica no "Reagir".
    await c.getByRole('button', { name: 'Força, 1 reação, você reagiu' }).click();
    await expect(c.getByRole('button', { name: /^Força/ })).toHaveCount(0);
    await expect(reagir).toBeFocused();
    semErros(api);
  });

  test('barra numa linha; grupo, tipo e ordem vão à API; os grupos se gerenciam dentro das configurações', async ({ page }) => {
    const api = await abrirMural(page);
    await expect(publicacao(page, 'Dúvida curta?')).toBeVisible();
    const controles = [page.getByRole('searchbox', { name: 'Buscar na comunidade' }), page.getByRole('button', { name: /^Filtros/ }),
      page.getByRole('radiogroup', { name: 'Mural' }), page.getByRole('radiogroup', { name: 'Ordenar por' })];
    const caixas = await Promise.all(controles.map(caixa));
    const fins = caixas.map((b) => b.y + b.height);
    expect(Math.max(...fins) - Math.min(...fins)).toBeLessThanOrEqual(8);
    expect(caixas.map((b) => b.x)).toEqual(caixas.map((b) => b.x).sort((a, b) => a - b));
    await expect(page.getByRole('button', { name: 'Gerenciar grupos' })).toHaveCount(0);

    await page.getByRole('radio', { name: 'Mais reações' }).click();
    await expect(page.locator('[data-testid="coluna-livre-0"] > *').first()).toContainText('Hoje rendeu muito.');
    await page.getByRole('radio', { name: 'Powerlifting' }).click();
    await expect(page.getByText('Nenhuma publicação no grupo Powerlifting ainda.')).toBeVisible();
    await expect(page.getByText('Nenhum aviso', { exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Geral', exact: true }).click();

    // O tipo filtra as publicações; os avisos continuam.
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros do mural' });
    await expect(painel.getByRole('radio', { name: 'Avisos' })).toHaveCount(0);
    await painel.getByRole('radio', { name: 'Dúvidas' }).click();
    await painel.getByRole('button', { name: 'Aplicar filtros' }).click();
    await expect(page.locator(CARTOES)).toHaveCount(1);
    await expect(page.getByText(AVISO.texto)).toBeVisible();

    await page.getByRole('button', { name: 'Configurações do mural' }).click();
    const folha = page.getByRole('dialog', { name: 'Configurações do mural' });
    await expect(folha.getByRole('switch', { name: 'Alunos podem publicar' })).toBeChecked();
    await expect(folha.getByText('Até 12 alunos por grupo.', { exact: true })).toBeAttached();
    await expect(folha.getByRole('button', { name: /^Excluir o grupo / })).toHaveCount(2);
    // Nome digitado: fechar pergunta "Sair sem salvar?".
    await folha.getByRole('textbox', { name: 'Nome do novo grupo' }).fill('Turma de teste');
    await folha.getByRole('button', { name: 'Fechar' }).click();
    await page.getByRole('alertdialog', { name: 'Sair sem salvar?' }).getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(folha).toHaveCount(0);
    expect(api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/comunidade/pods')).toBe(false);
    semErros(api);
  });

  test('muitos grupos: a faixa rola para o lado e a barra continua numa linha', async ({ page }) => {
    await abrirMural(page, POSTS, { 'GET /comunidade/pods': { corpo: Array.from({ length: 14 }, (_, i) => grupoFalso(i + 1, `Turma de teste ${i + 1}`)) } });
    const mural = page.getByRole('radiogroup', { name: 'Mural' });
    await expect(mural.getByRole('radio')).toHaveCount(15);
    const ordenar = await caixa(page.getByRole('radiogroup', { name: 'Ordenar por' }));
    const filtros = await caixa(page.getByRole('button', { name: /^Filtros/ }));
    expect(Math.abs(ordenar.y + ordenar.height - (filtros.y + filtros.height))).toBeLessThanOrEqual(8);
    await expect(page.getByTestId('esmaecido-direita')).toBeVisible();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/muitos-grupos.png` });
    await mural.getByRole('radio', { name: 'Turma de teste 14' }).click();
    await expect(page.getByText('Nenhuma publicação no grupo Turma de teste 14 ainda.')).toBeVisible();
  });

  test('Nova publicação: "Escreva para a comunidade" e, no Vídeo, o caminho para as coleções', async ({ page }) => {
    await abrirMural(page);
    await page.getByRole('button', { name: 'Nova publicação' }).click();
    const folha = page.getByRole('dialog', { name: 'Nova publicação' });
    await expect(folha.getByRole('textbox', { name: 'Texto', exact: true })).toHaveAttribute('placeholder', 'Escreva para a comunidade');
    await expect(folha.getByRole('radio', { name: 'Conversa', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(folha.getByText('Para organizar em coleção, publique na aba Vídeos.')).toHaveCount(0);
    await folha.getByRole('radio', { name: 'Vídeo', exact: true }).click();
    await expect(folha.getByText('Para organizar em coleção, publique na aba Vídeos.')).toBeVisible();
  });

  test('publicação nova com a tela aberta: avisa quantas, sem empurrar; tocar traz e sobe', async ({ page }) => {
    await page.clock.install();
    const posts = Array.from({ length: 24 }, (_, i) => postFalso(`t${i}`, {
      ...ALUNO, texto: `Publicação número ${i + 1}. ${'Texto de teste. '.repeat(60)}`, criadoEm: diasAtras(1, i),
    }));
    const api = await abrirMural(page, [], { 'GET /comunidade/mural': (p, route) => json(route, muralDaEquipeFalso(posts, p)) });
    await expect(publicacao(page, 'Publicação número 1.')).toBeVisible();
    const lida = publicacao(page, 'Publicação número 12.');
    await lida.scrollIntoViewIfNeeded();
    await page.clock.runFor(1000);
    const antes = await caixa(lida);
    for (let i = 0; i < 3; i++) posts.push(postFalso(`n${i}`, { ...ALUNO, texto: `Acabou de chegar ${i + 1}.`, criadoEm: new Date().toISOString() }));
    const novas = page.getByRole('button', { name: '3 novas publicações' });
    await expect(novas).toHaveCount(0);
    await page.clock.runFor(61_000);
    await expect(novas).toBeInViewport();
    expect(await caixa(lida)).toEqual(antes);
    await expect(page.getByText('Acabou de chegar 1.')).toHaveCount(0);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/novas.png` });
    await novas.click();
    await expect(page.getByText('Acabou de chegar 3.')).toHaveCount(1);
    await page.clock.runFor(2000);
    await expect(page.getByText('Acabou de chegar 3.')).toBeInViewport();
    await expect(novas).toHaveCount(0);
    semErros(api);
  });

  test('erro da API nas duas listas e ao carregar mais, cada um com "Tentar de novo"', async ({ page }) => {
    let falhar: 'tudo' | 'pagina' | null = 'tudo';
    const posts = [AVISO, ...Array.from({ length: 25 }, (_, i) => postFalso(`t${i}`, { texto: `Publicação número ${i + 1}.`, criadoEm: diasAtras(1, i) }))];
    const api = await abrirMural(page, [], {
      'GET /comunidade/mural': (p, route) => (falhar === 'tudo' || (falhar === 'pagina' && p.busca.get('pagina') === '1')
        ? json(route, erroApi(500, 'Falha no servidor.').corpo, 500) : json(route, muralDaEquipeFalso(posts, p))),
    });
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(2);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/erro.png` });
    falhar = 'pagina';
    await page.getByRole('complementary', { name: 'Avisos' }).getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText(AVISO.texto)).toBeVisible();
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(publicacao(page, 'Publicação número 1.')).toBeVisible();
    await publicacao(page, 'Publicação número 20.').scrollIntoViewIfNeeded();
    await expect(page.getByText(/^Não deu para carregar mais publicações\./)).toBeVisible();
    // O que já estava na tela continua.
    await expect(publicacao(page, 'Publicação número 20.')).toBeVisible();
    falhar = null;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(publicacao(page, 'Publicação número 25.')).toHaveCount(1);
    expect(api.errosDaPagina).toEqual([]);
  });

  test('sem COMUNIDADE_MODERAR: só leitura, sem "Novo aviso", "Reagir", "Comentar" nem ações', async ({ page }) => {
    const api = await abrirMural(page, POSTS, {}, ['TREINO_LER']);
    await expect(publicacao(page, 'Dúvida curta?').getByText('Nenhum comentário')).toBeVisible();
    for (const name of ['Novo aviso', 'Nova publicação', 'Configurações do mural', /^Reagir/, /^Comentar/, /^Ações da publicação/]) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    await expect(page.getByRole('radiogroup', { name: 'Mural' })).toHaveCount(0);
    semErros(api);
  });
});
