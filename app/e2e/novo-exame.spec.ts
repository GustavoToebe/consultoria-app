import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import type { ArquivoGravado, Exame, ExameEntrada, ExamesDoAluno, SerieDoMarcador, SugestoesDoExame } from '../src/api/exames';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * A folha "Novo exame" (22/12, redesenho): data vazia e obrigatória, laudo em vários arquivos (soltar, HEIC, erro que diz qual
 * arquivo), a tabela de marcadores só pelo teclado, grupos, "Repetir marcadores do último exame", o anterior em cinza, a unidade
 * diferente, o exame repetido, sair sem salvar e a leitura sem alterar. Relógio fixo em 19/10/2026. API simulada, dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-000000000002';
const BASE = `/alunos/${ID}/exames`;
const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const PDF_1: ArquivoGravado = { id: 'q-1', tipo: 'PDF', tamanho: 420_000 };
const FOTO_1: ArquivoGravado = { id: 'q-2', tipo: 'JPEG', tamanho: 1_300_000 };
const ANTERIOR: Exame = {
  id: 'e-1', dataColeta: '2026-09-10', laboratorio: 'Laboratório Fictício', origem: 'ALUNO', situacao: 'ENVIADO_PELO_ALUNO', conferidoEm: null,
  arquivos: [PDF_1, FOTO_1], criadoEm: '2026-09-11T10:00:00Z',
  marcadores: [
    { id: 'm-1', nome: 'Glicose', valor: '92', valorNumerico: 92, unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: false },
    { id: 'm-2', nome: 'Colesterol total', valor: '215', valorNumerico: 215, unidade: 'mg/dL', faixaDoLaudo: 'até 190', foraDaFaixaNoLaudo: true },
  ],
};
const SERIES: SerieDoMarcador[] = ANTERIOR.marcadores.map((m) => ({
  chave: m.nome.toLowerCase(), nome: m.nome,
  pontos: [{ exameId: 'e-1', dataColeta: '2026-09-10', valor: m.valor, valorNumerico: m.valorNumerico, unidade: m.unidade, faixaDoLaudo: m.faixaDoLaudo, foraDaFaixaNoLaudo: m.foraDaFaixaNoLaudo }],
}));
const SUGESTOES: SugestoesDoExame = { laboratorios: ['Laboratório Aurora'], marcadores: [{ nome: 'Ferritina', unidade: 'ng/mL' }, { nome: 'Vitamina D', unidade: 'ng/mL' }] };
const COM_EXAMES = [...PERMISSOES_TREINADOR, 'ALUNO_SENSIVEL_LER', 'EXAME_LER', 'EXAME_ALTERAR'];
const ficticia = (nome: string) => readFileSync(join(__dirname, 'fotos-ficticias', nome));

interface Opcoes { permissoes?: string[]; extra?: RespostasApi; tema?: 'ESCURO'; altura?: number }

async function abrir(page: Page, largura: number, { permissoes = COM_EXAMES, extra = {}, tema, altura = 900 }: Opcoes = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const criados: ExameEntrada[] = [];
  const alterados: ExameEntrada[] = [];
  const subidas: Buffer[] = [];
  const removidos: string[] = [];
  const lista: ExamesDoAluno = { arquivoHabilitado: true, leituraPorIa: false, exames: [ANTERIOR] };
  let novo: Exame = { ...ANTERIOR, id: 'e-novo', origem: 'TREINADOR', situacao: 'CONFERIDO', arquivos: [], marcadores: [] };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET ${BASE}`]: { corpo: lista },
    [`GET ${BASE}/marcadores`]: { corpo: SERIES },
    [`GET ${BASE}/sugestoes`]: { corpo: SUGESTOES },
    [`GET ${BASE}/e-1/arquivos/q-2`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: ficticia('grande-girada-com-gps.jpg') }),
    [`POST ${BASE}`]: (p, route) => { criados.push(p.corpo as ExameEntrada); return json(route, novo, 201); },
    [`PUT ${BASE}/e-novo`]: (p, route) => { alterados.push(p.corpo as ExameEntrada); return json(route, novo); },
    [`PUT ${BASE}/e-1`]: (p, route) => { alterados.push(p.corpo as ExameEntrada); return json(route, ANTERIOR); },
    [`DELETE ${BASE}/e-1/arquivos/q-1`]: (_p, route) => { removidos.push('q-1'); return json(route, { ...ANTERIOR, arquivos: [FOTO_1] }); },
    [`POST ${BASE}/e-novo/arquivos`]: (_p, route) => {
      subidas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      novo = { ...novo, arquivos: [...novo.arquivos, { id: `q-${10 + subidas.length}`, tipo: 'PDF', tamanho: 10 }] };
      return json(route, novo, 201);
    },
    ...extra,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=exames`);
  return { ...api, criados, alterados, subidas, removidos };
}

