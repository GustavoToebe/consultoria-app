import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Atualizacao, SessoesConcluidasResponse } from '../src/api/tipos';
import { dietaFalsa, fazerSerie, fixarHoje, MEUS_DADOS_VAZIOS, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * Cor de ação cheia no treino do aluno (22/12, `Botao tipo="acaoCheia"`): "Começar treino", "Continuar", "Próximo: …" e
 * "Concluir treino" no fundo da cor escolhida, com o texto claro ou escuro que dá 4,5:1; um botão cheio por tela; o nome longo
 * no "Próximo" cabe em 360, 390 e 430; e a troca na Conta vale na hora no Início, no treino e na execução. Dados fictícios.
 */

const CORES = [
  ['Índigo', { corDeAcao: 'INDIGO' }], ['Cor da marca', { corDeAcao: 'MARCA' }], ['Azul', { corDeAcao: 'AZUL' }],
  ['Verde-água', { corDeAcao: 'VERDE_AGUA' }], ['Violeta', { corDeAcao: 'VIOLETA' }], ['Laranja', { corDeAcao: 'LARANJA' }],
  ['amarelo claro', { corDeAcaoPersonalizada: '#FFF59D' }], ['quase preto', { corDeAcaoPersonalizada: '#050505' }],
] as const;
const NOME_LONGO = 'Remada unilateral apoiada no banco com pegada neutra e pausa fictícia';
const LISTA = '/aluno/sessao/sx?data=2026-10-19';

const atualizacao: Atualizacao = {
  id: null, pastaId: 'p0000000-0000-4000-8000-000000000001', alunoId: ALUNO.id, nomeAluno: null, dataAtualizacao: '2026-10-26', fase: 'NENHUMA',
  diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1, questionarioVersaoId: 'v0000000-0000-4000-8000-000000000001',
  questionarioNome: null, modelo: { formato: 2, instrucoes: [], secoes: [] }, respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: null,
};

async function abrir(page: Page, largura: number, preferencias: object = {}) {
  await page.setViewportSize({ width: largura, height: 844 });
  await fixarHoje(page);
  await page.addInitScript(([id, p]) => {
    if (sessionStorage.getItem('semeadas')) return;
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p));
    sessionStorage.setItem('semeadas', '1');
  }, [ALUNO.id, preferencias] as const);
  const treino = sessaoFalsa('sx', 'Treino de teste', 1, 2);
  treino.exercicios[1] = { ...treino.exercicios[1]!, nome: NOME_LONGO };
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) =>
    json(route, { resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  return simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [treino])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/dieta': { corpo: dietaFalsa(2, null) },
    'GET /aluno/atualizacao': { corpo: atualizacao },
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
    'GET /aluno/indicacao': { corpo: { link: null } },
  });
}

