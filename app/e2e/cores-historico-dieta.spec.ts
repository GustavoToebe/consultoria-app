import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, DiaDeTreino, ItemDieta, PastaDoAluno, SerieFeita, VersaoDetalhe } from '../src/api/tipos';
import { corDaRefeicao } from '../src/dominio/corDaSerie';
import { PALETA_DE_IDENTIFICACAO } from '../src/tema/tokens';
import { ALUNO, json, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { transbordos } from './transbordo';
import { caixaParada } from './layoutEstavel';

/**
 * Frente G, passo 5 (D13, D14 e D15): a dieta do aluno com a cor da refeição na barra e na etiqueta da quantidade, e o
 * Histórico com o período em cada cartão, a escolha do período, a letra e a cor de cada divisão e o "Por dia" em semana →
 * dia. Em 390 e 1280 px, nos temas claro e escuro. Só dados fictícios.
 */

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

async function tema(page: Page, nome: 'claro' | 'escuro') {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, nome === 'escuro' ? 'ESCURO' : 'CLARO']);
}

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/* ---------------- dieta (D14) ---------------- */

const item = (uid: string, nome: string, quantidade: number | null, unidade: ItemDieta['unidade'] = 'g'): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade, unidade, kcal: 100, proteina: 5, carboidrato: 10, gordura: 2, manual: true,
});

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null, variacoes: [],
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, opcoes: [{ uid: 'a', rotulo: 'A', itens: [item('aveia', 'Aveia fictícia', 40)] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, opcoes: [{ uid: 'a', rotulo: 'A', itens: [item('arroz', 'Arroz fictício', 150), item('sal', 'Tempero fictício', null)] }] },
  ],
};

const DIETA: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000011', planoId: 'p0000000-0000-4000-8000-000000000011', numero: 1, titulo: 'Dieta de teste',
  inicio: '2026-10-01', fim: '2026-10-31', publicadoEm: '2026-10-01T12:00:00Z', conteudo: CONTEUDO,
};

/** Nome longo (com e sem espaços) na refeição e no alimento: quebra a linha e não empurra a etiqueta nem os valores. */
const SEM_ESPACOS = 'Batatadocecozidasemcascaamassadacomazeitedeolivaextravirgemsalrosadohimalaiaenozmoscada';
const DIETA_NOME_LONGO: VersaoDetalhe<ConteudoDieta> = { ...DIETA, conteudo: { ...CONTEUDO, refeicoes: [
  { uid: 'cafe', nome: 'Refeição pré-treino com batata-doce, frango desfiado e salada verde temperada no azeite', horario: '07:00', observacao: null,
    opcoes: [{ uid: 'a', rotulo: 'A', itens: [item('batata', SEM_ESPACOS, 1500, 'g'), item('aveia', 'Aveia fictícia', 40)] }, { uid: 'b', rotulo: 'B', itens: [item('arroz', 'Arroz fictício', 150)] }] },
] } };

/* ---------------- histórico (D13 e D15) ---------------- */

const serie = (extra: Partial<SerieFeita> = {}): SerieFeita => ({
  id: Math.random().toString(36), serieUid: 's', tipo: 'WS', trabalho: true, carga: 40, unidade: 'kg', repeticoes: 8, concluida: true, observacao: null, ...extra,
});

const sessao = (uid: string, nome: string, exercicio: string, carga: number): DiaDeTreino['sessoes'][number] => ({
  sessaoUid: uid, sessao: nome, planoVersaoId: 'v1',
  exercicios: [{ exercicioUid: `${uid}e`, exercicioId: `${uid}e`, nome: exercicio, series: [serie({ carga })] }],
});

