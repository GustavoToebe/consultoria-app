import { mkdirSync } from 'node:fs';

import { test, type Page, type Route } from '@playwright/test';

import type { PerfilDaComunidade, PostDoMural } from '../src/api/comunidadeTipos';
import type { MeusDadosResponse } from '../src/api/tipos';
import { MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, simularApi, type RespostasApi, PATENTE_BRONZE } from './api-falsa';
import { muralDaEquipeFalso } from './mural-falso';

/**
 * Capturas dos itens 8, 9 e 10 do lote aluno-telas-01-12 (antes e depois): perfil do colega com foto e redes, publicação com
 * 1 e 3 fotos, o visualizador aberto, Meus dados com o interruptor e Meus dados com o teclado aberto (altura útil menor), em
 * 360 e 390 px, claro e escuro. Só roda com `CAPTURAS_PASTA` (fora do git). Tolerante de propósito: no código de antes o
 * interruptor, o visualizador e as redes não existem, e a captura mostra o que houver. Só dados fictícios; as fotos são
 * desenhos gerados no navegador (paisagem 1200×800, para o recorte 4:5 da lista e a foto inteira do visualizador se notarem).
 */
const PASTA = process.env.CAPTURAS_PASTA;
const ALTURA = 800;
/** Altura útil com o teclado aberto num celular comum (a janela menos o teclado). */
const ALTURA_COM_TECLADO = 430;

const PERFIL: PerfilDaComunidade & { redes?: Record<string, string> } = {
  autorId: 'c1', nome: 'Ana (Aninha)', ehVoce: false, reservado: false, treinosConcluidos: 42, patente: PATENTE_BRONZE,
  conquistas: [], destaques: [{ tipo: 'DEZ_TREINOS', titulo: 'Dez treinos', familia: 'PRESENCA', grau: 1, raridade: 'COMUM' }],
  cor: 'LARANJA', moldura: 'DUPLA', temFoto: true,
  atividade: { diasTreinadosUltimos30: [], ultimasConquistas: [] }, recordes: [],
  redes: { instagram: 'ana.ficticia', tiktok: 'ana.tt', youtube: 'https://www.youtube.com/@canalficticio' },
};

const post = (id: string, texto: string, fotos: string[]): PostDoMural => ({
  id, autorId: 'c1', autorNome: 'Ana (Aninha)', autorApelido: null, autorEhAluno: true, autorFotoUrl: null, texto,
  tipo: 'RESULTADO', videoUrl: null, capaId: null, enquete: null, fotos, respondida: false, fixado: false,
  criadoEm: '2026-11-30T12:00:00-03:00', reacoes: {}, minhasReacoes: [], totalComentarios: 0, podId: null, podNome: null,
});
const POST_UMA = post('p1', 'Treino de hoje concluído.', ['f1']);
const POST_TRES = post('p3', 'Três ângulos da semana.', ['f2', 'f3', 'f4']);

const MEUS_DADOS: MeusDadosResponse = {
  ...MEUS_DADOS_VAZIOS, telefone: '(45) 99999-8888', instagram: 'aluno.ficticio', tiktok: 'aluno.tt', versao: 2,
};

/** Paisagem 1200×800: faixas nas bordas e um círculo no meio, para ver o que o recorte corta. */
async function jpegPaisagem(page: Page, cor: [string, string]): Promise<Buffer> {
  const base64 = await page.evaluate(([a, b]) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d')!;
    const degrade = ctx.createLinearGradient(0, 0, 1200, 800);
    degrade.addColorStop(0, a);
    degrade.addColorStop(1, b);
    ctx.fillStyle = degrade;
    ctx.fillRect(0, 0, 1200, 800);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 0, 120, 800);
    ctx.fillRect(1080, 0, 120, 800);
    ctx.beginPath();
    ctx.arc(600, 400, 220, 0, Math.PI * 2);
    ctx.fill();
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, cor);
  return Buffer.from(base64, 'base64');
}

