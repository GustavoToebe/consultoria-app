import { expect, test, type Page } from '@playwright/test';

import type { Carga, DiaDeTreino, PainelAluno, RegistroEnvio, Serie, UltimaCarga } from '../src/api/tipos';
import { abrirSerie, fixarHoje, linhaFechada, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { json, simularApi } from './api-falsa';
import { ligarAnotacaoDoAquecimento } from './guias-com-registro';

/**
 * Retestes da execução (passo 4 de `docs/planos/execucao-referencia-e-progressao.md`, D4, D8, D9 e D10, 03/11):
 * C30 (o Back off só recalcula depois do ✓ da WS, regra de 31/10, com o aviso na própria série), C33 (digitar a carga na web
 * e o "0 kg" no aquecimento), C26 (a carga do período anterior aparece no período novo) e a tabela "Por divisão" do
 * histórico ("Feito, sem carga" é a única exceção ao "—"). Exercícios e números fictícios; relógio em segunda, 19/10/2026.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';

const NENHUMA: Carga = { modo: 'NENHUMA', percentualMin: null, percentualMax: null };
const DE_TRABALHO: Carga = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null };
const aquecimento: Serie = { uid: 'aq1', tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: NENHUMA, esforco: null, descansoSegundos: null };
const ws: Serie = { uid: 'ws1', tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: DE_TRABALHO, esforco: null, descansoSegundos: null };
const backOff: Serie = { uid: 'bo1', tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: { modo: 'PERCENTUAL_WS', percentualMin: 80, percentualMax: 80 }, esforco: null, descansoSegundos: null };

/** Histórico do servidor montado com o que o app enviou (o servidor guarda o que chega). */
function historicoDe(enviados: RegistroEnvio[]): DiaDeTreino[] {
  const ultimos = new Map<string, RegistroEnvio>();
  for (const r of enviados) ultimos.set(r.serieUid, r);
  const series = [...ultimos.values()].filter((r) => r.concluida);
  if (!series.length) return [];
  return [{
    data: '2026-10-19',
    sessoes: [{
      sessaoUid: 'sx', sessao: 'Treino curto', planoVersaoId: 't0000000-0000-4000-8000-000000000002',
      exercicios: [{
        exercicioUid: 'sxe1', exercicioId: 'x1', nome: 'Supino de teste',
        series: series.map((r) => ({
          id: r.id, serieUid: r.serieUid, tipo: r.serieUid.startsWith('aq') ? 'Aquecimento' : 'WS', trabalho: !r.serieUid.startsWith('aq'),
          carga: r.carga, unidade: 'kg', repeticoes: r.repeticoes, concluida: r.concluida, observacao: null,
        })),
      }],
    }],
  }];
}

async function abrir(page: Page, series: Serie[], ultimasCargas: Record<string, UltimaCarga> = {}, outrosExercicios = 0) {
  await fixarHoje(page);
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1 + outrosExercicios)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste', series };
  for (let i = 1; i <= outrosExercicios; i++) sessoes[0]!.exercicios[i] = { ...sessoes[0]!.exercicios[i]!, exercicioId: `x${i + 1}`, nome: `Remada de teste ${i}` };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  ligarAnotacaoDoAquecimento(base);
  const enviados: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...base,
    'GET /aluno/painel': { corpo: { ...painel, ultimasCargas } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/execucoes': (_p, route) => json(route, historicoDe(enviados)),
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
  });
  return { ...api, enviados };
}

const peso = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const AVISO_DO_MARCAR = 'As séries seguintes só usam este peso depois que você marcar a série como feita.';

