import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO, json } from './api-falsa';
import { capturar, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie } from './placasDoAluno';

/**
 * "Montagem" da série (passo 2 de `docs/planos/registro-e-acompanhamento-21-12.md`): apelido, ajustes, anilhas por lado com
 * subtotal, copiar o lado, repetir num toque e alternar entre dois aparelhos. Só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SUPINO_DO_DIA = '/aluno/sessao/sa/ex-sup?data=2026-10-19';
const ws = (uid: string): Serie => ({ uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null });

function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-sup', exercicioId: SUPINO, nome: 'Supino inclinado', modalidade: 'MAQUINA', alternativas: [], series: [ws('w1'), ws('w2'), ws('w3')] };
  return [s];
}

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Montagem' });
const anilha = (page: Page, kg: string, suporte: number, lado = 'esquerdo') =>
  folha(page).getByRole('button', { name: `Adicionar anilha de ${kg} kg do suporte ${suporte}, lado ${lado}`, exact: true });
const campo = (page: Page, nome: string) => folha(page).getByRole('textbox', { name: nome, exact: true });

async function ajuste(page: Page, nome: 'Banco' | 'Encosto', posicao: string, total: string) {
  await folha(page).getByRole('button', { name: `Adicionar ajuste ${nome}`, exact: true }).click();
  await campo(page, `Posição de ${nome}`).fill(posicao);
  await campo(page, `Total de posições de ${nome}`).fill(total);
}

for (const largura of [390, 1280]) {
  test(`aparelho: anilhas por lado, repetir num toque e alternar entre A e B (${largura})`, async ({ page }) => {
    // O script roda a cada carga da página: só põe o tema escuro se ainda não há preferências, senão o recarregar apagaria a memória dos aparelhos.
    if (largura === 1280) await page.addInitScript((id) => {
      const chave = `treinos:${id}:preferencias`;
      if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify({ tema: 'ESCURO' }));
    }, ALUNO.id);
    const api = await prepararAluno(page, { largura, sessoes: plano() });
    await page.goto(SUPINO_DO_DIA);
    await expect(page.getByRole('heading', { level: 1, name: 'Supino inclinado' })).toBeVisible();

    // Uma entrada só: aparelho e carga extra ficam na mesma folha.
    await expect(page.getByRole('button', { name: /carga extra/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Montagem da série 1' }).click();
    await campo(page, 'Apelido do aparelho').fill('Inclinado A');
    await ajuste(page, 'Banco', '4', '8');
    await ajuste(page, 'Encosto', '2', '3');
    await folha(page).getByRole('radio', { name: 'Anilhas por lado' }).click();
    await campo(page, 'Nome do suporte 1, lado esquerdo').fill('Superior');
    await anilha(page, '20', 1).click();
    for (let i = 0; i < 2; i++) await folha(page).getByRole('button', { name: 'Adicionar suporte no lado esquerdo' }).click();
    await campo(page, 'Nome do suporte 2, lado esquerdo').fill('Central');
    await anilha(page, '20', 2).click();
    await campo(page, 'Nome do suporte 3, lado esquerdo').fill('Inferior');
    for (const kg of ['10', '5', '2,5']) await anilha(page, kg, 3).click();
    await expect(folha(page).getByText('Subtotal do lado esquerdo: 57,5 kg')).toBeVisible();
    // Um lado só: o total fica ausente, junto do botão de usar.
    await expect(folha(page).getByText('só o lado esquerdo: 57,5 kg • total —')).toBeVisible();
    await folha(page).getByRole('button', { name: 'Copiar o esquerdo para o direito' }).click();
    await expect(folha(page).getByText('57,5 kg por lado • 115 kg de anilhas')).toBeInViewport();
    await capturar(page, `aparelho-folha-${largura}`);
    await folha(page).getByRole('button', { name: 'Usar na série 1' }).click();

    const resumo = 'Inclinado A · Banco 4/8 · Encosto 2/3 · 57,5 kg por lado • 115 kg de anilhas';
    await expect(page.getByText(`Montagem: ${resumo}`)).toBeVisible();
    await expect(carga(page, 1)).toHaveValue('115');
    await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('8');
    await capturar(page, `aparelho-na-serie-${largura}`);
    await marcar(page, 1).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({
      carga: 115, repeticoes: 8, concluida: true,
      montagem: { apelido: 'Inclinado A', ajustes: [{ nome: 'Banco', posicao: 4, limite: 8 }, { nome: 'Encosto', posicao: 2, limite: 3 }] },
    });

    // Série 2: a montagem da anterior volta com um toque.
    await abrirSerie(page, 2);
    await expect(page.getByText(`Da última vez: ${resumo}`)).toBeVisible();
    await page.getByRole('button', { name: `Usar ${resumo} na série 2` }).click();
    await expect(carga(page, 2)).toHaveValue('115');

    // Aparelho B (só o pino): a carga digitada fica; voltar ao A recupera os ajustes e as anilhas dele.
    await page.getByRole('button', { name: 'Alterar montagem da série 2' }).click();
    await folha(page).getByRole('radio', { name: 'Novo aparelho' }).click();
    await campo(page, 'Apelido do aparelho').fill('Inclinado B');
    await ajuste(page, 'Banco', '1', '6');
    await folha(page).getByRole('button', { name: 'Usar na série 2' }).click();
    await expect(page.getByText('Montagem: Inclinado B · Banco 1/6')).toBeVisible();
    await expect(carga(page, 2)).toHaveValue('115');
    await page.getByRole('button', { name: 'Alterar montagem da série 2' }).click();
    await folha(page).getByRole('radio', { name: 'Inclinado A' }).click();
    await expect(campo(page, 'Posição de Banco')).toHaveValue('4');
    await expect(folha(page).getByText('57,5 kg por lado • 115 kg de anilhas')).toBeVisible();
    await folha(page).getByRole('button', { name: 'Cancelar' }).click();

    // A série 1, já registrada, não muda com o que veio depois; recarregar mantém a memória no aparelho.
    expect(ultimoDaSerie(api.pedidos, 'w1')?.montagem?.apelido).toBe('Inclinado A');
    // O `history.go(-1)` da folha que fechou assenta antes do reload (senão ele aborta: net::ERR_ABORTED).
    await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
    await page.reload();
    await abrirSerie(page, 3);
    await expect(page.getByRole('button', { name: /^Usar Inclinado .* na série 3$/ })).toBeVisible();
    await semRolagemHorizontal(page);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** Duas versões do cadastro (outro celular gravou antes): a série avisa, a folha mostra a diferença e a escolha decide. */
