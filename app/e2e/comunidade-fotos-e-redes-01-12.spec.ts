import { expect, test, type Page, type Route } from '@playwright/test';

import type { PerfilDaComunidade, PostDoMural } from '../src/api/comunidadeTipos';
import type { MeusDadosRequest, MeusDadosResponse } from '../src/api/tipos';
import { MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { erroApi, json, simularApi, type PedidoFalso, type RespostasApi, PATENTE_BRONZE, PATENTE_FERRO } from './api-falsa';
import { muralDaEquipeFalso } from './mural-falso';

/**
 * Itens 8 e 9 do lote aluno-telas-01-12, com a API simulada no formato da V129: as fotos da publicação em 4:5 abrem o
 * visualizador (Esc fecha só ele), a foto do perfil do colega também abre (sem pedir a foto de novo), as redes aparecem no
 * perfil só quando a API as manda (e nunca no reservado), e o interruptor de Meus dados vai no Salvar só quando muda. Só
 * dados fictícios; as fotos são desenhos gerados no navegador.
 */
const PERFIL: PerfilDaComunidade = {
  autorId: 'c1', nome: 'Ana (Aninha)', ehVoce: false, reservado: false, treinosConcluidos: 42, patente: PATENTE_BRONZE,
  conquistas: [], destaques: [], cor: 'AZUL', moldura: 'SIMPLES', temFoto: true,
  atividade: { diasTreinadosUltimos30: [], ultimasConquistas: [] }, recordes: [],
  redes: { instagram: 'ana.ficticia', youtube: 'https://www.youtube.com/@canalficticio' },
};
const SEM_REDES: PerfilDaComunidade = { ...PERFIL, autorId: 'c2', nome: 'Bia Fictícia', temFoto: false, redes: undefined };
const RESERVADO: PerfilDaComunidade = { autorId: 'c3', nome: 'Caio Fictício', ehVoce: false, reservado: true };

const post = (id: string, texto: string, fotos: string[]): PostDoMural => ({
  id, autorId: 'c1', autorNome: 'Ana (Aninha)', autorApelido: null, autorEhAluno: true, autorFotoUrl: null, texto,
  tipo: 'RESULTADO', videoUrl: null, capaId: null, enquete: null, fotos, respondida: false, fixado: false,
  criadoEm: '2026-11-30T12:00:00-03:00', reacoes: {}, minhasReacoes: [], totalComentarios: 0, podId: null, podNome: null,
});

async function jpeg(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#5a7d9a';
    ctx.fillRect(0, 0, 600, 400);
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
  });
  return Buffer.from(base64, 'base64');
}

async function abrir(page: Page, extra: RespostasApi = {}) {
  await page.goto('/aluno');
  const foto = await jpeg(page);
  const mural = [post('p1', 'Treino de hoje concluído.', ['f1']), post('p3', 'Três ângulos da semana.', ['f2', 'f3', 'f4'])];
  const perfis: Record<string, PerfilDaComunidade> = { c1: PERFIL, c2: SEM_REDES, c3: RESERVADO };
  return simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false } },
    'GET /aluno/comunidade/mural': (p: PedidoFalso, route: Route) => json(route, muralDaEquipeFalso(mural, p)),
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'GET /aluno/comunidade/perfis': { corpo: { itens: [
      { autorId: 'c1', nome: PERFIL.nome, patente: PATENTE_BRONZE, temFoto: true },
      { autorId: 'c2', nome: SEM_REDES.nome, patente: PATENTE_BRONZE, temFoto: false },
      { autorId: 'c3', nome: RESERVADO.nome, patente: PATENTE_FERRO, temFoto: false },
    ], total: 3 } },
    'GET /aluno/comunidade/perfis/{id}': (p: PedidoFalso, route: Route) => json(route, perfis[p.caminho.split('/').at(-1)!]),
    'GET /aluno/comunidade/perfis/{id}/foto': (_p, route: Route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: foto }),
    'GET /aluno/comunidade/mural/fotos/{id}': (_p, route: Route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: foto }),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    ...extra,
  });
}

