import { expect, test, type Page, type Route } from '@playwright/test';

import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Importação em etapas (análise do vídeo de 29/10 e referência de 30/10): lista separada do assistente, destino em
 * cartões e arquivo juntos, configuração com ajuda, a planilha com o campo de cada coluna (lista suspensa com busca no
 * PC, folha no celular), busca, correção de célula e lixeira por linha, resumo Total / Novos / Atualizados / Com erro e o
 * resultado. Desde 31/10 (reunião de 30/10) o assistente é uma tela inteira (`/treinador/importacao/nova`), com guarda de
 * saída, aviso de título de coluna com cara de dado e erros agrupados por motivo. API falsa, dados fictícios. 390 e 1280
 * são a mesma página com a largura trocada.
 */
const ID = 'i0000000-0000-4000-8000-000000000001';
const ITEM = {
  id: ID, destino: 'alunos', nomeArquivo: 'alunos.csv', criadoEm: '2026-01-15T15:00:00Z',
  linhas: 3, novos: 2, atualizados: 0, ignorados: 0, comErro: 1, situacao: 'CONCLUIDA_COM_ERROS',
};
const DETALHE = {
  ...ITEM, configuracao: {}, erros: [
    { linha: 4, campo: 'nome', motivo: 'Informe o nome.' },
    { linha: 5, campo: 'email', motivo: 'E-mail inválido.' },
    { linha: 7, campo: 'email', motivo: 'E-mail inválido.' },
    { linha: 8, campo: 'email', motivo: 'E-mail inválido.' },
  ],
  avisos: [],
};
const CSV = 'Aluno;E-mail;Apelido\nAna Fictícia;ana.ficticia@exemplo.com;Aninha\n';
const COLUNAS = {
  abas: ['Dados', 'Instruções'], aba: 0, colunas: ['Aluno', 'E-mail', 'Apelido'], linhas: 3,
  amostra: [
    ['Ana Fictícia', 'ana.ficticia@exemplo.com', 'Aninha'],
    ['Bruno Fictício', 'bruno.ficticio@exemplo.com', ''],
    ['', 'sem.nome@exemplo.com', ''],
  ],
  numerosDasLinhas: [2, 3, 4], amostraCortada: false, celulasCortadas: [],
  // A linha do cabeçalho e o mapeamento vêm da API (entrada única, 26/11).
  linhaDoCabecalho: 1,
  sugestoes: [{ campo: 'nome', coluna: 0, confianca: 'SINONIMO' }, { campo: 'email', coluna: 1, confianca: 'EXATA' }],
};
/** O reconhecimento do arquivo (`POST /importacoes/reconhecer`): uma aba de alunos, a primeira de duas. */
const UMA_ABA = {
  trilha: 'UMA_ABA', aba: 0, destino: 'alunos',
  abas: [
    { indice: 0, nome: 'Dados', destino: 'alunos', tipoNaPlanilhaCompleta: 'ALUNOS', linhaDoCabecalho: 1, linhas: 3 },
    { indice: 1, nome: 'Instruções', destino: null, tipoNaPlanilhaCompleta: null, linhaDoCabecalho: 1, linhas: 2 },
  ],
};
const DESCONHECIDA = { trilha: 'DESCONHECIDA', aba: null, destino: null, abas: [{ indice: 0, nome: 'Planilha1', destino: null, tipoNaPlanilhaCompleta: null, linhaDoCabecalho: 1, linhas: 3 }] };
/** Planilha maior que a amostra: 60 linhas vieram, de 1.500 no arquivo. */
const COLUNAS_GRANDES = {
  ...COLUNAS, linhas: 1500, amostraCortada: true,
  amostra: Array.from({ length: 60 }, (_, i) => [`Pessoa Fictícia ${i + 1}`, `p${i + 1}@exemplo.com`, '']),
  numerosDasLinhas: Array.from({ length: 60 }, (_, i) => i + 2),
};
const PREVIA = {
  hash: 'hash-falso', linhas: 3, novos: 1, atualizados: 1, ignorados: 0, comErro: 1,
  erros: [{ linha: 4, campo: 'nome', motivo: 'Informe o nome.' }], errosAlem: 0, amostra: [],
};
const PREVIA_CORRIGIDA = { ...PREVIA, hash: 'hash-corrigido', novos: 2, comErro: 0, erros: [] };