test('C30: o Back off só recalcula depois do ✓ da WS (regra de 31/10), e a própria série avisa', async ({ page }) => {
  const api = await abrir(page, [ws, backOff]);
  await page.goto(EXERCICIO);
  // O que o aparelho guardou chega depois da primeira pintura e zera o campo: só digita quando ele assentar.
  const cargaDeHoje = page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true });
  await expect(async () => {
    await cargaDeHoje.fill('40');
    await expect(linhaFechada(page, 2)).toHaveAccessibleName(/, cerca de 32 kg\b/, { timeout: 1000 });
  }).toPass();
  // Com a WS pendente o Back off é uma linha fechada da sanfona (15/12): a sugestão vem na prévia dela ("~32 kg").
  await expect(linhaFechada(page, 2)).toHaveAccessibleName(/, cerca de 32 kg\b/);
  // O aviso só aparece com carga digitada na WS e sem o ✓ (25/11).
  await expect(page.getByText(AVISO_DO_MARCAR, { exact: true })).toHaveCount(0);

  // Carga digitada sem o ✓ não conta: o Back off segue partindo da base do dia, e o aviso aparece na WS.
  await peso(page, 1).fill('50');
  await expect(page.getByText(AVISO_DO_MARCAR, { exact: true })).toHaveCount(1);
  await expect(linhaFechada(page, 2)).toHaveAccessibleName(/, cerca de 32 kg\b/);
  await expect(peso(page, 2)).toHaveCount(0);

  // Com o ✓ a WS passa a valer: 80% de 50 kg (e a sanfona abre o Back off, a primeira não feita).
  await reps(page, 1).fill('6');
  await fazerSerie(page, 1);
  await expect(marcar(page, 1)).toBeChecked();
  await expect(peso(page, 2)).toHaveAttribute('placeholder', '40');
  await expect(page.getByText(AVISO_DO_MARCAR, { exact: true })).toHaveCount(0);
  await expect(peso(page, 2)).toHaveValue(''); // a sugestão nunca vai para o campo
  await expect.poll(() => api.enviados.find((r) => r.serieUid === 'ws1')?.carga).toBe(50);

  // Desmarcar a WS tira a carga da conta de novo (e a WS volta a ser a aberta; o Back off fecha com a prévia de antes).
  await fazerSerie(page, 1);
  await expect(marcar(page, 1)).not.toBeChecked();
  await expect(linhaFechada(page, 2)).toHaveAccessibleName(/, cerca de 32 kg\b/);
  expect(api.errosDaPagina).toEqual([]);
});

