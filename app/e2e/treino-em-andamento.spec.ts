import { expect, test, type Page } from '@playwright/test';

import type { RegistroEnvio, RegistroSessaoConcluidaEnvio, SessoesConcluidasResponse } from '../src/api/tipos';
import { ALVO_TOQUE } from '../src/tema/tokens';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Treino em andamento no Início do aluno (item 4 do `docs/planos/treino-do-aluno-lacunas-cbum.md`): série marcada hoje e
 * treino não concluído. Sendo o treino do Hoje, o próprio cartão vira "Continuar treino" (sem a faixa, que repetiria o
 * botão para o mesmo destino); sendo outra divisão, a faixa aparece com "Continuar". Enquanto houver andamento, o "Sua
 * semana" não comemora. Treino fictício de segunda (dois exercícios de três WS); relógio em segunda, 19/10/2026, 12:00.
 * Só com o retorno ligado, como a faixa do treino ao vivo.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const ROTA = '/aluno/sessoes-concluidas';
const captura = (nome: string) => (process.env.CAPTURAS ? `${process.env.CAPTURAS}/${nome}` : test.info().outputPath(nome));

async function abrir(page: Page, { ligada = true, tema, outraDivisao = false }: { ligada?: boolean; tema?: 'AREIA' | 'ESCURO'; outraDivisao?: boolean } = {}) {
  await fixarHoje(page);
  if (tema) await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
  const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Peito e tríceps', 1, 2), ...(outraDivisao ? [sessaoFalsa('sy', 'Costas e bíceps', 3, 2)] : [])])),
    ...(ligada ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    // Dieta publicada: o Início fica como o do aluno de verdade (a faixa vem antes dela).
    'GET /aluno/dieta': { corpo: dietaFalsa(4, null) },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...(ligada
      ? {
          [`GET ${ROTA}`]: { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
          [`POST ${ROTA}`]: (p, route) => {
            const lote = (p.corpo as { registros: RegistroSessaoConcluidaEnvio[] }).registros;
            conclusoes.push(...lote);
            return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
          },
        }
      : {}),
  });
  return { ...api, conclusoes };
}

const serie = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const continuar = (page: Page, nome = 'Peito e tríceps') => page.getByRole('button', { name: `Continuar treino: ${nome}`, exact: true });
const algumContinuar = (page: Page) => page.getByRole('button', { name: /^Continuar treino/ });
const verTreino = (page: Page) => page.getByRole('button', { name: 'Começar treino: Peito e tríceps', exact: true });
const semanaCompleta = (page: Page) => page.getByLabel('Semana completa: você fez todos os treinos desta semana.');
const faixa = (page: Page) => page.getByText('Treino em andamento', { exact: true });
/** A execução não tem a navegação de baixo (30/11): sai pela seta (tela Treino) e vai ao Início pelo menu. */
async function sairParaOInicio(page: Page) {
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await page.getByRole('link', { name: 'Início', exact: true }).click();
}
const inicio = (page: Page) => page.getByRole('heading', { level: 1 }).filter({ hasText: 'Olá' });

/** Marca a série 1 do primeiro exercício (`fazerSerie` digita 40 kg × 8, já que o ✓ exige kg e reps) e confere que ficou marcada. */
async function marcarUmaSerie(page: Page, exercicio = EXERCICIO) {
  await page.goto(exercicio);
  await fazerSerie(page, 1);
  await expect(serie(page, 1)).toBeChecked();
}

const TEMAS = [undefined, 'AREIA', 'ESCURO'] as const;