// 07/10 é quarta, 09/10 sexta, 13/10 terça, 15/10 quinta (outubro de 2026); 15/09 é terça. A semana de 28/09 a 04/10 é cortada
// pelo período (começa em 01/10): 30/09 vem na resposta de propósito e não pode aparecer (D1). "Treino A - Pernas" repete a
// letra do nome e vira A2 (D2); 15/10 tem duas sessões (D3).
const OUTUBRO: DiaDeTreino[] = [
  { data: '2026-09-30', sessoes: [sessao('sa', 'Treino A - Peito', 'Supino fictício', 35)] },
  { data: '2026-10-02', sessoes: [sessao('sc', 'Treino A - Pernas', 'Leg press fictício', 120)] },
  { data: '2026-10-07', sessoes: [sessao('sa', 'Treino A - Peito', 'Supino fictício', 40)] },
  { data: '2026-10-09', sessoes: [sessao('sb', 'Treino B - Costas', 'Remada fictícia', 50)] },
  { data: '2026-10-13', sessoes: [sessao('sa', 'Treino A - Peito', 'Supino fictício', 42.5)] },
  { data: '2026-10-15', sessoes: [sessao('sb', 'Treino B - Costas', 'Remada fictícia', 52), sessao('sc', 'Treino A - Pernas', 'Leg press fictício', 125)] },
];
const SETEMBRO: DiaDeTreino[] = [{ data: '2026-09-15', sessoes: [sessao('sa', 'Treino A - Peito', 'Supino fictício', 37.5)] }];

const pasta = (id: string, titulo: string, inicio: string, fim: string, atual: boolean): PastaDoAluno => ({
  id, titulo, inicio, fim, concluidaEm: atual ? null : `${fim}T12:00:00Z`, atual, temTreino: true, temDieta: false,
});
const PASTAS = [pasta('p-out', 'Outubro', '2026-10-01', '2026-10-31', true), pasta('p-set', 'Setembro', '2026-09-01', '2026-09-30', false)];

/**
 * O "hoje" é 22:30 em Brasília com o navegador em UTC (já é o dia seguinte no aparelho): só o `hojeEmBrasilia` dá o dia
 * certo (D4, D8). 15/10/2026 é quinta, e a semana de 12/10 a 18/10 ainda tem dias por vir (D9).
 */
async function historico(page: Page, hoje = '2026-10-15', dias: DiaDeTreino[] = OUTUBRO) {
  await page.clock.setFixedTime(new Date(`${hoje}T22:30:00-03:00`));
  const pedidos: string[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/pastas': { corpo: PASTAS },
    'GET /aluno/execucoes': (p, route) => {
      const de = p.busca.get('de') ?? '';
      pedidos.push(`${de}:${p.busca.get('ate') ?? ''}`);
      return json(route, de.startsWith('2026-10') ? dias : de.startsWith('2026-09') ? SETEMBRO : []);
    },
    'GET /aluno/pesos': { corpo: [] },
  });
  await page.goto('/aluno/historico');
  return { ...api, pedidos };
}

test.use({ timezoneId: 'UTC' });

const borda = (page: Page, testId: string) => page.getByTestId(testId).first().evaluate((el) => getComputedStyle(el).borderLeftColor);