async function abrirNovo(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Novo exame' }).click();
  const folha = page.getByRole('dialog', { name: 'Novo exame' });
  await expect(folha).toBeVisible();
  return folha;
}

const pdf = (name: string, bytes = 2000) => {
  const buffer = Buffer.alloc(bytes);
  buffer.write('%PDF-1.7 laudo ficticio');
  return { name, mimeType: 'application/pdf', buffer };
};
async function anexar(page: Page, folha: Locator, arquivos: { name: string; mimeType: string; buffer: Buffer }[]) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher arquivos' }).click()]);
  expect(seletor.isMultiple()).toBe(true);
  await seletor.setFiles(arquivos);
}
const salvar = (folha: Locator) => folha.getByRole('button', { name: 'Salvar', exact: true });
const data = (folha: Locator) => folha.getByRole('textbox', { name: 'Data da coleta' });
const nome = (folha: Locator, n: number) => folha.getByRole('combobox', { name: `Nome do marcador ${n}`, exact: true });
const valor = (folha: Locator, n: number) => folha.getByRole('textbox', { name: `Valor do marcador ${n}`, exact: true });
const unidade = (folha: Locator, n: number) => folha.getByRole('textbox', { name: `Unidade do marcador ${n}`, exact: true });

test('"Ler laudo" antes de salvar: a data digitada fica, a do laudo é oferecida e o valor não achado pede conferência', async ({ page }) => {
  const leitura = {
    id: 'l-1', alvo: 'EXAME', estado: 'PRONTA', etapa: null, erro: null, mensagem: null, criadaEm: '2026-10-19T12:00:00Z',
    resultado: {
      lidoComIa: false, aviso: null,
      coletas: [{ dataColeta: '2026-09-01', laboratorio: null, marcadores: [{ nome: 'Ferritina', valor: '80', unidade: 'ng/mL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false, conferirNoLaudo: true }] }],
    },
  };
  const { pedidos, criados, errosDaPagina } = await abrir(page, 1280, {
    extra: { [`POST ${BASE}/leituras`]: (_p, route) => json(route, leitura, 202), [`DELETE ${BASE}/leituras/l-1`]: { status: 204 } },
  });
  const folha = await abrirNovo(page);
  await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
  await anexar(page, folha, [pdf('hemograma.pdf')]);
  await folha.getByRole('button', { name: 'Ler laudo' }).click();
  await expect(nome(folha, 1)).toHaveValue('Ferritina');
  await expect(valor(folha, 1)).toHaveValue('80');
  await expect(folha.getByText('Confira no laudo')).toBeVisible();
  await expect(data(folha)).toHaveValue('19/10/2026');
  await expect(folha.getByText('O laudo traz a data 01/09/2026. A sua continua valendo.')).toBeVisible();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'DELETE' && p.caminho === `${BASE}/leituras/l-1`).length).toBe(1);
  await page.screenshot({ path: test.info().outputPath('ler-laudo.png') });
  expect(criados).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test.describe(`largura ${largura}`, () => {
    test('a data nasce vazia, Hoje e Ontem preenchem, a futura é recusada e o Salvar diz o que falta', async ({ page }) => {
      const { criados } = await abrir(page, largura);
      const folha = await abrirNovo(page);
      await expect(data(folha)).toHaveValue('');
      await expect(folha.getByText('A data da coleta, não a do resultado.')).toBeVisible();
      await expect(salvar(folha)).toBeDisabled();
      await expect(folha.getByText('Falta: data da coleta')).toBeVisible();
      await folha.getByRole('button', { name: 'Ontem na data da coleta' }).click();
      await expect(data(folha)).toHaveValue('18/10/2026');
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await expect(data(folha)).toHaveValue('19/10/2026');
      await expect(folha.getByText('Anexe o laudo ou digite um valor')).toBeVisible();
      await expect(salvar(folha)).toBeDisabled();
      await folha.getByRole('button', { name: 'Adicionar marcador' }).click();
      await nome(folha, 1).fill('Ureia');
      await valor(folha, 1).fill('30');
      await expect(salvar(folha)).toBeEnabled();
      await data(folha).fill('20/10/2026');
      await expect(folha.getByText('A data da coleta não pode ser no futuro.').first()).toBeVisible();
      await expect(salvar(folha)).toBeDisabled();
      expect(criados).toEqual([]);
    });

    test('vários arquivos: lista com nome e tamanho, remover, erro que diz qual e um envio por arquivo', async ({ page }) => {
      const { criados, subidas, errosDaPagina } = await abrir(page, largura);
      const folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await anexar(page, folha, [
        pdf('hemograma.pdf'), pdf('enorme.pdf', 10 * 1024 * 1024 + 1),
        { name: 'notas.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('texto') }, pdf('tireoide.pdf', 10 * 1024 * 1024),
      ]);
      const lista = folha.getByRole('list', { name: 'Arquivos do laudo' });
      await expect(lista.getByRole('listitem')).toHaveCount(2);
      await expect(lista.getByText('hemograma.pdf')).toBeVisible();
      await expect(lista.getByText('10,0 MB · enviado ao salvar')).toBeVisible();
      await expect(folha.getByText('“enorme.pdf” passa de 10 MB. Envie um PDF menor ou uma foto do laudo.')).toBeVisible();
      await expect(folha.getByText('“notas.docx” não é PDF nem foto. Escolha outro arquivo.')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`erros-${largura}.png`) });
      await anexar(page, folha, [pdf('extra.pdf')]);
      await expect(lista.getByRole('listitem')).toHaveCount(3);
      await expect(folha.getByText('“enorme.pdf”', { exact: false })).toHaveCount(0);
      await folha.getByRole('button', { name: 'Remover tireoide.pdf' }).click();
      await expect(lista.getByRole('listitem')).toHaveCount(2);
      await salvar(folha).click();
      await expect(folha).toBeHidden();
      expect(criados).toEqual([{ dataColeta: '2026-10-19', laboratorio: null, marcadores: [] }]);
      expect(subidas).toHaveLength(2);
      // O nome do arquivo pode trazer o nome da pessoa: não sai do aparelho.
      expect(subidas.some((s) => s.includes('hemograma'))).toBe(false);
      expect(errosDaPagina).toEqual([]);
    });

    test('foto HEIC com GPS: vira JPEG no aparelho, sem EXIF, com miniatura e tela cheia', async ({ page }) => {
      const { subidas } = await abrir(page, largura);
      const folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await anexar(page, folha, [{ name: 'IMG_0001.heic', mimeType: 'image/heic', buffer: ficticia('girada-com-gps.heic') }]);
      const ver = folha.getByRole('button', { name: 'Ver IMG_0001.heic', exact: true });
      await expect(ver).toBeVisible({ timeout: 45_000 });
      await ver.click();
      const fotos = page.getByRole('dialog', { name: /Fotos do laudo/ });
      await expect(fotos.getByRole('img', { name: 'IMG_0001.heic' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(fotos).toHaveCount(0);
      await expect(folha).toBeVisible();
      await salvar(folha).click();
      await expect(folha).toBeHidden();
      expect(subidas).toHaveLength(1);
      expect(subidas[0].includes(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
      expect(subidas[0].includes(Buffer.from('Exif', 'latin1'))).toBe(false);
      expect(subidas[0].includes(Buffer.from('ftyp', 'latin1'))).toBe(false);
    });

    test('grupo e "Repetir marcadores do último exame": só nomes e unidades; linha sem valor não é salva', async ({ page }) => {
      const { criados } = await abrir(page, largura);
      const folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await folha.getByRole('button', { name: 'Repetir marcadores do último exame' }).click();
      await expect(nome(folha, 1)).toHaveValue('Glicose');
      await expect(valor(folha, 1)).toHaveValue('');
      await expect(valor(folha, 1)).toBeFocused();
      await expect(unidade(folha, 1)).toHaveValue('mg/dL');
      await expect(folha.getByText('Anterior: 92 · 10/09')).toBeVisible();
      await folha.getByRole('button', { name: 'Adicionar vários' }).click();
      await page.getByRole('option', { name: /^Lipídios/ }).click();
      // Glicose, Colesterol total (já estava) e os outros cinco do grupo.
      await expect(folha.getByRole('combobox', { name: /^Nome do marcador/ })).toHaveCount(7);
      await expect(valor(folha, 3)).toBeFocused();
      await valor(folha, 1).fill('<0,01');
      await valor(folha, 2).fill('não reagente');
      await expect(folha.getByText('5 marcadores sem valor não serão salvos.')).toBeVisible();
      await unidade(folha, 1).fill('mmol/L');
      await expect(folha.getByText('Unidade diferente do último exame (mg/dL)')).toBeVisible();
      await salvar(folha).click();
      await expect(folha).toBeHidden();
      expect(criados[0].marcadores).toEqual([
        { nome: 'Glicose', valor: '<0,01', unidade: 'mmol/L', faixaDoLaudo: null, foraDaFaixaNoLaudo: false },
        { nome: 'Colesterol total', valor: 'não reagente', unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false },
      ]);
    });

    test('sair com algo preenchido pergunta; sem nada, fecha na hora', async ({ page }) => {
      await abrir(page, largura);
      let folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Cancelar' }).click();
      await expect(folha).toBeHidden();
      folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      const painel = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
      await expect(painel).toBeVisible();
      await painel.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(data(folha)).toHaveValue('19/10/2026');
    });

    test('exame com a mesma data e laboratório: avisa e abre o que já existe', async ({ page }) => {
      await abrir(page, largura);
      const folha = await abrirNovo(page);
      await data(folha).fill('10/09/2026');
      await expect(folha.getByText(/Já existe um exame/)).toHaveCount(0);
      const laboratorio = folha.getByRole('combobox', { name: 'Laboratório (opcional)' });
      await laboratorio.fill('fictício');
      await laboratorio.press('Enter');
      await expect(laboratorio).toHaveValue('Laboratório Fictício');
      await expect(folha.getByText('Já existe um exame em 10/09. Abrir aquele?')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`repetido-${largura}.png`) });
      await folha.getByRole('button', { name: 'Abrir o exame de 10/09/2026' }).click();
      const editar = page.getByRole('dialog', { name: 'Editar exame' });
      await expect(valor(editar, 1)).toHaveValue('92');
      await expect(data(editar)).toHaveValue('10/09/2026');
    });

    test('editar: remover um arquivo só vale ao salvar', async ({ page }) => {
      const { alterados, removidos } = await abrir(page, largura);
      await page.getByRole('button', { name: /^Editar o exame/ }).click();
      const folha = page.getByRole('dialog', { name: 'Editar exame' });
      await folha.getByRole('button', { name: 'Remover PDF' }).click();
      await expect(folha.getByRole('list', { name: 'Arquivos do laudo' }).getByRole('listitem')).toHaveCount(1);
      expect(removidos).toEqual([]);
      await valor(folha, 1).fill('95,5');
      await page.screenshot({ path: test.info().outputPath(`editar-${largura}.png`) });
      await salvar(folha).click();
      await expect(folha).toBeHidden();
      expect(removidos).toEqual(['q-1']);
      expect(alterados[0].marcadores[0].valor).toBe('95,5');
      // O laudo marcou o colesterol: a marca continua, sem o app calcular nada.
      expect(alterados[0].marcadores[1].foraDaFaixaNoLaudo).toBe(true);
    });

    test('envio cuja resposta se perde: o arquivo que a API já guardou não sobe de novo', async ({ page }) => {
      let envios = 0;
      let doServidor: Exame['arquivos'] = [];
      const exame = () => ({ ...ANTERIOR, id: 'e-novo', marcadores: [], arquivos: doServidor });
      await abrir(page, largura, {
        extra: {
          [`POST ${BASE}/e-novo/arquivos`]: (_p, route) => {
            envios += 1;
            doServidor = [...doServidor, { id: `q-${20 + envios}`, tipo: 'PDF', tamanho: 2000 }];
            return envios === 1 ? route.abort('connectionreset') : json(route, exame(), 201);
          },
          [`PUT ${BASE}/e-novo`]: (_p, route) => json(route, exame()),
        },
      });
      const folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await anexar(page, folha, [pdf('frente.pdf'), pdf('verso.pdf')]);
      await expect(folha.getByText('verso.pdf')).toBeVisible();
      await salvar(folha).click();
      await expect(folha.getByText(/Os dados do exame foram salvos, mas o laudo não/)).toBeVisible();
      await salvar(folha).click();
      await expect(folha).toBeHidden();
      // Um envio por arquivo: a frente na primeira vez, só o verso na segunda.
      expect(envios).toBe(2);
    });

    test('arquivo que falha: o exame não é criado duas vezes e o Salvar reenvia só o que faltou', async ({ page }) => {
      let tentativas = 0;
      const { criados, alterados } = await abrir(page, largura, {
        extra: {
          [`POST ${BASE}/e-novo/arquivos`]: (_p, route) => {
            tentativas += 1;
            return tentativas === 1
              ? json(route, { status: 503, codigo: 'EXAME_ARQUIVO_INDISPONIVEL', message: 'O envio de arquivos está fora do ar. Tente de novo em instantes.' }, 503)
              : json(route, { ...ANTERIOR, id: 'e-novo', arquivos: [PDF_1] }, 201);
          },
        },
      });
      const folha = await abrirNovo(page);
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await anexar(page, folha, [pdf('laudo.pdf')]);
      await salvar(folha).click();
      await expect(folha.getByText('Os dados do exame foram salvos, mas o laudo não. Toque em Salvar para tentar de novo.')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`falhou-${largura}.png`) });
      await salvar(folha).click();
      await expect(folha).toBeHidden();
      expect([criados.length, alterados.length, tentativas]).toEqual([1, 1, 2]);
    });

    test('quem só lê abre a mesma folha sem campos', async ({ page }) => {
      await abrir(page, largura, { permissoes: COM_EXAMES.filter((p) => p !== 'EXAME_ALTERAR') });
      await page.getByRole('button', { name: /^Ver os 2 arquivos/ }).click();
      const folha = page.getByRole('dialog', { name: 'Exame de sangue' });
      await expect(folha.getByRole('button', { name: 'Ver Foto', exact: true })).toBeVisible();
      await expect(folha.getByText('92 mg/dL')).toBeVisible();
      await expect(folha.getByRole('textbox')).toHaveCount(0);
      await expect(folha.getByRole('button', { name: /^(Remover|Salvar|Anexar)/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^(Editar|Apagar|Marcar) o exame/ })).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`leitura-${largura}.png`) });
    });

    test('sem a permissão de dado de saúde nada do exame aparece', async ({ page }) => {
      const { pedidos } = await abrir(page, largura, { permissoes: COM_EXAMES.filter((p) => p !== 'ALUNO_SENSIVEL_LER') });
      await expect(page.getByRole('heading', { name: ALUNO.nome }).first()).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Exames' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Novo exame' })).toHaveCount(0);
      expect(pedidos.filter((c) => c.caminho.includes('/exames'))).toEqual([]);
    });
  });
}

