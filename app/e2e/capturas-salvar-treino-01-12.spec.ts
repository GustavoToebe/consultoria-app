import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Atualizacao, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * Capturas do "Salvar treino" da rodada 2 do APK (01/12, item 4): o esforço da sessão (sem tocar, 7 e 10) e o "Resultado"
 * com cada opção escolhida, em 390 × 844, escuro e claro. Só roda com `CAPTURAS_PASTA=<pasta>`; grava
 * `salvar-<estado>-390-<tema>.png`. Funciona antes (botões de 0 a 10) e depois (deslizante). Dados fictícios. O mesmo
 * deslizante (`ui/EscalaDeNota`) é a pergunta NOTAS_POR_DIA da atualização: `questionario-notas-por-dia-390-<tema>.png`.
 * Item 6: "Adicionar foto ou vídeo" vazio e com duas fotos, em 360 e 390 (`salvar-midia-<estado>-<largura>-<tema>.png`;
 * o botão da galeria é "Escolher fotos" antes e "Galeria" depois).
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMAS = ['ESCURO', 'CLARO'] as const;

async function abrir(page: Page, tema: typeof TEMAS[number], { largura = 390, fotos = false } = {}) {
  await page.setViewportSize({ width: largura, height: largura === 360 ? 780 : 844 });
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: fotos, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
}

/** Deslizante (depois) pelo teclado; botões de 0 a 10 (antes) pelo toque. */
async function escolherEsforco(page: Page, n: number) {
  const deslizante = page.getByRole('slider', { name: /^Esforço da sessão/ });
  if (await deslizante.count()) {
    await deslizante.focus();
    await deslizante.press('Home');
    for (let i = 0; i < n; i++) await deslizante.press('ArrowRight');
    await deslizante.blur();
  } else {
    await page.getByRole('radio', { name: new RegExp(`^${n} de 10`) }).click();
  }
}

async function capturar(page: Page, alvo: Locator, nome: string, tema: typeof TEMAS[number], largura = 390) {
  await alvo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${PASTA}/salvar-${nome}-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}.png` });
}

for (const tema of TEMAS) {
  test(`esforço sem tocar, 7 e 10 (390, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrir(page, tema);
    const rotulo = page.getByText('Esforço da sessão (opcional)', { exact: true });
    await capturar(page, rotulo, 'esforco-sem-tocar', tema);
    await escolherEsforco(page, 7);
    await capturar(page, rotulo, 'esforco-7', tema);
    await escolherEsforco(page, 10);
    await capturar(page, rotulo, 'esforco-10', tema);
  });

  test(`resultado "Fiz tudo" e "Fiz em parte" (390, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrir(page, tema);
    const tudo = page.getByLabel('Fiz tudo', { exact: true });
    const parte = page.getByLabel('Fiz em parte', { exact: true });
    await tudo.click();
    await expect(tudo).toHaveAttribute('aria-checked', 'true');
    await capturar(page, tudo, 'fiz-tudo', tema);
    await parte.click();
    await expect(parte).toHaveAttribute('aria-checked', 'true');
    await capturar(page, parte, 'fiz-em-parte', tema);
  });
}

/** Atualização aberta com só uma pergunta NOTAS_POR_DIA (o deslizante, um por dia). */
const ATUALIZACAO: Atualizacao = {
  id: null, pastaId: 'f0000000-0000-4000-8000-0000000000d1', alunoId: ALUNO.id, nomeAluno: null, dataAtualizacao: '2026-10-20', fase: 'ABERTA',
  diasParaData: 1, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1,
  questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000d1', questionarioNome: null, respostas: null, enviadaEm: null, feedback: null, versao: null,
  resumo: { diasComTreino: 0, mediaDiasPorSemana: 0, pesoAnterior: null },
  modelo: { formato: 2, instrucoes: ['Instrução fictícia.'], secoes: [{ uid: 's1', titulo: 'Treino', perguntas: [
    { id: 'pos', tipo: 'NOTAS_POR_DIA', rotulo: 'De 0 a 10, como você se sentiu pós-treino nos dias abaixo', obrigatoria: false, dias: [1, 2, 3] },
  ] }] },
};

for (const tema of TEMAS) {
  test(`questionário: NOTAS_POR_DIA com o mesmo deslizante (390, ${tema.toLowerCase()})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fixarHoje(page);
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
    await simularApi(page, {
      ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
      'GET /aluno/atualizacao': { corpo: ATUALIZACAO },
      'GET /aluno/dieta': { corpo: { dieta: null } },
      'GET /aluno/execucoes': { corpo: [] },
    });
    await page.goto('/aluno/atualizacao');
    const dia1 = page.getByRole('slider', { name: /^Dia 1/ });
    await expect(dia1).toBeVisible();
    await dia1.focus();
    await dia1.press('End');
    await dia1.press('ArrowLeft');
    const dia2 = page.getByRole('slider', { name: /^Dia 2/ });
    await dia2.focus();
    await dia2.press('Home');
    await dia2.press('PageUp');
    await dia2.blur();
    await capturar(page, dia2, 'questionario-notas-por-dia', tema);
  });
}

/** JPEG fictício de 480 × 640 com faixas de cor (gerado no navegador), para as miniaturas aparecerem nas capturas. */
async function jpegFicticio(page: Page, matiz: number) {
  const base64 = await page.evaluate((h) => {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 640;
    const x = c.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      x.fillStyle = `hsl(${h + i * 12}, 60%, ${30 + i * 5}%)`;
      x.fillRect(0, i * 80, 480, 80);
    }
    return c.toDataURL('image/jpeg', 0.8).split(',')[1]!;
  }, matiz);
  return { name: `foto-ficticia-${matiz}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

for (const tema of TEMAS) for (const largura of [360, 390]) {
  test(`mídia vazia e com duas fotos (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrir(page, tema, { largura, fotos: true });
    const galeria = page.getByRole('button', { name: /^(Escolher fotos|Galeria)/ });
    await capturar(page, galeria, 'midia-vazia', tema, largura);
    const seletor = page.waitForEvent('filechooser');
    await galeria.click();
    await (await seletor).setFiles(await Promise.all([20, 200].map((h) => jpegFicticio(page, h))));
    await expect(page.getByRole('img', { name: 'Foto 2' })).toBeVisible({ timeout: 20_000 });
    await capturar(page, page.getByRole('img', { name: 'Foto 1' }), 'midia-com-fotos', tema, largura);
  });
}
