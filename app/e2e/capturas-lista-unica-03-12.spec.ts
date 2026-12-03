import { expect, test, type Locator, type Page } from '@playwright/test';
import path from 'node:path';

import {
  abrirModelo, acaoDoMenu, bikeSoDuracao, conteudo, controle, crucifixoSimples, dia, inclinadoAvancado, linhaSimples, menuDaLinha,
  supersetDoAvancado, supinoSimples, type Tema,
} from './modo-simples.dados';

/**
 * Capturas do modo Simples como lista única (`docs/planos/modo-simples-lista-unica.md`) e das mesmas telas no Avançado, que
 * não pode mudar: sessão com exercícios, sessão vazia, exercício avançado na lista, grupo na lista e cardio (nos dois modos),
 * mais o menu "…", a folha de Observação e a lista de repetições (só no Simples). Larguras 1280, 1920, 3440×1440 e 390, temas
 * escuro, claro e Areia. Nomes `<modo>-<tela>-<largura>-<tema>.png`. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMAS: [string, Tema][] = [['escuro', 'ESCURO'], ['claro', 'CLARO'], ['areia', 'AREIA']];
const LARGURAS: [number, number][] = [[1280, 1000], [1920, 1080], [3440, 1440], [390, 2300]];

async function capturar(page: Page, nome: string, alvo?: Locator) {
  if (alvo) await alvo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA ?? '', `${nome}.png`) });
}

const seg = (...exercicios: ReturnType<typeof supinoSimples>[]) => conteudo(dia('seg', 'Peito', 1, exercicios), dia('qua', 'Costas', 3, []));
const comGrupo = () => { const s = supersetDoAvancado(); return conteudo(dia('seg', 'Peito', 1, [supinoSimples(), ...s.exercicios], [s.grupo])); };

const TELAS = [
  { tela: 'sessao-com-exercicios', conteudo: () => seg(supinoSimples(), crucifixoSimples()), nos: ['simples', 'avancado'] },
  { tela: 'sessao-vazia', conteudo: () => seg(supinoSimples()), nos: ['simples', 'avancado'], aba: /^Qua · Costas/ },
  { tela: 'avancado-na-lista', conteudo: () => seg(supinoSimples(), inclinadoAvancado()), nos: ['simples', 'avancado'] },
  { tela: 'grupo-na-lista', conteudo: comGrupo, nos: ['simples', 'avancado'] },
  { tela: 'cardio', conteudo: () => seg(supinoSimples(), bikeSoDuracao()), nos: ['simples', 'avancado'] },
  { tela: 'observacao-na-linha', conteudo: () => seg({ ...supinoSimples(), observacao: 'Desça em 3 segundos.' }, crucifixoSimples()), nos: ['simples'] },
  { tela: 'menu', conteudo: () => seg(supinoSimples(), crucifixoSimples()), nos: ['simples'] },
  { tela: 'observacao', conteudo: () => seg(supinoSimples(), crucifixoSimples()), nos: ['simples'] },
  { tela: 'repeticoes', conteudo: () => seg(supinoSimples(), crucifixoSimples()), nos: ['simples'] },
] as const;

for (const [largura, altura] of LARGURAS) {
  for (const [nomeDoTema, tema] of TEMAS) {
    for (const t of TELAS) {
      for (const modo of t.nos) {
        test(`captura ${modo}-${t.tela}-${largura}-${nomeDoTema}`, async ({ page }) => {
          test.skip(!PASTA, 'sem CAPTURAS_PASTA');
          // Em 390 a página toda cabe numa janela alta; as folhas ficam na janela de celular (a folha nasce no rodapé).
          const alturaDaJanela = largura === 390 && ['menu', 'observacao', 'repeticoes'].includes(t.tela) ? 844 : altura;
          await abrirModelo(page, { largura, altura: alturaDaJanela, modo, tema, conteudo: t.conteudo() });
          if ('aba' in t) await page.getByRole('tab', { name: t.aba }).click();
          if (t.tela === 'menu') {
            await menuDaLinha(page, 'Supino reto');
          } else if (t.tela === 'observacao') {
            await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Observação para o aluno').click();
            await expect(page.getByRole('dialog', { name: 'Observação para o aluno' })).toBeVisible();
          } else if (t.tela === 'repeticoes') {
            await controle(linhaSimples(page, 'Supino reto'), 'Repetições').click();
            await expect(page.getByRole('option').first()).toBeVisible();
          } else if (modo === 'simples' && t.tela !== 'sessao-vazia') {
            await expect(linhaSimples(page, 'Supino reto')).toBeVisible();
          }
          await capturar(page, `${modo}-${t.tela}-${largura}-${nomeDoTema}`);
        });
      }
    }
  }
}
