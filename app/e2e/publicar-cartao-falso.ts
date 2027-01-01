import { expect, type Page } from '@playwright/test';

import type { DiaDeTreino, PainelAluno, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi, type RespostasApi } from './api-falsa';

/**
 * Cenário do "Publicar na comunidade" do treino concluído (rodada 2 do APK, item 7, 01/12): o "Mandou bem!" de um treino
 * fictício já concluído no servidor com `fotos` fotos e um vídeo (que nunca vai para a comunidade), a comunidade com fotos
 * liberadas e o envio de fotos do mural guardando o corpo de cada envio (para conferir que sai JPEG). Só dados fictícios.
 */
const VERSAO = 't0000000-0000-4000-8000-000000000002';
const SESSAO_ID = 'c0000000-0000-4000-8000-0000000000cc';
export const CONCLUIDO = '/aluno/sessao/sx/concluido?data=2026-10-19';

/** Um JPEG de verdade (gerado no próprio navegador), numa cor por foto, para as miniaturas se distinguirem. */
async function jpeg(page: Page, matiz: number): Promise<Buffer> {
  const base64 = await page.evaluate((h) => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 400;
    const x = c.getContext('2d')!;
    x.fillStyle = `hsl(${h}, 45%, 50%)`;
    x.fillRect(0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, matiz);
  return Buffer.from(base64, 'base64');
}

export async function abrirTreinoConcluido(page: Page, o: { tema?: 'CLARO' | 'ESCURO'; fotos?: number; extras?: RespostasApi } = {}) {
  const fotos = o.fotos ?? 2;
  const jpegs = await Promise.all(Array.from({ length: fotos }, (_, i) => jpeg(page, 20 + i * 70)));
  const doMural = await jpeg(page, 210);
  await page.addInitScript(
    ({ id, tema }) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, movimento: 'REDUZIDO' })),
    { id: ALUNO.id, tema: o.tema ?? 'CLARO' },
  );
  await fixarHoje(page);
  const sx = sessaoFalsa('sx', 'Posterior de coxa', 1, 1);
  sx.exercicios[0] = { ...sx.exercicios[0]!, exercicioId: 'x1', nome: 'Mesa flexora' };
  const base = await sessaoDeAlunoComTreino(page, [sx]);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const execucoes: DiaDeTreino[] = [{
    data: '2026-10-19',
    sessoes: [{
      sessaoUid: 'sx', sessao: 'Posterior de coxa', planoVersaoId: VERSAO,
      exercicios: [{
        exercicioUid: 'sxe1', exercicioId: 'x1', nome: 'Mesa flexora',
        series: [{ id: 'id-1', serieUid: 'sxe1-s1', tipo: 'WORKING', trabalho: true, carga: 40, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null }],
      }],
    }],
  }];
  const midias = [
    ...jpegs.map((b, i) => ({ id: `m0000000-0000-4000-8000-00000000000${i + 1}`, tipo: 'FOTO' as const, ordem: i, tamanho: b.length })),
    { id: 'v0000000-0000-4000-8000-000000000001', tipo: 'VIDEO' as const, ordem: fotos, tamanho: 1000, duracaoSegundos: 10 },
  ];
  const envios: Buffer[] = [];
  let n = 0;
  const api = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': { corpo: { ...painel, marca: { ...painel.marca, corPrimaria: '#C62828' } } },
    'GET /aluno/execucoes': { corpo: execucoes },
    'GET /aluno/sessoes-concluidas': {
      corpo: {
        totalConcluidos: 5,
        sessoes: [{ id: SESSAO_ID, planoVersaoId: VERSAO, sessaoUid: 'sx', data: '2026-10-19', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3120, comentario: null, midias: midias.length }],
      } satisfies SessoesConcluidasResponse,
    },
    'GET /aluno/sessoes-concluidas/{id}/midias': { corpo: { midias } },
    'GET /aluno/sessoes-concluidas/{id}/midias/{m}/arquivo': (p, route) =>
      route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegs[Number(p.caminho.split('/').at(-2)!.slice(-1)) - 1] ?? doMural }),
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: true } },
    'GET /aluno/comunidade/mural': { corpo: { content: [], totalElements: 0 } },
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'POST /aluno/comunidade/mural/fotos': (_p, route) => {
      envios.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      return json(route, { id: `f${++n}` });
    },
    'GET /aluno/comunidade/mural/fotos/{id}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: doMural }),
    'DELETE /aluno/comunidade/mural/fotos/{id}': (_p, route) => route.fulfill({ status: 204 }),
    'POST /aluno/comunidade/mural': (_p, route) => json(route, {
      id: 'novo', autorId: ALUNO.id, autorNome: 'Aluno', autorApelido: null, autorEhAluno: true, autorFotoUrl: null, texto: 'ok', tipo: 'RESULTADO',
      videoUrl: null, capaId: null, fotos: [], enquete: null, respondida: false, fixado: false, criadoEm: '2026-10-19T12:00:00Z', podId: null, podNome: null,
      reacoes: {}, minhasReacoes: [], totalComentarios: 0,
    }),
    ...o.extras,
  });
  await page.goto(CONCLUIDO);
  await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
  // As fotos e o vídeo enviados chegam depois e ficam acima do cartão no celular: empurram os botões, e um clique no meio se perde.
  await expect(page.getByRole('button', { name: /^Apagar / })).toHaveCount(midias.length);
  return { api, envios };
}

export const novaPublicacao = (page: Page) => page.getByRole('dialog', { name: 'Nova publicação' });

/** "Publicar na comunidade" no fim do treino: espera a folha abrir. */
export async function publicarNaComunidade(page: Page) {
  await page.getByRole('button', { name: 'Publicar na comunidade' }).click();
  await expect(novaPublicacao(page)).toBeVisible({ timeout: 15_000 });
}

/** O corpo do envio é um JPEG (a API só aceita JPEG; o PNG do "Baixar" é reencodado antes). */
export const ehJpeg = (b: Buffer) => b.includes(Buffer.from([0xff, 0xd8, 0xff])) && !b.includes(Buffer.from('\x89PNG', 'latin1'));