for (const nomeDoTema of ['claro', 'escuro'] as const) {
  const paleta = PALETA_DE_IDENTIFICACAO[nomeDoTema];
  for (const largura of [390, 1280]) {
    test(`dieta: quantidade na etiqueta com a cor da refeição (${nomeDoTema}, ${largura}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await tema(page, nomeDoTema);
      const { naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessaoDeAluno(page)),
        'GET /aluno/dieta': { corpo: { dieta: DIETA } },
        'GET /aluno/pesos': { corpo: [] },
      });
      await page.goto('/aluno/dieta');
      const aveia = page.getByLabel('Quantidade: 40 g', { exact: true });
      const arroz = page.getByLabel('Quantidade: 150 g', { exact: true });
      await expect(aveia).toBeVisible();
      await expect(arroz).toBeVisible();
      await arroz.scrollIntoViewIfNeeded();
      // A primeira refeição é magenta e a segunda, índigo (fora das cores dos macros): etiqueta e texto na cor da refeição.
      expect(await aveia.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(rgb(paleta[corDaRefeicao(0)]));
      expect(await arroz.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(rgb(paleta[corDaRefeicao(1)]));
      await expect(aveia.getByText('40', { exact: true })).toHaveCSS('color', rgb(paleta[corDaRefeicao(0)]));
      // O nome do alimento continua no texto, e a quantidade ausente é "—" (sem unidade inventada).
      await expect(page.getByText('Arroz fictício', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Quantidade: —', { exact: true })).toBeVisible();
      await expect(page.getByText('Arroz fictício — 150 g')).toHaveCount(0);
      expect(await semRolagemDeLado(page)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`dieta-${nomeDoTema}-${largura}.png`), fullPage: true });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`dieta: nome longo quebra a linha sem empurrar a quantidade nem o total (${nomeDoTema}, ${largura}px)`, async ({ page }, testInfo) => {
      // Alta para o cartão caber inteiro na captura (a tela rola por dentro).
      await page.setViewportSize({ width: largura, height: 2000 });
      await tema(page, nomeDoTema);
      const { naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessaoDeAluno(page)),
        'GET /aluno/dieta': { corpo: { dieta: DIETA_NOME_LONGO } },
        'GET /aluno/pesos': { corpo: [] },
      });
      await page.goto('/aluno/dieta');
      const etiqueta = page.getByLabel('Quantidade: 1500 g', { exact: true });
      await expect(etiqueta).toBeVisible();
      await expect(page.getByText(SEM_ESPACOS, { exact: true })).toBeVisible();
      const cartao = page.getByTestId('cartao').filter({ has: etiqueta }).first();
      const c = await caixaParada(cartao);
      const e = await caixaParada(etiqueta);
      // A etiqueta da quantidade continua inteira dentro do cartão, à direita do nome.
      expect(c && e && e.x + e.width <= c.x + c.width + 1).toBe(true);
      // A linha do item (nome, valores e etiqueta) e o total não transbordam (as abas das opções não são deste caso).
      const linha = page.locator('div', { has: page.getByText(SEM_ESPACOS, { exact: true }) }).filter({ has: etiqueta }).last();
      const total = page.getByRole('group', { name: 'Total da opção A' });
      expect(await transbordos(linha)).toEqual([]);
      expect(await transbordos(total)).toEqual([]);
      // Nenhum item da dieta com fibra: o leitor também não ouve a fibra (28/11; com algum, "fibra sem dado" nos que não têm).
      await expect(total.getByText('Total da opção A: 200 kcal, proteína 10,0 g, carboidrato 20,0 g, gordura 4,0 g', { exact: true })).toHaveCount(1);
      expect(await semRolagemDeLado(page)).toBe(true);
      await cartao.screenshot({ path: testInfo.outputPath(`dieta-nome-longo-${nomeDoTema}-${largura}.png`) });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`histórico: período em cada cartão, divisões com letra e cor, e semana → dia (${nomeDoTema}, ${largura}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await tema(page, nomeDoTema);
      const { pedidos, errosDaPagina } = await historico(page);

      // Período na barra das abas, junto do "Filtros" (04/12); a frase "Mostrando…" saiu.
      const pilula = page.getByLabel('Período: Pasta em uso: 01/10 a 31/10', { exact: true });
      await expect(pilula).toBeVisible();
      await expect(page.getByText(/^Mostrando /)).toHaveCount(0);
      // Uma barra só: no PC, abas, período e "Filtros" na mesma linha; no celular, o período e o "Filtros" juntos embaixo das abas.
      const meio = async (l: ReturnType<Page['getByText']>) => { const c = await caixaParada(l); return c ? c.y + c.height / 2 : -1; };
      const filtrosDaBarra = page.getByRole('button', { name: /^Filtros, / });
      expect(Math.abs((await meio(pilula)) - (await meio(filtrosDaBarra)))).toBeLessThan(4);
      if (largura >= 1280) expect(Math.abs((await meio(pilula)) - (await meio(page.getByRole('tab', { name: 'Por dia', exact: true }))))).toBeLessThan(8);
      const chipDoProgresso = page.getByLabel('Período: 12 meses', { exact: true });
      await expect(chipDoProgresso).toBeVisible();
      // O chip cabe numa linha só (texto 12/13 px + 6 de respiro + 2 de borda): a altura não passa de 34 px em nenhuma largura.
      expect((await caixaParada(chipDoProgresso))?.height ?? 999).toBeLessThanOrEqual(34);

      // Por divisão: A azul, B magenta, na barra; o nome lido não repete "Treino A".
      await expect(page.getByRole('button', { name: /^Treino A - Peito, 1 exercício · último em 13\/10\/2026, aberta$/ })).toBeVisible();
      expect(await borda(page, 'divisao-A')).toBe(rgb(paleta.AZUL));
      expect(await borda(page, 'divisao-B')).toBe(rgb(paleta.MAGENTA));
      // A segunda divisão que diz "A" no nome vira A2, com a cor do A; o texto, o testID e o nome lido dizem o mesmo.
      await expect(page.getByRole('button', { name: /^Treino A2, Treino A - Pernas, 1 exercício · último em 15\/10\/2026, aberta$/ })).toBeVisible();
      expect(await borda(page, 'divisao-A2')).toBe(rgb(paleta.AZUL));
      await expect(page.getByTestId('divisao-A2').getByText('A2', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Cargas de Supino fictício', { exact: true }).getByText('42,5 kg', { exact: true })).toBeVisible();
      await page.getByTestId('divisao-B').scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`historico-divisao-${nomeDoTema}-${largura}.png`), fullPage: true });

      // Por dia: semana → treino, do mais recente ao mais antigo, com a mesma letra e a mesma cor.
      await page.getByText('Por dia', { exact: true }).click();
      const semanas = page.getByText(/^Semana de /);
      await expect(semanas).toHaveText(['Semana de 12/10 a 18/10', 'Semana de 05/10 a 11/10', 'Semana de 28/09 a 04/10']);
      // A semana conta sessões dentro do período: 15/10 tem duas (3 treinos) e 30/09, fora do período, não conta (1 treino).
      await expect(page.getByText('3 treinos', { exact: true })).toBeVisible();
      await expect(page.getByText('2 treinos', { exact: true })).toBeVisible();
      await expect(page.getByText('1 treino', { exact: true })).toBeVisible();
      // O cabeçalho da semana é uma linha só: título e contagem no mesmo meio (04/12).
      expect(Math.abs((await meio(page.getByText('Semana de 05/10 a 11/10', { exact: true }))) - (await meio(page.getByText('2 treinos', { exact: true }))))).toBeLessThan(6);
      // Sem a grade dos dias da semana e sem "Fora do período" (04/12): a linha do treino já diz o dia.
      await expect(page.getByLabel(/^Dias com treino/)).toHaveCount(0);
      await expect(page.getByText(/^Fora do período/)).toHaveCount(0);
      // Um treino por linha, com a data, a divisão (a letra do histórico, A2 inclusive) e quantos exercícios.
      const linha = (nome: string) => page.getByRole('button', { name: nome, exact: true });
      await expect(linha('quarta, 07/10/2026, Treino A · Peito, 1 exercício')).toBeVisible();
      await expect(page.getByText('Qua 07/10 · Treino A · Peito', { exact: true })).toBeVisible();
      await expect(linha('quinta, 15/10/2026, Treino B · Costas, 1 exercício')).toBeVisible();
      await expect(linha('quinta, 15/10/2026, Treino A2 · Pernas, 1 exercício')).toBeVisible();
      await expect(page.getByRole('button', { name: /^quarta, 30\/09\/2026/ })).toHaveCount(0);
      await expect(page.getByTestId('divisao-B')).toHaveCount(2);
      await expect(page.getByTestId('divisao-A2')).toHaveCount(2);
      // As linhas nascem fechadas (várias); tocar abre os exercícios, com as séries em texto curto, e tocar de novo fecha.
      const remada = linha('sexta, 09/10/2026, Treino B · Costas, 1 exercício');
      await expect(remada).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByText('WS 1 × 8 · 50 kg', { exact: true })).toHaveCount(0);
      await remada.click();
      await expect(remada).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByText('Remada fictícia', { exact: true })).toBeVisible();
      await expect(page.getByText('WS 1 × 8 · 50 kg', { exact: true })).toBeVisible();
      expect(await borda(page, 'divisao-B')).toBe(rgb(paleta.MAGENTA));
      expect(await semRolagemDeLado(page)).toBe(true);
      await page.getByText('Semana de 05/10 a 11/10', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`historico-semana-${nomeDoTema}-${largura}.png`), fullPage: true });

      // O período mora no painel "Filtros de registros" (D5: o padrão não conta; os outros viram etiqueta).
      const periodo = async (rotulo: string) => {
        await page.getByRole('button', { name: /^Filtros, / }).click();
        const painel = page.getByRole('dialog', { name: 'Filtros de registros' });
        await painel.getByRole('radio', { name: rotulo, exact: true }).click();
        await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
        await expect(painel).toHaveCount(0);
      };
      // Pasta anterior: as datas dela vão para a mesma rota, e o período da faixa muda.
      await periodo('Pasta anterior');
      await expect(page.getByRole('button', { name: 'Tirar filtro: Período: Pasta anterior' })).toBeVisible();
      await expect(page.getByLabel('Período: Pasta anterior: 01/09 a 30/09', { exact: true })).toBeVisible();
      await expect(page.getByText('Semana de 14/09 a 20/09', { exact: true })).toBeVisible();
      expect(pedidos).toContain('2026-09-01:2026-09-30');
      // Últimos 30 dias: o rótulo diz o período (as datas dependem de hoje).
      await periodo('Últimos 30 dias');
      await expect(page.getByLabel('Período: Últimos 30 dias: 16/09 a 15/10', { exact: true })).toBeVisible();
      // Os cartões do corpo (peso, avaliação, fotos) têm o selo de período próprio; com o menu lateral moram na aba Corpo.
      if (largura >= 768) await page.getByRole('tab', { name: 'Corpo' }).click();
      await expect(page.getByLabel(/^Período: Desde o primeiro registro/).first()).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test(`histórico: a mesma semana com dia antes do início e dia depois de hoje (${nomeDoTema}, ${largura}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await tema(page, nomeDoTema);
      // Sem a entrada em cascata, para o screenshot pegar a semana parada.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // Hoje 03/10 (sábado): na semana de 28/09 a 04/10, segunda a quarta são antes do início e o domingo ainda não chegou.
      // O 02/10 traz um aquecimento sem nada registrado (só existe no plano): não aparece (04/12).
      const aquecimentoVazio = serie({ tipo: 'Aquecimento', trabalho: false, carga: null, repeticoes: null, concluida: false });
      const dias = OUTUBRO.filter((d) => d.data <= '2026-10-03').map((d) => ({ ...d, sessoes: d.sessoes.map((s) => ({
        ...s, exercicios: s.exercicios.map((e) => ({ ...e, series: [aquecimentoVazio, ...e.series] })) })) }));
      const { errosDaPagina } = await historico(page, '2026-10-03', dias);
      await page.getByText('Por dia', { exact: true }).click();
      await expect(page.getByText(/^Semana de /)).toHaveText(['Semana de 28/09 a 04/10']);
      await expect(page.getByText('1 treino', { exact: true })).toBeVisible();
      // A semana cortada não diz mais "Fora do período" nem desenha a grade: só os treinos de dentro do período aparecem.
      await expect(page.getByText(/^Fora do período/)).toHaveCount(0);
      await expect(page.getByLabel(/^Dias com treino/)).toHaveCount(0);
      // Um treino só: a linha nasce aberta, com o nome do exercício e só a série que tem dado.
      const linha = page.getByRole('button', { name: 'sexta, 02/10/2026, Treino A2 · Pernas, 1 exercício', exact: true });
      await expect(linha).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByText('Leg press fictício', { exact: true })).toBeVisible();
      await expect(page.getByText('WS 1 × 8 · 120 kg', { exact: true })).toBeVisible();
      await expect(page.getByText(/Aquecimento/)).toHaveCount(0);
      expect(await semRolagemDeLado(page)).toBe(true);
      await page.getByText('Semana de 28/09 a 04/10', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`historico-antes-e-depois-${nomeDoTema}-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  }
}