test('C33: digitar a carga na web grava o que foi digitado, e o aquecimento sem carga nunca mostra "0 kg"', async ({ page }) => {
  const api = await abrir(page, [aquecimento, ws]);
  await page.goto(EXERCICIO);
  // A tela abre na série de trabalho (23/12): o aquecimento abre no toque.
  await abrirSerie(page, 1);
  // Aquecimento sem carga prescrita: o campo nasce vazio, sem "0 kg". O ✓ espera só as reps, não a carga (reunião de 08/12:
  // aquecimento e feeder marcam sem carga) e o aviso "Digite a carga" não aparece.
  await expect(marcar(page, 1)).toBeDisabled();
  await expect(peso(page, 1)).toHaveValue('');
  await expect(peso(page, 1)).toHaveAttribute('placeholder', '—');
  await expect(page.getByRole('checkbox', { name: 'Marcar série 1 como feita: digite as repetições', exact: true })).toBeDisabled();
  await reps(page, 1).fill('12');
  await expect(marcar(page, 1)).toBeEnabled();
  await expect(peso(page, 1)).toHaveValue('');
  await expect(page.getByText(/(^|\s)0 kg/)).toHaveCount(0);
  expect(api.enviados.filter((r) => r.serieUid === 'aq1')).toEqual([]);

  // Tecla a tecla numa série já registrada: o campo mostra o que foi digitado e o servidor recebe o número inteiro (52, não 252 nem 5).
  // Com o aquecimento pendente a WS está fechada na sanfona: abre antes.
  await abrirSerie(page, 2);
  await reps(page, 2).fill('6');
  await peso(page, 2).fill('');
  // O `selectTextOnFocus` do react-native-web seleciona num `setTimeout`: sem esperar, a 1ª tecla do robô saía antes e a 2ª a
  // apagava (ninguém digita no mesmo instante do toque).
  await page.waitForTimeout(100);
  await peso(page, 2).pressSequentially('52', { delay: 40 });
  await expect(peso(page, 2)).toHaveValue('52');
  await fazerSerie(page, 2);
  await expect(marcar(page, 2)).toBeChecked();
  await expect.poll(() => api.enviados.filter((r) => r.serieUid === 'ws1').at(-1)).toMatchObject({ carga: 52, repeticoes: 6, concluida: true });
  // A série feita mostra o resumo; "Editar" reabre os campos.
  await page.getByRole('button', { name: 'Editar série 2', exact: true }).click();
  await peso(page, 2).fill('');
  await page.waitForTimeout(100);
  await peso(page, 2).pressSequentially('5', { delay: 40 });
  await peso(page, 2).pressSequentially('5', { delay: 40 });
  await expect(peso(page, 2)).toHaveValue('55');
  await expect.poll(() => api.enviados.filter((r) => r.serieUid === 'ws1').at(-1)).toMatchObject({ carga: 55, concluida: true });
  // Apagar o campo grava carga vazia, não 0.
  await peso(page, 2).fill('');
  await expect.poll(() => api.enviados.filter((r) => r.serieUid === 'ws1').at(-1)).toMatchObject({ carga: null });
  await expect(page.getByText(/(^|\s)0 kg/)).toHaveCount(0);
  // "Salvar" fecha a edição com a série feita (nunca desmarca; 14/12).
  await page.getByRole('button', { name: 'Salvar série 2', exact: true }).click();
  await expect(marcar(page, 2)).toBeChecked();
  expect(api.enviados.filter((r) => r.serieUid === 'ws1').every((r) => r.concluida)).toBe(true);

  // Marcar o aquecimento sem carga grava carga vazia (nunca 0) e a série fica feita.
  await fazerSerie(page, 1);
  await expect(marcar(page, 1)).toBeChecked();
  await expect.poll(() => api.enviados.filter((r) => r.serieUid === 'aq1').at(-1)).toMatchObject({ carga: null, repeticoes: 12, concluida: true });
  expect(api.errosDaPagina).toEqual([]);
});

test('C26: a carga do período anterior aparece no período novo (sem registro neste período), só como dica', async ({ page }) => {
  // O plano começa em 05/10; a última carga do exercício x1 é de 28/09 (período anterior). O x2 nunca teve carga.
  await abrir(page, [ws], { x1: { carga: 60, repeticoes: 7, data: '2026-09-28' } }, 1);
  await page.goto(EXERCICIO);
  // Com registro anterior a carga de trabalho abre minimizada (30/11), com o valor dele; aberta, o "Último registro".
  const minimizada = page.getByRole('button', { name: 'Carga de trabalho de hoje, 60 quilos, igual a 28 de setembro, expandir para alterar', exact: true });
  await expect(minimizada).toBeVisible();
  await minimizada.click();
  await expect(page.getByText('Último registro: 60 kg × 7 em 28/09', { exact: true })).toBeVisible();
  await expect(peso(page, 1)).toHaveAttribute('placeholder', '60');
  await expect(reps(page, 1)).toHaveAttribute('placeholder', '8');
  await expect(peso(page, 1)).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true })).toHaveValue('');

  await page.goto('/aluno/sessao/sx/sxe2?data=2026-10-19');
  // O bloco da carga de trabalho (aberto, sem registro) e o rodapé da série podem dizer "Sem registro anterior".
  await expect(page.getByText('Sem registro anterior', { exact: true }).first()).toBeVisible();
  await expect(peso(page, 1)).toHaveAttribute('placeholder', '—');
});

// O "Feito, sem carga" do histórico não nasce mais desta tela (o ✓ exige o kg desde 25/11); o texto segue em `dominio/relatorio.test.ts`.
