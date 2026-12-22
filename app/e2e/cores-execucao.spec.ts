import { expect, test, type Page } from '@playwright/test';

import type { Carga, PainelAluno, RegistroEnvio, Sessao } from '../src/api/tipos';
import { PALETA_DE_IDENTIFICACAO, type ChaveDeIdentificacao } from '../src/tema/tokens';
import { abrirSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, simularApi } from './api-falsa';
import { pedirRegistroNasGuias } from './guias-com-registro';

/**
 * Frente G, passo 4 (docs/planos/cores-por-tipo-de-serie.md): na execução do aluno cada série tem o cartão pintado, a faixa
 * reta de 4 px (25/11) e o selo com a cor do tipo (D9, D10; o nome continua, D7), o Cluster é UM cartão com os blocos dentro, a pausa entre
 * eles, o bloco da vez com "agora" e "Feito até agora" no rodapé (D12), e o peso das etapas nasce vazio, com o painel
 * "Fez com X kg?" uma vez por série (D17). Só dados fictícios.
 */

const TRABALHO: Carga = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null };
const SEM_TECNICA = { pausaSegundos: null, pausaRespiracoes: null, pausas: null, blocos: null, quedas: null, reducaoPercentual: null, repsPorQueda: null };

/** Aquecimento, FS, WS com Cluster 4+4+2 (15 s de pausa) e Back off: os quatro tipos padrão, cada um com a sua cor. */
function sessaoColorida(): Sessao[] {
  const sessao = sessaoFalsa('cores', 'Treino das cores', 1, 1);
  const base = { repsMin: 6, repsMax: 8, descansoSegundos: null, esforco: null, tecnica: null };
  sessao.exercicios[0] = { ...sessao.exercicios[0], uid: 'supino', nome: 'Supino de teste', series: [
    { ...base, uid: 'aq', tipo: 'WARM_UP', repsMin: 10, repsMax: 15, carga: null },
    { ...base, uid: 'fs', tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: { modo: 'PERCENTUAL_WS', percentualMin: 70, percentualMax: 70 } },
    { ...base, uid: 'cluster', tipo: 'WORKING', repsMin: 10, repsMax: 10, carga: TRABALHO, tecnica: { ...SEM_TECNICA, tipo: 'CLUSTER', blocos: [4, 4, 2], pausaSegundos: 15 } },
    { ...base, uid: 'back', tipo: 'BACK_OFF', carga: { modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: 85 } },
  ] };
  return [sessao];
}

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