test('histórico: o nome compacto abre a leitura completa sem fechar a linha do treino', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const nome = 'Remada com apoio no peito e pegada neutra na máquina articulada unilateral, com controle no retorno e pausa breve ao final do movimento';
  await historico(page, '2026-10-15', [{
    data: '2026-10-15', sessoes: [sessao('sb', 'Treino B - Costas', nome, 52)],
  }]);
  await page.getByRole('tab', { name: 'Por dia' }).click();
  const treino = page.getByRole('button', { name: 'quinta, 15/10/2026, Treino B · Costas, 1 exercício' });
  if (await treino.getAttribute('aria-expanded') !== 'true') await treino.click();
  const nomeNaLinha = page.getByLabel(nome, { exact: true });
  await expect(nomeNaLinha).toBeVisible();
  expect(await nomeNaLinha.evaluate((n) => n.clientHeight / Number.parseFloat(getComputedStyle(n).lineHeight))).toBeLessThanOrEqual(2);
  const verNome = page.getByRole('button', { name: 'Ver nome completo do exercício' });
  await verNome.click();
  await expect(verNome).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(`Nome completo: ${nome}`, { exact: true }).last()).toBeVisible();
  await expect(page.getByText(nome, { exact: true })).toHaveCount(1);
  await expect(treino).toHaveAttribute('aria-expanded', 'true');
});
