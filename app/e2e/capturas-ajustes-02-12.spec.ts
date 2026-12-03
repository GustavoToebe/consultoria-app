import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ExercicioPlano } from '../src/api/tipos';
import { carga, exercicio, rir, serie, tecnica } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { abrirModelo, abrirPasta, BIBLIOTECA, conteudo, dia, novoNaPasta, painelDeVoltar, radioDoModo, type Tema } from './modo-simples.dados';

/**
 * Antes e depois dos ajustes de tela de 02/12 (`docs/planos/modo-simples-do-editor.md`): o painel "Mudar para o modo
 * Simples?" com uma semana de 22 exercícios avançados em cinco sessões e o modal "Novo treino na pasta". Nomes
 * `<prefixo>-<tela>-<largura>-<tema>.png`, 1366 e 390 px, claro e escuro. Só roda com `CAPTURAS_PASTA=<pasta>`
 * (e `CAPTURAS_PREFIXO=antes|depois`). Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const PREFIXO = process.env.CAPTURAS_PREFIXO ?? 'depois';
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ligado = (n: number) => ({ exercicioId: BIBLIOTECA[n - 1].id, nome: BIBLIOTECA[n - 1].nome, modalidade: BIBLIOTECA[n - 1].modalidade as string });
const ws = (uid: string, min: number, max: number, descanso: number) => serie(uid, { repsMin: min, repsMax: max, esforco: rir(1), descansoSegundos: descanso });

/** Os quatro jeitos de ser avançado dos dados do modo simples, com uids próprios para repetir sem colidir. */
const comAquecimentoEBackOff = (k: string): ExercicioPlano => exercicio(`aq${k}`, {
  ...ligado(3), series: [
    serie(`aq${k}-1`, { tipo: 'WARM_UP', repsMin: 15, repsMax: 15, carga: null, descansoSegundos: 60 }),
    serie(`aq${k}-2`, { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 70), descansoSegundos: 90 }),
    ws(`aq${k}-3`, 8, 10, 120),
    serie(`aq${k}-4`, { tipo: 'BACK_OFF', repsMin: 10, repsMax: 12, carga: carga('PERCENTUAL_WS', 85), descansoSegundos: 90 }),
  ],
});
const comRestPause = (k: string): ExercicioPlano => exercicio(`rp${k}`, {
  ...ligado(5), unidade: 'nenhuma', series: [
    serie(`rp${k}-1`, { repsMin: 8, repsMax: 12, carga: null, esforco: rir(1), descansoSegundos: 90 }),
    serie(`rp${k}-2`, { repsMin: 8, repsMax: 12, carga: null, esforco: rir(1), tecnica: tecnica('REST_PAUSE', { pausas: 1, pausaSegundos: 20 }), descansoSegundos: 90 }),
  ],
});
const comDoisDescansos = (k: string): ExercicioPlano => exercicio(`dd${k}`, { ...ligado(4), series: [ws(`dd${k}-1`, 10, 12, 90), ws(`dd${k}-2`, 10, 12, 120)] });
const cardioComZona = (k: string): ExercicioPlano => exercicio(`cz${k}`, {
  ...ligado(7), progressao: false, unidade: 'nenhuma',
  series: [serie(`cz${k}-1`, { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 25, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } })],
});
const quatro = (k: string) => [comAquecimentoEBackOff(`${k}a`), comRestPause(`${k}b`), comDoisDescansos(`${k}c`), cardioComZona(`${k}d`)];

/** 22 exercícios avançados em cinco sessões (4 + 5 + 5 + 4 + 4). */
const semanaGrande = () => conteudo(
  dia('seg', 'Costas', 1, [...quatro('s'), comRestPause('s2')]),
  dia('ter', 'Peito+Ombros', 2, [...quatro('t'), comAquecimentoEBackOff('t2')]),
  dia('qua', 'Pernas', 3, [...quatro('q'), comDoisDescansos('q2')]),
  dia('qui', 'Braços', 4, quatro('u')),
  dia('sex', 'Full body', 5, quatro('x')),
);

const TEMA = { claro: 'CLARO', escuro: 'ESCURO' } as const satisfies Record<string, Tema>;
async function capturar(page: Page, nome: string) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(PASTA ?? '', `${PREFIXO}-${nome}.png`) });
}

for (const largura of [1366, 390]) {
  for (const tema of ['claro', 'escuro'] as const) {
    test(`ajustes ${PREFIXO}: aviso-voltar ${largura} ${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrirModelo(page, { largura, altura: largura < 768 ? 844 : 900, tema: TEMA[tema], conteudo: semanaGrande() });
      await radioDoModo(page, 'Simples').click();
      await expect(painelDeVoltar(page)).toBeVisible();
      await capturar(page, `aviso-voltar-${largura}-${tema}`);
    });

    test(`ajustes ${PREFIXO}: novo-treino ${largura} ${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      const { pasta } = await abrirPasta(page, largura, TEMA[tema]);
      const folha = await novoNaPasta(page, pasta);
      await expect(folha.getByText('Como você quer montar', { exact: true }).first()).toBeVisible();
      await capturar(page, `novo-treino-${largura}-${tema}`);
    });
  }
}
