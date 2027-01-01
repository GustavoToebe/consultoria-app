import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO, json } from './api-falsa';
import { capturar, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie } from './placasDoAluno';

/**
 * "Carga e ajustes" da série (`docs/planos/carga-e-ajustes.md`): nome, ajustes, anilhas dos lados com suportes, repetir num
 * toque, alternar entre duas máquinas, conflito e o registro antigo com alavanca. Só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SUPINO_DO_DIA = '/aluno/sessao/sa/ex-sup?data=2026-10-19';
const ws = (uid: string): Serie => ({ uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null });

function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-sup', exercicioId: SUPINO, nome: 'Supino inclinado', modalidade: 'MAQUINA', equipamento: 'Polia', alternativas: [], series: [ws('w1'), ws('w2'), ws('w3')] };
  return [s];
}

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const folha = (page: Page) => page.getByRole('dialog', { name: /^(Carga e ajustes|Ajustes da máquina|Onde fica o peso\?|Minhas anilhas|Outro ajuste), / });
const anilha = (page: Page, kg: string, suporte: number, lado = 'de cada lado') =>
  folha(page).getByRole('button', { name: new RegExp(`^Adicionar anilha de ${kg} kg do suporte ${suporte}, ${lado}(, \\d+ agora)?$`) });
const campo = (page: Page, nome: string) => folha(page).getByRole('textbox', { name: nome, exact: true });
const naSerie = (page: Page, n: number) => page.getByTestId(`carga-e-ajustes-${n}`);
/** O botão, a linha ou o corpo do cartão da série: os três abrem a folha. */
const abrirFolha = (page: Page, n: number) => naSerie(page, n).getByRole('button', { name: new RegExp(`arga e ajustes da série ${n}`) }).click();
const abrirAjustes = (page: Page) => folha(page).getByRole('button', { name: /^Ajustes da máquina:/ }).click();
const pronto = (page: Page) => folha(page).getByRole('button', { name: 'Pronto', exact: true }).click();
const salvarAjustes = (page: Page) => folha(page).getByRole('button', { name: 'Salvar ajustes', exact: true }).click();
/** "Trocar" o equipamento e voltar à carga. */
async function trocarPara(page: Page, equipamento: 'Máquina de pino' | 'Máquina com anilhas') {
  await folha(page).getByRole('button', { name: /^Trocar o equipamento/ }).click();
  await folha(page).getByRole('radio', { name: new RegExp(`^${equipamento}`) }).click();
  await folha(page).getByRole('button', { name: 'Pronto', exact: true }).click();
}

