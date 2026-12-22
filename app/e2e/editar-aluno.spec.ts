import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, AlunoRequest, TagDaConsultoria, TagDeAluno } from '../src/api/tipos';
import { erroApi, json, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';

/**
 * Editar aluno (21/12): rótulos numa linha só e na mesma altura, tudo no Salvar (tags e questionário inclusive), as redes numa
 * faixa embaixo das duas colunas e as colunas com alturas parecidas. Relógio de `fixarHoje` (19/10/2026, Brasília). Só dados
 * fictícios; capturas em `E2E_CAPTURAS` (fora do repositório) quando a variável existe.
 */
const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];
const TAG = (id: string, nome: string): TagDeAluno => ({ id, nome, cor: '#2B6CD0' });
const ONLINE = TAG('t1', 'Online');
const CONSULTORIA_TAGS: TagDaConsultoria[] = [ONLINE, TAG('t2', 'Retorno')].map((t) => ({ ...t, totalAlunos: 1, versao: 0 }));

interface Opcoes { largura: number; eu?: string[]; tema?: 'CLARO' | 'ESCURO'; tags?: RespostasApi[string]; novo?: boolean }

async function abrir(page: Page, { largura, eu = ACESSO_TOTAL, tema = 'CLARO', tags, novo }: Opcoes) {
  const api = apiDaFicha();
  const chave = `GET /alunos/${ID_DA_FICHA}`;
  let ficha: AlunoDetalhe = {
    ...(api[chave] as { corpo: AlunoDetalhe }).corpo, diasAtualizacao: null, questionarioId: null, tags: [ONLINE], sexo: 'MASCULINO',
    dataNascimento: '1990-05-10', cpf: '529.982.247-25', observacoes: null, instagram: 'aluno.ficticio', responsavelId: 'r1',
    endereco: { cep: '85851-000', logradouro: 'Rua Fictícia', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Foz do Iguaçu', uf: 'PR' },
  };
  const gravados: { caminho: string; corpo: unknown }[] = [];
  const { pedidos } = await abrirRota(page, {
    arquivo: 'treinador/alunos/[id]', nome: 'editar-aluno', caminho: novo ? '/treinador/alunos/novo' : `/treinador/alunos/${ID_DA_FICHA}?aba=ficha&editar=1`, eu: { permissoes: [...eu] },
    preparar: async (p) => {
      await fixarHoje(p);
      await p.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
    },
    pronta: 'Dias para nova atualização (opcional)',
    api: {
      ...api,
      [chave]: (_p, r) => json(r, ficha),
      'GET /consultoria': { corpo: { marca: null, versao: 1, diasAtualizacaoPadrao: 15, metaDoPeso: 'REDUZIR' } },
      'GET /responsaveis': { corpo: [{ id: 'r1', nome: 'Treinador Fictício' }] },
      'GET /questionarios/opcoes': { corpo: [{ id: 'q2', nome: 'Atualização quinzenal', padrao: false }] },
      'GET /tags-de-alunos': { corpo: CONSULTORIA_TAGS },
      [`PUT /alunos/${ID_DA_FICHA}`]: (p, r) => {
        gravados.push({ caminho: 'aluno', corpo: p.corpo });
        ficha = { ...ficha, ...(p.corpo as AlunoRequest), metaDoPeso: null, versao: (ficha.versao ?? 0) + 1 } as AlunoDetalhe;
        return json(r, ficha);
      },
      [`PUT /alunos/${ID_DA_FICHA}/questionario`]: (p, r) => { gravados.push({ caminho: 'questionario', corpo: p.corpo }); ficha = { ...ficha, ...(p.corpo as object) }; return json(r, ficha); },
      'POST /tags-de-alunos': (p, r) => { gravados.push({ caminho: 'criar-tag', corpo: p.corpo }); return json(r, { ...(p.corpo as object), id: 't9', totalAlunos: 0, versao: 0 }, 201); },
      [`PUT /alunos/${ID_DA_FICHA}/tags`]: tags ?? ((p, r) => { gravados.push({ caminho: 'tags', corpo: p.corpo }); return json(r, [ONLINE]); }),
    },
  }, { largura, altura: 900, nome: String(largura) }, false);
  await expect(page.getByLabel('Nome', { exact: true })).toBeVisible();
  return { pedidos, gravados };
}

const caixa = async (l: Locator) => (await l.boundingBox())!;
const campo = (page: Page, rotulo: string) => page.getByLabel(rotulo, { exact: true }).filter({ visible: true }).first();
const responsavel = (page: Page) => page.getByRole('button', { name: /^Treinador responsável: / });
const questionario = (page: Page) => page.getByRole('button', { name: /^Questionário de atualização: / });
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar', exact: true });
const cancelar = (page: Page) => page.getByRole('button', { name: 'Cancelar', exact: true });
const cartaoDasRedes = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByLabel(/^Telegram: /) }).last();