type Configuracao = { ajustes?: { celulas: { linha: number; coluna: number; valor: string }[]; removidas: number[] } };

async function preparar(page: Page, largura: number, colunas: object = COLUNAS, reconhecer: (route: Route) => Promise<void> = (route) => json(route, UMA_ABA)) {
  await page.setViewportSize({ width: largura, height: 900 });
  const pedidos = { previa: 0, reconhecer: 0, colunas: [] as string[], configuracao: null as Configuracao | null };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /importacoes': { corpo: { itens: [ITEM], total: 1, pagina: 0 } },
    [`GET /importacoes/${ID}`]: { corpo: DETALHE },
    [`GET /importacoes/${ID}/erros.csv`]: (_pedido, route) => route.fulfill({
      status: 200, contentType: 'text/csv;charset=utf-8', body: 'Linha;Campo;Motivo\n4;nome;Informe o nome.\n',
    }),
    'POST /importacoes/reconhecer': (_pedido, route) => {
      pedidos.reconhecer += 1;
      return reconhecer(route);
    },
    'POST /importacoes/alunos/colunas': (pedido, route) => {
      pedidos.colunas.push(pedido.busca.toString());
      return json(route, colunas);
    },
    'POST /importacoes/alunos/previa': (_pedido, route) => {
      pedidos.previa += 1;
      const corpo = route.request().postDataBuffer()?.toString('utf8') ?? '';
      const inicio = corpo.indexOf('{"aba"');
      pedidos.configuracao = inicio >= 0 ? JSON.parse(corpo.slice(inicio, corpo.indexOf('\r\n--', inicio))) : null;
      // A correção da célula vazia (linha 4, coluna "Aluno") resolve o único erro.
      const corrigiu = pedidos.configuracao?.ajustes?.celulas.some((c) => c.linha === 4 && c.coluna === 0 && c.valor.trim() !== '');
      return json(route, corrigiu ? PREVIA_CORRIGIDA : PREVIA);
    },
    'POST /importacoes/alunos': (_pedido, route) => json(route, {
      ...DETALHE, situacao: 'CONCLUIDA_COM_ERROS', novos: 1, atualizados: 1, comErro: 1,
      // Aluno novo com e-mail de outra conta: gravado, sem acesso ao app (D4).
      avisos: [{ linha: 3, campo: 'email', motivo: 'E-mail já usado por outra conta: o aluno foi salvo sem acesso ao app. Para liberar, troque o e-mail na ficha.' }],
    }),
  });
  return { ...api, pedidos };
}

/** Escolhe o campo da coluna: a mesma lista com busca, colada ao botão no PC e numa folha no celular. */
async function escolherCampo(page: Page, botao: RegExp, coluna: string, campo: string, busca?: string) {
  await page.getByRole('button', { name: botao }).first().click();
  const lista = page.getByRole('dialog', { name: `Campo da coluna “${coluna}”` });
  if (busca) await lista.getByLabel('Buscar campo').fill(busca);
  await lista.getByRole('option', { name: new RegExp(`^${campo}`) }).click();
  await expect(lista).toHaveCount(0);
}

/** Modal da importação (18/11): "Nova importação" abre a escolha; "Importação manual" + Continuar leva ao assistente. */
async function abrirAssistente(page: Page) {
  await page.getByRole('button', { name: 'Nova importação' }).click();
  const modal = page.getByRole('dialog', { name: 'Nova importação' });
  await modal.getByRole('radio', { name: /^Importação manual/ }).click();
  await modal.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/\/treinador\/importacao\/nova$/);
}