for (const largura of [390, 1280]) {
  for (const tema of TEMAS) {
    const nomeDoTema = tema?.toLowerCase() ?? 'claro';
    test(`treino de hoje começado: o Hoje vira "Continuar treino", sem faixa repetida, e volta ao exercício (${largura} px, ${nomeDoTema})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 844 });
      const api = await abrir(page, { tema });
      // Sem série marcada: o Hoje de sempre, sem faixa.
      await page.goto('/aluno');
      await expect(inicio(page)).toBeVisible();
      await expect(verTreino(page)).toBeVisible();
      await expect(faixa(page)).toHaveCount(0);

      await marcarUmaSerie(page);
      // Sai da execução pela navegação do app.
      await sairParaOInicio(page);
      await expect(continuar(page)).toBeVisible();
      // Um "Continuar" só: sem a faixa e sem o "Começar treino"; o "Ver a lista" fica ao lado (item 68).
      await expect(faixa(page)).toHaveCount(0);
      await expect(verTreino(page)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ver a lista: Peito e tríceps', exact: true })).toBeVisible();
      await expect(algumContinuar(page)).toHaveCount(1);
      await expect(page.getByText('1 de 6 séries feitas', { exact: true })).toBeVisible();
      // Plano de um treino só, começado: "1 de 1 treino" sem comemorar ao lado de "1 de 6 séries feitas".
      await expect(page.getByText('1 de 1 treino', { exact: true })).toBeVisible();
      await expect(semanaCompleta(page)).toHaveCount(0);
      const botao = await caixaParada(continuar(page));
      expect(botao!.width).toBeGreaterThanOrEqual(ALVO_TOQUE);
      expect(botao!.height).toBeGreaterThanOrEqual(ALVO_TOQUE);
      // Em 390 × 844 o botão do Hoje continua na primeira tela.
      expect(botao!.y + botao!.height).toBeLessThanOrEqual(844);
      // Dieta: a linha compacta no celular; no computador (27/11) a "Dieta de hoje" lista as refeições do dia.
      if (largura < 1280) await expect(page.getByText('4 refeições no seu plano', { exact: true })).toBeVisible();
      else await expect(page.getByRole('list', { name: 'Refeições de hoje' }).getByRole('listitem')).toHaveCount(4);
      await page.screenshot({ path: captura(`treino-em-andamento-${largura}-${nomeDoTema}.png`) });

      // Recarregar: o andamento vem do que ficou no aparelho.
      await page.goto('/aluno');
      await expect(continuar(page)).toBeVisible();
      await continuar(page).click();
      // Sem o exercício em memória, o primeiro com série por fazer.
      await expect(page).toHaveURL(EXERCICIO);
      await expect(serie(page, 1)).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('sem internet o "Continuar treino" aparece e volta ao exercício (dados do aparelho)', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await expect(serie(page, 1)).toBeVisible();
  await page.context().setOffline(true);
  await fazerSerie(page, 1);
  await expect(serie(page, 1)).toBeChecked();
  await sairParaOInicio(page);
  await expect(continuar(page)).toBeVisible();
  await continuar(page).click();
  await expect(page).toHaveURL(EXERCICIO);
  await expect(serie(page, 1)).toBeChecked();
  await page.context().setOffline(false);
  expect(api.errosDaPagina).toEqual([]);
});

test('série desmarcada não deixa andamento', async ({ page }) => {
  await abrir(page);
  await marcarUmaSerie(page);
  await fazerSerie(page, 1);
  await expect(serie(page, 1)).not.toBeChecked();
  await sairParaOInicio(page);
  await expect(inicio(page)).toBeVisible();
  await expect(verTreino(page)).toBeVisible();
  await expect(faixa(page)).toHaveCount(0);
  await expect(algumContinuar(page)).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  test(`outra divisão começada hoje: a faixa aparece com "Continuar" e o Hoje segue "Começar treino" (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    const api = await abrir(page, { outraDivisao: true });
    await marcarUmaSerie(page, '/aluno/sessao/sy/sye1?data=2026-10-19');
    await sairParaOInicio(page);
    await expect(faixa(page)).toBeVisible();
    await expect(page.getByText('1 de 6 séries feitas', { exact: true })).toBeVisible();
    await expect(verTreino(page)).toBeVisible();
    await expect(algumContinuar(page)).toHaveCount(1);
    const botao = await caixaParada(continuar(page, 'Costas e bíceps'));
    expect(botao!.width).toBeGreaterThanOrEqual(ALVO_TOQUE);
    expect(botao!.height).toBeGreaterThanOrEqual(ALVO_TOQUE);
    // Em 390 × 844 o botão do Hoje continua na primeira tela, mesmo com a faixa acima dele.
    const hoje = await caixaParada(verTreino(page));
    expect(hoje!.y + hoje!.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: captura(`treino-em-andamento-outra-divisao-${largura}.png`) });
    await continuar(page, 'Costas e bíceps').click();
    await expect(page).toHaveURL('/aluno/sessao/sy/sye1?data=2026-10-19');
    await page.goBack();
    await page.getByRole('button', { name: 'Ver a lista: Costas e bíceps', exact: true }).click();
    await expect(page).toHaveURL('/aluno/sessao/sy?data=2026-10-19');
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('treino concluído: o andamento some e a semana completa é comemorada', async ({ page }) => {
  const api = await abrir(page);
  await marcarUmaSerie(page);
  // A série foi às 12:00: 45 min depois, o fim (12:45) não fica no futuro (a tela "Salvar treino" recusa fim depois de agora).
  await page.clock.setFixedTime(new Date('2026-10-19T12:50:00-03:00'));
  await page.goto(LISTA);
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  // F3: o "Concluir treino" abre a tela cheia "Salvar treino"; salvar leva à comemoração.
  await page.getByRole('textbox', { name: 'Duração', exact: true }).fill('45');
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/concluido\?data=/);
  await page.goto('/aluno');
  await expect(inicio(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver resumo do treino: Peito e tríceps', exact: true })).toBeVisible();
  await expect(faixa(page)).toHaveCount(0);
  await expect(algumContinuar(page)).toHaveCount(0);
  await expect(semanaCompleta(page)).toBeVisible();
  await page.screenshot({ path: captura('treino-em-andamento-concluido-1280.png') });
  expect(api.errosDaPagina).toEqual([]);
});

test('chave do retorno desligada: marcar não muda o Início', async ({ page }) => {
  const api = await abrir(page, { ligada: false });
  await marcarUmaSerie(page);
  await sairParaOInicio(page);
  await expect(inicio(page)).toBeVisible();
  await expect(verTreino(page)).toBeVisible();
  await expect(faixa(page)).toHaveCount(0);
  await expect(algumContinuar(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});
