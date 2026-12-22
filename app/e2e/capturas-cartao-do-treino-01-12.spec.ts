import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { DiaDeTreino, ExercicioPlano, PainelAluno, Serie, Sessao, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino } from './aluno';
import { ALUNO, sessao, simularApi } from './api-falsa';

/**
 * Capturas do cartão do treino concluído: o PNG EXPORTADO de verdade (o "Baixar imagem" do "Mandou bem!", 1080 de largura)
 * nos quatro layouts de 21/12 e nos dois formatos, com 2, 6 e 8 exercícios, sem foto (cor da marca e claro) e com foto
 * clara e escura. Séries de tipos variados e o treino salvo como "Fiz em parte" (resultado PARCIAL). O cartão tem cores
 * fixas (é uma imagem): não muda com o tema do app. Só roda com `CAPTURAS_PASTA=<pasta>`; `CAPTURAS_FOTO=<jpg>` põe também
 * uma foto do disco. Grava `cartao-<n>-<layout>-<fundo>-<9x16|4x5>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só gera capturas com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const VERSAO = 't0000000-0000-4000-8000-000000000002';
const SESSAO_ID = 'c0000000-0000-4000-8000-0000000000bb';
const CONCLUIDO = '/aluno/sessao/sx/concluido?data=2026-10-19';

type Tipo = 'WARM_UP' | 'FEEDER' | 'WORKING' | 'BACK_OFF' | 'TOP_SET';
/** Um exercício fictício: as séries do plano (tipo e se foi marcada hoje). */
interface Ex { nome: string; series: [Tipo, boolean][] }

const W: [Tipo, boolean] = ['WORKING', true];
const TREINO_6: Ex[] = [
  { nome: 'Cadeira flexora', series: [['WARM_UP', true], ['FEEDER', true], ['FEEDER', true], W, W, W] },
  { nome: 'Mesa flexora', series: [['FEEDER', true], W, W, ['BACK_OFF', true]] },
  { nome: 'Stiff com halteres', series: [W] },
  // "Fiz em parte": o plano tem 4 séries e só 2 foram marcadas.
  { nome: 'Elevação pélvica na máquina com pausa no topo', series: [['WARM_UP', true], W, ['WORKING', false], ['BACK_OFF', false]] },
  { nome: 'Agachamento livre', series: [['WARM_UP', true], ['WARM_UP', true], ['FEEDER', true], ['TOP_SET', true], W, W, ['BACK_OFF', true]] },
  { nome: 'Leg press 45°', series: [['FEEDER', true], W, W, W] },
];
const TREINO_8: Ex[] = [
  ...TREINO_6,
  { nome: 'Cadeira extensora', series: [W, W, ['BACK_OFF', true], ['BACK_OFF', true]] },
  { nome: 'Panturrilha em pé', series: [W, W, W, ['WORKING', false]] },
];

function exercicio(e: Ex, i: number): ExercicioPlano {
  const uid = `sxe${i + 1}`;
  const series: Serie[] = e.series.map(([tipo], n) => ({
    uid: `${uid}-s${n + 1}`, tipo, repsMin: 8, repsMax: 10, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null,
  }));
  return { uid, exercicioId: `x${i + 1}`, nome: e.nome, modalidade: null, videoUrl: null, observacao: null, progressao: false, unidade: 'kg', series };
}

