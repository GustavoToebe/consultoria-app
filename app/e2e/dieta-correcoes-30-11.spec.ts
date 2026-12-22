import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { tocarNaBarra } from './barra-do-editor-apoio';

/**
 * Correções da tela de Dieta (30/11, à tarde) e a observação por alimento:
 * - "Dias da semana" colado na frase do convite (não mais solto acima dela);
 * - em duas colunas, o cartão da coluna do editor termina na linha da coluna mais alta (o "Total do dia" fica mais baixo,
 *   grudado abaixo da barra ao rolar);
 * - o item do índice sem o fundo de "escolhido" ao passar o mouse (a prévia do complemento saiu em 01/12, D7);
 * - campos da configuração com a largura do editor e a ajuda da Água numa linha;
 * - conteúdo da refeição (dados, tabela, alimento aberto) com a mesma borda direita, na medida do editor;
 * - "Salvar como modelo de refeição" com a cara do "Item manual" (secundário);
 * - no Total do dia em faixa (1366), os cinco cartões numa linha e o "Por refeição" embaixo (11/12; antes, lado a lado).
 * Observação do alimento: até 300, apara ao sair, sobrevive a mudar a quantidade, vai no rascunho e aparece no "Ver como
 * o aluno" (a única prévia desde 01/12, D7). Capturas só com `E2E_CAPTURAS=<pasta>`: `dieta-<tela>-<largura>-<tema>.png`. Só
 * dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000e1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000e2';
const BASE = process.env.E2E_CAPTURAS;

const item = (uid: string, nome: string, extra: Partial<ItemDieta> = {}): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: 120, proteina: 5, carboidrato: 20, gordura: 2, manual: false, ...extra });

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, observacoes: 'Evite frituras.', aguaLitros: null, variacoes: [],
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'ca', rotulo: 'A', itens: [item('pao', 'Pão fictício'), item('ovo', 'Ovo fictício')] },
    ] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'aa', rotulo: 'A', itens: [item('arroz', 'Arroz fictício'), item('feijao', 'Feijão fictício')] },
    ] },
    { uid: 'jantar', nome: 'Jantar', horario: '19:30', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'ja', rotulo: 'A', itens: [item('batata', 'Batata fictícia')] },
    ] },
  ],
  orientacoes: [
    { titulo: 'Hidratação', texto: 'Beba água ao longo do dia.' },
    { titulo: 'Preparo', texto: 'Prefira grelhados.' },
    { titulo: 'Trocas', texto: 'Troque arroz por batata.' },
  ],
  suplementacao: [
    { uid: 's1', nome: 'Creatina fictícia', dose: '3 g', horario: 'Manhã', observacao: '', link: null, cupom: null },
    { uid: 's2', nome: 'Whey fictício', dose: '', horario: 'Pós-treino', observacao: '', link: null, cupom: null },
  ],
  ergogenicos: [
    { uid: 'e1', nome: 'Item fictício A', principioAtivo: '', concentracao: '', dose: '1 cápsula', horario: 'Noite', observacao: '', prescricao: '' },
  ],
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000e4', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

async function abrir(page: Page, escuro: boolean, detalhe: PlanoDetalhe<ConteudoDieta> = DETALHE) {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, escuro ? 'ESCURO' : 'CLARO'] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'ERGOGENICO_LER', 'ERGOGENICO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /ergogenicos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: { corpo: { ...detalhe, plano: { ...detalhe.plano, versao: 2 } } },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByRole('heading', { name: /^Refeições/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

const caixa = async (l: Locator) => {
  const c = await l.boundingBox();
  if (!c) throw new Error('sem caixa');
  return { ...c, direita: c.x + c.width, base: c.y + c.height };
};

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  // O ponteiro longe de tudo: nenhum item fica com o estado de "mouse em cima" na foto.
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${BASE}/${nome}.png` });
}

const TELAS = [[1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const;
const TEMAS = BASE ? [false, true] : [false];

for (const [largura, altura] of TELAS) {
  for (const escuro of TEMAS) {
    const sufixo = `${largura}-${escuro ? 'escuro' : 'claro'}`;
    test(`dieta: correções de largura e altura (${sufixo})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { naoTratadas, errosDaPagina } = await abrir(page, escuro);
      await expect(page.getByRole('group', { name: 'Complementos do plano' })).toBeVisible();
      const total = page.getByRole('heading', { name: 'Total do dia', exact: true });
      const colunaDoTotal = page.getByTestId('coluna-total-dieta');
      const totalNaColuna = (await colunaDoTotal.count()) > 0;

      // 7) Total do dia em faixa (sem a 3ª coluna; desde 11/12 em cartões): os cinco cartões numa linha, com a mesma
      // altura, e o "Por refeição" embaixo deles.
      if (!totalNaColuna) {
        const cartaoDoTotal = page.locator('div').filter({ has: total }).filter({ has: page.getByText('Por refeição', { exact: true }) }).last();
        const cartoes = await Promise.all(['Calorias', 'Proteína', 'Carboidrato', 'Gordura', 'Fibra'].map((n) => caixa(cartaoDoTotal.getByRole('listitem', { name: new RegExp(`^${n}:`) }))));
        expect(Math.max(...cartoes.map((c) => c.y)) - Math.min(...cartoes.map((c) => c.y))).toBeLessThanOrEqual(2);
        expect(Math.max(...cartoes.map((c) => c.height)) - Math.min(...cartoes.map((c) => c.height))).toBeLessThanOrEqual(2);
        const jantar = await caixa(cartaoDoTotal.getByText('19:30 · Jantar', { exact: true }));
        expect(jantar.y).toBeGreaterThan(cartoes[0].base);
      }
      await total.scrollIntoViewIfNeeded();
      await capturar(page, `dieta-indice-${sufixo}`);

      // 4 e 5) Alimento aberto: dados, tabela e alimento aberto com a mesma borda direita (01/12: na coluna central inteira,
      // sem a medida do editor; `dieta-largura-editor-01-12`).
      const pao = page.getByRole('button', { name: /^Pão fictício, (quantidade|falta a quantidade)/ });
      if ((await pao.getAttribute('aria-expanded')) !== 'true') await pao.click();
      const aberto = page.getByTestId('alimento-aberto');
      await expect(page.getByRole('region', { name: 'Editando Pão fictício' })).toBeVisible();
      await aberto.scrollIntoViewIfNeeded();
      const faixa = await caixa(aberto);
      const horario = await caixa(page.getByRole('textbox', { name: 'Horário', exact: true }));
      expect(Math.abs(horario.direita - faixa.direita)).toBeLessThanOrEqual(2);
      // O nome cresce primeiro e os números ficam em largura limitada (01/12): da quantidade ao fim da linha, no máximo
      // as colunas no teto (140 + 4 × 72 + 96), os vãos e o fim da linha.
      const quantidade = await caixa(aberto.getByText('100 g', { exact: true }).first());
      expect(faixa.direita - quantidade.x).toBeLessThan(140 + 4 * 72 + 96 + 6 * 6 + 70 + 20);
      // D7 (01/12): o alimento aberto não tem mais prévia própria, em nenhuma largura.
      await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).toHaveCount(0);
      // 2) A coluna central não acaba antes do Total do dia (o total segue mais baixo e grudado ao rolar; `tela-larga`).
      if (totalNaColuna) {
        const inspetor = await caixa(page.locator('#inspetor-da-dieta'));
        const cartaoDaRefeicao = await caixa(page.locator('#inspetor-da-dieta > div').first());
        expect(inspetor.base).toBeGreaterThanOrEqual((await caixa(colunaDoTotal)).base - 1);
        expect(Math.abs(cartaoDaRefeicao.base - inspetor.base)).toBeLessThanOrEqual(2);
      }
      // 6) "Salvar como modelo de refeição" é secundário, como o "Item manual": mesmo fundo e mesma altura.
      const salvar = page.getByRole('button', { name: /^Salvar como modelo de refeição/ });
      const manual = page.getByRole('button', { name: 'Item manual', exact: true });
      const fundo = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await fundo(salvar)).toBe(await fundo(manual));
      expect(await fundo(salvar)).not.toBe('rgba(0, 0, 0, 0)');
      expect(Math.abs((await caixa(salvar)).height - (await caixa(manual)).height)).toBeLessThanOrEqual(1);
      await capturar(page, `dieta-alimento-aberto-${sufixo}`);

      // 1 e 3) Configuração: "Dias da semana" colado na frase; Objetivo na largura toda da coluna, da borda da Data de início
      // à da Água (regra "sem faixa vazia", 07/12, design 4.19 item 2, mantida no plano de 08/12: saiu o teto de 1040); ajuda da Água numa linha.
      const config = page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true });
      await config.scrollIntoViewIfNeeded();
      await config.click();
      const dias = await caixa(page.getByText('Dias da semana', { exact: true }));
      const frase = await caixa(page.getByText(/^A mesma dieta vale em todos os dias/));
      expect(frase.y - dias.base).toBeGreaterThanOrEqual(0);
      expect(frase.y - dias.base).toBeLessThanOrEqual(8);
      const objetivo = await caixa(page.getByRole('textbox', { name: 'Objetivo (opcional)' }));
      expect(Math.abs(objetivo.x - (await caixa(page.getByRole('textbox', { name: 'Data de início (opcional)' }))).x)).toBeLessThanOrEqual(1);
      expect(Math.abs(objetivo.direita - (await caixa(page.getByRole('textbox', { name: 'Água por dia, em litros (opcional)' }))).direita)).toBeLessThanOrEqual(1);
      expect((await caixa(page.getByText('Aparece no início e na dieta do aluno. Vazio não aparece.'))).height).toBeLessThanOrEqual(24);
      await page.getByRole('button', { name: /^Configuração do plano/ }).first().scrollIntoViewIfNeeded();
      await capturar(page, `dieta-configuracao-aberta-${sufixo}`);

      // 2) Complemento aberto: o cartão vai até o fim do índice e não acaba antes do Total do dia; sem "Prévia" (D7).
      // Desde 09/12 a coluna do índice gruda ao rolar e rola por dentro quando passa da janela: vale a base da coluna (o
      // "Outros" pode estar abaixo do que ela mostra), não a do último item.
      const indice = page.getByRole('group', { name: 'Complementos do plano' });
      await indice.getByRole('button', { name: /^Suplementação/ }).click();
      const titulo = page.getByRole('heading', { name: 'Suplementação', exact: true }).first();
      await expect(titulo).toBeVisible();
      await titulo.scrollIntoViewIfNeeded();
      const inspetor = await caixa(page.locator('#inspetor-da-dieta'));
      const colunaDoIndice = await caixa(page.getByTestId('coluna-lista-dieta'));
      // Os 4 px de baixo da coluna são a folga do anel de foco (recuo sem nada desenhado, com margem negativa).
      expect(inspetor.base).toBeGreaterThanOrEqual(colunaDoIndice.base - 4 - 1);
      const cartao = await caixa(page.locator('#inspetor-da-dieta > div').first());
      expect(Math.abs(cartao.base - inspetor.base)).toBeLessThanOrEqual(2);
      await expect(page.locator('#inspetor-da-dieta').getByRole('button', { name: /prévia/i })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Como o aluno vê' })).toHaveCount(0);
      // O item do índice sob o ponteiro não ganha o fundo de "escolhido" (só o contorno).
      const orientacoes = indice.getByRole('button', { name: /^Orientações/ });
      await orientacoes.hover();
      expect(await fundo(orientacoes)).toBe('rgba(0, 0, 0, 0)');
      await capturar(page, `dieta-complemento-aberto-${sufixo}`);

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [1280, 390]) {
  test(`observação do alimento: limite, apara, preservada, vai ao rascunho e aparece para o aluno (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, false);
    if (largura < 1280) await page.getByRole('button', { name: '07:00 · Café da manhã, fechado' }).click();
    const pao = page.getByRole('button', { name: /^Pão fictício, (quantidade|falta a quantidade)/ });
    if ((await pao.getAttribute('aria-expanded')) !== 'true') await pao.click();
    const campo = page.getByRole('textbox', { name: 'Observação de Pão fictício (opcional)' });
    await expect(campo).toBeVisible();
    await expect(campo).toHaveValue('');

    // Limite de 300: o campo não aceita mais que isso e o contador mostra o total.
    await campo.fill('x'.repeat(320));
    await expect(campo).toHaveValue('x'.repeat(300));
    await expect(page.getByLabel('300 de 300 caracteres')).toBeVisible();

    // Apara ao sair do campo; a linha diz que há observação.
    await campo.fill('  Sem casca, pode ser integral  ');
    await campo.blur();
    await expect(campo).toHaveValue('Sem casca, pode ser integral');
    await expect(pao).toHaveAccessibleName(/, com observação$/);

    // Mudar a quantidade não perde a observação.
    const quantidade = page.getByLabel('Quantidade', { exact: true }).first();
    await quantidade.fill('150');
    await quantidade.blur();
    await expect(campo).toHaveValue('Sem casca, pode ser integral');

    // Sem prévia por alimento no editor (D7): nem o botão nem a caixa.
    await expect(page.getByRole('button', { name: 'Mostrar prévia para o aluno' })).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).toHaveCount(0);
    await capturar(page, `dieta-observacao-editor-${largura}-claro`);

    // Vai ao rascunho aparada; o outro alimento segue sem observação (nula).
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/rascunho')).length).toBe(1);
    const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith('/rascunho'));
    const itens = (put?.corpo as { conteudo: ConteudoDieta }).conteudo.refeicoes[0].opcoes[0].itens;
    expect(itens.map((i) => [i.uid, i.quantidade, i.observacao])).toEqual([['pao', 150, 'Sem casca, pode ser integral'], ['ovo', 100, null]]);

    // "Ver como o aluno": a tela do aluno mostra a observação abaixo do alimento.
    await tocarNaBarra(page, 'Ver como o aluno');
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText('Sem casca, pode ser integral')).toBeVisible();
    const nomeNoAluno = await caixa(folha.getByText('Pão fictício', { exact: true }).first());
    const obsNoAluno = await caixa(folha.getByText('Sem casca, pode ser integral'));
    expect(obsNoAluno.y).toBeGreaterThan(nomeNoAluno.y);
    await folha.getByText('Sem casca, pode ser integral').scrollIntoViewIfNeeded();
    await capturar(page, `dieta-observacao-ver-como-aluno-${largura}-claro`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