for (const largura of [390, 1280]) {
  test(`fotos da publicação em 4:5 abrem o visualizador; Esc fecha (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas } = await abrir(page);
    await page.goto('/aluno/comunidade?mural=alunos');
    const uma = page.getByRole('button', { name: 'Ver foto da publicação de Ana (Aninha)', exact: true });
    await expect(uma).toBeVisible();
    // Sem medida guardada: 4:5 até 480 px de altura (22/12, a mesma foto do mural da equipe); no PC, cortada pelo centro.
    const caixa = (await uma.boundingBox())!;
    expect(caixa.width / caixa.height).toBeCloseTo(Math.max(0.8, caixa.width / 480), 1);
    expect(caixa.height).toBeLessThanOrEqual(481);

    const segunda = page.getByRole('button', { name: 'Ver foto 2 de 3 da publicação de Ana (Aninha)', exact: true });
    await segunda.scrollIntoViewIfNeeded();
    const c2 = (await segunda.boundingBox())!;
    expect(Math.abs(c2.width / c2.height - 0.8)).toBeLessThan(0.02);
    await segunda.click();
    const visualizador = page.getByRole('dialog', { name: 'Fotos da publicação de Ana (Aninha)' });
    await expect(visualizador).toBeVisible();
    await expect(visualizador.getByText('2 de 3', { exact: true })).toBeVisible();
    await expect(visualizador.getByRole('button', { name: 'Fechar' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(visualizador.getByText('3 de 3', { exact: true })).toBeVisible();
    await expect(visualizador.getByRole('img', { name: 'Foto 3 de 3 da publicação de Ana (Aninha)' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(visualizador).toHaveCount(0);
    await expect(segunda).toBeVisible();
    expect(naoTratadas).toEqual([]);
  });
}

test('perfil do colega: a foto abre sem novo pedido, Esc fecha só o visualizador; redes só quando a API manda', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { pedidos } = await abrir(page);
  await page.goto('/aluno/comunidade?aba=colegas');
  await page.getByRole('button', { name: 'Ver perfil de Ana (Aninha)' }).click();
  const folha = page.getByRole('dialog', { name: 'Perfil na Comunidade' });
  await expect(folha.getByRole('button', { name: 'Abrir Instagram de Ana (Aninha)', exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Abrir YouTube de Ana (Aninha)', exact: true })).toBeVisible();
  const verFoto = folha.getByRole('button', { name: 'Ver foto de Ana (Aninha)', exact: true });
  await expect(verFoto).toBeVisible();
  expect((await verFoto.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await verFoto.click();
  const visualizador = page.getByRole('dialog', { name: 'Foto de Ana (Aninha)' });
  await expect(visualizador).toBeVisible();
  await expect(visualizador.getByRole('button', { name: 'Próxima foto' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(visualizador).toHaveCount(0);
  await expect(folha).toBeVisible();
  // A foto em memória de 1 minuto serve a lista, a folha e o visualizador: um pedido só.
  expect(pedidos.filter((p) => p.caminho === '/aluno/comunidade/perfis/c1/foto')).toHaveLength(1);

  await folha.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Ver perfil de Bia Fictícia' }).click();
  await expect(folha.getByText('Bronze II', { exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: /^Abrir / })).toHaveCount(0);
  await expect(folha.getByRole('button', { name: /^Ver foto/ })).toHaveCount(0);

  await folha.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Ver perfil de Caio Fictício' }).click();
  await expect(folha.getByText('Este aluno reservou o perfil.')).toBeVisible();
  await expect(folha.getByRole('button', { name: /^Abrir / })).toHaveCount(0);
});

test('Meus dados: o interruptor das redes muda o subtítulo e vai no Salvar só quando muda', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const estado: { atual: MeusDadosResponse } = { atual: { ...MEUS_DADOS_VAZIOS, instagram: 'aluno.ficticio', versao: 1 } };
  const { pedidos } = await abrir(page, {
    'GET /aluno/meus-dados': (_p, route: Route) => json(route, estado.atual),
    'PUT /aluno/meus-dados': (p: PedidoFalso, route: Route) => {
      const corpo = p.corpo as MeusDadosRequest;
      estado.atual = {
        ...estado.atual, telefone: corpo.telefone, versao: estado.atual.versao + 1,
        ...(corpo.mostrarRedesNaComunidade === undefined ? {} : { mostrarRedesNaComunidade: corpo.mostrarRedesNaComunidade }),
      };
      return json(route, estado.atual);
    },
  });
  await page.goto('/aluno/conta');
  await page.getByRole('button', { name: /^Meus dados/ }).click();
  const folha = page.getByRole('dialog', { name: 'Meus dados' });
  await expect(folha.getByText('Só a sua consultoria vê.')).toBeVisible();
  await folha.getByRole('button', { name: 'Editar', exact: true }).click();
  const chave = folha.getByRole('switch', { name: 'Mostrar minhas redes no meu perfil na Comunidade' });
  await expect(chave).not.toBeChecked();
  await chave.click();
  await expect(chave).toBeChecked();
  await expect(folha.getByText('A sua consultoria e os colegas da Comunidade veem.')).toBeVisible();
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Seus dados foram salvos.')).toBeVisible();
  await expect(folha.getByText('A sua consultoria e os colegas da Comunidade veem.')).toBeVisible();

  // Mudar só o telefone: o campo das redes não vai (o PUT mantém o ausente).
  await folha.getByRole('button', { name: 'Editar', exact: true }).click();
  await folha.getByRole('textbox', { name: /^Telefone/ }).fill('(45) 98888-7777');
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Seus dados foram salvos.').first()).toBeVisible();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/aluno/meus-dados').length).toBe(2);
  const [primeiro, segundo] = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/aluno/meus-dados').map((p) => p.corpo as Record<string, unknown>);
  expect(primeiro.mostrarRedesNaComunidade).toBe(true);
  expect('mostrarRedesNaComunidade' in segundo).toBe(false);
});