async function abrir(page: Page, treino: Ex[]) {
  await page.addInitScript(({ id }) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO', movimento: 'REDUZIDO' })), { id: ALUNO.id });
  await fixarHoje(page);
  const sx: Sessao = { uid: 'sx', nome: 'Posterior e pernas', diaSemana: 1, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, exercicios: treino.map(exercicio), grupos: [] };
  const base = await sessaoDeAlunoComTreino(page, [sx]);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const execucoes: DiaDeTreino[] = [{
    data: '2026-10-19',
    sessoes: [{
      sessaoUid: 'sx', sessao: sx.nome, planoVersaoId: VERSAO,
      exercicios: treino.map((e, i) => ({
        exercicioUid: `sxe${i + 1}`, exercicioId: `x${i + 1}`, nome: e.nome,
        series: e.series.flatMap(([tipo, feita], n) => (feita
          ? [{ id: `id-sxe${i + 1}-s${n + 1}`, serieUid: `sxe${i + 1}-s${n + 1}`, tipo, trabalho: tipo === 'WORKING', carga: 40, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null }]
          : [])),
      })),
    }],
  }];
  await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': { corpo: { ...painel, marca: { ...painel.marca, corPrimaria: '#C62828' } } },
    'GET /aluno/execucoes': { corpo: execucoes },
    'GET /aluno/sessoes-concluidas': {
      corpo: {
        totalConcluidos: 12,
        sessoes: [{ id: SESSAO_ID, planoVersaoId: VERSAO, sessaoUid: 'sx', data: '2026-10-19', concluida: true, resultado: 'PARCIAL', duracaoSegundos: 3900, comentario: null }],
      } satisfies SessoesConcluidasResponse,
    },
  });
  await page.goto(CONCLUIDO);
  await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
}

const LAYOUTS = [['Clássico', 'classico'], ['Lista do treino', 'lista'], ['Melhores séries', 'melhores'], ['Semana', 'semana']] as const;
const FORMATOS = [['Stories 9:16', '9x16'], ['Feed 4:5', '4x5']] as const;

/** Uma foto lisa, clara ou escura (o pior caso do contraste do texto). */
async function fotoLisa(page: Page, cor: string): Promise<Buffer> {
  const base64 = await page.evaluate((c) => {
    const quadro = document.createElement('canvas');
    quadro.width = 720;
    quadro.height = 1280;
    const x = quadro.getContext('2d')!;
    x.fillStyle = c;
    x.fillRect(0, 0, 720, 1280);
    return quadro.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, cor);
  return Buffer.from(base64, 'base64');
}

for (const [treino, n] of [[TREINO_6.slice(0, 2), 2], [TREINO_6, 6], [TREINO_8, 8]] as const) {
  test(`cartão exportado: treino de ${n} exercícios, cada layout, formato e fundo`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 900 });
    await abrir(page, [...treino]);
    mkdirSync(PASTA!, { recursive: true });
    const cartao = page.getByRole('img', { name: /^Cartão do treino/ });
    const gravar = async (fundo: string) => {
      for (const [formato, sufixo] of FORMATOS) {
        await page.getByRole('radio', { name: formato }).click();
        for (const [rotulo, id] of LAYOUTS) {
          await page.getByRole('radio', { name: rotulo, exact: true }).click();
          await expect(cartao).toHaveAttribute('aria-label', new RegExp(`layout ${rotulo}, .*${formato}`));
          const baixando = page.waitForEvent('download');
          await page.getByRole('button', { name: 'Baixar imagem' }).click();
          writeFileSync(path.join(PASTA!, `cartao-${n}-${id}-${fundo}-${sufixo}.png`), readFileSync((await (await baixando).path())!));
        }
      }
    };
    await gravar('marca');
    await page.getByRole('tab', { name: /: Claro$/ }).click();
    await gravar('claro');
    const fotos: [string, Buffer][] = [['foto-clara', await fotoLisa(page, '#FFFFFF')], ['foto-escura', await fotoLisa(page, '#202020')]];
    if (process.env.CAPTURAS_FOTO) fotos.push(['foto', readFileSync(process.env.CAPTURAS_FOTO)]);
    for (const [nome, buffer] of fotos) {
      const seletor = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: /^(Usar minha|Trocar) foto$/ }).click();
      const antes = await cartao.locator('image').count() ? await cartao.locator('image').first().getAttribute('href') : null;
      await (await seletor).setFiles({ name: 'ficticia.jpg', mimeType: 'image/jpeg', buffer });
      await expect(cartao).toHaveAttribute('aria-label', /fundo Com foto/);
      await expect(cartao.locator('image').first()).not.toHaveAttribute('href', antes ?? '');
      await gravar(nome);
    }
  });
}
