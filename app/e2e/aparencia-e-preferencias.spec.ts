import { expect, test, type Locator, type Page } from '@playwright/test';

import { MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { colunasEstaveis } from './alturasDeColunas';
import { caixaParada, conferirVaosEntreCartoes } from './layoutEstavel';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';

/**
 * Aparência e preferências (25/11): título igual ao menu, "Restaurar padrão" secundário no cabeçalho com confirmação na tela,
 * cinco seções (Tema e cores, Leitura, Navegador e app (15/12), Layout, Treino e dados) com uma linha por opção, o nome de cada opção uma
 * vez só, temas sem código de cor, prévia da cor de ação inerte, e as seções em colunas empilhadas pela faixa (1 no
 * celular, 2 na normal e na larga, 3 na ultralarga). O aluno vê o mesmo componente numa folha, numa coluna. Menu aberto
 * (o padrão). Capturas só com `E2E_CAPTURAS` (pasta fora do git). Só dados fictícios.
 * Treino em andamento (04/12): seção só do aluno; na web, só a "Barra do treino dentro do app" (as linhas das notificações
 * são do Android e a Vibração do celular: comportamento em `ui/PreferenciasDoTreino.test.tsx`).
 * Sem vazios (28/11): o cartão "Avisos no celular" (regras de atenção ligadas) entra nas colunas como mais uma peça, na mais
 * baixa, e nenhum cartão ocupa a largura toda. Desde 30/11 a coluna de cada peça sai da altura medida (`dominio/pesosMedidos`).
 * 09/12 (pedido do Gustavo, regras trocadas): as colunas terminam na mesma linha (o último cartão estica), o controle de cada
 * linha encosta na borda direita do cartão (saiu o teto de 760), as grades são regulares (células da mesma largura; o Tamanho
 * do texto numa linha quando as cinco cabem), as prévias têm a largura do bloco e a cor de ação ganha a "Personalizada".
 * 11/12 (pedido do Gustavo): grades sem buraco (`dominio/colunasSemBuraco`): as variações em Escuras (3) e Claras (4), a cor de
 * ação em duas linhas (as duas com subtítulo; as quatro cores e a "Personalizada"), cada linha cheia, opções da mesma largura
 * e da mesma altura no grupo; 5 opções ficam numa linha ou uma por linha. Ajuste (11/12): em 1280 e 1366 as Claras ficam 4 na
 * linha e as cinco cores e o Tamanho do texto 5 (o nome embaixo da amostra ou do ✓, quebrando em duas linhas se precisar).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
const SECOES = ['Tema e cores', 'Leitura', 'Navegador e app', 'Layout', 'Treino e dados'];
/** O aluno tem também "Treino em andamento" (04/12), depois de Treino e dados; o treinador não muda. */
const SECOES_DO_ALUNO = ['Tema e cores', 'Leitura', 'Navegador e app', 'Layout', 'Treino e dados', 'Treino em andamento'];
const BARRA = 'Barra do treino dentro do app';
/** Linhas que só existem no Android (ou no celular, a Vibração): na web não aparecem, nem desabilitadas. */
const SO_NO_CELULAR = ['Notificação do treino em andamento', 'Mostrar carga e repetições na tela de bloqueio', 'Botão Concluir série na notificação', 'Aviso de fim do descanso', 'Som do aviso', 'Vibração'];
const NOMES = ['Tema', 'Cor de ação', 'Tamanho do texto', 'Contraste', 'Bordas reforçadas', 'Modo daltônico', 'Animações', 'Largura do conteúdo', 'Detalhes abrem', 'Unidade da carga', 'Mostrar gráficos', 'Prévia do aluno no editor de séries', 'Barras de rolagem escuras'];
const PREVIA_NO_EDITOR = 'Prévia do aluno no editor de séries';
/**
 * Colunas esperadas (área ao lado do menu de 240 px): 1040 e 1126 são normais (2), 1680 é larga com colunas de ~800 (2), 2320
 * é larga e pede 3 (cada coluna com até ~800, correção de 30/11: com 2, o rótulo ficava a 700-1000 px do controle), 3200 é
 * ultralarga (3).
 */
const COLUNAS: Record<number, number> = { 390: 1, 1280: 2, 1366: 2, 1920: 2, 2560: 3, 3440: 3 };
const AVISOS = 'Avisos no celular';

/** A rolagem é da `Tela`, não da página: para caber tudo, a janela cresce na altura (a faixa depende só da largura). */
async function capturar(page: Page, nome: string, inteira = true) {
  if (!CAPTURAS) return;
  const janela = page.viewportSize()!;
  // Só a altura do conteúdo (no mínimo a da janela): uma janela de 2600 inventaria um vazio embaixo que a tela não tem.
  const conteudo = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollHeight)));
  if (inteira) await page.setViewportSize({ width: janela.width, height: Math.min(2600, Math.max(janela.height, conteudo)) });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${CAPTURAS}/${nome}.png` });
  if (inteira) await page.setViewportSize(janela);
}

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const secao = (page: Page | Locator, titulo: string) => page.getByRole('heading', { name: titulo, level: 2, exact: true });

async function abrirAjustes(page: Page, largura: number, preferencias: object = {}, pushDemorado?: Resposta, extra: Record<string, Resposta> = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  // Só na primeira abertura da aba: recarregar a página mantém o que a tela gravou.
  await page.addInitScript(([id, p]) => {
    if (sessionStorage.getItem('e2e-preferencias-semeadas')) return;
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p));
    sessionStorage.setItem('e2e-preferencias-semeadas', '1');
  }, [TREINADOR.id, preferencias] as const);
  // Com as regras de atenção ligadas e quem recebe o aviso, para o cartão "Avisos no celular" entrar nas colunas.
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { unidadeDeCargaHabilitada: true, regrasAtencaoHabilitada: true, permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    // Com ATUALIZACAO_LER o menu busca o ponto das atualizações.
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': pushDemorado ?? { corpo: { atencao: true } },
    ...extra,
  });
  await page.goto('/treinador/ajustes');
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  await expect(secao(page, 'Navegador e app')).toBeVisible();
  if (!pushDemorado) await expect(secao(page, AVISOS)).toBeVisible();
  return errosDaPagina;
}

/**
 * Uma grade de opções (as de `nomes`, ou todas do grupo) em linhas pela borda de cima: quantas por linha, onde cada linha
 * começa e termina, a maior diferença de largura dentro de uma linha e de altura no grupo, e os títulos cortados.
 */
const gradeSemBuraco = (grupo: Locator, nomes: RegExp | null) => grupo.evaluate((g, fonte) => {
  const filtro = fonte ? new RegExp(fonte) : null;
  const radios = [...g.querySelectorAll('[role="radio"]')].filter((r) => !filtro || filtro.test(r.getAttribute('aria-label') ?? ''));
  const linhas = new Map<number, DOMRect[]>();
  for (const r of radios) {
    const c = r.getBoundingClientRect();
    const chave = [...linhas.keys()].find((k) => Math.abs(k - c.top) < 3) ?? c.top;
    linhas.set(chave, [...(linhas.get(chave) ?? []), c]);
  }
  const ordem = [...linhas.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  const alturas = radios.map((r) => r.getBoundingClientRect().height);
  const caixa = g.getBoundingClientRect();
  const cortados = radios.filter((r) => [...r.querySelectorAll('div[dir="auto"]')].some((t) => t.scrollWidth > t.clientWidth + 1)).map((r) => r.getAttribute('aria-label'));
  return {
    linhas: ordem.map((l) => l.length),
    larguras: radios.map((r) => r.getBoundingClientRect().width),
    difLargura: Math.max(...ordem.map((l) => Math.max(...l.map((c) => c.width)) - Math.min(...l.map((c) => c.width)))),
    difAltura: Math.max(...alturas) - Math.min(...alturas),
    bordas: ordem.map((l) => [Math.min(...l.map((c) => c.left)), Math.max(...l.map((c) => c.right))]),
    esquerda: caixa.left,
    direita: caixa.right,
    cortados,
  };
}, nomes?.source ?? null);

/** Distância da borda direita do controle à borda direita do cartão (o ancestral mais próximo que tem o título h2 dele). */
const recuoDireito = (controle: Locator) => controle.evaluate((el) => {
  let c: HTMLElement | null = el.parentElement;
  while (c && !c.querySelector('h2')) c = c.parentElement;
  return c ? c.getBoundingClientRect().right - el.getBoundingClientRect().right : -1;
});

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) for (const tema of ['ESCURO', 'CLARO', 'AREIA'] as const) {
  test(`treinador ${largura} px ${tema.toLowerCase()}: seções, cada nome uma vez, ${COLUNAS[largura]} coluna(s), prévia inerte`, async ({ page }) => {
    const errosDaPagina = await abrirAjustes(page, largura, { tema });

    // Em 3 colunas a cor de ação tem um cartão próprio (22/12).
    const titulos = COLUNAS[largura] === 3 ? [...SECOES, 'Botões e destaques'] : SECOES;
    // As seções e as colunas pela posição dos títulos, depois de a alvenaria medir e assentar as peças.
    await expect(async () => {
      const xs: number[] = [];
      for (const titulo of titulos) xs.push(Math.round((await caixa(secao(page, titulo))).x));
      expect(new Set(xs).size).toBe(COLUNAS[largura]);
      // Sem metade da tela vazia: a última coluna começa longe da primeira.
      if (COLUNAS[largura] > 1) expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(300);
    }).toPass({ timeout: 10_000 });

    // Todos os cartões nas colunas (28/11): "Avisos no celular" é mais uma peça, na coluna mais baixa no momento, com a
    // largura de uma coluna; nenhuma peça na largura toda.
    const colunas = await colunasEstaveis(page, 'preferencias');
    expect(colunas).toHaveLength(COLUNAS[largura]);
    const resumo = colunas.map((c) => `${c.pecas.join('+')}=${Math.round(c.fim)}`).join(' | ');
    // 15/12: as peças na ordem fixa da faixa (`dominio/arranjoDasPreferencias.ORDEM_POR_COLUNAS`), nunca pela altura medida;
    // "Avisos no celular" no fim da coluna dele.
    expect(colunas.flatMap((c) => c.pecas), resumo).toContain('avisos');
    const larguraDaColuna = (await caixa(page.getByTestId('preferencias-tema'))).width;
    for (const chave of ['leitura', 'layout', 'treino', 'navegador', 'avisos']) {
      expect(Math.abs((await caixa(page.getByTestId(`preferencias-${chave}`))).width - larguraDaColuna)).toBeLessThan(2);
    }
    // 15/12 (regra do Gustavo, trocada): o vão entre os cartões da mesma coluna é sempre o padrão (16) e a diferença de altura
    // entre as colunas fica no fim da mais curta, nunca espalhada entre os cartões; nenhum cartão tem área vazia interna.
    if (COLUNAS[largura] > 1) {
      await conferirVaosEntreCartoes(page, 'preferencias-', 16);
      const vazio = await maiorVazioNosCartoes(page, '[data-testid^="preferencias-"] [data-testid="cartao"]');
      expect(vazio.vazio, `vazio dentro de "${vazio.cartao}" · ${resumo}`).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
    }

    // Grades sem buraco (11/12, `dominio/colunasSemBuraco`): em cada linha as opções têm a mesma largura e vão de uma borda à
    // outra da grade, todas as linhas com o mesmo número de opções e todas as opções do grupo com a mesma altura. As
    // quantidades por linha saem da largura da grade (324 em 390, 434 em 1280, 477 em 1366, 754 em 1920, 697 em 2560, 977
    // em 3440): Escuras 3 a partir de 3 × 96 + 2 × 8; Claras 4 a partir de 4 × 96 + 3 × 8 (senão 2 + 2); o Tamanho do texto
    // numa linha a partir de 5 × 76 + 4 × 8 (o nome embaixo do ✓), senão uma por linha.
    const POR_LINHA: Record<number, { escuras: number; claras: number; tamanho: number }> = {
      390: { escuras: 3, claras: 2, tamanho: 1 },
      1280: { escuras: 3, claras: 4, tamanho: 5 },
      1366: { escuras: 3, claras: 4, tamanho: 5 },
      1920: { escuras: 3, claras: 4, tamanho: 5 },
      2560: { escuras: 3, claras: 4, tamanho: 5 },
      3440: { escuras: 3, claras: 4, tamanho: 5 },
    };
    const esperado = POR_LINHA[largura];
    const conferir = async (grupo: Locator, nomes: RegExp | null, porLinha: number, total: number) => {
      const g = await gradeSemBuraco(grupo, nomes);
      const msg = `${g.linhas.join(' + ')} (${g.larguras.map(Math.round).join(', ')})`;
      expect(g.linhas.reduce((x, y) => x + y, 0), msg).toBe(total);
      for (const n of g.linhas) expect(n, msg).toBe(porLinha);
      expect(g.difLargura, msg).toBeLessThanOrEqual(1);
      expect(g.difAltura, msg).toBeLessThanOrEqual(1);
      for (const [ini, fim] of g.bordas) {
        expect(Math.abs(ini - g.esquerda), msg).toBeLessThanOrEqual(2);
        expect(Math.abs(g.direita - fim), msg).toBeLessThanOrEqual(2);
      }
      // Nenhum nome cortado.
      expect(g.cortados, msg).toEqual([]);
    };
    await conferir(page.getByRole('group', { name: 'Escuras', exact: true }), null, esperado.escuras, 3);
    await conferir(page.getByRole('group', { name: 'Claras', exact: true }), null, esperado.claras, 4);
    // Escuras e Claras na ordem e com os nomes da Marca.
    expect(await page.getByRole('group', { name: 'Escuras', exact: true }).getByRole('radio').allInnerTexts()).toEqual(['Meia-noite', 'Oceano', 'Ameixa']);
    expect(await page.getByRole('group', { name: 'Claras', exact: true }).getByRole('radio').allInnerTexts()).toEqual(['Areia', 'Céu', 'Lavanda', 'Rosa']);
    const acao = page.getByRole('radiogroup', { name: 'Cor de ação' });
    // Cor de ação (22/12): as seis prontas em bolinhas numa linha só, cada uma com o alvo de 44, e o nome da escolhida escrito.
    const bolinhas = await acao.getByRole('radio').all();
    expect(await acao.getByRole('radio').evaluateAll((rs) => rs.map((x) => x.getAttribute('aria-label')))).toEqual(
      ['Cor: Índigo (padrão)', 'Cor: Cor da marca', 'Cor: Azul', 'Cor: Verde-água', 'Cor: Violeta', 'Cor: Laranja']);
    const caixas = await Promise.all(bolinhas.map(caixa));
    for (const c of caixas) { expect(Math.abs(c.y - caixas[0].y)).toBeLessThan(1); expect(c.height).toBeGreaterThanOrEqual(44); expect(c.width).toBeGreaterThanOrEqual(44); }
    await expect(page.getByText('Índigo (padrão)', { exact: true })).toBeVisible();
    await conferir(page.getByRole('radiogroup', { name: 'Tamanho do texto' }), null, esperado.tamanho, 5);
    // Nenhum título de opção cortado nem partido no meio da palavra: inteiro, em no máximo duas linhas (as opções estreitas
    // quebram o nome entre palavras, no hífen). O Tamanho do texto e as variações.
    for (const r of [
      ...await page.getByRole('radiogroup', { name: 'Tamanho do texto' }).getByRole('radio').all(),
      ...await page.getByRole('group', { name: 'Variações de tom' }).getByRole('radio').all(),
    ]) {
      const titulo = r.locator('div[dir="auto"]').first();
      const medida = await titulo.evaluate((e) => {
        const texto = e.firstChild;
        const partidas: string[] = [];
        if (texto?.nodeType === Node.TEXT_NODE) {
          let i = 0;
          for (const palavra of (texto.textContent ?? '').split(' ')) {
            const trecho = document.createRange();
            trecho.setStart(texto, i);
            trecho.setEnd(texto, i + palavra.length);
            if (trecho.getClientRects().length > 1 && !/[\u00AD-]/.test(palavra)) partidas.push(palavra);
            i += palavra.length + 1;
          }
        }
        return { cabe: e.scrollWidth <= e.clientWidth + 1, linhas: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)), partidas };
      });
      expect(medida, (await r.getAttribute('aria-label')) ?? '').toMatchObject({ cabe: true, partidas: [] });
      expect(medida.linhas, (await r.getAttribute('aria-label')) ?? '').toBeLessThanOrEqual(2);
    }
    // Tema: as opções lado a lado têm a mesma altura (em 1366 "Padrão da consultoria" quebrava em quatro linhas ao lado do
    // "Escuro"; abaixo de 2 × 240 vira uma por linha).
    const padrao = await caixa(page.getByRole('radio', { name: 'Padrão da consultoria. O tema escolhido em Marca' }));
    const escuro = await caixa(page.getByRole('radio', { name: 'Escuro', exact: true }));
    if (Math.abs(padrao.y - escuro.y) < 2) expect(Math.abs(padrao.height - escuro.height)).toBeLessThanOrEqual(8);
    // Controles na borda direita do cartão (09/12, sem teto de largura): o mesmo recuo em todas as linhas e em todos os
    // cartões, e os interruptores na mesma coluna. No celular o segmento desce para baixo do nome; o interruptor, não.
    const controles: [string, 'switch' | 'radiogroup'][] = [['Bordas reforçadas', 'switch'], ['Mostrar gráficos', 'switch'], ['Barras de rolagem escuras', 'switch'],
      ['Avisar quando a atualização de um aluno tiver pontos de atenção', 'switch']];
    if (largura > 390) controles.push(['Contraste', 'radiogroup'], ['Animações', 'radiogroup'], ['Largura do conteúdo', 'radiogroup'], ['Unidade da carga', 'radiogroup']);
    const recuos: number[] = [];
    for (const [nome, papel] of controles) recuos.push(await recuoDireito(page.getByRole(papel, { name: nome, exact: true })));
    expect(Math.max(...recuos) - Math.min(...recuos), controles.map(([n], i) => `${n}=${recuos[i]}`).join(', ')).toBeLessThanOrEqual(1);
    expect(Math.min(...recuos)).toBeGreaterThan(0);
    // Acima do celular, o controle fica AO LADO do nome e da descrição (começa acima da base do bloco de texto), não embaixo.
    if (largura > 390) for (const [nome, papel] of controles) {
      const controle = await caixa(page.getByRole(papel, { name: nome, exact: true }));
      const textos = await caixa(page.getByText(nome, { exact: true }).first().locator('..'));
      expect(controle.y, `${nome} ao lado do texto`).toBeLessThan(textos.y + textos.height);
      expect(controle.x, `${nome} à direita do texto`).toBeGreaterThanOrEqual(textos.x + textos.width);
    }
    // Prévias na largura toda do bloco: a do texto embaixo da grade; a da cor de ação em cima das cores (22/12).
    const daPrevia = await caixa(page.getByTestId('previa-do-texto'));
    const tamanhos = await caixa(page.getByRole('radiogroup', { name: 'Tamanho do texto' }));
    expect(Math.abs(daPrevia.x - tamanhos.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(daPrevia.width - tamanhos.width)).toBeLessThanOrEqual(1);
    const daAcao = await caixa(page.getByTestId('previa-da-acao'));
    // No mesmo cartão das variações de tom, que ocupam a largura toda.
    const doCartao = await caixa(page.getByRole('group', { name: 'Variações de tom' }));
    expect(Math.abs(daAcao.x - doCartao.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(daAcao.width - doCartao.width)).toBeLessThanOrEqual(1);
    expect((await caixa(acao)).y).toBeGreaterThanOrEqual(daAcao.y + daAcao.height);

    // Cada opção tem o nome escrito uma vez só (o "Variações de tom" também), e nenhum título repete o da seção.
    // "Cor de ação" também é opção da linha "Cor das séries" (a outra é "Cor do tipo"): 2 textos.
    for (const nome of [...NOMES, 'Variações de tom']) await expect(page.getByText(nome, { exact: true })).toHaveCount(nome === 'Cor de ação' ? 2 : 1);
    for (const titulo of titulos) await expect(page.getByText(titulo, { exact: true })).toHaveCount(1);
    // A janela dos aniversários saiu daqui (25/11): é a opção do bloco, no ⋯ da edição do Início.
    await expect(page.getByText('Aniversários', { exact: true })).toHaveCount(0);

    // Temas sem código de cor.
    expect(await page.getByRole('radiogroup', { name: 'Tema' }).innerText()).not.toMatch(/#[0-9A-F]{6}/i);
    await expect(page.getByRole('radio', { name: 'Padrão da consultoria. O tema escolhido em Marca' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Variações de tom' }).getByRole('radio')).toHaveCount(7);

    // Prévia da cor de ação: caixa "Prévia", botão desabilitado de verdade e fora da ordem de foco, e o selo "Editando".
    const previa = page.getByRole('group', { name: 'Prévia', exact: true });
    const botao = previa.getByRole('button', { name: 'Adicionar refeição', disabled: true });
    await expect(botao).toBeVisible();
    expect(await botao.getAttribute('tabindex')).toBeNull();
    expect(await previa.getAttribute('tabindex')).toBeNull();
    await expect(previa.getByText('Editando', { exact: true })).toBeVisible();

    // Interruptores e segmentos à direita da linha (no celular o segmento desce, o interruptor não).
    const bordas = await caixa(page.getByRole('switch', { name: 'Bordas reforçadas' }));
    const leitura = await caixa(secao(page, 'Leitura'));
    expect(bordas.x).toBeGreaterThan(leitura.x + 150);
    expect(bordas.width).toBeGreaterThanOrEqual(44);

    // "Restaurar padrão" no cabeçalho, acima das seções.
    const restaurar = await caixa(page.getByRole('button', { name: 'Restaurar padrão' }));
    expect(restaurar.y + restaurar.height).toBeLessThan((await caixa(secao(page, 'Tema e cores'))).y);

    await semRolagemHorizontal(page);
    await capturar(page, `aparencia-${largura}-${tema.toLowerCase()}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('treinador 1280 px: sem "Treino em andamento" nem Vibração (só o aluno treina; a vibração é do celular)', async ({ page }) => {
  const errosDaPagina = await abrirAjustes(page, 1280);
  await expect(secao(page, 'Treino em andamento')).toHaveCount(0);
  await expect(page.getByText('Vibração', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('preferencias-treino-em-andamento')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('treinador 1280 px: com o aviso ainda carregando, as seções já aparecem; o cartão entra nas colunas quando chega', async ({ page }) => {
  let soltar = () => {};
  const chegou = new Promise<void>((r) => { soltar = r; });
  const errosDaPagina = await abrirAjustes(page, 1280, {}, async (_p, r) => { await chegou; await json(r, { atencao: true }); });
  // A peça do aviso existe vazia (altura 0) e não segura a alvenaria: as cinco seções aparecem, sem o cartão.
  for (const titulo of SECOES) await expect(secao(page, titulo)).toBeVisible();
  await expect(secao(page, AVISOS)).toHaveCount(0);
  soltar();
  await expect(page.getByRole('switch', { name: 'Avisar quando a atualização de um aluno tiver pontos de atenção' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Interessado (novo ou que pagou)', exact: true })).toBeChecked();
  const colunas = await colunasEstaveis(page, 'preferencias');
  // 15/12: ordem fixa por faixa: o cartão entra no lugar dele (o fim da segunda coluna em 1280, com o sino na primeira) sem mover os outros, com o
  // vão padrão.
  const resumo = colunas.map((c) => `${c.pecas.join('+')}=${Math.round(c.fim)}`).join(' | ');
  expect(colunas.map((c) => c.pecas), resumo).toEqual([['tema', 'treino', 'sino'], ['leitura', 'navegador', 'layout', 'avisos']]);
  await conferirVaosEntreCartoes(page, 'preferencias-', 16);
  expect(errosDaPagina).toEqual([]);
});

test('treinador 1280 px: "Prévia do aluno no editor de séries" nasce Automática, troca e fica gravada', async ({ page }) => {
  const errosDaPagina = await abrirAjustes(page, 1280);
  const grupo = page.getByRole('radiogroup', { name: PREVIA_NO_EDITOR });
  await expect(grupo.getByRole('radio')).toHaveCount(3);
  await expect(grupo.getByRole('radio', { name: 'Automática', exact: true })).toHaveAttribute('aria-checked', 'true');
  await grupo.getByRole('radio', { name: 'Sempre minimizada', exact: true }).click();
  await expect(grupo.getByRole('radio', { name: 'Sempre minimizada', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`), TREINADOR.id)).toContain('"previaNoEditor":"SEMPRE_MINIMIZADA"');
  await grupo.getByRole('radio', { name: 'Automática', exact: true }).click();
  await expect.poll(() => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`), TREINADOR.id)).toContain('"previaNoEditor":"AUTOMATICA"');
  expect(errosDaPagina).toEqual([]);
});

/** As preferências gravadas no aparelho (o que a tela salva e o que volta ao recarregar). */
const gravadas = (page: Page) => page.evaluate((id) => JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}') as Record<string, unknown>, TREINADOR.id);
const opcao = (page: Page, grupo: string, nome: string) => page.getByRole('radiogroup', { name: grupo, exact: true }).getByRole('radio', { name: nome, exact: true });
/** O "Personalizada" do seletor compartilhado (22/12: um botão ao lado das bolinhas, com a cor escolhida no nome). */
const botaoPersonalizada = (onde: Page | Locator) => onde.getByRole('button', { name: /^Cor personalizada/ });
const AVISO = 'Avisar quando a atualização de um aluno tiver pontos de atenção';

for (const largura of [390, 1280]) {
  test(`treinador ${largura} px: cada preferência muda, fica gravada ao recarregar e "Restaurar padrão" volta tudo, inclusive a cor personalizada`, async ({ page }) => {
    // O aviso no celular é da conta: a API falsa guarda o que o PUT mandou.
    let atencao = true;
    const errosDaPagina = await abrirAjustes(page, largura, {}, async (_p, r) => { await json(r, { atencao }); }, {
      'PUT /eu/preferencias-de-push': async (p, r) => { atencao = (p.corpo as { atencao: boolean }).atencao; await json(r, { atencao }); },
    });
    const botaoDaPrevia = page.getByTestId('previa-da-acao').getByRole('button', { name: 'Adicionar refeição' });
    const corAntes = await botaoDaPrevia.evaluate((e) => getComputedStyle(e).backgroundColor);

    // Tema e variação de tom.
    await page.getByRole('radio', { name: 'Claro', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Claro', exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('group', { name: 'Variações de tom' }).getByRole('radio', { name: 'Oceano', exact: true }).click();
    await expect.poll(async () => (await gravadas(page)).tema).toBe('OCEANO');
    // Cor de ação pronta e depois a personalizada (o mesmo seletor da tag e da Marca).
    await opcao(page, 'Cor de ação', 'Cor: Azul').click();
    await expect.poll(async () => (await gravadas(page)).corDeAcao).toBe('AZUL');
    const personalizada = botaoPersonalizada(page);
    await expect(personalizada).toHaveAccessibleName('Cor personalizada');
    await expect(personalizada).toHaveAttribute('aria-haspopup', 'dialog');
    await personalizada.click();
    const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
    const hex = seletor.getByRole('textbox', { name: 'Código HEX' });
    await hex.fill('#1E3A8A');
    // A prévia de baixo acompanha a cor em edição, já no tom ajustado para o tema (o mesmo ajuste de contraste das prontas).
    await expect.poll(() => botaoDaPrevia.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(corAntes);
    await expect(seletor.getByText(/Neste tema o tom fica um pouco mais/)).toBeVisible();
    await seletor.getByRole('button', { name: 'Usar a cor #1E3A8A' }).click();
    await expect(seletor).toBeHidden();
    await expect(botaoPersonalizada(page)).toHaveAccessibleName('Cor personalizada: #1E3A8A, escolhida');
    await expect(opcao(page, 'Cor de ação', 'Cor: Azul')).toHaveAttribute('aria-checked', 'false');
    await expect.poll(async () => (await gravadas(page)).corDeAcaoPersonalizada).toBe('#1E3A8A');
    // Leitura.
    await opcao(page, 'Tamanho do texto', 'Grande. 125% do original').click();
    await opcao(page, 'Contraste', 'Alto').click();
    await page.getByRole('switch', { name: 'Bordas reforçadas' }).click();
    await page.getByRole('switch', { name: 'Modo daltônico' }).click();
    await opcao(page, 'Animações', 'Reduzir').click();
    // Layout.
    await opcao(page, 'Largura do conteúdo', 'Limitada').click();
    await opcao(page, 'Detalhes abrem', 'No centro').click();
    // Treino e dados.
    await opcao(page, 'Cor das séries', 'Cor de ação').click();
    await opcao(page, PREVIA_NO_EDITOR, 'Sempre aberta').click();
    await opcao(page, 'Unidade da carga', 'Libras (lb)').click();
    await page.getByRole('switch', { name: 'Mostrar gráficos' }).click();
    // Navegador e avisos.
    await page.getByRole('switch', { name: 'Barras de rolagem escuras' }).click();
    await page.getByRole('switch', { name: AVISO }).click();
    await expect.poll(() => atencao).toBe(false);
    const esperado = { tema: 'OCEANO', corDeAcao: 'AZUL', corDeAcaoPersonalizada: '#1E3A8A', tamanhoTexto: 'GRANDE', contraste: 'ALTO', bordasReforcadas: true, modoDaltonico: true, movimento: 'REDUZIDO', larguraConteudo: 'LIMITADA', detalhesAbrem: 'CENTRO', corDasSeries: 'ACAO', previaNoEditor: 'SEMPRE_ABERTA', unidadeDeCarga: 'lb', graficos: false, barrasEscuras: false };
    await expect.poll(() => gravadas(page)).toMatchObject(esperado);

    // Recarregar: tudo continua escolhido.
    await page.reload();
    await expect(secao(page, 'Navegador e app')).toBeVisible();
    expect(await gravadas(page)).toMatchObject(esperado);
    await expect(page.getByRole('group', { name: 'Variações de tom' }).getByRole('radio', { name: 'Oceano', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(botaoPersonalizada(page)).toHaveAccessibleName('Cor personalizada: #1E3A8A, escolhida');
    await expect(opcao(page, 'Tamanho do texto', 'Grande. 125% do original')).toHaveAttribute('aria-checked', 'true');
    await expect(opcao(page, 'Contraste', 'Alto')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('switch', { name: 'Bordas reforçadas' })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Modo daltônico' })).toBeChecked();
    await expect(opcao(page, 'Animações', 'Reduzir')).toHaveAttribute('aria-checked', 'true');
    await expect(opcao(page, 'Largura do conteúdo', 'Limitada')).toHaveAttribute('aria-checked', 'true');
    await expect(opcao(page, 'Detalhes abrem', 'No centro')).toHaveAttribute('aria-checked', 'true');
    await expect(opcao(page, 'Cor das séries', 'Cor de ação')).toHaveAttribute('aria-checked', 'true');
    await expect(opcao(page, 'Unidade da carga', 'Libras (lb)')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('switch', { name: 'Mostrar gráficos' })).not.toBeChecked();
    await expect(page.getByRole('switch', { name: 'Barras de rolagem escuras' })).not.toBeChecked();
    await expect(page.getByRole('switch', { name: AVISO })).not.toBeChecked();
    // Reabrir a "Personalizada" abre o seletor na cor escolhida; Esc fecha sem mudar nada.
    await botaoPersonalizada(page).click();
    await expect(page.getByRole('dialog', { name: 'Cor personalizada' }).getByRole('textbox', { name: 'Código HEX' })).toHaveValue('#1E3A8A');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Cor personalizada' })).toBeHidden();

    // "Restaurar padrão": todas as do aparelho voltam, inclusive a cor personalizada (o aviso é da conta e fica).
    await page.getByRole('button', { name: 'Restaurar padrão' }).click();
    await page.getByRole('alertdialog', { name: 'Restaurar as preferências?' }).getByRole('button', { name: 'Restaurar', exact: true }).click();
    await expect(page.getByText('Preferências restauradas.')).toBeVisible();
    await expect.poll(() => gravadas(page)).toMatchObject({ tema: 'CONSULTORIA', corDeAcao: 'INDIGO', corDeAcaoPersonalizada: null, tamanhoTexto: 'PADRAO', contraste: 'PADRAO', bordasReforcadas: false, modoDaltonico: false, larguraConteudo: 'AUTOMATICA', unidadeDeCarga: 'kg', graficos: true });
    await expect(opcao(page, 'Cor de ação', 'Cor: Índigo (padrão)')).toHaveAttribute('aria-checked', 'true');
    await expect(botaoPersonalizada(page)).toHaveAccessibleName('Cor personalizada');
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`treinador ${largura} px: variação escura e clara, cada cor de ação e a personalizada ficam gravadas ao recarregar`, async ({ page }) => {
    const errosDaPagina = await abrirAjustes(page, largura);
    const variacao = (grupo: 'Escuras' | 'Claras', nome: string) => page.getByRole('group', { name: grupo, exact: true }).getByRole('radio', { name: nome, exact: true });
    for (const [grupo, nome, codigo] of [['Escuras', 'Ameixa', 'AMEIXA'], ['Claras', 'Lavanda', 'LAVANDA']] as const) {
      await variacao(grupo, nome).click();
      await expect.poll(async () => (await gravadas(page)).tema).toBe(codigo);
      await page.reload();
      await expect(variacao(grupo, nome)).toHaveAttribute('aria-checked', 'true');
    }
    // Cada cor de ação pronta: escolhida, gravada e de volta escolhida depois de recarregar (e só ela).
    const NOMES_DA_ACAO = { INDIGO: 'Cor: Índigo (padrão)', MARCA: 'Cor: Cor da marca', AZUL: 'Cor: Azul', VERDE_AGUA: 'Cor: Verde-água', VIOLETA: 'Cor: Violeta', LARANJA: 'Cor: Laranja' };
    for (const [codigo, nome] of Object.entries(NOMES_DA_ACAO).reverse()) {
      await opcao(page, 'Cor de ação', nome).click();
      await expect.poll(async () => (await gravadas(page)).corDeAcao).toBe(codigo);
      await page.reload();
      await expect(opcao(page, 'Cor de ação', nome)).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('radiogroup', { name: 'Cor de ação' }).locator('[role="radio"][aria-checked="true"]')).toHaveCount(1);
    }
    // A personalizada, pelo seletor compartilhado: mostra a cor escolhida e volta escolhida ao recarregar.
    await botaoPersonalizada(page).click();
    const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
    await seletor.getByRole('textbox', { name: 'Código HEX' }).fill('#1E3A8A');
    await seletor.getByRole('button', { name: 'Usar a cor #1E3A8A' }).click();
    await expect.poll(async () => (await gravadas(page)).corDeAcaoPersonalizada).toBe('#1E3A8A');
    await page.reload();
    await expect(botaoPersonalizada(page)).toHaveAccessibleName('Cor personalizada: #1E3A8A, escolhida');
    await expect(opcao(page, 'Cor de ação', 'Cor: Laranja')).toHaveAttribute('aria-checked', 'false');
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('treinador 1280 px: Restaurar abre a confirmação, Cancelar não muda nada e Restaurar volta ao padrão', async ({ page }) => {
  const errosDaPagina = await abrirAjustes(page, 1280, { contraste: 'ALTO', tema: 'ESCURO' });
  const alto = page.getByRole('radiogroup', { name: 'Contraste' }).getByRole('radio', { name: 'Alto', exact: true });
  await expect(alto).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Restaurar padrão' }).click();
  const painel = page.getByRole('alertdialog', { name: 'Restaurar as preferências?' });
  await expect(painel.getByText(/^Volta todas as preferências deste aparelho ao padrão/)).toBeVisible();
  await capturar(page, 'ajustes-1280-restaurar', false);
  await painel.getByRole('button', { name: 'Cancelar' }).click();
  await expect(painel).toBeHidden();
  await expect(alto).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Restaurar padrão' }).click();
  await painel.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await expect(page.getByText('Preferências restauradas.')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Contraste' }).getByRole('radio', { name: 'Padrão', exact: true })).toHaveAttribute('aria-checked', 'true');
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [360, 390, 430, 1280]) {
  test(`aluno ${largura} px: a folha de Aparência numa coluna, sem Aniversários, com Restaurar no topo`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      ...(await sessao(page, ALUNO)),
      'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
      'GET /aluno/indicacao': { corpo: { link: null } },
    });
    await page.goto('/aluno/conta');
    await page.getByRole('button', { name: /^Aparência e preferências/ }).click();
    const folha = page.getByRole('dialog', { name: 'Aparência e preferências' });
    await expect(secao(folha, 'Navegador e app')).toBeVisible();

    const xs: number[] = [];
    const ys: number[] = [];
    for (const titulo of SECOES_DO_ALUNO) {
      const c = await caixa(secao(folha, titulo));
      xs.push(Math.round(c.x));
      ys.push(c.y);
    }
    expect(new Set(xs).size).toBe(1);
    // Na ordem de cima para baixo: "Treino em andamento" logo depois de "Treino e dados".
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    // Treino em andamento na web: só a barra dentro do app; nada de notificação nem de vibração.
    const treino = folha.getByTestId('preferencias-treino-em-andamento');
    await expect(treino.getByRole('switch', { name: BARRA })).toBeChecked();
    for (const nome of SO_NO_CELULAR) await expect(folha.getByText(nome, { exact: true })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Permitir notificações' })).toHaveCount(0);
    if (CAPTURAS) {
      await treino.scrollIntoViewIfNeeded();
      await treino.screenshot({ path: `${CAPTURAS}/treino-em-andamento-aluno-${largura}.png` });
    }
    await expect(folha.getByText('Aniversários', { exact: true })).toHaveCount(0);
    // O aluno não tem o editor de séries: a linha da prévia é só do treinador.
    await expect(folha.getByText(PREVIA_NO_EDITOR, { exact: true })).toHaveCount(0);
    await expect(folha.getByRole('radio', { name: 'Padrão da consultoria. O tema que o seu treinador escolheu' })).toBeVisible();
    // Prévia do aluno (22/12): as peças dele, em cima das cores, só para olhar; nada do painel do treinador.
    await expect(folha.getByText('Botões principais, avisos e a data escolhida.', { exact: true })).toBeVisible();
    await expect(folha.getByText('Adicionar refeição')).toHaveCount(0);
    const previa = folha.getByTestId('previa-da-acao');
    await expect(previa.getByText('Começar treino', { exact: true })).toBeVisible();
    await expect(previa.getByText('Próxima atualização', { exact: true })).toBeVisible();
    await expect(previa.getByText(/^\d{2}\/\d{2}.*, em 5 dias$/)).toBeVisible();
    await expect(previa.getByText(/^Hoje · \d{2}\/\d{2}$/)).toBeVisible();
    // Inerte: `inert` tira do Tab, do clique e da leitura (nenhum botão nem link com nome).
    await expect(previa.getByRole('button')).toHaveCount(0);
    await expect(previa.getByRole('link')).toHaveCount(0);
    await expect(previa.locator('[inert]')).toHaveCount(1);
    const seletorDaAcao = folha.getByRole('radiogroup', { name: 'Cor de ação' });
    await previa.scrollIntoViewIfNeeded();
    const [daPrevia, dasCores] = [await caixa(previa), await caixa(botaoPersonalizada(folha))];
    // Prévia e cores cabem juntas na tela.
    expect(dasCores.y + dasCores.height - daPrevia.y).toBeLessThan(600);
    // Cada cor muda a prévia na hora.
    const botaoDaPrevia = previa.getByText('Começar treino', { exact: true }).locator('xpath=ancestor::*[@role="button"][1]');
    const vistas = new Set<string>();
    for (const cor of ['Índigo (padrão)', 'Azul', 'Verde-água', 'Violeta', 'Laranja']) {
      await seletorDaAcao.getByRole('radio', { name: `Cor: ${cor}`, exact: true }).click();
      await expect(folha.getByText(cor, { exact: true })).toBeVisible();
      await expect.poll(async () => {
        vistas.add(await botaoDaPrevia.evaluate((e) => getComputedStyle(e).backgroundColor));
        return vistas.size;
      }).toBe(['Índigo (padrão)', 'Azul', 'Verde-água', 'Violeta', 'Laranja'].indexOf(cor) + 1);
    }
    await seletorDaAcao.getByRole('radio', { name: 'Cor: Índigo (padrão)', exact: true }).click();
    await capturar(page, `aluno-${largura}`);

    // A "Personalizada" da cor de ação abre o seletor por cima da folha; Esc fecha só ele, e "Usar" grava.
    await botaoPersonalizada(folha).click();
    const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
    await expect(seletor.getByRole('textbox', { name: 'Código HEX' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(seletor).toBeHidden();
    await expect(folha).toBeVisible();
    await botaoPersonalizada(folha).click();
    await seletor.getByRole('textbox', { name: 'Código HEX' }).fill('#1E3A8A');
    await seletor.getByRole('button', { name: 'Usar a cor #1E3A8A' }).click();
    await expect(seletor).toBeHidden();
    await expect(botaoPersonalizada(folha)).toHaveAccessibleName('Cor personalizada: #1E3A8A, escolhida');

    // A confirmação abre por cima da folha e responde ao toque.
    await folha.getByRole('button', { name: 'Restaurar padrão' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Restaurar as preferências?' });
    await expect(painel).toBeVisible();
    await capturar(page, `aluno-${largura}-restaurar`, false);
    await painel.getByRole('button', { name: 'Restaurar', exact: true }).click();
    await expect(painel).toBeHidden();
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('aluno 1280 px: desligar a barra do treino grava na hora e "Restaurar padrão" a religa', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO)),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
    'GET /aluno/indicacao': { corpo: { link: null } },
  });
  const gravado = () => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`) ?? '', ALUNO.id);
  await page.goto('/aluno/conta');
  await page.getByRole('button', { name: /^Aparência e preferências/ }).click();
  const folha = page.getByRole('dialog', { name: 'Aparência e preferências' });
  const barra = folha.getByRole('switch', { name: BARRA });
  await expect(barra).toBeChecked();

  await barra.click();
  await expect(barra).not.toBeChecked();
  await expect.poll(gravado).toContain('"barraNoApp":false');

  await folha.getByRole('button', { name: 'Restaurar padrão' }).click();
  const painel = page.getByRole('alertdialog', { name: 'Restaurar as preferências?' });
  // Na web não há notificação do treino: o texto não promete restaurá-la.
  await expect(painel.getByText(/notificações e a vibração do treino/)).toHaveCount(0);
  await painel.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await expect(barra).toBeChecked();
  await expect.poll(gravado).not.toContain('"barraNoApp":false');
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`avisos de interessado ${largura} px: desligar um grava no servidor sem mexer nos outros`, async ({ page }) => {
    let gravado = { atencao: true, inscricao: true, inscricaoPaga: true, retornos: true };
    const errosDaPagina = await abrirAjustes(page, largura, {}, async (_p, r) => { await json(r, gravado); }, {
      'PUT /eu/preferencias-de-push': async (p, r) => { gravado = p.corpo as typeof gravado; await json(r, gravado); },
    });
    const interessado = page.getByRole('switch', { name: 'Avisar quando chegar um interessado novo' });
    await expect(page.getByRole('switch', { name: 'Avisar quando um interessado pagar antes do aceite' })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Resumo dos retornos de interessados às 8h' })).toBeChecked();
    await interessado.click();
    await expect(interessado).not.toBeChecked();
    await expect.poll(() => gravado).toEqual({ atencao: true, inscricao: false, inscricaoPaga: true, retornos: true });
    expect(errosDaPagina).toEqual([]);
  });

  test(`treinador ${largura} px: "Versão do app" diz o dia, se está atualizada e procura atualização`, async ({ page }) => {
    const errosDaPagina = await abrirAjustes(page, largura);
    const linha = page.getByRole('group', { name: 'Versão do app' });
    await expect(linha).toContainText(/Versão de \d{2}\/\d{2}, atualizado/);
    await linha.getByRole('button', { name: 'Procurar atualização' }).click();
    await expect(page.getByText('Você já está na versão mais nova.')).toBeVisible();
    await linha.screenshot({ path: test.info().outputPath(`versao-do-app-${largura}.png`) });
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`aluno ${largura} px: a folha da Conta também mostra "Versão do app"`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      ...(await sessao(page, ALUNO)),
      'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
      'GET /aluno/indicacao': { corpo: { link: null } },
    });
    await page.goto('/aluno/conta');
    await page.getByRole('button', { name: /^Aparência e preferências/ }).click();
    const linha = page.getByRole('dialog', { name: 'Aparência e preferências' }).getByRole('group', { name: 'Versão do app' });
    await expect(linha).toContainText(/Versão de \d{2}\/\d{2}, atualizado/);
    await expect(linha.getByRole('button', { name: 'Procurar atualização' })).toBeVisible();
    await linha.screenshot({ path: test.info().outputPath(`versao-do-app-aluno-${largura}.png`) });
    expect(errosDaPagina).toEqual([]);
  });
}

test('com versão nova publicada, a linha avisa e "Procurar atualização" recarrega', async ({ page }) => {
  await page.route('**/version.json', (rota) => rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ versao: 'ffffffffffff', versaoMinima: null }) }));
  const errosDaPagina = await abrirAjustes(page, 1280);
  const linha = page.getByRole('group', { name: 'Versão do app' });
  await expect(linha).toContainText(/Versão de \d{2}\/\d{2}, há uma versão nova/);
  // O HTML não muda, então a troca automática não recarrega: a marca só some se o botão recarregar.
  await page.evaluate(() => { (window as unknown as { antes?: boolean }).antes = true; });
  await linha.getByRole('button', { name: 'Procurar atualização' }).click();
  await page.waitForFunction(() => !(window as unknown as { antes?: boolean }).antes);
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});