test('1280: cinco marcadores só no teclado, com busca, criação e Enter criando a próxima linha', async ({ page }) => {
  const { criados } = await abrir(page, 1280);
  const folha = await abrirNovo(page);
  const t = page.keyboard;
  await expect(data(folha)).toBeFocused();
  await t.type('18102026');
  await folha.getByRole('button', { name: 'Adicionar marcador' }).focus();
  await t.press('Enter');
  await expect(nome(folha, 1)).toBeFocused();
  // Escolhido da lista: a unidade vem junto.
  await t.type('ferr');
  await expect(page.getByRole('option', { name: 'Ferritina', exact: true })).toBeVisible();
  await t.press('Enter');
  await expect(nome(folha, 1)).toHaveValue('Ferritina');
  await expect(unidade(folha, 1)).toHaveValue('ng/mL');
  const campo = (coluna: string, n: number) => folha.getByRole('textbox', { name: `${coluna} do marcador ${n}`, exact: true });
  const resto = async (n: number, v: string, u: string, r: string) => {
    for (const [coluna, texto] of [['Valor', v], ['Unidade', u], ['Referência do laudo', r]] as const) {
      await expect(campo(coluna, n)).toBeFocused();
      await t.type(texto);
      await t.press('Enter');
    }
    await expect(nome(folha, n + 1)).toBeFocused();
  };
  await resto(1, '101,5', '', '30 a 400');
  // O nome inteiro digitado e o Tab valem como escolher.
  await t.type('glicose');
  await t.press('Tab');
  await expect(unidade(folha, 2)).toHaveValue('mg/dL');
  await resto(2, '92', '', '');
  await t.type('Zinco');
  await expect(page.getByRole('option', { name: 'Criar “Zinco”' })).toBeVisible();
  await t.press('Enter');
  await resto(3, '85', 'ug/dL', '');
  await t.type('tsh');
  await t.press('Enter');
  await resto(4, '<0,01', 'uUI/mL', '');
  await t.type('vit');
  await t.press('Enter');
  await expect(valor(folha, 5)).toBeFocused();
  await t.type('30');
  // O Esc com a lista aberta fecha só a lista.
  await nome(folha, 5).focus();
  await expect(page.getByRole('listbox')).toBeVisible();
  await t.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(folha).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await salvar(folha).focus();
  await t.press('Enter');
  await expect(folha).toBeHidden();
  expect(criados[0].dataColeta).toBe('2026-10-18');
  expect(criados[0].marcadores.map((m) => [m.nome, m.valor, m.unidade, m.faixaDoLaudo])).toEqual([
    ['Ferritina', '101,5', 'ng/mL', '30 a 400'], ['Glicose', '92', 'mg/dL', null], ['Zinco', '85', 'ug/dL', null],
    ['TSH', '<0,01', 'uUI/mL', null], ['Vitamina D', '30', 'ng/mL', null],
  ]);
});