for (const escolha of ['deste aparelho', 'do servidor'] as const) {
  test(`aparelho em conflito: prévia e ficar com o ${escolha}`, async ({ page }) => {
    type Edicao = Record<string, unknown> & { id: string; versaoBase: number; apelido: string };
    const api = await prepararAluno(page, {
      sessoes: plano(),
      rotas: () => ({
        'POST /aluno/aparelhos': (pedido, route) => {
          const { versaoBase, ...cadastro } = (pedido.corpo as { aparelhos: Edicao[] }).aparelhos[0]!;
          const primeiro = versaoBase === 0;
          const aparelho = { ...cadastro, ...(primeiro && { apelido: 'Janela' }), versao: primeiro ? 2 : versaoBase + 1, ultimas: {} };
          return json(route, { resultados: [{ id: cadastro.id, situacao: primeiro ? 'CONFLITO' : 'ACEITO', motivo: null, aparelho }] });
        },
      }),
    });
    const enviosDoCadastro = () => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/aparelhos').map((p) => (p.corpo as { aparelhos: Edicao[] }).aparelhos[0]!);
    await page.goto(SUPINO_DO_DIA);
    await page.getByRole('button', { name: 'Montagem da série 1' }).click();
    await campo(page, 'Apelido do aparelho').fill('Inclinado A');
    await folha(page).getByRole('button', { name: 'Usar na série 1' }).click();

    await expect(page.getByText('Um aparelho tem duas versões: abra para escolher qual fica.')).toBeVisible();
    await page.getByRole('button', { name: 'Alterar montagem da série 1' }).click();
    await expect(folha(page).getByText('"Inclinado A" mudou em outro aparelho')).toBeVisible();
    await expect(folha(page).getByText('Neste aparelho: Inclinado A')).toBeVisible();
    await expect(folha(page).getByText('No servidor: Janela')).toBeVisible();
    await capturar(page, `aparelho-conflito-${escolha.replaceAll(' ', '-')}`);
    await semRolagemHorizontal(page);
    await folha(page).getByRole('button', { name: `Ficar com o Inclinado A ${escolha === 'do servidor' ? 'do servidor' : 'deste aparelho'}` }).click();
    await expect(folha(page).getByText('No servidor: Janela')).toHaveCount(0);

    if (escolha === 'do servidor') {
      await expect(campo(page, 'Apelido do aparelho')).toHaveValue('Janela');
      await folha(page).getByRole('button', { name: 'Usar na série 1' }).click();
      await expect(page.getByText('Montagem: Janela')).toBeVisible();
      expect(enviosDoCadastro()).toHaveLength(1);
    } else {
      await expect.poll(() => enviosDoCadastro().at(-1)).toMatchObject({ versaoBase: 2, apelido: 'Inclinado A' });
    }
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/**
 * Perfil de resistência (passo 5): as posições do seletor no cadastro do aparelho, a última sugerida e trocada por série, e
 * o histórico separado por posição. Sem internet até o fim do registro.
 */
for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`perfil de resistência: posição por série, offline, renomear e histórico por posição (${largura})`, async ({ page, context }) => {
    const melhores = { maiorCarga: 65, maiorVolume: 650, repeticoesPorCarga: [{ carga: 65, repeticoes: 10 }] };
    const ponto = (data: string, perfilId: string, rotulo: string, carga: number) =>
      ({ data, maiorCargaTrabalho: carga, repeticoes: 10, perfilId, perfil: `Inclinado A · Perfil ${rotulo}` });
    const api = await prepararAluno(page, {
      largura, sessoes: plano(), eu: { retornoHabilitado: true },
      rotas: () => ({ 'GET /aluno/progresso': { corpo: [ponto('2026-10-05', 'p3', '3', 80), ponto('2026-10-12', 'p5', '5', 65)] } }),
    });
    await page.goto(SUPINO_DO_DIA);
    await expect(page.getByRole('heading', { level: 1, name: 'Supino inclinado' })).toBeVisible();
    const reps = (n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
    const posicao = (nome: string) => folha(page).getByRole('radio', { name: nome, exact: true });

    // Máquina sem seletor configurado: a folha só oferece o botão.
    await page.getByRole('button', { name: 'Montagem da série 1' }).click();
    await campo(page, 'Apelido do aparelho').fill('Inclinado A');
    await expect(folha(page).getByRole('radiogroup', { name: 'Posição nesta série' })).toHaveCount(0);
    for (let i = 0; i < 5; i++) await folha(page).getByRole('button', { name: 'Adicionar posição', exact: true }).click();
    await posicao('5').click();
    await semRolagemHorizontal(page);
    await capturar(page, `perfil-folha-${largura}`);
    await context.setOffline(true);
    await folha(page).getByRole('button', { name: 'Usar na série 1' }).click();
    await carga(page, 1).fill('65');
    await reps(1).fill('10');
    await marcar(page, 1).click();

    // Série 2: a última posição vem sugerida e é trocada sem mexer na série 1.
    await abrirSerie(page, 2);
    await expect(page.getByText('Da última vez: Inclinado A · Perfil 5')).toBeVisible();
    await page.getByRole('button', { name: 'Alterar montagem da série 2' }).click();
    await expect(posicao('5')).toBeChecked();
    await posicao('3').click();
    await folha(page).getByRole('button', { name: 'Usar na série 2' }).click();
    await expect(page.getByText('Montagem: Inclinado A · Perfil 3')).toBeVisible();
    await carga(page, 2).fill('65');
    await reps(2).fill('9');
    await marcar(page, 2).click();
    await context.setOffline(false);
    await expect.poll(() => [ultimoDaSerie(api.pedidos, 'w1'), ultimoDaSerie(api.pedidos, 'w2')].map((r) => [r?.carga, r?.repeticoes, r?.montagem?.perfil?.rotulo]))
      .toEqual([[65, 10, '5'], [65, 9, '3']]);

    // Renomear a posição muda o que vem depois, não o registrado.
    await abrirSerie(page, 3);
    await page.getByRole('button', { name: 'Alterar montagem da série 3' }).click();
    await folha(page).getByRole('button', { name: 'Editar posições' }).click();
    await campo(page, 'Nome da posição 5').fill('Alongado');
    await posicao('Alongado').click();
    await folha(page).getByRole('button', { name: 'Usar na série 3' }).click();
    await expect(page.getByText('Montagem: Inclinado A · Perfil Alongado')).toBeVisible();
    expect(ultimoDaSerie(api.pedidos, 'w1')?.montagem?.perfil?.rotulo).toBe('5');
    await capturar(page, `perfil-na-serie-${largura}`);
    await semRolagemHorizontal(page);

    // Histórico: recordes com o nome da posição e um gráfico por posição. O id é o que o app criou; a rota do painel
    // guarda o objeto, então muda-se ele e recarrega.
    const { aparelhoId, perfil } = ultimoDaSerie(api.pedidos, 'w1')!.montagem!;
    Object.assign(api.f.painel!, { recordes: { ate: '2026-10-19', exercicios: { [`${SUPINO}|${aparelhoId}|${perfil!.id}`]: melhores } } });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Supino inclinado' })).toBeVisible();
    // A partir de 1920 o histórico já está aberto na coluna do apoio, sem botão.
    if (largura < 1920) await page.getByRole('button', { name: 'Histórico de Supino inclinado' }).click();
    await expect(page.getByText('Inclinado A · Perfil Alongado', { exact: true })).toBeVisible();
    const posicoes = page.getByRole('radiogroup', { name: 'Posição do seletor' });
    await expect(posicoes.getByRole('radio', { name: 'Inclinado A · Perfil 5' })).toBeChecked();
    await expect(page.getByText(/^Último: 65 kg/)).toBeVisible();
    await posicoes.getByRole('radio', { name: 'Inclinado A · Perfil 3' }).click();
    await expect(page.getByText(/^Último: 80 kg/)).toBeVisible();
    await capturar(page, `perfil-historico-${largura}`);
    await semRolagemHorizontal(page);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('perfil de resistência: avisa quando a posição difere da última vez', async ({ page }) => {
  const api = await prepararAluno(page, { sessoes: plano(), eu: { retornoHabilitado: true } });
  const montagem = { aparelhoId: 'a1', apelido: 'Inclinado A', ajustes: [], esquerdo: [], direito: [], perfil: { id: 'p5', rotulo: '5' } };
  Object.assign(api.f.painel!, { anteriores: { ate: '2026-10-19', exercicios: { [SUPINO]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, carga: 65, repeticoes: 10, etapas: null, montagem }] } } } });
  await page.goto(SUPINO_DO_DIA);
  await expect(page.getByText('Da última vez: Inclinado A · Perfil 5')).toBeVisible();
  await page.getByRole('button', { name: 'Alterar montagem da série 1' }).click();
  await folha(page).getByRole('button', { name: 'Adicionar posição', exact: true }).click();
  await campo(page, 'Nome da posição 2').fill('3');
  await folha(page).getByRole('radio', { name: '3', exact: true }).click();
  await folha(page).getByRole('button', { name: 'Usar na série 1' }).click();
  await expect(page.getByText('Posição diferente da última vez (era Perfil 5).')).toBeVisible();
  await capturar(page, 'perfil-mudou-390');
  expect(api.errosDaPagina).toEqual([]);
});