async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/editar-${nome}.png`, fullPage: true });
}

async function trocarQuestionarioETags(page: Page) {
  await questionario(page).click();
  await page.getByRole('option', { name: 'Atualização quinzenal' }).click();
  const tag = page.getByRole('combobox', { name: 'Adicionar tag ao aluno' });
  await tag.fill('Manhã');
  await tag.press('Enter');
  await expect(page.getByRole('button', { name: 'Remover tag Manhã' })).toBeVisible();
}

for (const largura of LARGURAS) {
  test(`${largura} px: rótulos na mesma altura (com e sem selo e ⓘ), redes na largura toda, colunas parecidas e nada para o lado`, async ({ page }) => {
    await abrir(page, { largura });
    await expect(page.getByTestId('proxima-atualizacao')).toHaveText('Próxima atualização: 02/11 · em 14 dias');
    // Todo rótulo tem a mesma altura, e o ⓘ e o selo ficam no centro da linha dele (nunca embaixo).
    await expect(async () => {
      const linhas = await page.getByTestId('rotulo-do-campo').evaluateAll((nos) => nos.map((no) => {
        const c = no.getBoundingClientRect();
        const meio = c.top + c.height / 2;
        return { altura: Math.round(c.height), desvio: Math.max(0, ...[...no.querySelectorAll('button,[role="button"]')].map((b) => { const r = b.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - meio); })) };
      }));
      expect(linhas.length).toBeGreaterThanOrEqual(7);
      for (const l of linhas) { expect(l.altura).toBe(linhas[0].altura); expect(l.desvio).toBeLessThanOrEqual(1); }
    }).toPass();
    const pares = [[campo(page, 'Data de nascimento (opcional)'), campo(page, 'CPF (opcional)')], [responsavel(page), questionario(page)]] as const;
    // Com `toPass`: a grade vira duas colunas só depois de medir o cartão.
    await expect(async () => {
      for (const [a, b] of pares) {
        const [x, y] = [await caixa(a), await caixa(b)];
        if (y.x > x.x + x.width - 1) expect(Math.abs(x.y - y.y)).toBeLessThan(1);
        else expect(largura).toBeLessThanOrEqual(1366);
      }
    }).toPass();

    // Tudo medido junto, e de novo se o arranjo ainda estiver se acertando.
    await expect(async () => {
      const colunas = page.getByTestId('colunas-do-formulario');
      const redes = await caixa(cartaoDasRedes(page));
      const area = await caixa(colunas);
      expect(redes.y).toBeGreaterThanOrEqual(area.y + area.height);
      expect(Math.abs(redes.width - area.width)).toBeLessThanOrEqual(1);
      const xDasRedes = await Promise.all(['Instagram', 'TikTok', 'YouTube', 'Facebook', 'LinkedIn', 'Telegram'].map(async (r) => Math.round((await caixa(campo(page, `${r}: @usuário ou link`))).x)));
      expect(new Set(xDasRedes).size).toBe(largura === 390 ? 1 : largura < 1920 ? 2 : 4);
      if (largura > 390) {
        const alturas = await colunas.evaluate((no) => [...no.children].map((c) => c.getBoundingClientRect().height));
        expect(alturas).toHaveLength(2);
        expect(Math.abs(alturas[0] - alturas[1]), `alturas ${alturas.join(' e ')}`).toBeLessThan(120);
      }
      // Objetivo e Meta do peso na largura toda do cartão, com a Meta inteira em até duas fileiras.
      const [objetivo, metaDoPeso] = [await caixa(campo(page, 'Objetivo (opcional)')), await caixa(page.getByRole('radiogroup', { name: 'Meta do peso' }))];
      expect(Math.abs(objetivo.width - metaDoPeso.width)).toBeLessThanOrEqual(2);
      if (largura >= 1920) expect(metaDoPeso.height).toBeLessThanOrEqual(52);
      // O rodapé vem depois de tudo o que ele salva.
      expect((await caixa(salvar(page))).y).toBeGreaterThan(redes.y + redes.height);
    }).toPass();
    await capturar(page, `${largura}-claro`);
    await salvar(page).scrollIntoViewIfNeeded();
    await capturar(page, `${largura}-claro-rodape`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test('sem espaço no rótulo, o selo vira só o cadeado, com o mesmo nome e a dica; a altura não muda', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  const linha = page.getByTestId('rotulo-do-campo').filter({ hasText: 'CPF (opcional)' });
  const antes = await caixa(linha);
  await expect(linha.getByText('Dado sensível', { exact: true })).toBeVisible();
  await linha.evaluate((no) => { (no as HTMLElement).style.width = '150px'; });
  await expect(linha.getByText('Dado sensível', { exact: true }).filter({ visible: true })).toHaveCount(0);
  const selo = linha.getByRole('button', { name: 'Dado sensível' });
  await expect(selo).toHaveAccessibleDescription('Só membros com permissão de dados sensíveis veem.');
  expect((await caixa(linha)).height).toBe(antes.height);
  // Voltou o espaço, voltou o texto.
  await linha.evaluate((no) => { (no as HTMLElement).style.width = ''; });
  await expect(linha.getByText('Dado sensível', { exact: true })).toBeVisible();
});

test('mudar tag e questionário e cancelar: pergunta "Sair sem salvar?" e nada é gravado', async ({ page }) => {
  const { gravados } = await abrir(page, { largura: 1280 });
  await expect(page.getByText('Salva na hora')).toHaveCount(0);
  await expect(salvar(page)).toBeDisabled();
  await trocarQuestionarioETags(page);
  await expect(salvar(page)).toBeEnabled();
  await cancelar(page).click();
  const pergunta = page.getByRole('alertdialog');
  await expect(pergunta.getByText('Sair sem salvar?', { exact: true })).toBeVisible();
  await pergunta.getByRole('button', { name: 'Continuar editando', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remover tag Manhã' })).toBeVisible();
  await cancelar(page).click();
  await pergunta.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
  await expect(page.getByLabel(/^Tags: /)).toHaveAttribute('aria-label', 'Tags: Online');
  expect(gravados).toEqual([]);
  // Abrir de novo não traz o que foi descartado.
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await expect(questionario(page)).toHaveText('Padrão da consultoria');
  await expect(page.getByRole('button', { name: 'Remover tag Manhã' })).toHaveCount(0);
});

test('Salvar grava os dados, o questionário e as tags (a nova é criada só agora)', async ({ page }) => {
  const { gravados } = await abrir(page, { largura: 1280 });
  await trocarQuestionarioETags(page);
  await page.getByRole('radio', { name: '30', exact: true }).click();
  await expect(campo(page, 'Dias para nova atualização (opcional)')).toHaveValue('30');
  expect(gravados).toEqual([]);
  await salvar(page).click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  expect(gravados.map((g) => g.caminho)).toEqual(['aluno', 'questionario', 'criar-tag', 'tags']);
  expect(gravados[0].corpo).toEqual(expect.objectContaining({ diasAtualizacao: 30 }));
  expect(gravados[1].corpo).toEqual({ questionarioId: 'q2' });
  expect(gravados[3].corpo).toEqual({ tagIds: ['t1', 't9'] });
});

test('as tags falham depois dos dados: a tela diz o que ficou de fora, continua aberta e o Salvar tenta de novo', async ({ page }) => {
  let vezes = 0;
  const { gravados } = await abrir(page, {
    largura: 1280,
    tags: (p, r) => { vezes += 1; if (vezes === 1) return json(r, erroApi(500, 'Erro.', 'ERRO').corpo, 500); return json(r, (p.corpo as { tagIds: string[] }).tagIds.map((id) => TAG(id, id === 't1' ? 'Online' : 'Retorno'))); },
  });
  const tag = page.getByRole('combobox', { name: 'Adicionar tag ao aluno' });
  await tag.fill('Retorno');
  await tag.press('Enter');
  await salvar(page).click();
  await expect(page.getByText(/^Os dados foram salvos, mas as tags não\. /)).toBeVisible();
  await capturar(page, '1280-erro-parcial');
  await expect(page.getByRole('button', { name: 'Remover tag Retorno' })).toBeVisible();
  await salvar(page).click();
  await expect(page.getByLabel(/^Tags: /)).toHaveAttribute('aria-label', 'Tags: Online, Retorno');
  expect(vezes).toBe(2);
  // A segunda tentativa leva a versão que a primeira devolveu.
  expect(gravados.map((g) => (g.corpo as AlunoRequest).versao)).toEqual([1, 2]);
});

test('meta do peso: o padrão dito na opção e a explicação no ⓘ, em lista', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  await expect(page.getByRole('radio', { name: 'Padrão da consultoria (Reduzir)', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Sobre Meta do peso' }).click();
  const popover = page.getByRole('dialog');
  for (const frase of ['Verde: o peso vai na direção da meta.', 'Vermelho: vai na direção contrária.', 'O padrão fica em Configurações › Padrões do acompanhamento.']) await expect(popover.getByText(frase, { exact: true })).toBeVisible();
  await capturar(page, '1280-meta');
});

test('sem permissão de dados sensíveis: CPF, endereço, objetivo, meta e observações continuam escondidos', async ({ page }) => {
  await abrir(page, { largura: 1280, eu: ACESSO_TOTAL.filter((p) => p !== 'ALUNO_SENSIVEL_LER' && p !== 'ALUNO_SENSIVEL_ALTERAR') });
  await expect(campo(page, 'Data de nascimento (opcional)')).toBeVisible();
  for (const rotulo of ['CPF (opcional)', 'CEP (opcional)', 'Objetivo (opcional)', 'Observações (opcional)']) await expect(page.getByLabel(rotulo, { exact: true })).toHaveCount(0);
  await expect(page.getByText('Meta do peso', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Dado sensível', { exact: true })).toHaveCount(0);
  await capturar(page, '1280-sem-sensivel');
});

for (const [largura, tema] of [[1280, 'ESCURO'], [390, 'ESCURO'], [1920, 'CLARO'], [390, 'CLARO']] as const) {
  test(`Novo aluno e tema ${tema} em ${largura} px: a mesma ordem, sem rolar para o lado`, async ({ page }) => {
    await abrir(page, { largura, tema, novo: true });
    await expect(campo(page, 'Instagram: @usuário ou link')).toHaveValue('');
    await expect(page.getByRole('radio', { name: 'Padrão da consultoria (Reduzir)', exact: true })).toBeChecked();
    await expect(page.getByText('Tags', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await capturar(page, `novo-${largura}-${tema.toLowerCase()}`);
  });
}
