import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import {
  abrirModelo, bikeSoDuracao, conteudo, crucifixoSimples, dia, inclinadoAvancado, supersetDoAvancado, supinoSimples, type Tema,
} from './modo-simples.dados';

/**
 * Capturas da linha do Simples em tela larga (pedido de 03/12, rodada 3): a lista ocupa a largura toda, o nome tem largura fixa e a
 * Observação é um campo na própria linha a partir de 1600 px. Sessão com exercícios, cardio, exercício avançado e grupo em 1280, 1600,
 * 1920 e 3440×1440, nos temas escuro, claro e Areia; mais, em 3440, uma observação longa e um nome de exercício longo.
 * Nomes `<tela>-<largura>-<tema>.png`. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMAS: [string, Tema][] = [['escuro', 'ESCURO'], ['claro', 'CLARO'], ['areia', 'AREIA']];
const LARGURAS: [number, number][] = [[1280, 1000], [1600, 1000], [1920, 1080], [3440, 1440]];

const OBSERVACAO_LONGA = 'Desça a barra em três segundos, pause um segundo no peito e suba rápido; mantenha as escápulas juntas e os pés firmes no chão durante toda a série, sem tirar o quadril do banco, e pare duas repetições antes da falha.';
const NOME_LONGO = 'Supino inclinado com halteres, pegada neutra e pausa de dois segundos no peito';

const seg = (...exercicios: ReturnType<typeof supinoSimples>[]) => conteudo(dia('seg', 'Peito', 1, exercicios), dia('qua', 'Costas', 3, []));
const comGrupo = () => { const s = supersetDoAvancado(); return conteudo(dia('seg', 'Peito', 1, [supinoSimples(), ...s.exercicios], [s.grupo])); };

const TELAS = [
  { tela: 'sessao-com-exercicios', conteudo: () => seg({ ...supinoSimples(), observacao: 'Desça em 3 segundos.' }, crucifixoSimples()), larguras: [1280, 1600, 1920, 3440] },
  { tela: 'cardio', conteudo: () => seg(supinoSimples(), bikeSoDuracao()), larguras: [1280, 1600, 1920, 3440] },
  { tela: 'avancado-na-lista', conteudo: () => seg(supinoSimples(), inclinadoAvancado()), larguras: [1280, 1600, 1920, 3440] },
  { tela: 'grupo-na-lista', conteudo: comGrupo, larguras: [1280, 1600, 1920, 3440] },
  { tela: 'observacao-longa', conteudo: () => seg({ ...supinoSimples(), observacao: OBSERVACAO_LONGA }, crucifixoSimples()), larguras: [3440] },
  { tela: 'nome-longo', conteudo: () => seg({ ...supinoSimples(), nome: NOME_LONGO }, crucifixoSimples()), larguras: [3440] },
] as const;

async function capturar(page: Page, nome: string) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA ?? '', `${nome}.png`) });
}

for (const [largura, altura] of LARGURAS) {
  for (const [nomeDoTema, tema] of TEMAS) {
    for (const t of TELAS) {
      if (!(t.larguras as readonly number[]).includes(largura)) continue;
      test(`captura ${t.tela}-${largura}-${nomeDoTema}`, async ({ page }) => {
        test.skip(!PASTA, 'sem CAPTURAS_PASTA');
        await abrirModelo(page, { largura, altura, modo: 'simples', tema, conteudo: t.conteudo() });
        await expect(page.getByRole('group', { name: /^Exercício 1:/ })).toBeVisible();
        await capturar(page, `${t.tela}-${largura}-${nomeDoTema}`);
      });
    }
  }
}
