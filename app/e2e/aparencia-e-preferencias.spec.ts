import { expect, test, type Locator, type Page } from '@playwright/test';

import { MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { colunasEstaveis, diferencasVizinhas } from './alturasDeColunas';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';
import { LARGURA_UTIL_DA_LINHA } from '../src/dominio/arranjoDasPreferencias';

/**
 * Aparência e preferências (25/11): título igual ao menu, "Restaurar padrão" secundário no cabeçalho com confirmação na tela,
 * cinco seções (Tema e cores, Leitura, Layout, Treino e dados, Navegador) com uma linha por opção, o nome de cada opção uma
 * vez só, temas sem código de cor, prévia da cor de ação inerte, e as seções em colunas empilhadas pela faixa (1 no
 * celular, 2 na normal e na larga, 3 na ultralarga). O aluno vê o mesmo componente numa folha, numa coluna. Menu aberto
 * (o padrão). Capturas só com `E2E_CAPTURAS` (pasta fora do git). Só dados fictícios.
 * Treino em andamento (04/12): seção só do aluno; na web, só a "Barra do treino dentro do app" (as linhas das notificações
 * são do Android e a Vibração do celular: comportamento em `ui/PreferenciasDoTreino.test.tsx`).
 * Sem vazios (28/11): o cartão "Avisos no celular" (regras de atenção ligadas) entra nas colunas como mais uma peça, na mais
 * baixa, e nenhum cartão ocupa a largura toda. Desde 30/11 a coluna de cada peça sai da altura medida (`dominio/pesosMedidos`).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
const SECOES = ['Tema e cores', 'Leitura', 'Layout', 'Treino e dados', 'Navegador'];
/** O aluno tem também "Treino em andamento" (04/12), depois de Treino e dados; o treinador não muda. */
const SECOES_DO_ALUNO = ['Tema e cores', 'Leitura', 'Layout', 'Treino e dados', 'Treino em andamento', 'Navegador'];
const BARRA = 'Barra do treino dentro do app';
/** Linhas que só existem no Android (ou no celular, a Vibração): na web não aparecem, nem desabilitadas. */
const SO_NO_CELULAR = ['Notificação do treino em andamento', 'Mostrar carga e repetições na tela de bloqueio', 'Botão Concluir série na notificação', 'Aviso de fim do descanso', 'Som do aviso', 'Vibração'];
const NOMES = ['Tema', 'Cor de ação', 'Tamanho do texto', 'Contraste', 'Bordas reforçadas', 'Animações', 'Largura do conteúdo', 'Detalhes abrem', 'Unidade da carga', 'Mostrar gráficos', 'Prévia do aluno no editor de séries', 'Barras de rolagem escuras'];
const PREVIA_NO_EDITOR = 'Prévia do aluno no editor de séries';
/**
 * Colunas esperadas (área ao lado do menu de 240 px): 1040 e 1126 são normais (2), 1680 é larga com colunas de ~800 (2), 2320
 * é larga e pede 3 (cada coluna com até ~800, correção de 30/11: com 2, o rótulo ficava a 700-1000 px do controle), 3200 é
 * ultralarga (3).
 */
const COLUNAS: Record<number, number> = { 390: 1, 1280: 2, 1366: 2, 1920: 2, 2560: 3, 3440: 3 };
/**
 * A seção embaixo da qual o "Avisos no celular" cai (a coluna mais baixa pela altura medida, 30/11): em 1 e 2 colunas,
 * Navegador; em 3 (tema | leitura | layout+treino+navegador, medido em 30/11, também em 2560), Leitura. A regra em si é
 * conferida à parte: a peça de cima dos avisos termina antes (ou junto) do fim de todas as outras colunas.
 */
// 01/12: com a linha "Modo do editor de treino" em Treino e dados, em 3 colunas os avisos caem depois do Layout.
const VIZINHA_DOS_AVISOS: Record<number, string> = { 1: 'navegador', 2: 'navegador', 3: 'layout' };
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
  const c = await alvo.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const secao = (page: Page | Locator, titulo: string) => page.getByRole('heading', { name: titulo, level: 2, exact: true });

async function abrirAjustes(page: Page, largura: number, preferencias: object = {}, pushDemorado?: Resposta) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [TREINADOR.id, preferencias] as const);
  // Com as regras de atenção ligadas e quem recebe o aviso, para o cartão "Avisos no celular" entrar nas colunas.
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { unidadeDeCargaHabilitada: true, regrasAtencaoHabilitada: true, permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    // Com ATUALIZACAO_LER o menu busca o ponto das atualizações.
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': pushDemorado ?? { corpo: { atencao: true } },
  });
  await page.goto('/treinador/ajustes');
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  await expect(secao(page, 'Navegador')).toBeVisible();
  if (!pushDemorado) await expect(secao(page, AVISOS)).toBeVisible();
  return errosDaPagina;
}