async function ajuste(page: Page, nome: 'Banco' | 'Encosto', posicao: number, total?: string) {
  await folha(page).getByRole('button', { name: `Adicionar ajuste ${nome}`, exact: true }).click();
  for (let i = 0; i < posicao; i++) await folha(page).getByRole('button', { name: `Aumentar 1 posição em ${nome}`, exact: true }).click();
  if (!total) return;
  await folha(page).getByRole('button', { name: `Mais opções de ${nome}`, exact: true }).click();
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

    // Uma entrada só: máquina e carga extra ficam na mesma folha.
    await expect(page.getByRole('button', { name: /carga extra/i })).toHaveCount(0);
    await abrirFolha(page, 1);
    // A primeira máquina não pede nome.
    await abrirAjustes(page);
    await expect(campo(page, 'Nome da máquina (opcional)')).toHaveCount(0);
    await ajuste(page, 'Banco', 4, '8');
    await ajuste(page, 'Encosto', 2, '3');
    await pronto(page);
    await expect(folha(page).getByText('Banco 4/8 · Encosto 2/3')).toBeVisible();
    await trocarPara(page, 'Máquina com anilhas');
    // Um lado só nunca vira o dobro: o total fica ausente.
    await folha(page).getByRole('switch', { name: 'Os dois lados iguais' }).click();
    await folha(page).getByRole('button', { name: 'Adicionar anilha de 20 kg do lado esquerdo', exact: true }).click();
    await expect(folha(page).getByText('só o lado esquerdo: 20')).toBeVisible();
    await expect(folha(page).getByRole('button', { name: 'Usar na série 1', exact: true })).toBeVisible();
    await folha(page).getByRole('switch', { name: 'Os dois lados iguais' }).click();
    await expect(folha(page).getByRole('button', { name: /^Usar 40.kg na série 1$/ })).toBeVisible();
    await folha(page).getByRole('button', { name: 'Mais de um suporte por lado' }).click();
    await campo(page, 'Nome do suporte 1, de cada lado').fill('Superior');
    for (let i = 0; i < 2; i++) await folha(page).getByRole('button', { name: 'Adicionar suporte, de cada lado' }).click();
    await campo(page, 'Nome do suporte 2, de cada lado').fill('Central');
    await anilha(page, '20', 2).click();
    await campo(page, 'Nome do suporte 3, de cada lado').fill('Inferior');
    for (const kg of ['10', '5', '2,5']) await anilha(page, kg, 3).click();
    await expect(folha(page).getByText('57,5 de cada lado, sem contar a máquina')).toBeAttached();
    await expect(folha(page).getByRole('img', { name: 'Anilhas de cada lado: 1 × 20 kg, 1 × 20 kg, 1 × 10 kg, 1 × 5 kg, 1 × 2,5 kg' })).toBeAttached();
    await capturar(page, `aparelho-folha-${largura}`);
    await folha(page).getByRole('button', { name: /^Usar 115.kg na série 1$/ }).click();

    const resumo = /57,5.kg por lado · Banco 4\/8 · Encosto 2\/3/;
    await expect(naSerie(page, 1).getByText(resumo)).toBeVisible();
    await expect(carga(page, 1)).toHaveValue('115');
    await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('8');
    await capturar(page, `aparelho-na-serie-${largura}`);
    await marcar(page, 1).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({
      carga: 115, repeticoes: 8, concluida: true,
      montagem: { aparelhoId: `padrao-${SUPINO}`, apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: 8 }, { nome: 'Encosto', posicao: 2, limite: 3 }] },
    });
    expect(ultimoDaSerie(api.pedidos, 'w1')?.montagem?.esquerdo?.map((x) => x.nome)).toEqual(['Superior', 'Central', 'Inferior']);

    // Série 2: nada é copiado sozinho; a montagem da anterior volta com um toque.
    await abrirSerie(page, 2);
    await expect(carga(page, 2)).toHaveValue('');
    await expect(naSerie(page, 2).getByText('Da série 1')).toBeVisible();
    await capturar(page, `aparelho-cartao-${largura}`);
    await naSerie(page, 2).getByRole('button', { name: /^Usar 57,5.kg por lado .* na série 2$/ }).click();
    await expect(carga(page, 2)).toHaveValue('115');

    // Segunda máquina: aí sim o nome. Só os ajustes mudaram, então a carga fica; voltar à primeira recupera os ajustes dela.
    await abrirFolha(page, 2);
    await abrirAjustes(page);
    await folha(page).getByRole('button', { name: 'Outra máquina' }).click();
    await campo(page, 'Nome da máquina (opcional)').fill('Perto da janela');
    await ajuste(page, 'Banco', 1);
    await capturar(page, `aparelho-ajustes-${largura}`);
    await pronto(page);
    await salvarAjustes(page);
    await expect(naSerie(page, 2).getByText(/57,5.kg por lado · Banco 1$/)).toBeVisible();
    await expect(carga(page, 2)).toHaveValue('115');
    await abrirFolha(page, 2);
    await abrirAjustes(page);
    await folha(page).getByRole('radio', { name: 'Máquina 1' }).click();
    await expect(folha(page).getByLabel('Banco: 4', { exact: true })).toBeVisible();
    await pronto(page);
    await expect(folha(page).getByText('57,5 de cada lado, sem contar a máquina')).toBeVisible();
    // Fechar com mudança avisa; nada muda na série.
    await folha(page).getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(naSerie(page, 2).getByText(/Banco 1$/)).toBeVisible();

    // A série 1, já registrada, não muda com o que veio depois; recarregar mantém a memória no aparelho.
    expect(ultimoDaSerie(api.pedidos, 'w1')?.montagem?.apelido).toBe('Máquina 1');
    // O `history.go(-1)` da folha que fechou assenta antes do reload (senão ele aborta: net::ERR_ABORTED).
    await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
    await page.reload();
    await abrirSerie(page, 3);
    await expect(page.getByRole('button', { name: /^Usar .*Banco 1 na série 3$/ })).toBeVisible();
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
    await abrirFolha(page, 1);
    await abrirAjustes(page);
    await ajuste(page, 'Banco', 1);
    await pronto(page);
    await salvarAjustes(page);

    await expect(page.getByText('Uma máquina tem duas versões: abra para escolher qual fica.')).toBeVisible();
    await abrirFolha(page, 1);
    await expect(folha(page).getByText('Uma máquina tem duas versões: escolha qual fica.')).toBeVisible();
    await abrirAjustes(page);
    await expect(folha(page).getByText('"Máquina 1" mudou em outro aparelho')).toBeVisible();
    await expect(folha(page).getByText('Neste aparelho: Máquina 1')).toBeVisible();
    await expect(folha(page).getByText('No servidor: Janela')).toBeVisible();
    await capturar(page, `aparelho-conflito-${escolha.replaceAll(' ', '-')}`);
    await semRolagemHorizontal(page);
    await folha(page).getByRole('button', { name: `Ficar com o Máquina 1 ${escolha === 'do servidor' ? 'do servidor' : 'deste aparelho'}` }).click();
    await expect(folha(page).getByText('No servidor: Janela')).toHaveCount(0);

    if (escolha === 'do servidor') {
      await expect(folha(page).getByRole('radio', { name: 'Janela' })).toBeChecked();
      await pronto(page);
      // Resolver não é mudança do aluno: a folha segue com o "Usar" e não devolve o nome antigo à fila.
      await campo(page, 'Peso no pino da série 1, em quilos').fill('50');
      await folha(page).getByRole('button', { name: /^Usar 50.kg na série 1$/ }).click();
      await expect(naSerie(page, 1).getByText(/^50.kg · Banco 1$/)).toBeVisible();
      expect(enviosDoCadastro()).toHaveLength(1);
    } else {
      await expect.poll(() => enviosDoCadastro().at(-1)).toMatchObject({ versaoBase: 2, apelido: 'Máquina 1' });
    }
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** A alavanca saiu do lançamento (30/12): o registro antigo que a tem continua no histórico, separado, e a série nova não a copia. */
for (const largura of [390, 1366]) {
  test(`registro antigo com alavanca: aparece no histórico e não passa para a série nova (${largura})`, async ({ page, context }) => {
    const melhores = { maiorCarga: 65, maiorVolume: 650, repeticoesPorCarga: [{ carga: 65, repeticoes: 10 }] };
    const ponto = (data: string, perfilId: string, rotulo: string, carga: number) =>
      ({ data, maiorCargaTrabalho: carga, repeticoes: 10, perfilId, perfil: `Inclinado A · Perfil ${rotulo}` });
    const api = await prepararAluno(page, {
      largura, sessoes: plano(), eu: { retornoHabilitado: true },
      rotas: () => ({
        'GET /aluno/progresso': { corpo: [ponto('2026-10-05', 'p3', '3', 80), ponto('2026-10-12', 'p5', '5', 65)] },
        'GET /aluno/aparelhos': { corpo: [{ id: 'a1', apelido: 'Inclinado A', versao: 1, arquivado: false, ajustes: [], perfis: [{ id: 'p3', rotulo: '3' }, { id: 'p5', rotulo: '5' }], ultimas: {} }] },
      }),
    });
    const montagem = { aparelhoId: 'a1', apelido: 'Inclinado A', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }], esquerdo: [], direito: [], perfil: { id: 'p5', rotulo: '5' } };
    Object.assign(api.f.painel!, {
      anteriores: { ate: '2026-10-19', exercicios: { [SUPINO]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, carga: 65, repeticoes: 10, etapas: null, montagem }] } } },
      recordes: { ate: '2026-10-19', exercicios: { [`${SUPINO}|a1|p5`]: melhores } },
    });
    await page.goto(SUPINO_DO_DIA);
    await expect(naSerie(page, 1).getByText(/^65.kg · Banco 4$/)).toBeVisible();

    // Nada para configurar: nem a linha da alavanca, nem as posições.
    await abrirFolha(page, 1);
    await abrirAjustes(page);
    await expect(folha(page).getByRole('button', { name: 'Adicionar ajuste Encosto', exact: true })).toBeVisible();
    await expect(folha(page).getByText(/lavanca|Perfil 5/)).toHaveCount(0);
    await pronto(page);
    await context.setOffline(true);
    await folha(page).getByRole('button', { name: /^Usar 65.kg na série 1$/ }).click();
    await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('10');
    await marcar(page, 1).click();
    await context.setOffline(false);
    // O Chromium emulado nem sempre avisa o NetInfo (que ouve `navigator.connection`) quando a rede volta.
    await page.evaluate(() => (navigator as Navigator & { connection?: EventTarget }).connection?.dispatchEvent(new Event('change')));
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 65, repeticoes: 10, montagem: { aparelhoId: 'a1' } });
    expect(ultimoDaSerie(api.pedidos, 'w1')!.montagem).not.toHaveProperty('perfil');

    await page.getByRole('button', { name: 'Histórico de Supino inclinado' }).click();
    await expect(page.getByText('Inclinado A · Perfil 5', { exact: true }).first()).toBeVisible();
    const maquinas = page.getByRole('radiogroup', { name: 'Máquina' });
    await expect(maquinas.getByRole('radio', { name: 'Inclinado A · Perfil 5' })).toBeChecked();
    await expect(page.getByText(/^Último: 65 kg/)).toBeVisible();
    await maquinas.getByRole('radio', { name: 'Inclinado A · Perfil 3' }).click();
    await expect(page.getByText(/^Último: 80 kg/)).toBeVisible();
    await capturar(page, `alavanca-antiga-historico-${largura}`);
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}