async function abrirApp(page: Page, tema: 'CLARO' | 'ESCURO', largura: number) {
  await page.setViewportSize({ width: largura, height: ALTURA });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  await page.goto('/aluno');
  const fotos = {
    f1: await jpegPaisagem(page, ['#d9b38c', '#5a7d9a']),
    f2: await jpegPaisagem(page, ['#8cd9b3', '#5a5a9a']),
    f3: await jpegPaisagem(page, ['#d98c8c', '#9a8a5a']),
    f4: await jpegPaisagem(page, ['#b38cd9', '#5a9a7d']),
    perfil: await jpegPaisagem(page, ['#e0c090', '#406080']),
  };
  const rotas: RespostasApi = {
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false } },
    'GET /aluno/comunidade/mural': (p, route: Route) => json(route, muralDaEquipeFalso([POST_UMA, POST_TRES], p)),
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'GET /aluno/comunidade/perfis': { corpo: { itens: [{ autorId: 'c1', nome: 'Ana (Aninha)', patente: PATENTE_BRONZE, temFoto: true }], total: 1 } },
    'GET /aluno/comunidade/perfis/{id}': (_p, route: Route) => json(route, PERFIL),
    'GET /aluno/comunidade/perfis/{id}/foto': (_p, route: Route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: fotos.perfil }),
    'GET /aluno/comunidade/mural/fotos/{id}': (p, route: Route) => {
      const id = p.caminho.split('/').at(-1) as keyof typeof fotos;
      return fotos[id] ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: fotos[id] }) : json(route, erroApi(404, 'Não encontrada.').corpo, 404);
    },
    'GET /aluno/meus-dados': { corpo: MEUS_DADOS },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
  };
  await simularApi(page, { ...(await sessaoDeAluno(page)), ...rotas });
}

const nome = (cena: string, largura: number, tema: string) => `${PASTA}/${cena}-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}.png`;
/** Toca se o controle existir (no código de antes pode não existir); devolve se tocou. */
async function tocarSeExistir(page: Page, rotulo: RegExp | string): Promise<boolean> {
  const alvo = page.getByRole('button', { name: rotulo }).first();
  try {
    await alvo.waitFor({ state: 'visible', timeout: 2500 });
  } catch {
    return false;
  }
  await alvo.click();
  return true;
}

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`capturas aluno-telas-01-12 (${largura}, ${tema})`, async ({ page }) => {
      test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
      test.setTimeout(120_000);
      mkdirSync(PASTA!, { recursive: true });
      await abrirApp(page, tema, largura);

      // Publicações com 1 e 3 fotos (o cartão inteiro de cada uma).
      await page.goto('/aluno/comunidade');
      const cartaoUma = page.getByTestId('cartao').filter({ hasText: POST_UMA.texto });
      await cartaoUma.waitFor();
      await page.waitForTimeout(1200);
      await cartaoUma.screenshot({ path: nome('publicacao-1-foto', largura, tema) });
      const cartaoTres = page.getByTestId('cartao').filter({ hasText: POST_TRES.texto });
      await cartaoTres.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      await cartaoTres.screenshot({ path: nome('publicacao-3-fotos', largura, tema) });

      // Visualizador aberto na segunda foto da publicação de 3.
      if (await tocarSeExistir(page, /^Ver foto 2 de 3/)) {
        await page.waitForTimeout(1200);
        await page.screenshot({ path: nome('visualizador', largura, tema) });
        await page.keyboard.press('Escape');
        // Fechar o visualizador volta a entrada dele no histórico (`history.go(-1)`, assíncrono): o `goto` de baixo, antes do
        // `popstate`, era abortado por essa volta (net::ERR_ABORTED).
        await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
      } else {
        await page.screenshot({ path: nome('visualizador', largura, tema) });
      }

      // Perfil do colega com a foto e (depois) as redes.
      await page.goto('/aluno/comunidade?aba=colegas');
      await page.getByRole('button', { name: 'Ver perfil de Ana (Aninha)' }).click();
      const folha = page.getByRole('dialog', { name: 'Perfil na Comunidade' });
      await folha.getByText('Bronze II', { exact: true }).waitFor();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: nome('perfil-colega', largura, tema) });
      if (await tocarSeExistir(page, /^Ver foto de Ana/)) {
        await page.waitForTimeout(1200);
        await page.screenshot({ path: nome('visualizador-perfil', largura, tema) });
      }

      // Meus dados em edição (com o interruptor, depois).
      await page.goto('/aluno/conta');
      await page.getByRole('button', { name: /^Meus dados/ }).click();
      const detalhe = page.getByRole('dialog', { name: 'Meus dados' });
      await detalhe.getByRole('button', { name: 'Editar', exact: true }).click();
      const instagram = detalhe.getByRole('textbox', { name: 'Instagram: @usuário ou link', exact: true });
      await instagram.waitFor();
      await instagram.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      await page.screenshot({ path: nome('meus-dados-interruptor', largura, tema) });

      // Teclado aberto: a altura útil encolhe com o Instagram focado e mudado (o rodapé "Alterações não salvas" aparece).
      await instagram.fill('aluno.ficticio2');
      await instagram.focus();
      await page.setViewportSize({ width: largura, height: ALTURA_COM_TECLADO });
      await page.waitForTimeout(900);
      await page.screenshot({ path: nome('meus-dados-teclado', largura, tema) });
    });
  }
}
