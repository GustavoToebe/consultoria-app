import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, Cuidado, DadosDoCuidado } from '../src/api/tipos';
import { abrirCuidados, ALERGIA, cuidado, DOR_INFORMADA, ENTORSE, escolherTipo, ID, TENDINITE } from './cuidados-falsos';
import { erroApi, json, PERMISSOES_TREINADOR, type PedidoFalso } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Folha "Cadastrar / Editar cuidado de saúde" da ficha (`docs/planos/cuidados-de-saude.md`, A1), em 390 e 1280 px: os campos
 * mudam com o tipo; região (radiogroup com setas) e lado; alérgeno, grupo ou alimento da biblioteca; nível, orientação e
 * anotação interna; "Falta confirmar" que o salvar confirma; o erro 422 no campo e o 409 sem perder o digitado; "Sair sem
 * salvar?". Relógio em 19/10/2026. API simulada, só dados fictícios.
 */
const PASTA: Alimento = {
  id: 'b1000000-0000-4000-8000-000000000001', nome: 'Pasta fictícia de amendoim', grupo: 'Leguminosas', baseQuantidade: 100, baseUnidade: 'g',
  kcal: 580, proteina: 25, carboidrato: 20, gordura: 48, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null,
};

async function abrir(page: Page, largura: number, cuidados: Cuidado[] = [], rotas: Parameters<typeof abrirCuidados>[1]['rotas'] = {}, extra: Partial<Parameters<typeof abrirCuidados>[1]> = {}) {
  return abrirCuidados(page, {
    largura, cuidados, permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER'], ...extra, rotas: {
      'GET /alimentos': { corpo: [PASTA] },
      [`POST /alunos/${ID}/cuidados`]: (p, route) => json(route, cuidado('novo', p.corpo as DadosDoCuidado)),
      [`PUT /alunos/${ID}/cuidados/{id}`]: (p, route) => json(route, cuidado('salvo', p.corpo as DadosDoCuidado)),
      ...rotas,
    },
  });
}
const cadastrar = async (page: Page) => {
  await page.getByRole('button', { name: /^Cadastrar/ }).click();
  return page.getByRole('dialog', { name: 'Cadastrar cuidado de saúde' });
};
const editar = async (page: Page, nome: string, acao = 'Editar') => {
  await page.getByRole('button', { name: `Mais ações: ${nome}` }).click();
  await page.getByRole('dialog', { name: nome }).getByRole('button', { name: new RegExp(`^${acao}`) }).click();
  return page.getByRole('dialog', { name: 'Editar cuidado de saúde' });
};
const envios = (pedidos: PedidoFalso[], metodo: 'POST' | 'PUT') => pedidos.filter((p) => p.metodo === metodo && p.caminho.includes('/cuidados')).map((p) => p.corpo);
const caixa = async (l: Locator) => (await caixaParada(l))!;
/** O cadastro leva a chave que a API usa para não duplicar no reenvio. */
const NOVO = { pedidoId: expect.any(String) };
const salvar = (folha: Locator) => folha.getByRole('button', { name: 'Salvar', exact: true });
const VAZIO: DadosDoCuidado = {
  tipo: 'LESAO', codigo: null, alimentoId: null, catalogoAlimentoId: null, grupoDoAlimento: null, nomeDoAlimento: null, oQue: null, regiao: null, regiaoTexto: null, lado: null,
  gravidadeInformada: null, intensidade: null, inicio: null, fim: null, situacao: 'CONFIRMADO', emRecuperacao: false, nivel: null, orientacao: null, anotacaoInterna: null,
};
/** No PC o motivo do Salvar apagado é a dica do botão (no foco); no celular a peça o escreve sob o botão. */
async function motivoDoSalvar(page: Page, folha: Locator, texto: string) {
  await expect(salvar(folha)).toBeDisabled();
  if (page.viewportSize()!.width < 768) { await expect(folha.getByText(texto, { exact: true })).toBeVisible(); return; }
  await salvar(folha).focus();
  await expect(page.getByTestId('dica-do-botao')).toHaveText(texto);
}

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('lesão: só o Tipo ao abrir; grade de 11 regiões sem buraco, lado, situação e datas; o corpo sai completo', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura);
      const folha = await cadastrar(page);
      await expect(folha.getByRole('button', { name: 'Dado de saúde' })).toBeVisible();
      await expect(folha.getByRole('radio')).toHaveCount(0);
      await motivoDoSalvar(page, folha, 'Escolha o tipo');
      await escolherTipo(page, folha, 'Lesão');
      const grade = folha.getByRole('radiogroup', { name: 'Região do corpo' });
      const regioes = grade.getByRole('radio');
      await expect(regioes).toHaveText(['Ombro', 'Cotovelo', 'Punho', 'Cervical', 'Torácica', 'Lombar', 'Quadril', 'Joelho', 'Tornozelo', 'Pé', 'Outra']);
      for (const r of await regioes.all()) {
        expect((await caixa(r)).height).toBeGreaterThanOrEqual(44);
        expect(await r.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      // 3 por linha e a última (Pé, Outra) até a borda direita das outras.
      const [punho, outra] = [await caixa(regioes.nth(2)), await caixa(regioes.nth(10))];
      expect(Math.abs(punho.x + punho.width - (outra.x + outra.width))).toBeLessThan(2);
      const oQueE = await caixa(folha.getByLabel('O que é (opcional)'));
      expect(Math.abs(punho.x + punho.width - (oQueE.x + oQueE.width))).toBeLessThan(2);
      await motivoDoSalvar(page, folha, 'Escolha a região do corpo');
      const regiao = (nome: string) => grade.getByRole('radio', { name: nome, exact: true });
      await regiao('Ombro').click();
      await regiao('Ombro').focus();
      await page.keyboard.press('ArrowRight');
      await expect(regiao('Cotovelo')).toBeFocused();
      await folha.getByRole('radio', { name: 'Direito', exact: true }).click();
      // Coluna não tem lado.
      await regiao('Torácica').click();
      await expect(folha.getByRole('radiogroup', { name: 'Lado (opcional)' })).toHaveCount(0);
      await regiao('Joelho').click();
      await expect(folha.getByRole('radio', { name: 'Direito', exact: true })).toHaveAttribute('aria-checked', 'false');
      await folha.getByRole('radio', { name: 'Ambos', exact: true }).click();
      await expect(folha.getByText('Sem escolher, a ficha mostra “Definir nível”.', { exact: true })).toBeVisible();
      await folha.getByRole('radio', { name: 'Com cuidado', exact: true }).click();
      await folha.getByRole('radio', { name: 'Em recuperação' }).click();
      await folha.getByRole('button', { name: 'Usar hoje no Início' }).click();
      await folha.getByLabel('O que é (opcional)').fill('Tendinite');
      await folha.getByLabel('Orientação (opcional)').fill('Evitar salto.');
      await folha.getByLabel('Anotação da equipe (opcional)').fill('Rever em novembro.');
      await expect(folha.getByText('O aluno não vê.', { exact: true })).toBeVisible();
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/folha-lesao-fim-${largura}.png` });
      await salvar(folha).click();
      await expect(folha).toHaveCount(0);
      await expect(page.getByText('Cuidado cadastrado.', { exact: true })).toBeVisible();
      expect(envios(pedidos, 'POST')).toEqual([{
        ...VAZIO, ...NOVO, regiao: 'JOELHO', lado: 'AMBOS', oQue: 'Tendinite', inicio: '2026-10-19', emRecuperacao: true, nivel: 'COM_CUIDADO',
        orientacao: 'Evitar salto.', anotacaoInterna: 'Rever em novembro.',
      }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('dor: "Outra" abre "Qual região?" com o foco e a intensidade vai de 0 a 10', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura);
      const folha = await cadastrar(page);
      await escolherTipo(page, folha, 'Dor');
      await folha.getByRole('radio', { name: 'Outra', exact: true }).click();
      const qual = folha.getByLabel('Qual região?');
      await expect(qual).toBeFocused();
      await motivoDoSalvar(page, folha, 'Escreva qual é a região');
      await qual.fill('Antebraço');
      await folha.getByRole('radio', { name: '7 de 10' }).click();
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/folha-dor-${largura}.png` });
      await salvar(folha).click();
      await expect(folha).toHaveCount(0);
      expect(envios(pedidos, 'POST')).toEqual([{ ...VAZIO, ...NOVO, tipo: 'DOR', regiao: 'OUTRA', regiaoTexto: 'Antebraço', intensidade: 7 }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('alergia e intolerância: lista com alérgenos e grupos, alimento da biblioteca, e a lactose que não passa para alergia', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura);
      const folha = await cadastrar(page);
      await escolherTipo(page, folha, 'Intolerância');
      await expect(folha.getByRole('radiogroup', { name: 'Região do corpo' })).toHaveCount(0);
      await motivoDoSalvar(page, folha, 'Escolha na lista ou escreva o que é');
      const lista = folha.getByRole('button', { name: /^Alérgeno ou grupo de alimentos: / });
      await lista.click();
      await page.getByRole('option', { name: 'Lactose', exact: true }).click();
      await expect(folha.getByText('Sem escolher, vale “Com cuidado”.', { exact: true })).toBeVisible();
      await expect(salvar(folha)).toBeEnabled();
      await escolherTipo(page, folha, 'Alergia alimentar');
      await expect(folha.getByText('Sem escolher, vale “Não usar”.', { exact: true })).toBeVisible();
      await expect(salvar(folha)).toBeDisabled();
      // O grupo da biblioteca está na mesma lista, com busca.
      await lista.click();
      await page.getByLabel('Buscar na lista').fill('legum');
      await page.getByRole('option', { name: 'Leguminosas, Grupo da biblioteca' }).click();
      await expect(salvar(folha)).toBeEnabled();
      await folha.getByRole('button', { name: 'Escolher um alimento da biblioteca' }).click();
      const escolha = page.getByRole('dialog', { name: 'Escolher alimento' });
      await escolha.getByRole('option', { name: /^Pasta fictícia de amendoim/ }).click();
      await expect(escolha).toHaveCount(0);
      await expect(folha.getByText('Pasta fictícia de amendoim', { exact: true })).toBeVisible();
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/folha-alergia-${largura}.png` });
      await salvar(folha).click();
      await expect(folha).toHaveCount(0);
      expect(envios(pedidos, 'POST')).toEqual([{ ...VAZIO, ...NOVO, tipo: 'ALERGIA_ALIMENTAR', alimentoId: PASTA.id }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('alergia alimentar: o nome do alimento é obrigatório, e tirar ou trocar não apaga o detalhe', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura);
      const folha = await cadastrar(page);
      await escolherTipo(page, folha, 'Alergia alimentar');
      const detalhe = folha.getByLabel('Detalhe (opcional)');
      await detalhe.fill('coceira na boca');
      await motivoDoSalvar(page, folha, 'Escolha na lista ou escreva o nome do alimento');
      const nome = folha.getByLabel('Nome do alimento');
      await nome.fill('Fruta inventada');
      await expect(salvar(folha)).toBeEnabled();
      await folha.getByRole('button', { name: 'Escolher um alimento da biblioteca' }).click();
      await page.getByRole('dialog', { name: 'Escolher alimento' }).getByRole('option', { name: /^Pasta fictícia de amendoim/ }).click();
      await expect(nome).toHaveCount(0);
      await expect(detalhe).toHaveValue('coceira na boca');
      await folha.getByRole('button', { name: 'Tirar o alimento' }).click();
      await expect(detalhe).toHaveValue('coceira na boca');
      await nome.fill('Fruta inventada');
      await salvar(folha).click();
      await expect(folha).toHaveCount(0);
      expect(envios(pedidos, 'POST')).toEqual([{ ...VAZIO, ...NOVO, tipo: 'ALERGIA_ALIMENTAR', nomeDoAlimento: 'Fruta inventada', oQue: 'coceira na boca' }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('resposta perdida: salvar de novo manda a mesma chave', async ({ page }) => {
      let tentativas = 0;
      const { pedidos } = await abrir(page, largura, [], {
        [`POST /alunos/${ID}/cuidados`]: (p, route) => (++tentativas === 1
          ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, cuidado('novo', p.corpo as DadosDoCuidado))),
      });
      const folha = await cadastrar(page);
      await escolherTipo(page, folha, 'Medicamento');
      await folha.getByLabel('O que é', { exact: true }).fill('Remédio fictício');
      await salvar(folha).click();
      await expect(folha.getByText('Falha fictícia.')).toBeVisible();
      await salvar(folha).click();
      await expect(folha).toHaveCount(0);
      const chaves = envios(pedidos, 'POST').map((c) => (c as { pedidoId?: string }).pedidoId);
      expect(chaves).toEqual([expect.any(String), chaves[0]]);
    });

    test('falta confirmar: abrir e salvar sem mudar nada confirma, com a versão lida', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura, [DOR_INFORMADA]);
      const folha = await editar(page, 'Dor, Lombar', 'Conferir e confirmar');
      await expect(folha.getByText(/^Falta confirmar\. Confira os dados/)).toBeVisible();
      await salvar(folha).click();
      await expect(folha).toHaveCount(0);
      expect(envios(pedidos, 'PUT')).toEqual([{ ...VAZIO, tipo: 'DOR', regiao: 'LOMBAR', intensidade: 6, inicio: '2026-10-10', versao: 1 }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('erros: o 422 aparece no campo; o 409 guarda o digitado e oferece descartar e recarregar', async ({ page }) => {
      let resposta = erroApi(422, 'Revise os dados.', 'CUIDADO_INVALIDO', [{ field: 'oQue', message: 'Mensagem fictícia do campo.' }]);
      const { pedidos, errosDaPagina } = await abrir(page, largura, [TENDINITE], { [`PUT /alunos/${ID}/cuidados/{id}`]: (_p, route) => json(route, resposta.corpo, resposta.status) });
      const folha = await editar(page, 'Tendinite, Ombro direito');
      const oQue = folha.getByLabel('O que é (opcional)');
      await expect(oQue).toHaveValue('Tendinite');
      await oQue.fill('Tendinite do supraespinal');
      await salvar(folha).click();
      await expect(folha.getByText('Mensagem fictícia do campo.')).toBeVisible();
      await expect(oQue).toHaveAttribute('aria-invalid', 'true');
      resposta = erroApi(409, 'Outra pessoa alterou este registro. Recarregue para ver a versão atual.', 'CONFLITO_EDICAO');
      await salvar(folha).click();
      await expect(folha.getByText(/^Outra pessoa alterou este registro/)).toBeVisible();
      await expect(oQue).toHaveValue('Tendinite do supraespinal');
      const leituras = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ID}/cuidados`).length;
      const antes = leituras();
      await folha.getByRole('button', { name: 'Descartar e recarregar' }).click();
      await expect(folha).toHaveCount(0);
      await expect.poll(leituras).toBeGreaterThan(antes);
      expect(errosDaPagina).toEqual([]);
    });

    test('resolvido: o Fim aparece com o gravado; fim antes do início trava; sair pergunta só com alteração', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura, [ENTORSE]);
      await page.getByRole('button', { name: 'Resolvidos (1)' }).click();
      let folha = await editar(page, 'Entorse leve, Joelho esquerdo');
      await expect(folha.getByRole('radio', { name: 'Resolvido' })).toHaveAttribute('aria-checked', 'true');
      const fim = folha.getByLabel('Fim (opcional)');
      await expect(fim).toHaveValue('15/05/2026');
      await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(folha).toHaveCount(0);
      folha = await editar(page, 'Entorse leve, Joelho esquerdo');
      await fim.fill('01/01/2026');
      await expect(folha.getByText('O fim não pode ser antes do início.', { exact: true })).toBeVisible();
      await motivoDoSalvar(page, folha, 'Corrija a data de fim');
      await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
      const pergunta = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
      await pergunta.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(fim).toHaveValue('01/01/2026');
      await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await pergunta.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
      await expect(folha).toHaveCount(0);
      expect(envios(pedidos, 'PUT')).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('1280px: "Definir nível" abre a folha com o foco no Nível', async ({ page }) => {
  await abrir(page, 1280, [cuidado('c-sem', { oQue: 'Hérnia', regiao: 'LOMBAR' })]);
  await page.getByRole('button', { name: 'Definir nível: Hérnia, Lombar' }).click();
  const folha = page.getByRole('dialog', { name: 'Editar cuidado de saúde' });
  await expect(folha.getByRole('radio', { name: 'Não usar', exact: true })).toBeFocused();
  await expect(folha.getByRole('radio', { name: 'Não usar', exact: true })).toBeInViewport();
});

test('sem ver a biblioteca: a lista de alérgenos segue, sem o botão do alimento e sem buscar a biblioteca', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280, [ALERGIA], {}, { permissoes: PERMISSOES_TREINADOR });
  const folha = await editar(page, 'Amendoim');
  await expect(folha.getByRole('button', { name: 'Alérgeno ou grupo de alimentos: Amendoim. Escolher.' })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Escolher um alimento da biblioteca' })).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho.startsWith('/alimentos'))).toEqual([]);
});

test('390 px com o texto EXTRA: as regiões e o rodapé não cortam nem criam rolagem lateral', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, [], {}, { preferencias: { tamanhoTexto: 'EXTRA' } });
  const folha = await cadastrar(page);
  await escolherTipo(page, folha, 'Lesão');
  for (const r of await folha.getByRole('radiogroup', { name: 'Região do corpo' }).getByRole('radio').all()) {
    expect(await r.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});