test('1280: soltar arquivos na área anexa; o ⓘ explica quem vê', async ({ page }) => {
  await abrir(page, 1280);
  const folha = await abrirNovo(page);
  const solto = await page.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(new File(['%PDF-1.7 ficticio'], 'solto.pdf', { type: 'application/pdf' }));
    return d;
  });
  const area = folha.getByTestId('area-do-laudo');
  await area.dispatchEvent('dragenter', { dataTransfer: solto });
  await expect(folha.getByText('Solte aqui')).toBeVisible();
  await area.dispatchEvent('drop', { dataTransfer: solto });
  await expect(folha.getByText('solto.pdf')).toBeVisible();
  // O selo e o ⓘ na linha do título, no mesmo centro vertical.
  const meio = async (l: Locator) => { const c = (await caixaParada(l))!; return c.y + c.height / 2; };
  const noTitulo = await meio(folha.getByRole('heading', { name: 'Novo exame' }));
  expect(Math.abs(await meio(folha.getByText('Dado de saúde', { exact: true })) - noTitulo)).toBeLessThanOrEqual(2);
  expect(Math.abs(await meio(folha.getByRole('button', { name: 'Dado de saúde' })) - noTitulo)).toBeLessThanOrEqual(2);
  await folha.getByRole('button', { name: 'Dado de saúde' }).click();
  const popover = page.getByRole('dialog', { name: 'Dado de saúde' });
  await expect(popover.getByRole('listitem')).toHaveCount(3);
  await expect(popover.getByRole('listitem').locator('svg')).toHaveCount(3);
  await expect(popover.getByText('O aluno vê este exame em Conta › Meus exames.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('privacidade-1280.png') });
});

