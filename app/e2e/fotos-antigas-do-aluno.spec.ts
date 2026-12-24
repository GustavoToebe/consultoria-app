import { writeFileSync, utimesSync } from 'node:fs';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, FotoDaLinha, RegistroPeso } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, json, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { blocoExif } from './exif-ficticio';
import { pngDeCor } from './imagens-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * Fotos antigas do aluno (docs/planos/fotos-antigas-do-aluno-21-12.md, V171): na ficha, aba Evolução, "Adicionar fotos
 * antigas" escolhe várias da galeria, pede data e posição de cada uma, sobe uma por vez (a que falha fica na lista com o
 * motivo e as enviadas não se perdem) e "Remover", no "…" da foto, tira a foto antiga. Desde 22/12 as fotos vêm agrupadas pelo dia
 * lido do original no aparelho (o que sobe não tem EXIF), cada dia com um peso opcional. Sem a permissão o botão não existe. API
 * falsa, só quadrados coloridos, sem pessoa.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const DO_ALUNO: FotoDaLinha = { fotoId: 'f0', origem: 'ATUALIZACAO', origemId: 'u0', data: '2026-10-10', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 80 };
const PERMISSOES = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'FOTO_HISTORICA_ALTERAR'];

// O que a ficha pede por conta própria (foto do cabeçalho e a pré-carga das outras abas), que não é assunto deste spec.
const DA_FICHA = {
  [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
  [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
  [`GET /alunos/${ALUNO_ID}/atualizacao`]: erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
  [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [] },
  [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 24, atualizacoes: 0, series: [] } },
};

/** JPEG fictício gerado no navegador (um quadrado de uma cor, sem pessoa nenhuma). */
async function jpegFicticio(page: Page, cor: string): Promise<Buffer> {
  const base64 = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, cor);
  return Buffer.from(base64, 'base64');
}