/** Opções de cada grade em linhas pela borda de cima: quantas por linha e onde a linha termina, e a borda direita da grade. */
const linhasDaGrade = (grupo: Locator) => grupo.evaluate((g) => {
  const linhas = new Map<number, { n: number; fim: number }>();
  for (const r of g.querySelectorAll('[role="radio"]')) {
    const c = r.getBoundingClientRect();
    const y = Math.round(c.top);
    const chave = [...linhas.keys()].find((k) => Math.abs(k - y) < 3) ?? y;
    const l = linhas.get(chave) ?? { n: 0, fim: 0 };
    linhas.set(chave, { n: l.n + 1, fim: Math.max(l.fim, c.right) });
  }
  return { direita: g.getBoundingClientRect().right, linhas: [...linhas.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l) };
});

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`treinador ${largura} px ${tema.toLowerCase()}: cinco seções, cada nome uma vez, ${COLUNAS[largura]} coluna(s), prévia inerte`, async ({ page }) => {
    const errosDaPagina = await abrirAjustes(page, largura, { tema });

    // As cinco seções e as colunas pela posição dos títulos, depois de a alvenaria medir e assentar as peças.
    await expect(async () => {
      const xs: number[] = [];
      for (const titulo of SECOES) xs.push(Math.round((await caixa(secao(page, titulo))).x));
      expect(new Set(xs).size).toBe(COLUNAS[largura]);
      // Sem metade da tela vazia: a última coluna começa longe da primeira.
      if (COLUNAS[largura] > 1) expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(300);
    }).toPass({ timeout: 10_000 });

    // Todos os cartões nas colunas (28/11): "Avisos no celular" é mais uma peça, na coluna mais baixa no momento, com a
    // largura de uma coluna; nenhuma peça na largura toda.
    const colunas = await colunasEstaveis(page, 'preferencias');
    expect(colunas).toHaveLength(COLUNAS[largura]);
    const resumo = colunas.map((c) => `${c.pecas.join('+')}=${Math.round(c.fim)}`).join(' | ');
    const daVizinha = colunas.find((c) => c.pecas.includes(VIZINHA_DOS_AVISOS[COLUNAS[largura]]))!;
    expect(daVizinha.pecas.at(-1), resumo).toBe('avisos');
    // A coluna mais baixa: antes dos avisos, a coluna deles terminava antes (ou junto) de todas as outras.
    const deCima = await caixa(page.getByTestId(`preferencias-${daVizinha.pecas.at(-2)!}`));
    const fimAntesDosAvisos = deCima.y + deCima.height;
    for (const outra of colunas.filter((c) => c !== daVizinha)) expect(fimAntesDosAvisos, resumo).toBeLessThanOrEqual(outra.fim + 1);
    const larguraDaColuna = (await caixa(page.getByTestId('preferencias-tema'))).width;
    for (const chave of ['leitura', 'layout', 'treino', 'navegador', 'avisos']) {
      expect(Math.abs((await caixa(page.getByTestId(`preferencias-${chave}`))).width - larguraDaColuna)).toBeLessThan(2);
    }
    // As colunas terminam perto umas das outras, em 2 e em 3 (30/11: em 3440 a diferença ficava em ~90; 01/12: teto 200 com a linha do modo do editor, ~64 px a mais em Treino e dados).
    if (COLUNAS[largura] > 1) expect(Math.max(...diferencasVizinhas(colunas)), resumo).toBeLessThan(200);

    // Grades de opções equilibradas (30/11): nenhuma linha com uma opção sozinha ao lado de um vão ("Extra", "Rosa").
    for (const grupo of [page.getByRole('radiogroup', { name: 'Tamanho do texto' }), page.getByRole('radiogroup', { name: 'Cor de ação' }), page.getByRole('group', { name: 'Variações de tom' })]) {
      const { direita, linhas } = await linhasDaGrade(grupo);
      const resumoDaGrade = linhas.map((l) => l.n).join(' + ');
      // Linhas equilibradas (diferem em no máximo 1) e cada uma na largura toda da grade, sem vão à direita.
      expect(Math.max(...linhas.map((l) => l.n)) - Math.min(...linhas.map((l) => l.n)), resumoDaGrade).toBeLessThanOrEqual(1);
      for (const l of linhas) expect(direita - l.fim, resumoDaGrade).toBeLessThanOrEqual(2);
    }
    // Tema: as opções lado a lado têm a mesma altura (em 1366 "Padrão da consultoria" quebrava em quatro linhas ao lado do
    // "Escuro"; abaixo de 2 × 240 vira uma por linha).
    const padrao = await caixa(page.getByRole('radio', { name: 'Padrão da consultoria. O tema escolhido em Marca' }));
    const escuro = await caixa(page.getByRole('radio', { name: 'Escuro', exact: true }));
    if (Math.abs(padrao.y - escuro.y) < 2) expect(Math.abs(padrao.height - escuro.height)).toBeLessThanOrEqual(8);
    // "Cor da marca" com a descrição em uma linha só (antes, três linhas e o cartão mais alto que os vizinhos).
    const corDaMarca = await caixa(page.getByRole('radio', { name: 'Cor da marca. A cor da consultoria' }));
    const indigo = await caixa(page.getByRole('radio', { name: 'Índigo. Padrão' }));
    expect(Math.abs(corDaMarca.height - indigo.height)).toBeLessThanOrEqual(1);

    // Rótulo perto do controle (30/11): a linha de segmento ou interruptor para na largura útil, também na coluna larga.
    for (const [nome, papel] of [['Contraste', 'radiogroup'], ['Bordas reforçadas', 'switch'], ['Mostrar gráficos', 'switch'], ['Barras de rolagem escuras', 'switch']] as const) {
      const rotulo = await caixa(page.getByText(nome, { exact: true }));
      const controle = await caixa(page.getByRole(papel, { name: nome }));
      expect(controle.x + controle.width - rotulo.x, nome).toBeLessThanOrEqual(LARGURA_UTIL_DA_LINHA + 1);
    }
    // Prévias na largura de um celular, à esquerda da coluna (antes, na largura toda com o conteúdo num canto).
    for (const id of ['previa-do-texto', 'previa-da-acao']) {
      const p = await caixa(page.getByTestId(id));
      expect(p.width, id).toBeLessThanOrEqual(401);
      expect(Math.abs(p.x - (await caixa(page.getByRole('radiogroup', { name: id === 'previa-do-texto' ? 'Tamanho do texto' : 'Cor de ação' }))).x), id).toBeLessThanOrEqual(1);
    }

    // Cada opção tem o nome escrito uma vez só (o "Variações de tom" também), e nenhum título repete o da seção.
    // "Cor de ação" também é opção da linha "Cor das séries" (a outra é "Cor do tipo"): 2 textos.
    for (const nome of [...NOMES, 'Variações de tom']) await expect(page.getByText(nome, { exact: true })).toHaveCount(nome === 'Cor de ação' ? 2 : 1);
    for (const titulo of SECOES) await expect(page.getByText(titulo, { exact: true })).toHaveCount(1);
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
  const colunas = await colunasEstaveis(page, 'preferencias');
  expect(colunas.find((c) => c.pecas.includes('navegador'))!.pecas.at(-1)).toBe('avisos');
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

for (const largura of [390, 1280]) {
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
    await expect(secao(folha, 'Navegador')).toBeVisible();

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
    await expect(folha.getByRole('button', { name: 'Adicionar refeição', disabled: true })).toBeVisible();
    await capturar(page, `aluno-${largura}`);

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