for (const largura of [390, 1280]) {
  test(`lista, modelos e histórico em ${largura}px`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await preparar(page, largura);
    await page.goto('/treinador/importacao');
    await expect(page.getByText('Concluída com erros')).toBeVisible();
    // Sem o nome do arquivo (só a extensão fica guardada), a importação é o destino e a data.
    await page.getByRole('button', { name: /^Abrir a importação de Alunos de 15\/01\/2026/ }).click();
    await expect(page.getByRole('dialog').getByText('Importação de Alunos').first()).toBeVisible();
    await expect(page.getByText('Com erro (ficaram de fora)')).toBeVisible();
    // Erros iguais num item só, com as linhas; o erro de uma linha continua como antes.
    await expect(page.getByText('E-mail: E-mail inválido. · 3 linhas: 5, 7, 8')).toBeVisible();
    await expect(page.getByText('Linha 4 · Nome: Informe o nome.')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar CSV de erros' }).click();
    expect((await download).suggestedFilename()).toBe('erros.csv');
    await page.getByRole('button', { name: 'Fechar' }).click();

    await page.getByRole('button', { name: 'Modelos de planilha' }).click();
    await expect(page.getByRole('button', { name: 'CSV de Alunos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Excel de Pesos' })).toBeVisible();
    await page.getByRole('button', { name: 'Fechar' }).click();

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`assistente em etapas, do destino ao resultado, em ${largura}px`, async ({ page }) => {
    const { naoTratadas, errosDaPagina, pedidos } = await preparar(page, largura);
    await page.goto('/treinador/importacao');
    await abrirAssistente(page);
    const folha = page.locator('body');
    await expect(folha.getByText(/Arquivo e destino/).first()).toBeVisible();

    // Etapa 1 (entrada única): primeiro o arquivo; o destino só aparece depois dele; o .xls antigo não passa nem vai à API.
    await expect(folha.getByText(largura < 768 ? 'Escolha o arquivo' : 'Arraste o arquivo aqui', { exact: true })).toBeVisible();
    await expect(folha.getByText('XLSX ou CSV · até 900 KB')).toBeVisible();
    await expect(folha.getByText('Escolha o arquivo da planilha.')).toBeVisible();
    const destinos = folha.getByRole('radiogroup', { name: 'O que vai importar' });
    await expect(destinos).toHaveCount(0);
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'alunos.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') });
    await expect(folha.getByText('Salve como .xlsx no Excel e envie de novo.').first()).toBeVisible();
    await expect(destinos).toHaveCount(0);
    expect(pedidos.reconhecer).toBe(0);
    // O arquivo reconhecido já marca o destino e diz em que aba estão os dados.
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'alunos.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await expect(folha.getByText('alunos.csv')).toBeVisible();
    await expect(folha.getByText(/CSV · \d+ bytes · selecionado, ainda não enviado/)).toBeVisible();
    await expect(folha.getByText('Reconhecido: Alunos, na aba “Dados”. Se não for, escolha outro destino.')).toBeVisible();
    await expect(destinos.getByRole('radio', { name: 'Alunos' })).toHaveAttribute('aria-checked', 'true');
    await expect(destinos.getByRole('radio', { name: 'Pesos' })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Baixar modelo Excel' })).toBeVisible();
    expect(pedidos.reconhecer).toBe(1);
    await folha.getByRole('button', { name: 'Continuar' }).click();

    // Etapa 2: aba, cabeçalho, chave e regra com a frase de ajuda.
    await expect(folha.getByText('3 linhas de dados na aba “Dados”', { exact: false })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Linha do cabeçalho: Linha 1. Escolher.' })).toBeVisible();
    await expect(folha.getByText('Deixa o cadastro como está e não usa a linha.')).toBeVisible();
    await folha.getByRole('button', { name: 'Continuar' }).click();

    // Etapa 3: a planilha com o ID do arquivo e o campo em cada coluna, como a API sugeriu ("Aluno" é Nome pelo sinônimo).
    await expect(folha.getByLabel('Linha 3, coluna “Aluno”')).toHaveValue('Bruno Fictício');
    await expect(folha.getByRole('button', { name: /Campo: Cadastro > Nome/ })).toBeVisible();
    await expect(folha.getByRole('button', { name: /Campo: Cadastro > E-mail/ })).toBeVisible();
    await expect(folha.getByRole('button', { name: /Campo: Não importar/ })).toBeVisible();
    // Tirar o Nome trava a validação com o motivo; a busca da lista acha o campo de novo.
    await escolherCampo(page, /Campo: Cadastro > Nome/, 'Aluno', 'Não importar');
    await expect(folha.getByText('Falta escolher a coluna de: Nome.')).toBeVisible();
    await expect(folha.getByText('Escolha a coluna de Nome.')).toBeVisible();
    await escolherCampo(page, /Campo: Não importar/, 'Aluno', 'Cadastro > Nome, Obrigatório', 'nome');
    await expect(folha.getByText('Falta escolher a coluna de: Nome.')).toHaveCount(0);

    // Busca na tabela.
    await folha.getByLabel('Pesquisar na planilha').fill('bruno');
    await expect(folha.getByLabel('Linha 2, coluna “Aluno”')).toHaveCount(0);
    await expect(folha.getByLabel('Linha 3, coluna “Aluno”')).toBeVisible();
    await folha.getByLabel('Pesquisar na planilha').fill('');

    // Tirar uma linha e desfazer.
    await folha.getByRole('button', { name: 'Tirar a linha 3' }).click();
    await expect(folha.getByLabel('Linha 3, coluna “Aluno”')).toHaveCount(0);
    await expect(folha.getByText('1 linha tirada (3)')).toBeVisible();
    await folha.getByRole('button', { name: 'Desfazer a última' }).click();
    await expect(folha.getByLabel('Linha 3, coluna “Aluno”')).toBeVisible();
    await folha.getByRole('button', { name: 'Validar' }).click();

    // Etapa 4: resumo, o que vai acontecer e o erro com linha, campo e coluna.
    await expect(folha.getByLabel('Total: 3')).toBeVisible();
    // Números neutros com o que cada linha vira: novos, atualizados, já existentes e com erro (guia de 11/11, pág. 14).
    await expect(folha.getByLabel('Novos: 1')).toBeVisible();
    await expect(folha.getByLabel('Atualizados: 1')).toBeVisible();
    await expect(folha.getByLabel('Já existem (ficam como estão): 0')).toBeVisible();
    await expect(folha.getByLabel('Com erro (ficam de fora): 1')).toBeVisible();
    await expect(folha.getByText('Ao confirmar, a importação vai criar 1 registro e atualizar 1.')).toBeVisible();
    await expect(folha.getByText('Linha 4 · Nome (coluna “Aluno”): Informe o nome.')).toBeVisible();
    expect(pedidos.previa).toBe(1);
    expect(pedidos.configuracao).toMatchObject({ aba: 0, linhaDoCabecalho: 1, chave: 'email', existentes: 'IGNORAR', mapeamento: { nome: 0, email: 1 } });
    expect(pedidos.configuracao?.ajustes).toBeUndefined();

    // Corrigir na tabela: só a linha com erro, o motivo na célula; corrigir e validar de novo zera os erros.
    await folha.getByRole('button', { name: 'Corrigir na tabela' }).click();
    await expect(folha.getByLabel('Linha 2, coluna “Aluno”')).toHaveCount(0);
    await expect(folha.getByText('Informe o nome.')).toBeVisible();
    const celula = folha.getByLabel('Linha 4, coluna “Aluno”');
    await celula.fill('Carla Fictícia');
    await celula.press('Enter');
    await expect(folha.getByText('1 célula corrigida')).toBeVisible();
    await expect(folha.getByText('Corrigida ·')).toBeVisible();
    await folha.getByRole('button', { name: 'Mostrar todas as linhas' }).click();
    await expect(folha.getByLabel('Linha 2, coluna “Aluno”')).toBeVisible();
    await folha.getByRole('button', { name: 'Validar' }).click();
    await expect(folha.getByLabel('Com erro (ficam de fora): 0')).toBeVisible();
    expect(pedidos.previa).toBe(2);
    expect(pedidos.configuracao?.ajustes).toEqual({ celulas: [{ linha: 4, coluna: 0, valor: 'Carla Fictícia' }], removidas: [] });

    // Voltar e mudar o mapeamento invalida a prévia: validar de novo pede outra (a correção continua).
    await folha.getByRole('button', { name: 'Voltar' }).click();
    await escolherCampo(page, /Campo: Não importar/, 'Apelido', 'Cadastro > Telefone');
    await folha.getByRole('button', { name: 'Validar' }).click();
    await expect(folha.getByLabel('Novos: 2')).toBeVisible();
    expect(pedidos.previa).toBe(3);
    expect(pedidos.configuracao?.ajustes?.celulas).toHaveLength(1);

    await folha.getByRole('button', { name: 'Confirmar importação' }).click();
    // O resultado com erros não parece sucesso completo: selo âmbar com a situação.
    await expect(folha.getByText('Concluída com erros')).toBeVisible();
    // A frase do topo diz só o que aconteceu (A4 de 21/12); os cartões detalham, com o zero apagado.
    await expect(page.getByTestId('resumo-do-resultado')).toHaveText('1 aluno novo, 1 aluno atualizado, 1 linha com erro.');
    await expect(folha.getByLabel('Novos: 1')).toBeVisible();
    await expect(folha.getByLabel('Atualizados: 1')).toBeVisible();
    await expect(folha.getByText('Alunos salvos sem acesso ao app')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`resultado-${largura}.png`), fullPage: true });
    await expect(folha.getByText(/Linha 3 · E-mail: E-mail já usado por outra conta/)).toBeVisible();
    await folha.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByText('Importação registrada.')).toBeVisible();
    await expect(page).toHaveURL(/\/treinador\/importacao$/);

    // A primeira leitura não manda a linha do cabeçalho: a API detecta.
    expect(pedidos.colunas).toEqual(['aba=0']);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`atualizar a situação de quem já é aluno avisa da inativação antes de gravar em ${largura}px`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await preparar(page, largura);
    await page.goto('/treinador/importacao');
    await abrirAssistente(page);
    const folha = page.locator('body');
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'alunos.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await expect(folha.getByRole('radio', { name: 'Alunos' })).toHaveAttribute('aria-checked', 'true');
    await folha.getByRole('button', { name: 'Continuar' }).click();
    await folha.getByRole('button', { name: 'Se já existir: Ignorar. Escolher.' }).click();
    await page.getByRole('radio', { name: /^Atualizar/ }).click();
    await folha.getByRole('button', { name: 'Continuar' }).click();
    await escolherCampo(page, /Campo: Não importar/, 'Apelido', 'Acompanhamento > Situação');
    await folha.getByRole('button', { name: 'Validar' }).click();

    await folha.getByRole('button', { name: 'Confirmar importação' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Confirmar a importação?' });
    await expect(painel.getByText(/como inativo na planilha sai do app na hora/)).toBeVisible();
    await expect(painel.getByText(/parcelas de cobrança avulsa que vencem de hoje em diante serão canceladas/)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`aviso-inativar-${largura}.png`) });
    await painel.getByRole('button', { name: 'Cancelar' }).click();
    await expect(painel).toHaveCount(0);
    await expect(folha.getByText('Concluída com erros')).toHaveCount(0);

    await folha.getByRole('button', { name: 'Confirmar importação' }).click();
    await painel.getByRole('button', { name: 'Confirmar importação' }).click();
    await expect(folha.getByText('Concluída com erros')).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`planilha maior que a amostra: aviso do corte, páginas e busca em ${largura}px`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await preparar(page, largura, COLUNAS_GRANDES);
    await page.goto('/treinador/importacao');
    await abrirAssistente(page);
    const folha = page.locator('body');
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'alunos.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await expect(folha.getByRole('radio', { name: 'Alunos' })).toHaveAttribute('aria-checked', 'true');
    await folha.getByRole('button', { name: 'Continuar' }).click();
    await folha.getByRole('button', { name: 'Continuar' }).click();

    await expect(folha.getByText('Mostrando as primeiras 60 de 1500 linhas. A validação confere todas.')).toBeVisible();
    await expect(folha.getByText('Página 1 de 2 · 60 linhas')).toBeVisible();
    await expect(folha.getByLabel('Linha 51, coluna “Aluno”')).toHaveValue('Pessoa Fictícia 50');
    await expect(folha.getByLabel('Linha 52, coluna “Aluno”')).toHaveCount(0);
    await folha.getByRole('button', { name: 'Próxima' }).click();
    await expect(folha.getByLabel('Linha 61, coluna “Aluno”')).toHaveValue('Pessoa Fictícia 60');
    if (largura >= 768) {
      // Teclado na lista suspensa: busca, setas e Enter escolhem; Esc fecha e o foco volta ao botão.
      // A página 2 é curta e o botão fica sob o cabeçalho da tela: sem trazê-lo para o meio antes, a rolagem que o
      // próprio clique faz chega entre o apertar e o soltar e cancela o toque (a lista não abre).
      const campo = folha.getByRole('button', { name: /Campo: Não importar/ });
      await campo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await campo.click();
      const lista = page.getByRole('dialog', { name: 'Campo da coluna “Apelido”' });
      await expect(lista.getByLabel('Buscar campo')).toBeFocused();
      await page.keyboard.type('tele');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await expect(lista).toHaveCount(0);
      const botao = folha.getByRole('button', { name: /Campo: Cadastro > Telefone/ });
      await expect(botao).toBeFocused();
      await botao.click();
      await expect(lista).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(lista).toHaveCount(0);
      await expect(botao).toBeFocused();
    }
    await folha.getByLabel('Pesquisar na planilha').fill('ficticia 7');
    await expect(folha.getByText('Página 1 de 2')).toHaveCount(0);
    await expect(folha.getByLabel('Linha 8, coluna “Aluno”')).toHaveValue('Pessoa Fictícia 7');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
  test(`tela inteira: sair no meio pergunta antes e título com cara de dado avisa em ${largura}px`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await preparar(page, largura, { ...COLUNAS, colunas: ['ALU000001', 'Nome', 'E-mail'] });
    await page.goto('/treinador/importacao/nova');
    await expect(page.getByRole('heading', { name: 'Nova importação', level: 1 })).toBeVisible();
    // Sem nada escolhido, Cancelar sai direto.
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/treinador\/importacao$/);

    await abrirAssistente(page);
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'alunos.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await expect(page.getByRole('radio', { name: 'Alunos' })).toHaveAttribute('aria-checked', 'true');
    // Com arquivo escolhido, Cancelar pergunta; "Continuar editando" fica.
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByText('Sair sem salvar?')).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page).toHaveURL(/\/importacao\/nova$/);

    // Etapa 2: o título da coluna 1 é um código de aluno; o aviso não repete o texto.
    await page.getByRole('button', { name: 'Continuar' }).click();
    const aviso = 'O título da coluna 1 parece um dado, não um nome de coluna. Confira a linha do cabeçalho na etapa Configuração.';
    await expect(page.getByText(aviso)).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText(aviso)).toBeVisible();
    // As etapas e o Validar continuam à vista (presos no topo e na base da tela).
    await expect(page.getByText(/Mapeamento/).first()).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Validar' })).toBeInViewport();

    await page.getByRole('button', { name: 'Voltar' }).click();
    await page.getByRole('button', { name: 'Voltar' }).click();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(page).toHaveURL(/\/treinador\/importacao$/);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`arquivo não reconhecido pede o destino e a sugestão parecida fica marcada "Confira" em ${largura}px`, async ({ page }) => {
    let resposta: object = DESCONHECIDA;
    let status = 200;
    const colunas = { ...COLUNAS, linhaDoCabecalho: 3, sugestoes: [...COLUNAS.sugestoes, { campo: 'telefone', coluna: 2, confianca: 'PARECIDA' }] };
    const { naoTratadas, errosDaPagina, pedidos } = await preparar(page, largura, colunas, (route) => json(route, resposta, status));
    await page.goto('/treinador/importacao/nova');

    // A API recusa o .xls renomeado para .xlsx: a mensagem fica junto do arquivo e Continuar trava.
    resposta = erroApi(422, 'Salve como .xlsx no Excel e envie de novo.', 'FORMATO_XLS_ANTIGO').corpo;
    status = 422;
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'velho.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await expect(page.getByText('Salve como .xlsx no Excel e envie de novo.').first()).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'O que vai importar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();

    // Não reconhecido: escolhe o destino como antes.
    resposta = DESCONHECIDA;
    status = 200;
    await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'alunos.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await expect(page.getByText('Não reconhecemos o conteúdo do arquivo. Escolha o que vai importar.')).toBeVisible();
    await expect(page.getByText('Escolha o que vai importar.', { exact: true })).toBeVisible();
    await page.getByRole('radiogroup', { name: 'O que vai importar' }).getByRole('radio', { name: 'Alunos' }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();

    // A linha do cabeçalho detectada pela API vem escolhida.
    await expect(page.getByRole('button', { name: 'Linha do cabeçalho: Linha 3. Escolher.' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('button', { name: /Campo: Cadastro > Telefone/ })).toBeVisible();
    await expect(page.getByText('Confira', { exact: true })).toHaveCount(1);
    await expect(page.getByText(/As marcadas com “Confira” foram sugeridas por um nome parecido/)).toBeVisible();
    await escolherCampo(page, /Campo: Cadastro > Telefone/, 'Apelido', 'Não importar');
    await expect(page.getByText('Confira', { exact: true })).toHaveCount(0);
    // Escolher de propósito o campo que tinha a sugestão parecida não traz o "Confira" de volta.
    await escolherCampo(page, /Campo: Não importar/, 'Apelido', 'Cadastro > Telefone');
    await expect(page.getByText('Confira', { exact: true })).toHaveCount(0);
    expect(pedidos.colunas).toEqual(['aba=0']);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