const selo = (page: Page, uid: string, nome: string) => page.getByTestId(`serie-${uid}`).getByText(nome, { exact: true }).first();

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const largura of [390, 1280]) {
    test(`execução com cor por tipo, Cluster em um cartão e peso das etapas (${largura}px, ${tema.toLowerCase()})`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
      const enviados: RegistroEnvio[] = [];
      const base = await sessaoDeAlunoComTreino(page, sessaoColorida());
      pedirRegistroNasGuias((base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo.treino);
      const api = await simularApi(page, {
        ...base,
        'POST /aluno/execucoes/lote': (p, route) => {
          const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
          enviados.push(...lote);
          return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
        },
      });
      const ultimo = (uid: string) => enviados.filter((r) => r.serieUid === uid).at(-1);
      await page.goto('/aluno/sessao/cores/supino?data=2026-10-19');
      // Na web larga a rota desenha primeiro empilhado e remonta as séries em colunas na primeira medida: espera assentar
      // (a cor lida de um nó já solto do DOM vinha "", falha de 30/11 só em 1280).
      if (largura >= 1280) await expect(page.getByRole('complementary', { name: 'Sobre o exercício' })).toBeVisible();

      // D9 e o cartão pintado (25/11): selo na cor do tipo, com o nome escrito (D7), e a faixa reta de 4 px à esquerda (a
      // da série ativa na cor cheia; as pendentes, mais apagadas).
      const paleta = PALETA_DE_IDENTIFICACAO[tema === 'ESCURO' ? 'escuro' : 'claro'];
      const esperado: [string, ChaveDeIdentificacao, string][] = [['aq', 'CIANO', 'Aquecimento'], ['fs', 'AZUL', 'FS'], ['cluster', 'INDIGO', 'WS'], ['back', 'MAGENTA', 'Back off']];
      // Sanfona (15/12): só a série aberta tem a explicação do tipo; as fechadas mostram o selo na linha.
      for (const [i, [uid, chave, nome]] of esperado.entries()) {
        await expect(page.getByTestId(`serie-${uid}`)).toBeVisible();
        await expect(page.getByTestId(`serie-${uid}-faixa`)).toBeVisible();
        await expect(selo(page, uid, nome)).toHaveCSS('color', rgb(paleta[chave]));
        await abrirSerie(page, i + 1);
        await expect(page.getByTestId(`serie-${uid}`).getByRole('button', { name: new RegExp(`^Explicação de ${nome}, série`) })).toBeVisible();
      }
      await abrirSerie(page, 1);
      await expect(page.getByTestId('serie-aq-faixa')).toHaveCSS('background-color', rgb(paleta.CIANO));

      // D12: o Cluster é um cartão só, com os três blocos dentro, a pausa entre eles e o rodapé.
      await page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true }).fill('40');
      await abrirSerie(page, 3);
      const cartao = page.getByTestId('serie-cluster');
      const blocos = cartao.getByRole('group', { name: 'Blocos do Cluster, série 3' });
      await expect(blocos).toBeVisible();
      await expect(blocos.getByText('Pausa entre os blocos: 15 s (o timer conta).', { exact: true })).toHaveCount(2);
      await expect(blocos.getByText('Meta 4 reps · agora', { exact: true })).toHaveCount(1);
      await expect(cartao.getByText('Feito até agora: 0 de 10 reps', { exact: true })).toBeVisible();
      await expect(cartao.getByText('Faltam 3 blocos para concluir.', { exact: true })).toBeVisible();
      await expect(cartao.getByRole('button', { name: 'Concluir a série 3', exact: true })).toBeDisabled();

      // D17: o peso nasce vazio, com "Sugestão: 40 kg" ao lado do bloco da vez.
      const peso = (n: number) => cartao.getByRole('textbox', { name: `Peso, bloco ${n} da série 3, em quilos`, exact: true });
      const reps = (n: number) => cartao.getByRole('textbox', { name: `Repetições feitas, bloco ${n} da série 3`, exact: true });
      const marcar = (n: number) => cartao.getByRole('checkbox', { name: `Bloco ${n} feito, série 3`, exact: true });
      for (const n of [1, 2, 3]) await expect(peso(n)).toHaveValue('');
      await expect(cartao.getByLabel(/^Dica do bloco 1 da série 3: Sugestão: 40 kg/)).toBeVisible();

      // Primeiro ✓ com o peso vazio: o painel pergunta na tela; "Sim" grava 40 kg e preenche os blocos vazios.
      await reps(1).fill('4');
      await marcar(1).click();
      await expect(cartao.getByText('Fez com 40 kg?', { exact: true })).toBeVisible();
      await cartao.screenshot({ path: testInfo.outputPath(`painel-etapa-${largura}-${tema}.png`) });
      await cartao.getByRole('button', { name: 'Sim, 40 kg, série 3', exact: true }).click();
      await expect(marcar(1)).toBeChecked();
      await expect(peso(2)).toHaveValue('40');
      await expect(peso(3)).toHaveValue('40');
      await expect(blocos.getByText('Meta 4 reps · agora', { exact: true })).toHaveCount(1);
      await expect(cartao.getByText('Feito até agora: 4 de 10 reps', { exact: true })).toBeVisible();
      await expect.poll(() => ultimo('cluster')?.etapas?.[0]?.carga).toBe(40);

      // Peso diferente digitado no bloco 3 não é sobrescrito; o segundo ✓ (bloco 2) não abre o painel de novo.
      await peso(3).fill('42');
      await reps(2).fill('4');
      await marcar(2).click();
      await expect(marcar(2)).toBeChecked();
      await expect(cartao.getByText(/^Fez com/)).toHaveCount(0);
      await expect(peso(3)).toHaveValue('42');
      await reps(3).fill('2');
      await marcar(3).click();
      await expect(cartao.getByText(/^Fez com/)).toHaveCount(0);
      await cartao.getByRole('button', { name: 'Concluir a série 3', exact: true }).click();
      await expect(cartao.getByText('Feito: 10 de 10 reps', { exact: true })).toBeVisible();
      await expect(cartao.getByText('Série concluída.', { exact: true })).toBeVisible();
      await expect.poll(() => ultimo('cluster')?.concluida).toBe(true);
      expect(ultimo('cluster')?.etapas?.map((e) => e.carga)).toEqual([40, 40, 42]);

      // Reabrir não reabre o painel: as etapas continuam feitas.
      await cartao.getByRole('button', { name: 'Reabrir a série 3', exact: true }).click();
      await marcar(3).click();
      await expect(marcar(3)).not.toBeChecked();
      await expect(peso(3)).toHaveValue('42');
      await marcar(3).click();
      await expect(marcar(3)).toBeChecked();
      await expect(cartao.getByText(/^Fez com/)).toHaveCount(0);
      await cartao.screenshot({ path: testInfo.outputPath(`cluster-${largura}-${tema}.png`) });

      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas).toEqual([]);
    });
  }
}