const fundo = (alvo: Locator) => alvo.evaluate((e) => getComputedStyle(e).backgroundColor);
/** Contraste WCAG do texto do botão sobre o fundo dele. */
const contraste = (alvo: Locator) => alvo.evaluate((botao) => {
  const luz = (c: string) => {
    const [r, g, b] = c.match(/[\d.]+/g)!.slice(0, 3).map((v) => Number(v) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [x, y] = [luz(getComputedStyle(botao.querySelector('[dir="auto"]')!).color), luz(getComputedStyle(botao).backgroundColor)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
});
/** Quantos botões da tela têm este fundo (o cheio é um só). */
const cheios = (page: Page, cor: string) => page.getByRole('button').evaluateAll((bs, c) => bs.filter((b) => getComputedStyle(b).backgroundColor === c && b.getBoundingClientRect().width > 0).length, cor);
const aba = (page: Page, rota: string) => page.locator(`[role="menubar"] a[href="/aluno${rota && `/${rota}`}"]`);
const capturar = async (page: Page, nome: string) => { if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/acao-${nome}.png` }); };

for (const tema of ['ESCURO', 'CLARO'] as const) for (const [nome, cor] of CORES) {
  test(`${nome} (${tema.toLowerCase()}): Começar, Próximo e Concluir legíveis e um botão cheio por tela`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 390, { tema, ...cor });
    await page.goto(LISTA);
    const comecar = page.getByRole('button', { name: 'Começar treino', exact: true });
    await expect(comecar).toBeVisible();
    const acao = await fundo(comecar);
    expect(await contraste(comecar)).toBeGreaterThanOrEqual(4.5);
    expect(await cheios(page, acao)).toBe(1);
    await capturar(page, `dia-${nome}-${tema}`);
    await comecar.click();
    const proximo = page.getByRole('button', { name: `Próximo: ${NOME_LONGO}`, exact: true });
    await expect(proximo).toBeVisible();
    expect(await fundo(proximo)).toBe(acao);
    expect(await contraste(proximo)).toBeGreaterThanOrEqual(4.5);
    expect(await cheios(page, acao)).toBe(1);
    await capturar(page, `execucao-${nome}-${tema}`);
    await proximo.click();
    // Último exercício: sem série feita o "Concluir treino" fica neutro e diz por quê; com uma, vira o cheio.
    const concluir = page.getByRole('button', { name: 'Concluir treino', exact: true });
    await expect(concluir).toBeDisabled();
    expect(await fundo(concluir)).not.toBe(acao);
    await expect(page.getByText(/^Marque pelo menos uma série/)).toBeVisible();
    await fazerSerie(page, 1);
    await expect(concluir).toBeEnabled();
    await expect.poll(() => fundo(concluir)).toBe(acao);
    expect(await contraste(concluir)).toBeGreaterThanOrEqual(4.5);
    expect(await cheios(page, acao)).toBe(1);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [360, 390, 430]) {
  test(`"Próximo" com nome longo cabe na barra (${largura} px)`, async ({ page }) => {
    await abrir(page, largura);
    await page.goto(LISTA);
    await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
    const proximo = page.getByRole('button', { name: `Próximo: ${NOME_LONGO}`, exact: true });
    await expect(proximo).toBeInViewport({ ratio: 1 });
    const c = (await proximo.boundingBox())!;
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(largura);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await capturar(page, `proximo-longo-${largura}`);
  });
}

test('o cartão, a tela do treino e a execução seguem a cor de ação escolhida na Conta, sem reabrir o app', async ({ page }) => {
  await abrir(page, 390);
  await page.goto('/aluno');
  // A cor de ação do aviso é a do círculo do ícone (23/12: o cartão é neutro, como os outros).
  const icone = page.getByTestId('aviso-atualizacao-icone');
  const antes = await fundo(icone);
  // A mesma aba do app: a preferência muda na Conta e as telas de baixo já estão pintadas ao voltar.
  await page.getByRole('link', { name: 'Minha conta', exact: true }).click();
  await page.getByRole('button', { name: /^Aparência e preferências/ }).click();
  const folha = page.getByRole('dialog', { name: 'Aparência e preferências' });
  await folha.getByRole('radio', { name: 'Cor: Laranja', exact: true }).click();
  const laranja = await folha.getByTestId('previa-da-acao').getByText('Começar treino', { exact: true }).locator('xpath=ancestor::*[@role="button"][1]').evaluate((e) => getComputedStyle(e).backgroundColor);
  await folha.getByRole('button', { name: 'Fechar', exact: true }).first().click();
  await expect(folha).toBeHidden();
  await aba(page, '').click();
  await expect.poll(() => fundo(icone)).not.toBe(antes);
  await aba(page, 'treino').click();
  await page.getByRole('link', { name: /^Divisão A, Treino de teste/ }).click();
  const comecar = page.getByRole('button', { name: /^Começar treino/ });
  await expect.poll(() => fundo(comecar)).toBe(laranja);
  await comecar.click();
  await expect.poll(() => fundo(page.getByRole('button', { name: /^Próximo: / }))).toBe(laranja);
  // No computador o principal da divisão fica na própria tela Treino.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/aluno/treino');
  const daTela = page.getByRole('button', { name: /^(Começar treino|Continuar: )/ }).first();
  await expect.poll(() => fundo(daTela)).toBe(laranja);
  expect(await cheios(page, laranja)).toBe(1);
  await capturar(page, 'treino-1280-laranja');
});