/** O campo "Posição" da foto N (dentro da folha ou do grupo de um dia). */
const posicaoDa = (onde: Locator, numero: number) => onde.getByRole('button', { name: new RegExp(`^Posição da foto ${numero}:`) });
async function escolherPosicao(page: Page, campo: Locator, posicao: string) {
  await campo.click();
  await page.getByRole('option', { name: posicao, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(campo).toHaveAccessibleName(new RegExp(`: ${posicao}\\. Escolher\\.$`));
}

for (const largura of [390, 1280]) {
  test(`treinador adiciona fotos antigas com data e posição, a que falha fica na lista e depois remove (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const linha: FotoDaLinha[] = [DO_ALUNO];
    let envios = 0;
    const removidas: string[] = [];
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      ...DA_FICHA,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
      [`GET /alunos/${ALUNO_ID}/fotos`]: (_p, route) => json(route, linha),
      'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [90, 125, 154]) }),
      [`GET /alunos/${ALUNO_ID}/fotos/historicas/{fotoId}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [154, 125, 90]) }),
      [`POST /alunos/${ALUNO_ID}/fotos/historicas`]: (pedido, route) => {
        envios += 1;
        // A segunda tentativa cai (bucket fora do ar); as outras entram na linha do tempo com a data e a posição enviadas.
        if (envios === 2) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify(erroApi(503, 'Fotos ainda não disponíveis.', 'FOTOS_INDISPONIVEIS').corpo) });
        const texto = String(pedido.corpo);
        const data = /name="data"\r\n\r\n([0-9-]+)/.exec(texto)?.[1] ?? '';
        const posicao = /name="posicao"\r\n\r\n([A-Z_]+)/.exec(texto)?.[1] ?? '';
        linha.push({
          fotoId: `h${envios}`, origem: 'HISTORICO', origemId: `h${envios}`, data, perguntaId: `historica-${posicao.toLowerCase()}`,
          posicao: posicao === 'FRENTE' ? 'Frente' : 'Costas', ordem: 0, pesoKg: null,
        });
        return json(route, { id: `h${envios}` });
      },
      [`DELETE /alunos/${ALUNO_ID}/fotos/historicas/{fotoId}`]: (pedido, route) => {
        removidas.push(pedido.caminho.split('/').pop() ?? '');
        return route.fulfill({ status: 204 });
      },
    });

    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
    await page.getByRole('button', { name: 'Adicionar fotos antigas' }).click();
    const folha = page.getByRole('dialog', { name: 'Adicionar fotos antigas' });
    await expect(folha).toBeVisible();

    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher fotos' }).click()]);
    // Arquivos no disco, com a data de modificação escolhida: é ela que a folha sugere como data da foto (F4 do plano).
    const arquivo = async (nome: string, cor: string, modificadoEm: string) => {
      const caminho = testInfo.outputPath(nome);
      writeFileSync(caminho, await jpegFicticio(page, cor));
      utimesSync(caminho, new Date(modificadoEm), new Date(modificadoEm));
      return caminho;
    };
    await seletor.setFiles([await arquivo('antiga-1.jpg', '#5a7d9a', '2023-02-10T12:00:00-03:00'), await arquivo('antiga-2.jpg', '#9a7d5a', '2023-07-20T12:00:00-03:00')]);
    await expect(folha.getByText('Aguardando envio')).toHaveCount(2);

    const datas = folha.getByRole('textbox', { name: 'Data das fotos' });
    await expect(datas.nth(0)).toHaveValue('10/02/2023');
    await expect(datas.nth(1)).toHaveValue('20/07/2023');

    // Sem data (apagada a sugestão) nem posição, nada sobe e cada foto mostra o que falta.
    await datas.nth(0).fill('');
    await datas.nth(1).fill('');
    await folha.getByRole('button', { name: 'Enviar 2 fotos' }).click();
    await expect(folha.getByText('Falta a data', { exact: true })).toHaveCount(2);
    await expect(folha.getByText('Escolha a posição.', { exact: true })).toHaveCount(2);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'))).toHaveLength(0);

    await datas.nth(0).fill('01/03/2024');
    await datas.nth(1).fill('15/06/2024');
    await escolherPosicao(page, posicaoDa(folha, 1).nth(0), 'Frente');
    await escolherPosicao(page, posicaoDa(folha, 1).nth(1), 'Costas');
    await folha.getByRole('button', { name: 'Enviar 2 fotos' }).click();

    // A primeira entrou; a segunda caiu, ficou na lista com o motivo e a folha continua aberta.
    await expect(page.getByText('1 de 2 fotos enviadas.')).toBeVisible();
    await expect(folha.getByText('Não enviada')).toBeVisible();
    await expect(folha.getByText('Fotos ainda não disponíveis.')).toBeVisible();
    await expect(folha.getByText('Enviada', { exact: true })).toBeVisible();
    const primeiro = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'));
    expect(String(primeiro?.corpo)).toContain('2024-03-01');
    expect(String(primeiro?.corpo)).toContain('FRENTE');

    // Tentar de novo sobe só a que falhou, sem repetir a que já entrou.
    await folha.getByRole('button', { name: 'Enviar 1 foto' }).click();
    await expect(page.getByRole('dialog', { name: 'Adicionar fotos antigas' })).toHaveCount(0);
    expect(envios).toBe(3);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'))).toHaveLength(3);

    // Um bloco por data, com a origem; cada foto antiga pode ser removida pelo "…" (com confirmação).
    const bloco = page.getByRole('group', { name: 'Fotos de 01/03/2024' });
    await expect(bloco.getByText('Adicionada pela equipe', { exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Fotos de 15/06/2024' })).toBeVisible();
    await page.getByRole('button', { name: 'Mais ações da foto: Frente, 01/03/2024' }).click();
    await page.getByRole('dialog', { name: 'Frente, 01/03/2024' }).getByRole('button', { name: 'Remover foto' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Remover esta foto antiga?' })).toBeVisible();
    await page.getByRole('button', { name: 'Remover foto', exact: true }).click();
    await expect.poll(() => removidas).toEqual(['h1']);
    // A foto que o aluno mesmo enviou não tem o "…".
    await expect(page.getByRole('button', { name: 'Mais ações da foto: Frente, 10/10/2026' })).toHaveCount(0);

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem a permissão de fotos antigas o botão não aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { naoTratadas } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [DO_ALUNO] },
    'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [90, 125, 154]) }),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await expect(page.getByRole('tab', { name: 'Comparar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adicionar fotos antigas' })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
});

/** JPEG com um bloco EXIF fictício (data e uma marca no lugar do GPS) logo depois do início do arquivo. */
function comExif(jpeg: Buffer, data: string): Buffer {
  const exif = Buffer.concat([Buffer.from(blocoExif(data)), Buffer.from(MARCA_DO_LOCAL)]);
  const app1 = Buffer.from([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 255]);
  return Buffer.concat([jpeg.subarray(0, 2), app1, exif, jpeg.subarray(2)]);
}
const MARCA_DO_LOCAL = 'LOCAL-FICTICIO-DO-GPS';

/** Peso registrado: o do dia 05/05/2023 é do aluno; o de 10/10/2026, da equipe. */
const PESOS = (): RegistroPeso[] => [
  { id: 'p1', data: '2023-05-05', pesoKg: 91, variacao: null, observacao: null, registradoPeloAluno: true },
  { id: 'p2', data: '2026-10-10', pesoKg: 80, variacao: -11, observacao: 'em jejum', registradoPeloAluno: false },
];

async function abrirComPesos(page: Page, largura: number, fotos: FotoDaLinha[], pesos: RegistroPeso[]) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const corpos: Buffer[] = [];
  const comPeso = () => fotos.map((f) => ({ ...f, pesoKg: pesos.find((p) => p.data === f.data)?.pesoKg ?? null }));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: (_p, route) => json(route, comPeso()),
    [`GET /alunos/${ALUNO_ID}/pesos`]: (_p, route) => json(route, [...pesos].sort((a, b) => a.data.localeCompare(b.data))),
    [`POST /alunos/${ALUNO_ID}/pesos`]: (pedido, route) => {
      const { data, pesoKg, observacao } = pedido.corpo as { data: string; pesoKg: number; observacao: string | null };
      if (pesos.some((p) => p.data === data && p.registradoPeloAluno)) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify(erroApi(409, 'O aluno informou o peso deste dia.', 'PESO_DO_ALUNO').corpo) });
      }
      pesos.splice(0, pesos.length, ...pesos.filter((p) => p.data !== data), { id: `n-${data}`, data, pesoKg, variacao: null, observacao, registradoPeloAluno: false });
      return json(route, pesos);
    },
    'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [90, 125, 154]) }),
    [`GET /alunos/${ALUNO_ID}/fotos/historicas/{fotoId}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [154, 125, 90]) }),
    [`POST /alunos/${ALUNO_ID}/fotos/historicas`]: (_pedido, route) => {
      const corpo = route.request().postDataBuffer() ?? Buffer.alloc(0);
      corpos.push(corpo);
      const campo = (nome: string) => new RegExp(`name="${nome}"\\r\\n\\r\\n([^\\r]+)`).exec(corpo.toString('latin1'))?.[1] ?? '';
      const id = `h${corpos.length}`;
      fotos.push({ fotoId: id, origem: 'HISTORICO', origemId: id, data: campo('data'), perguntaId: 'historica', posicao: campo('posicao') === 'FRENTE' ? 'Frente' : 'Costas', ordem: 0, pesoKg: null });
      return json(route, { id });
    },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await expect(page.getByRole('heading', { name: 'Fotos', exact: true })).toBeVisible();
  return { ...api, corpos };
}

for (const largura of [390, 1280]) {
  test(`data lida da foto no aparelho, um peso por dia e nada de EXIF no envio (${largura}px)`, async ({ page }) => {
    const { corpos, pedidos, errosDaPagina } = await abrirComPesos(page, largura, [], PESOS());
    await expect(page.getByText('Nenhuma foto ainda', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Adicionar fotos antigas' }).click();
    const folha = page.getByRole('dialog', { name: 'Adicionar fotos antigas' });
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher fotos' }).click()]);
    const foto = async (nome: string, data: string) => ({ name: nome, mimeType: 'image/jpeg', buffer: comExif(await jpegFicticio(page, '#5a7d9a'), data) });
    await seletor.setFiles([await foto('a.jpg', '2024:03:01 10:00:00'), await foto('b.jpg', '2024:03:01 10:01:00'), await foto('c.jpg', '2023:05:05 08:00:00')]);

    // Duas do mesmo dia dividem a data e o peso; a do dia em que o aluno informou o peso vem preenchida e só de leitura.
    const marco = folha.getByRole('group', { name: 'Fotos de 01/03/2024' });
    const maio = folha.getByRole('group', { name: 'Fotos de 05/05/2023' });
    await expect(marco.getByText('Aguardando envio')).toHaveCount(2);
    await expect(marco.getByText('Data lida da foto.')).toBeVisible();
    await expect(maio.getByText('91,0')).toBeVisible();
    await expect(maio.getByText('Informado pelo aluno')).toBeVisible();
    await expect(maio.getByRole('textbox', { name: /^Peso neste dia/ })).toHaveCount(0);

    const peso = marco.getByRole('textbox', { name: /^Peso neste dia/ });
    await peso.fill('824');
    await expect(marco.getByText('Confira o peso: de 20 a 400 kg.')).toBeVisible();
    await folha.getByRole('button', { name: 'Enviar 3 fotos' }).click();
    expect(corpos).toHaveLength(0);
    await expect(peso).toBeFocused();
    await peso.fill('82,4');
    await escolherPosicao(page, posicaoDa(marco, 1), 'Frente');
    await escolherPosicao(page, posicaoDa(marco, 2), 'Costas');
    await escolherPosicao(page, posicaoDa(maio, 1), 'Frente');
    await page.screenshot({ path: `test-results/evolucao/fotos-janela-${largura}.png` });
    await folha.getByRole('button', { name: 'Enviar 3 fotos' }).click();
    await expect(folha).toHaveCount(0);

    expect(corpos).toHaveLength(3);
    for (const corpo of corpos) {
      const texto = corpo.toString('latin1');
      expect(texto).not.toContain('Exif');
      expect(texto).not.toContain(MARCA_DO_LOCAL);
      expect(texto).not.toMatch(/filename="[abc]\.jpg"/);
    }
    // Um registro de peso só, o do dia que não tinha.
    const pesos = pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/pesos'));
    expect(pesos.map((p) => p.corpo)).toEqual([{ data: '2024-03-01', pesoKg: 82.4, observacao: null }]);
    await expect(page.getByRole('group', { name: 'Fotos de 01/03/2024' }).getByText('82,4 kg')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Fotos de 01/03/2024' }).getByText('−8,6 kg')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`"+ Peso" numa data antiga aparece na lista, em Comparar e no cartão Peso, e o peso atual não muda (${largura}px)`, async ({ page }) => {
    const fotos: FotoDaLinha[] = [
      DO_ALUNO,
      { ...DO_ALUNO, fotoId: 'f1', origemId: 'u1', data: '2026-09-01' },
      { ...DO_ALUNO, fotoId: 'f2', origem: 'HISTORICO', origemId: 'f2', data: '2023-05-05' },
    ];
    const { pedidos, errosDaPagina } = await abrirComPesos(page, largura, fotos, PESOS());
    // O do aluno não se edita; o da equipe sim; a data sem peso oferece "+ Peso".
    await expect(page.getByRole('group', { name: 'Fotos de 05/05/2023' }).getByText('91,0 kg')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Editar o peso de 05/05/2023' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar o peso de 10/10/2026' })).toBeVisible();
    await page.getByRole('group', { name: 'Fotos de 10/10/2026' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/evolucao/fotos-lista-${largura}.png` });
    await page.getByRole('button', { name: 'Peso: adicionar em 01/09/2026' }).click();
    const folha = page.getByRole('dialog', { name: 'Peso em 01/09/2026' });
    const salvar = folha.getByRole('button', { name: 'Salvar peso' });
    await expect(salvar).toBeDisabled();
    await folha.getByRole('textbox', { name: /^Peso neste dia/ }).fill('82.4');
    await salvar.click();
    await expect(folha).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/pesos')).map((p) => p.corpo)).toEqual([{ data: '2026-09-01', pesoKg: 82.4, observacao: null }]);
    await expect(page.getByRole('group', { name: 'Fotos de 01/09/2026' }).getByText('82,4 kg')).toBeVisible();
    // O cartão Peso lê o mesmo registro e o mais recente continua o de 10/10.
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Peso', exact: true }) }).first();
    await expect(cartao.getByText(/82,4/).first()).toBeVisible();
    await page.getByRole('tab', { name: 'Comparar', exact: true }).click();
    // Datas de anos diferentes: os chips levam o ano.
    for (const d of ['01/09/2026', '10/10/2026']) await page.getByRole('button', { name: d, exact: true }).click();
    await expect(page.getByRole('group', { name: 'Prévia da comparação' }).getByText('82,4 kg')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`filtros das fotos: data, peso e posição, sozinhos e juntos, na Lista e em Comparar (${largura}px)`, async ({ page }) => {
    const fotos: FotoDaLinha[] = [
      DO_ALUNO, { ...DO_ALUNO, fotoId: 'f1', perguntaId: 'costas', posicao: 'Costas', ordem: 1 },
      { ...DO_ALUNO, fotoId: 'f2', origemId: 'u1', data: '2026-09-01' },
      { ...DO_ALUNO, fotoId: 'f3', origem: 'HISTORICO', origemId: 'f3', data: '2023-05-05' },
    ];
    const { errosDaPagina } = await abrirComPesos(page, largura, fotos, PESOS());
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Fotos', exact: true }) }).first();
    const painel = page.getByRole('dialog', { name: 'Filtros das fotos' });
    const abrir = () => cartao.getByRole('button', { name: /^Filtros, / }).click();
    const aplicar = () => painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect(cartao.getByText('3 datas · 4 fotos')).toBeVisible();
    await expect(cartao.getByLabel(/^Período: Desde o primeiro registro/)).toBeVisible();

    await abrir();
    await expect(painel.getByText('Menor peso: 80,0 kg')).toBeVisible();
    await expect(painel.getByText('Maior peso: 91,0 kg')).toBeVisible();
    await painel.getByRole('textbox', { name: /^Peso até/ }).fill('85');
    await aplicar();
    await expect(cartao.getByText('1 data sem peso não aparece')).toBeVisible();
    await expect(cartao.getByText('1 data · 2 fotos')).toBeVisible();

    await abrir();
    await painel.getByRole('radio', { name: 'Costas', exact: true }).click();
    await painel.getByRole('radio', { name: '3 meses', exact: true }).click();
    await aplicar();
    await expect(cartao.getByText('1 data · 1 foto', { exact: true })).toBeVisible();
    // O chip da data entra no lugar do "Desde o primeiro registro".
    await expect(cartao.getByLabel(/^Período: Desde o primeiro registro/)).toHaveCount(0);
    await cartao.getByRole('tab', { name: 'Comparar', exact: true }).click();
    await expect(cartao.getByText('1 data · 1 foto', { exact: true })).toBeVisible();
    await expect(cartao.getByRole('button', { name: 'Frente', exact: true })).toHaveCount(0);

    await abrir();
    await painel.getByRole('radio', { name: 'Livre', exact: true }).click();
    await aplicar();
    await expect(cartao.getByText('Nenhuma foto com estes filtros')).toBeVisible();
    await page.screenshot({ path: `test-results/evolucao/fotos-vazio-do-filtro-${largura}.png` });
    // A barra e o vazio têm o mesmo atalho; aqui vale o do vazio.
    await cartao.getByRole('button', { name: 'Limpar filtros' }).last().click();
    await expect(cartao.getByText('3 datas · 4 fotos')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, tema] of [[360, 'CLARO'], [390, 'ESCURO'], [430, 'CLARO'], [1280, 'ESCURO'], [1366, 'CLARO'], [1920, 'ESCURO'], [2560, 'CLARO'], [3440, 'CLARO']] as const) {
  test(`guarda das fotos em ${largura}px: blocos em duas colunas só quando cabem três fotos em cada, sem rolagem lateral`, async ({ page }) => {
    await page.addInitScript(([id, prefs]) => { try { localStorage.setItem(`treinos:${id}:preferencias`, prefs); } catch { /* quadro sem armazenamento */ } },
      [TREINADOR.id, JSON.stringify({ tema, graficos: true })] as const);
    const posicoes = ['Frente', 'Costas', 'Lado direito', 'Lado esquerdo'];
    const fotos: FotoDaLinha[] = ['2026-10-10', '2026-09-01', '2023-05-05'].flatMap((data, d) => posicoes.slice(d).map((posicao, i) => (
      { ...DO_ALUNO, fotoId: `${data}-${i}`, origem: d === 2 ? 'HISTORICO' as const : DO_ALUNO.origem, origemId: d === 2 ? `h${i}` : `u${d}`, data, perguntaId: posicao, posicao, ordem: i })));
    const { errosDaPagina } = await abrirComPesos(page, largura, fotos, PESOS());
    const blocos = page.getByTestId('bloco-de-fotos');
    await expect(blocos).toHaveCount(3);
    await blocos.first().scrollIntoViewIfNeeded();
    const [a, b] = [await caixaParada(blocos.nth(0)), await caixaParada(blocos.nth(1))];
    if (!a || !b) throw new Error('sem os blocos');
    if (Math.abs(a.y - b.y) <= 1) expect(Math.min(a.width, b.width)).toBeGreaterThanOrEqual(3 * 180);
    else expect(b.y).toBeGreaterThanOrEqual(a.y + a.height + 32);
    expect(Math.abs(a.y - b.y) <= 1).toBe(largura === 1920 || largura === 3440); // em 2560 a aba já está em duas pilhas
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/evolucao/fotos-guarda-${largura}-${tema}.png` });
    expect(errosDaPagina).toEqual([]);
  });
}

test('aluno sem nenhum peso: o filtro diz isso e o resto funciona', async ({ page }) => {
  const { errosDaPagina } = await abrirComPesos(page, 1280, [DO_ALUNO], []);
  const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Fotos', exact: true }) }).first();
  await cartao.getByRole('button', { name: /^Filtros, / }).click();
  await expect(page.getByRole('dialog', { name: 'Filtros das fotos' }).getByText('Este aluno ainda não tem peso registrado.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('o aluno informou o peso do dia enquanto a tela estava aberta: a API recusa, a mensagem aparece e nada é sobrescrito', async ({ page }) => {
  const pesos = PESOS();
  const { errosDaPagina } = await abrirComPesos(page, 1280, [{ ...DO_ALUNO, fotoId: 'f1', data: '2026-09-01' }], pesos);
  await page.getByRole('button', { name: 'Peso: adicionar em 01/09/2026' }).click();
  pesos.push({ id: 'p3', data: '2026-09-01', pesoKg: 81, variacao: null, observacao: null, registradoPeloAluno: true });
  const folha = page.getByRole('dialog', { name: 'Peso em 01/09/2026' });
  await folha.getByRole('textbox', { name: /^Peso neste dia/ }).fill('82,4');
  await folha.getByRole('button', { name: 'Salvar peso' }).click();
  await expect(folha.getByText('O aluno informou o peso deste dia.')).toBeVisible();
  expect(pesos.find((p) => p.data === '2026-09-01')?.pesoKg).toBe(81);
  expect(errosDaPagina).toEqual([]);
});

/** Abre a janela e devolve como pôr fotos de um dia (pelo botão da área ou, depois, pelo "Adicionar mais"). */
async function abrirJanela(page: Page) {
  await page.getByRole('button', { name: 'Adicionar fotos antigas' }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar fotos antigas' });
  const adicionar = async (dia: string, quantas = 1) => {
    const buffer = comExif(await jpegFicticio(page, '#5a7d9a'), `${dia} 10:00:00`);
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: /^(Escolher fotos|Adicionar mais fotos)$/ }).click()]);
    const antes = await folha.getByTestId('cartao-da-foto-antiga').count();
    await seletor.setFiles(Array.from({ length: quantas }, (_, i) => ({ name: `f${antes + i}.jpg`, mimeType: 'image/jpeg', buffer })));
    await expect(folha.getByTestId('cartao-da-foto-antiga')).toHaveCount(antes + quantas);
  };
  return { folha, adicionar };
}
const caixa = async (l: Locator) => (await l.boundingBox())!;

for (const largura of [390, 1280]) {
  test(`posição: a lista abre inteira por cima da janela, Esc fecha só ela, e vale a última escolha (${largura}px)`, async ({ page }) => {
    const { corpos, errosDaPagina } = await abrirComPesos(page, largura, [], PESOS());
    const { folha, adicionar } = await abrirJanela(page);
    await adicionar('2024:03:01');
    const campo = posicaoDa(folha, 1);
    await expect(campo).toHaveAccessibleName('Posição da foto 1: Escolher.');
    const cartao = folha.getByTestId('cartao-da-foto-antiga');
    const antes = await caixa(cartao);

    await campo.click();
    const opcoes = page.getByRole('option');
    await expect(opcoes).toHaveText(['Frente', 'Costas', 'Lado direito', 'Lado esquerdo', 'Livre']);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    for (const opcao of await opcoes.all()) {
      await expect(opcao).toBeInViewport({ ratio: 1 });
      // Nada por cima: o ponto do meio é da própria opção.
      expect(await opcao.evaluate((no) => { const r = no.getBoundingClientRect(); return no.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
    }
    await page.screenshot({ path: `test-results/evolucao/fotos-posicao-${largura}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(folha).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(campo).toBeFocused();

    await escolherPosicao(page, campo, 'Frente');
    await escolherPosicao(page, campo, 'Lado direito');
    await campo.click();
    await expect(page.getByRole('option', { selected: true })).toHaveText(['Lado direito']);
    await page.getByRole('option', { name: 'Lado direito', exact: true }).click();
    expect((await caixa(cartao)).height).toBe(antes.height);

    // Durante o envio o campo trava e o cartão continua do mesmo tamanho.
    let soltar = () => {};
    const espera = new Promise<void>((ok) => { soltar = ok; });
    await page.route('**/fotos/historicas', async (rota) => { await espera; await rota.fallback(); });
    await folha.getByRole('button', { name: 'Enviar 1 foto' }).click();
    await expect(folha.getByText('Enviando…', { exact: true })).toBeVisible();
    await expect(campo).toBeDisabled();
    expect((await caixa(cartao)).height).toBe(antes.height);
    soltar();
    await expect(folha).toHaveCount(0);
    expect(corpos).toHaveLength(1);
    expect(/name="posicao"\r\n\r\n([A-Z_]+)/.exec(corpos[0].toString('latin1'))?.[1]).toBe('LADO_DIREITO');
    expect(errosDaPagina).toEqual([]);
  });

  test(`enviar sem posição: o erro fica embaixo do campo e o foco vai ao primeiro que falta (${largura}px)`, async ({ page }) => {
    const { corpos, errosDaPagina } = await abrirComPesos(page, largura, [], PESOS());
    const { folha, adicionar } = await abrirJanela(page);
    await adicionar('2024:03:01', 3);
    await escolherPosicao(page, posicaoDa(folha, 1), 'Frente');
    await folha.getByRole('button', { name: 'Enviar 3 fotos' }).click();
    await expect(posicaoDa(folha, 2)).toBeFocused();
    await expect(folha.getByText('Escolha a posição.', { exact: true })).toHaveCount(2);
    await expect(posicaoDa(folha, 1)).not.toHaveAttribute('aria-invalid', 'true');
    const campo = await caixa(posicaoDa(folha, 2));
    const erro = await caixa(folha.getByText('Escolha a posição.', { exact: true }).first());
    expect(erro.y).toBeGreaterThanOrEqual(campo.y + campo.height);
    // O erro de um cartão não deixa sobra embaixo da foto de nenhum.
    await conferirCartoes(folha);
    await page.screenshot({ path: `test-results/evolucao/fotos-sem-posicao-${largura}.png` });
    expect(corpos).toHaveLength(0);

    // "Mudar data" separa a foto num grupo novo, sem data.
    await folha.getByRole('button', { name: 'Mudar data da foto 3' }).click();
    await expect(folha.getByRole('group', { name: 'Fotos sem data' }).getByTestId('cartao-da-foto-antiga')).toHaveCount(1);
    await expect(folha.getByRole('group', { name: 'Fotos sem data' }).getByRole('button', { name: /^Mudar data/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Cada linha de cada grupo vai até a borda, os cartões da linha têm a mesma altura e a prévia vai até o pé do cartão. */
async function conferirCartoes(folha: Locator) {
  const problemas = await folha.evaluate((raiz) => {
    const saida: string[] = [];
    const mais = raiz.querySelector('[aria-label="Adicionar mais fotos"]')!;
    for (const grupo of raiz.querySelectorAll('[role="group"][aria-label^="Fotos de "], [role="group"][aria-label="Fotos sem data"]')) {
      const cartoes = [...grupo.querySelectorAll('[data-testid="cartao-da-foto-antiga"]')];
      const g = grupo.getBoundingClientRect();
      const linhas = new Map<number, DOMRect[]>();
      for (const peca of [...cartoes, ...(grupo.contains(mais) ? [mais] : [])]) {
        const r = peca.getBoundingClientRect();
        linhas.set(Math.round(r.top), [...(linhas.get(Math.round(r.top)) ?? []), r]);
      }
      for (const [topo, linha] of linhas) {
        const [inicio, fim] = [Math.min(...linha.map((r) => r.left)) - g.left, g.right - Math.max(...linha.map((r) => r.right))];
        if (Math.abs(inicio - 17) > 1 || Math.abs(fim - 17) > 1) saida.push(`linha ${topo}: sobra ${inicio} e ${fim}`);
        if (Math.max(...linha.map((r) => r.height)) - Math.min(...linha.map((r) => r.height)) > 1) saida.push(`linha ${topo}: alturas diferentes`);
      }
      for (const c of cartoes) {
        const [r, f] = [c.getBoundingClientRect(), c.querySelector('img[alt^="Prévia da foto"]')!.getBoundingClientRect()];
        if (Math.abs(f.width - 96) > 1 || f.height < 127) saida.push(`foto de ${f.width} x ${f.height}`);
        if (Math.abs(r.bottom - f.bottom - 9) > 1 || Math.abs(f.top - r.top - 9) > 1) saida.push(`sobra na foto: ${f.top - r.top} e ${r.bottom - f.bottom}`);
        for (const filho of c.querySelectorAll('*')) if (filho.getBoundingClientRect().right > r.right + 1) saida.push('conteúdo fora do cartão');
      }
    }
    return saida;
  });
  expect(problemas).toEqual([]);
}

for (const [largura, tema] of [[360, 'CLARO'], [390, 'ESCURO'], [430, 'CLARO'], [1280, 'ESCURO'], [1366, 'CLARO'], [1920, 'ESCURO'], [2560, 'CLARO'], [3440, 'CLARO']] as const) {
  test(`cartões das fotos em ${largura}px: de 1 a 4 fotos e com dois dias, nenhuma metade vazia`, async ({ page }) => {
    await page.addInitScript(([id, prefs]) => { try { localStorage.setItem(`treinos:${id}:preferencias`, prefs); } catch { /* quadro sem armazenamento */ } },
      [TREINADOR.id, JSON.stringify({ tema, graficos: true })] as const);
    const { errosDaPagina } = await abrirComPesos(page, largura, [], PESOS());
    const { folha, adicionar } = await abrirJanela(page);
    const cartoes = folha.getByTestId('cartao-da-foto-antiga');
    const mais = folha.getByRole('button', { name: 'Adicionar mais fotos' });
    const celular = largura < 768;
    for (const quantas of [1, 2, 3, 4]) {
      await adicionar('2024:03:01');
      await conferirCartoes(folha);
      const [ultima, botao] = [await caixa(cartoes.last()), await caixa(mais)];
      if (celular || quantas % 2 === 0) {
        expect(botao.y).toBeGreaterThanOrEqual(ultima.y + ultima.height);
        expect(botao.height).toBeLessThanOrEqual(64);
      } else {
        expect(Math.abs(botao.y - ultima.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(botao.height - ultima.height)).toBeLessThanOrEqual(1);
      }
    }
    for (const texto of await folha.getByText('Aguardando envio', { exact: true }).all()) expect((await caixa(texto)).height).toBeLessThanOrEqual(18);
    for (const nome of ['Tirar a foto 1 da lista', 'Mudar data da foto 1', 'Posição da foto 1: Escolher.']) {
      expect((await caixa(folha.getByRole('button', { name: nome, exact: true }))).height).toBeGreaterThanOrEqual(44);
    }
    if (!celular) {
      // A situação e "Mudar data" na mesma linha, e a foto nos 128 das três linhas.
      const [situacao, mudar] = [await caixa(folha.getByText('Aguardando envio', { exact: true }).first()), await caixa(folha.getByRole('button', { name: 'Mudar data da foto 1' }))];
      expect(Math.abs(situacao.y + situacao.height / 2 - (mudar.y + mudar.height / 2))).toBeLessThanOrEqual(2);
      expect((await caixa(folha.getByRole('img', { name: 'Prévia da foto 1' }))).height).toBeCloseTo(128, 0);
    }
    await page.screenshot({ path: `test-results/evolucao/fotos-cartoes-${largura}-${tema}.png` });
    // Outro dia: a do último grupo divide a linha com o "Adicionar mais"; a quinta do primeiro dia fica com a linha inteira.
    await adicionar('2023:05:05');
    await conferirCartoes(folha);
    await adicionar('2024:03:01');
    await conferirCartoes(folha);
    await mais.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/evolucao/fotos-dois-dias-${largura}-${tema}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}