test('1280: sem as sugestões (erro da API) o campo aceita o texto livre', async ({ page }) => {
  await abrir(page, 1280, { extra: { [`GET ${BASE}/sugestoes`]: erroApi(500, 'Erro interno.') } });
  const folha = await abrirNovo(page);
  await folha.getByRole('button', { name: 'Adicionar marcador' }).click();
  await nome(folha, 1).fill('Selênio');
  await expect(page.getByRole('option', { name: 'Criar “Selênio”' })).toBeVisible();
});

/** Guarda: a folha inteira na janela, sem rolagem lateral, com o rodapé à vista e o selo no eixo do título. */
for (const [largura, altura] of [[360, 740], [390, 844], [768, 1024], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
  for (const tema of [undefined, 'ESCURO'] as const) {
    test(`folha inteira em ${largura}×${altura} ${tema ? 'escuro' : 'claro'}`, async ({ page }) => {
      const cor = tema ? 'escuro' : 'claro';
      await abrir(page, largura, { altura, tema });
      const folha = await abrirNovo(page);
      await page.screenshot({ path: test.info().outputPath(`vazio-${largura}-${cor}.png`) });
      await folha.getByRole('button', { name: 'Hoje na data da coleta' }).click();
      await anexar(page, folha, [
        pdf('resultado-completo-com-nome-de-arquivo-bem-comprido-2026.pdf', 900_000),
        { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: ficticia('grande-girada-com-gps.jpg') },
      ]);
      await expect(folha.getByRole('button', { name: 'Ver foto.jpg', exact: true })).toBeVisible({ timeout: 45_000 });
      await folha.getByRole('button', { name: 'Repetir marcadores do último exame' }).click();
      await valor(folha, 1).fill('95');
      await unidade(folha, 1).fill('mmol/L');
      const caixa = (await caixaParada(folha))!;
      expect(caixa.x).toBeGreaterThanOrEqual(0);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
      const rodape = (await caixaParada(salvar(folha)))!;
      expect(rodape.y + rodape.height).toBeLessThanOrEqual(altura);
      const comRolagemLateral = await folha.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((n) =>
        n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(n).overflowX)).length);
      expect(comRolagemLateral).toBe(0);
      const meio = async (alvo: Locator) => { const b = (await caixaParada(alvo))!; return b.y + b.height / 2; };
      const titulo = await meio(folha.getByRole('heading', { name: 'Novo exame' }));
      expect(Math.abs((await meio(folha.getByText('Dado de saúde', { exact: true }).first())) - titulo)).toBeLessThanOrEqual(1);
      expect(Math.abs((await meio(folha.getByRole('button', { name: 'Dado de saúde' }))) - titulo)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: test.info().outputPath(`cheio-${largura}-${cor}.png`) });
      await folha.getByRole('button', { name: 'Adicionar marcador' }).click();
      await nome(folha, 3).fill('vit');
      await expect(page.getByRole('option', { name: 'Vitamina D' })).toBeInViewport();
      await page.screenshot({ path: test.info().outputPath(`busca-${largura}-${cor}.png`) });
    });
  }
}
