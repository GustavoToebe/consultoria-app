import { expect, test, type Page } from '@playwright/test';

import { rotuloDaPasta } from '../src/dominio/cabecalhoDoEditor';
import type { AlunoDetalhe, AlunoResumo, Atualizacao, ConteudoDieta, PastaResumo, PlanoDetalhe, PlanoResumo, RegistroPeso } from '../src/api/tipos';
import {
  ALUNO, MARCA, PERMISSOES_TREINADOR, rotasDaPasta, sessao, simularApi, TREINADOR,
  type PastaFalsa, type PlanoDaPastaFalsa, type RespostasApi,
} from './api-falsa';
import { focarPeloTecladoComAnel } from './anelDeFoco';
import { dicasForaDaJanela } from './sem-faixa-vazia/dicas-na-janela';
import { NOTAS_DA_RENOVACAO, PASSOS_DA_RENOVACAO } from '../src/dominio/ordemDaRenovacao';

// Os dados são de outubro de 2026 e o relógio fica depois deles, no mesmo ano: na virada a tela passa a escrever o ano nas datas.
const HOJE = new Date('2026-12-15T12:00:00-03:00');
test.beforeEach(({ page }) => page.clock.setFixedTime(HOJE));

/**
 * Reunião de 30/10 (Análise 4): caminho do treinador mais claro na renovação do ciclo.
 * - Finalizar a pasta mostra o peso que a atualização já gravou e avisa quando um peso novo na mesma data vai
 *   substituí-lo. Desde a D8 o campo nasce com o peso sugerido da atualização da pasta, com a nota para conferir.
 * - A volta à pasta (passo da trilha e seta, 10/12; antes "Voltar à pasta") nos editores do plano do aluno leva à ficha com a Folha da pasta aberta, passa pela guarda de saída
 *   e funciona com o editor aberto direto pela URL. O `?pastaId=` sai do endereço depois de abrir a Folha (C22).
 * - A atualização ao lado do editor é um `<a href>` que abre sempre em outra aba.
 * - "Publicar tudo" da Folha da pasta (C21, tudo ou nada, problemas por plano) e "Copiar pasta para outro aluno" (D7).
 * Dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const PASTA_ID = 'f0000000-0000-4000-8000-000000000017';
const PLANO_ID = 'd0000000-0000-4000-8000-000000000001';
const ATUALIZACAO_ID = 'e0000000-0000-4000-8000-000000000005';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const PASTAS: PastaResumo[] = [
  { id: PASTA_ID, alunoId: ALUNO_ID, titulo: 'Plano 17', inicio: '2026-10-06', fim: '2026-10-20', concluidaEm: null },
];
const PASTA_RENOVADA: PastaResumo = {
  id: 'f0000000-0000-4000-8000-000000000018', alunoId: ALUNO_ID, titulo: 'Plano 18', inicio: '2026-10-21', fim: '2026-11-04', concluidaEm: null,
};

// Enviada na data dela (20/10): a API gravou o peso respondido nesse dia.
const ATUALIZACAO: Atualizacao = {
  id: ATUALIZACAO_ID, pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-10-20',
  fase: 'ENVIADA', diasParaData: -11, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-000000000001', questionarioNome: 'Padrão',
  modelo: null, respostas: null, enviadaEm: '2026-10-20T12:00:00Z', feedback: null, versao: 1, resumo: null,
};

const PESOS: RegistroPeso[] = [
  { id: 'r1', data: '2026-10-06', pesoKg: 83.1, variacao: null, observacao: null },
  { id: 'r2', data: '2026-10-20', pesoKg: 82.4, variacao: -0.7, observacao: null },
];

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null,
  aguaLitros: null, variacoes: [], refeicoes: [],
};

const DIETA: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: PASTA_ID, titulo: 'Dieta do Plano 17', inicio: '2026-10-06', fim: '2026-10-20', ativo: false,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [],
};

/** A ficha, a Folha da pasta e o editor de dieta da pasta, com a atualização enviada e o peso dela. */
async function abrir(page: Page, permissoesExtras: string[], extras: RespostasApi = {}) {
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'PASTA_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', ...permissoesExtras] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /alimentos': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: PASTAS },
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS },
    // As datas do cartão "Atualizações" da Folha da pasta (passo 3 das atualizações recorrentes).
    [`GET /pastas/${PASTA_ID}/atualizacoes`]: { corpo: [] },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DIETA },
    [`POST /pastas/${PASTA_ID}/finalizar`]: { corpo: { ...PASTAS[0], concluidaEm: '2026-10-31T12:00:00Z' } },
    ...extras,
  });
}

const LINHA_DO_PESO = /Peso já registrado na data da atualização: 82,4 kg em 20\/10/;
const NOTA_JA_REGISTRADO = '82,4 kg, da atualização de 20/10 (já registrado)';
const SUBSTITUI = 'Vai substituir o peso da atualização';
const AVISO_DA_COPIA =
  'Copia a versão publicada de cada plano (o rascunho, se ainda não foi publicado). Os planos chegam como rascunho, sem os ergogênicos da dieta e sem o questionário escolhido; nada é publicado para o aluno.';

/**
 * Hoje como o campo de data mostra (dd/mm/aaaa). O app conta o dia em Brasília (e o navegador do teste roda em
 * `America/Sao_Paulo`); o relógio da máquina que roda o teste pode estar em outro fuso (UTC na nuvem e na CI), e das 21h
 * à meia-noite de Brasília o "hoje" local já seria amanhã.
 */
function hojeNaTela(): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(HOJE);
}

/**
 * A volta à pasta da dieta do aluno (10/12, o arranjo do treino do aluno): o passo da pasta na trilha, que só aparece com
 * o menu lateral (≥ 768 px), e a seta "Voltar" ao lado do título, que no celular é o único caminho (botão, sem href).
 */
const ROTULO_DA_PASTA = rotuloDaPasta({ inicio: '2026-10-06', fim: '2026-10-20' }, HOJE);
const passoDaPasta = (page: Page) => page.getByRole('navigation', { name: 'Trilha' }).getByRole('link', { name: ROTULO_DA_PASTA, exact: true });
async function voltarAPasta(page: Page, largura: number) {
  if (largura >= 768) await passoDaPasta(page).click();
  else await page.getByRole('button', { name: 'Voltar', exact: true }).click();
}

for (const largura of [390, 1280]) {
  test(`finalizar: mostra o peso da atualização, sem peso sugerido o campo começa vazio e avisa da substituição (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // Sem peso sugerido (a atualização da pasta não trouxe peso): o campo fica vazio.
    const { pedidos, errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER'], {
      [`GET /pastas/${PASTA_ID}/peso-sugerido`]: { corpo: { pesoKg: null, data: null } },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);

    const pasta = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    // A ordem sugerida mora no ⓘ da Folha (bloco F): fechado, nada dela aparece; aberto, os passos e as notas; o Esc fecha
    // só o balão (a Folha continua) e devolve o foco ao ⓘ. Desde 15/12 é o popover "Como fechar o período", num portal fora
    // do painel da Folha (por isso a busca é na página), com o número do passo no lugar do ícone.
    await expect(page.getByText(/Finalizar não publica nada\./)).toBeHidden();
    const ajuda = pasta.getByRole('button', { name: 'Como fechar o período' });
    await ajuda.click();
    const balao = page.getByRole('dialog', { name: 'Como fechar o período' });
    await expect(balao.getByRole('listitem').filter({ hasText: /^6Finalizar a pasta anterior, se não marcou isso ao renovar\.$/ })).toBeVisible();
    await expect(balao.getByText(/Finalizar não publica nada\./)).toBeVisible();
    await expect(balao.getByText(/Publicar não abre um ciclo novo: para um novo período, renove a pasta\./)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(balao).toHaveCount(0);
    await expect(pasta).toBeVisible();
    await expect(ajuda).toBeFocused();

    await pasta.getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    await expect(folha.getByText(LINHA_DO_PESO)).toBeVisible();
    const peso = folha.getByRole('textbox', { name: 'Peso (opcional)' });
    await expect(peso).toHaveValue('');
    await expect(folha.getByText(/Peso preenchido com o da atualização/)).toHaveCount(0);
    // Sem sugestão, a data nasce hoje.
    const data = folha.getByRole('textbox', { name: 'Data do peso' });
    await expect(data).toHaveValue(hojeNaTela());

    // Peso novo na data da atualização: avisa que substitui; em outra data, não.
    await data.fill('20/10/2026');
    await peso.fill('81,9');
    await expect(folha.getByText('Vai substituir o peso da atualização')).toBeVisible();
    // Data fixa no passado: o peso é "registro" e não aceita o futuro, então uma data perto de hoje quebraria com o relógio.
    await data.fill('15/03/2025');
    await expect(folha.getByText('Vai substituir o peso da atualização')).toHaveCount(0);

    // Finalizar sem peso novo continua possível.
    await peso.fill('');
    await folha.getByRole('button', { name: 'Finalizar pasta' }).click();
    await expect(page.getByRole('dialog', { name: 'Finalizar “Plano 17”' })).toHaveCount(0);
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/finalizar`);
    expect(post?.corpo).toEqual({ data: null, pesoKg: null, observacao: null });
    expect(errosDaPagina).toEqual([]);
  });

  // C76: o peso é "registro" (de 1900 até hoje). Ano 0261 e data futura mostram a mensagem no campo e travam o Finalizar.
  test(`finalizar: data do peso em 0261 ou no futuro é recusada no campo e trava o Finalizar (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER']);
    await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    const data = folha.getByRole('textbox', { name: 'Data do peso' });
    const finalizar = folha.getByRole('button', { name: 'Finalizar pasta' });
    const mensagem = folha.getByText('Data do peso: use uma data entre 01/01/1900 e hoje');

    await expect(finalizar).toBeEnabled();
    await data.fill('15/03/0261');
    await expect(data).toHaveValue('15/03/0261');
    await expect(mensagem).toBeVisible();
    await expect(finalizar).toBeDisabled();

    await data.fill('01/01/2099');
    await expect(mensagem).toBeVisible();
    await expect(finalizar).toBeDisabled();

    await data.fill('15/03/2025');
    await expect(mensagem).toHaveCount(0);
    await expect(finalizar).toBeEnabled();
    expect(pedidos.filter((p) => p.caminho === `/pastas/${PASTA_ID}/finalizar`)).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`finalizar: sem ATUALIZACAO_LER a linha do peso não aparece (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina, pedidos } = await abrir(page, []);
    await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    await expect(folha.getByRole('textbox', { name: 'Peso (opcional)' })).toHaveValue('');
    await expect(folha.getByText(LINHA_DO_PESO)).toHaveCount(0);
    // Sem as permissões o peso sugerido nem é pedido (dado sensível).
    expect(pedidos.some((p) => p.caminho.endsWith('/peso-sugerido'))).toBe(false);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor aberto direto pela URL: a volta à pasta abre a ficha com a Folha da pasta (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER']);
    await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);

    if (largura >= 768) await expect(passoDaPasta(page)).toHaveAttribute('href', `/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
    await voltarAPasta(page, largura);
    await expect(page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' })).toBeVisible();
    // C22: aberta a Folha, o `?pastaId=` sai do endereço (recarregar não a reabre).
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos$`));
    expect(errosDaPagina).toEqual([]);
  });

  test(`a volta à pasta com alteração pendente pergunta antes, e na ficha o menu não pergunta de novo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER']);
    await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);

    // A água mora na "Configuração do plano" (30/11), que nasce recolhida.
    await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
    await page.getByLabel('Água por dia (opcional), em litros').fill('2,5');
    await voltarAPasta(page, largura);
    await expect(page.getByText('Sair sem salvar?')).toBeVisible();
    // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
    expect(new URL(page.url()).pathname).toBe(`/treinador/dietas/${PLANO_ID}/editar`);
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    const pasta = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await expect(pasta).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos$`));

    // O editor saiu da pilha: navegar a partir da ficha não traz a pergunta de volta.
    await pasta.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(pasta).toHaveCount(0);
    await page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(page.getByText('Sair sem salvar?')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`pasta renovada sem atualização: mostra a última enviada, com a pasta e a data dela (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // A dieta é da pasta renovada (Plano 18), que ainda não tem atualização; a enviada é a do Plano 17.
    const { errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER'], {
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [...PASTAS, PASTA_RENOVADA] },
      [`GET /planos-dieta/${PLANO_ID}`]: { corpo: { ...DIETA, plano: { ...DIETA.plano, pastaId: PASTA_RENOVADA.id, titulo: 'Dieta do Plano 18' } } },
    });
    await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);

    await expect(page.getByText('Última atualização enviada: Plano 17 · 20/10/2026')).toBeVisible();
    await expect(page.getByText('A pasta deste plano ainda não tem atualização; esta é a anterior, de outra pasta.')).toBeVisible();
    await expect(page.getByText('Sem atualização nesta pasta.')).toHaveCount(0);
    const link = page.getByRole('link', { name: /Abrir atualização de Plano 17 de 20\/10\/2026 em outra aba/ });
    await expect(link).toHaveAttribute('href', `/treinador/atualizacoes/${ATUALIZACAO_ID}`);
    // A volta à pasta continua sendo a da pasta do plano (o href só existe no passo da trilha, com o menu lateral).
    if (largura >= 768) await expect(passoDaPasta(page)).toHaveAttribute('href', `/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_RENOVADA.id}`);
    expect(errosDaPagina).toEqual([]);
  });
}

// Treino já publicado e sem alteração (fica de fora do "Publicar tudo"); a dieta nunca foi publicada.
const TREINO: PlanoResumo = {
  id: 'b0000000-0000-4000-8000-000000000001', alunoId: ALUNO_ID, pastaId: PASTA_ID, titulo: 'Treino do Plano 17',
  inicio: '2026-10-06', fim: '2026-10-20', ativo: true, versaoPublicada: 2, publicadoEm: '2026-10-06T12:00:00Z',
  rascunhoAlteradoDepoisDePublicar: false, versao: 3,
};
const DESTINO: AlunoResumo = {
  id: 'a0000000-0000-4000-8000-0000000000b1', nome: 'Aluna Destino', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null,
};
/** Permissões de quem publica e copia a pasta inteira (somadas às de `abrir`). */
const PERMISSOES_DA_PASTA = ['TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_PUBLICAR', 'ATUALIZACAO_LER'];

/** A ficha com a pasta simulada por `rotasDaPasta` (planos mutáveis: publicar muda a versão). */
async function abrirComPasta(page: Page, extra: Partial<PastaFalsa> = {}, permissoes = PERMISSOES_DA_PASTA, respostas: RespostasApi = {}) {
  const planos: PlanoDaPastaFalsa[] = [{ tipo: 'treino', plano: { ...TREINO } }, { tipo: 'dieta', plano: { ...DIETA.plano } }];
  const pasta: PastaFalsa = {
    alunoId: ALUNO_ID, pastaId: PASTA_ID, planos,
    permissoes: [...PERMISSOES_TREINADOR, 'PASTA_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', ...permissoes], ...extra,
  };
  const api = await abrir(page, permissoes, { ...rotasDaPasta(pasta), ...respostas });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
  return { ...api, pasta };
}

for (const largura of [390, 1280]) {
  test(`publicar tudo: erro na dieta não publica nada e lista o problema por plano (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { erros: [{ field: 'dieta.refeicoes', message: 'Inclua ao menos uma refeição.' }] });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
    await expect(folha.getByText('Rascunho', { exact: true })).toBeVisible();
    // O rodapé fixo diz quantas alterações vão sair; a lista mostra o nome que o aluno vai ver.
    await folha.getByRole('button', { name: '1 alteração para publicar: ver a lista' }).click();
    const lista = page.getByRole('dialog', { name: '1 alteração para publicar' });
    await expect(lista.getByText('Dieta do Plano 17', { exact: true })).toBeVisible();
    await lista.getByRole('button', { name: 'Fechar', exact: true }).click();

    await folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' }).click();
    await expect(folha.getByText('Nada foi publicado', { exact: true })).toBeVisible();
    await expect(folha.getByText('Dieta: Dieta do Plano 17')).toBeVisible();
    await expect(folha.getByText('Inclua ao menos uma refeição.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Abrir Dieta: Dieta do Plano 17' })).toBeVisible();
    // Com o erro, o botão fica desabilitado com o motivo até a lista mudar.
    await expect(folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' })).toBeDisabled();
    await expect(folha.getByText('Corrija 1 problema na dieta')).toBeVisible();
    // Nada mudou: a dieta segue em rascunho e só a rota da pasta foi chamada (nenhuma publicação plano a plano).
    await expect(folha.getByText('Rascunho', { exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar')).map((p) => [p.caminho, p.corpo]))
      .toEqual([[`/pastas/${PASTA_ID}/publicar`, { confirmarAvisos: false, versoes: { [PLANO_ID]: DIETA.plano.versao } }]]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: com sucesso diz quantos foram publicados e os selos mudam (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // A API diz que esta é a pasta vigente (o treino ativo está nela): "Vigente" no cabeçalho, e a dieta com rascunho.
    const { errosDaPagina } = await abrirComPasta(page, {}, PERMISSOES_DA_PASTA, {
      [`GET /alunos/${ALUNO_ID}/pastas/vigente`]: { corpo: { pasta: PASTAS.find((p) => p.id === PASTA_ID) } },
    });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    // O Plano 17 terminou em 20/10 e não foi finalizado: um selo só, "Vencida", nunca junto do "Vigente".
    await expect(folha.getByText(/^Vencida (há \d+ dias?|desde \d\d\/\d\d\/\d{4})$/)).toBeVisible();
    await expect(folha.getByText('Vigente', { exact: true })).toHaveCount(0);
    // O período aparece uma vez só (no topo), com a duração, não em cada plano.
    await expect(folha.getByText('06/10 a 20/10 · 15 dias', { exact: true })).toHaveCount(1);
    // Selo único logo depois do nome: o treino em uso diz "Publicado", com a versão em texto pequeno.
    await expect(folha.getByText('Publicado', { exact: true })).toHaveCount(1);
    await expect(folha.getByText(/^Em uso pelo aluno · v2( em .+)?$/)).toBeVisible();
    await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
    await expect(folha.getByText('Rascunho', { exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' }).click();
    await expect(page.getByText('Dieta publicada. 1 plano sem alteração.')).toBeVisible();
    // A Folha continua aberta e recarrega os planos: a dieta passa a v1 (publicada, fora de uso).
    await expect(folha.getByText(/^Publicado v1( em .+)? · não está em uso$/)).toBeVisible();
    await expect(folha.getByText('Rascunho', { exact: true })).toHaveCount(0);

    // Sem nada alterado (11/12): o rodapé diz "Tudo publicado" e o botão fica desabilitado.
    await expect(folha.getByText('Tudo publicado', { exact: true })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Publicar alterações da pasta de 06/10 a 20/10' })).toBeDisabled();
    await expect(folha.getByRole('button', { name: /alteraç(ão|ões) para publicar/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: avisos pedem "Publicar mesmo assim" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { avisos: [{ field: 'dieta.aguaLitros', message: 'Sem água por dia.' }] });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' }).click();
    await expect(folha.getByText('Nada foi publicado ainda', { exact: true })).toBeVisible();
    await expect(folha.getByText('Sem água por dia.')).toBeVisible();
    await folha.getByRole('button', { name: 'Publicar mesmo assim' }).click();
    await expect(page.getByText('Dieta publicada. 1 plano sem alteração.')).toBeVisible();
    expect(pedidos.filter((p) => p.caminho === `/pastas/${PASTA_ID}/publicar`).map((p) => p.corpo))
      .toEqual([
        { confirmarAvisos: false, versoes: { [PLANO_ID]: DIETA.plano.versao } },
        { confirmarAvisos: true, versoes: { [PLANO_ID]: DIETA.plano.versao } },
      ]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: sem a permissão de publicar a dieta alterada, o botão fica desabilitado com o motivo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const permissoes = PERMISSOES_DA_PASTA.filter((p) => p !== 'DIETA_PUBLICAR');
    const { pedidos, errosDaPagina } = await abrirComPasta(page, {}, permissoes);
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await expect(folha.getByText('Falta permissão para publicar a dieta.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' })).toBeDisabled();
    expect(pedidos.some((p) => p.caminho.endsWith('/publicar'))).toBe(false);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: sem ler o treino o botão fica ativo e o 403 da API é explicado (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // Sem TREINO_LER a Folha não sabe se o treino tem alteração; ele tem, e falta TREINO_PUBLICAR: a API recusa tudo.
    const permissoes = PERMISSOES_DA_PASTA.filter((p) => p !== 'TREINO_LER' && p !== 'TREINO_PUBLICAR');
    const planos: PlanoDaPastaFalsa[] = [
      { tipo: 'treino', plano: { ...TREINO, rascunhoAlteradoDepoisDePublicar: true } },
      { tipo: 'dieta', plano: { ...DIETA.plano } },
    ];
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { planos }, permissoes);
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    // O treino é desconhecido: o rótulo não promete "Publicar dieta".
    const botao = folha.getByRole('button', { name: 'Publicar alterações da pasta de 06/10 a 20/10' });
    await expect(botao).toBeEnabled();
    await botao.click();
    await expect(folha.getByText('Você não tem permissão para publicar todos os planos com alteração desta pasta. Nada foi publicado.')).toBeVisible();
    await expect(folha.getByText('Rascunho', { exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar')).map((p) => p.caminho)).toEqual([`/pastas/${PASTA_ID}/publicar`]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: lista que falhou ao carregar desabilita o botão com o motivo e "Tentar de novo" libera (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { listaFalhaNaPrimeiraVez: ['dieta'] });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    // Sem a lista da dieta o alcance é desconhecido: rótulo sem número; depois de carregar, "Publicar alterações (1)".
    const botao = folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' });
    await expect(folha.getByText('Não foi possível carregar a dieta. Tente de novo.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Publicar alterações da pasta de 06/10 a 20/10' })).toBeDisabled();
    const tentar = folha.getByRole('button', { name: 'Tentar carregar os planos de novo' });
    await expect(tentar).toBeVisible();
    expect(pedidos.some((p) => p.caminho.endsWith('/publicar'))).toBe(false);

    await tentar.click();
    await expect(botao).toBeEnabled();
    await expect(folha.getByText('Não foi possível carregar a dieta. Tente de novo.')).toHaveCount(0);
    await expect(tentar).toHaveCount(0);

    // Liberado, publica com a versão que a lista recarregada trouxe, sem aviso de que os planos mudaram.
    await botao.click();
    await expect(page.getByText('Dieta publicada. 1 plano sem alteração.')).toBeVisible();
    await expect(folha.getByText(/Os planos mudaram/)).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho === `/pastas/${PASTA_ID}/publicar`).map((p) => p.corpo))
      .toEqual([{ confirmarAvisos: false, versoes: { [PLANO_ID]: DIETA.plano.versao } }]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: versão velha (outra pessoa salvou) dá 409, recarrega com aviso e o segundo pedido leva a versão nova (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { outraPessoaSalvou: [PLANO_ID] });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
    await expect(folha.getByText('Rascunho', { exact: true })).toBeVisible();
    const listasDeDieta = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ALUNO_ID}/planos-dieta`).length;
    const antes = listasDeDieta();

    const recarga = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().endsWith(`/alunos/${ALUNO_ID}/planos-dieta`));
    await folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' }).click();
    await expect(folha.getByText('Os planos mudaram enquanto você olhava. Nada foi publicado; confira e publique de novo.')).toBeVisible();
    await recarga;
    expect(listasDeDieta()).toBeGreaterThan(antes);
    // Nada foi publicado: a dieta segue em rascunho.
    await expect(folha.getByText('Rascunho', { exact: true })).toBeVisible();

    await folha.getByRole('button', { name: 'Publicar alterações (1) da pasta de 06/10 a 20/10' }).click();
    await expect(page.getByText('Dieta publicada. 1 plano sem alteração.')).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/publicar`).map((p) => p.corpo)).toEqual([
      { confirmarAvisos: false, versoes: { [PLANO_ID]: DIETA.plano.versao } },
      { confirmarAvisos: false, versoes: { [PLANO_ID]: DIETA.plano.versao + 1 } },
    ]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`publicar tudo: dois pendentes do mesmo tipo travam o botão com os títulos e a orientação, sem chamar a API (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const outraDieta: PlanoResumo = { ...DIETA.plano, id: 'd0000000-0000-4000-8000-000000000002', titulo: 'Dieta B do Plano 17' };
    const planos: PlanoDaPastaFalsa[] = [
      { tipo: 'treino', plano: { ...TREINO } },
      { tipo: 'dieta', plano: { ...DIETA.plano } },
      { tipo: 'dieta', plano: outraDieta },
    ];
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { planos });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await expect(folha.getByRole('button', { name: 'Publicar alterações (2) da pasta de 06/10 a 20/10' })).toBeDisabled();
    await expect(folha.getByText('Há mais de uma dieta pendente nesta pasta (“Dieta do Plano 17” e “Dieta B do Plano 17”). Arquive o que não deve ir ao aluno (⋯ › Excluir plano) e publique de novo.')).toBeVisible();
    await folha.getByRole('tab', { name: 'Dieta (2)' }).click();
    await expect(folha.getByText('Rascunho', { exact: true })).toHaveCount(2);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/publicar`)).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`copiar pasta: mobilidade fora do plano é pulada e o aviso diz que ela não foi copiada (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirComPasta(page, { copiaPulados: [{ tipo: 'mobilidade', motivo: 'FUNCIONALIDADE_FORA_DO_PLANO' }] }, PERMISSOES_DA_PASTA, {
      'GET /alunos': { corpo: { itens: [DESTINO], total: 1 } },
      [`GET /alunos/${DESTINO.id}`]: { corpo: { ...FICHA, id: DESTINO.id, nome: DESTINO.nome } },
      [`GET /alunos/${DESTINO.id}/pastas`]: { corpo: [] },
    });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Mais ações da pasta de 06/10 a 20/10' }).click();
    await page.getByRole('button', { name: /Copiar pasta para outro aluno/ }).click();
    const folha = page.getByRole('dialog', { name: 'Copiar pasta para outro aluno' });
    await folha.getByRole('button', { name: 'Aluno: Escolher. Escolher.' }).click();
    await page.getByRole('dialog', { name: 'Escolher aluno' }).getByRole('radio', { name: DESTINO.nome }).click();
    await folha.getByRole('button', { name: 'Copiar pasta', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByText('Pasta copiada para Aluna Destino, com os planos em rascunho. A mobilidade não foi copiada porque está fora do plano da consultoria.')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`copiar pasta para outro aluno: aviso, aluno, título e o atalho para a ficha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, {}, PERMISSOES_DA_PASTA, {
      'GET /alunos': { corpo: { itens: [{ ...DESTINO, id: ALUNO_ID, nome: ALUNO.nome }, DESTINO], total: 2 } },
      [`GET /alunos/${DESTINO.id}`]: { corpo: { ...FICHA, id: DESTINO.id, nome: DESTINO.nome } },
      [`GET /alunos/${DESTINO.id}/pastas`]: { corpo: [] },
    });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Mais ações da pasta de 06/10 a 20/10' }).click();
    await page.getByRole('button', { name: /Copiar pasta para outro aluno/ }).click();

    const folha = page.getByRole('dialog', { name: 'Copiar pasta para outro aluno' });
    await expect(folha.getByText(AVISO_DA_COPIA)).toBeVisible();
    await expect(folha.getByRole('textbox', { name: 'Título da nova pasta' })).toHaveValue('Plano 17');
    await expect(folha.getByText('Escolha o aluno.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Copiar pasta', exact: true })).toBeDisabled();

    // O próprio aluno não aparece entre os destinos.
    await folha.getByRole('button', { name: 'Aluno: Escolher. Escolher.' }).click();
    const escolha = page.getByRole('dialog', { name: 'Escolher aluno' });
    await expect(escolha.getByRole('radio', { name: ALUNO.nome })).toHaveCount(0);
    await escolha.getByRole('radio', { name: DESTINO.nome }).click();
    await expect(escolha).toHaveCount(0);
    await folha.getByRole('textbox', { name: 'Título da nova pasta' }).fill('Plano 17 da Aluna');
    await folha.getByRole('button', { name: 'Copiar pasta', exact: true }).click();

    await expect(folha).toHaveCount(0);
    await expect(page.getByText('Pasta copiada para Aluna Destino, com os planos em rascunho.')).toBeVisible();
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/copiar-para-aluno`);
    expect(post?.corpo).toEqual({ alunoId: DESTINO.id, titulo: 'Plano 17 da Aluna', inicio: null, fim: null });
    // Nunca navega sozinho: só pelo atalho do aviso.
    expect(new URL(page.url()).pathname).toBe(`/treinador/alunos/${ALUNO_ID}`);
    await page.getByRole('button', { name: 'Abrir ficha de Aluna Destino' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${DESTINO.id}$`));
    expect(errosDaPagina).toEqual([]);
  });

  test(`copiar pasta: aluno anonimizado mostra o motivo na folha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirComPasta(page, { copia: { status: 409, codigo: 'ALUNO_ANONIMIZADO', mensagem: 'Aluno anonimizado.' } }, PERMISSOES_DA_PASTA, {
      'GET /alunos': { corpo: { itens: [DESTINO], total: 1 } },
    });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Mais ações da pasta de 06/10 a 20/10' }).click();
    await page.getByRole('button', { name: /Copiar pasta para outro aluno/ }).click();
    const folha = page.getByRole('dialog', { name: 'Copiar pasta para outro aluno' });
    await folha.getByRole('button', { name: 'Aluno: Escolher. Escolher.' }).click();
    await page.getByRole('dialog', { name: 'Escolher aluno' }).getByRole('radio', { name: DESTINO.nome }).click();
    await folha.getByRole('button', { name: 'Copiar pasta', exact: true }).click();
    await expect(folha.getByText(/Este aluno foi anonimizado/)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`finalizar: peso e data nascem com os da atualização e, sem edição, não gravam peso de novo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { pesoSugerido: { pesoKg: 82.4, data: '2026-10-20' } });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    await expect(folha.getByRole('textbox', { name: 'Peso (opcional)' })).toHaveValue('82,4');
    await expect(folha.getByRole('textbox', { name: 'Data do peso' })).toHaveValue('20/10/2026');
    await expect(folha.getByText(NOTA_JA_REGISTRADO)).toBeVisible();
    await expect(folha.getByText(/finalizar assim não grava de novo/)).toBeVisible();
    // Intacto não substitui nada nem pede conferência, e a linha do peso não sai repetida.
    await expect(folha.getByText(SUBSTITUI)).toHaveCount(0);
    await expect(folha.getByText(/Peso preenchido com o da atualização/)).toHaveCount(0);
    await expect(folha.getByText(LINHA_DO_PESO)).toHaveCount(0);
    // A observação é só da equipe: o formulário diz isso logo abaixo do campo.
    await expect(folha.getByText('Só a equipe vê esta observação.', { exact: false })).toBeVisible();

    await folha.getByRole('button', { name: 'Finalizar pasta' }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByText('Pasta finalizada.', { exact: true })).toBeVisible();
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/finalizar`);
    expect(post?.corpo).toEqual({ data: null, pesoKg: null, observacao: null });
    expect(errosDaPagina).toEqual([]);
  });

  test(`finalizar: só a observação conta como edição e grava na data da atualização, substituindo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { pesoSugerido: { pesoKg: 82.4, data: '2026-10-20' } });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    await expect(folha.getByText(NOTA_JA_REGISTRADO)).toBeVisible();

    await folha.getByRole('textbox', { name: 'Observação (opcional)' }).fill('Em jejum');
    await expect(folha.getByText(NOTA_JA_REGISTRADO)).toHaveCount(0);
    await expect(folha.getByText('Peso preenchido com o da atualização de 20/10/2026; confira antes de salvar.')).toBeVisible();
    await expect(folha.getByText(SUBSTITUI)).toBeVisible();
    await expect(folha.getByText(LINHA_DO_PESO)).toBeVisible();

    await folha.getByRole('button', { name: 'Finalizar pasta' }).click();
    await expect(folha).toHaveCount(0);
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/finalizar`);
    expect(post?.corpo).toEqual({ data: '2026-10-20', pesoKg: 82.4, observacao: 'Em jejum' });
    expect(errosDaPagina).toEqual([]);
  });

  test(`finalizar: no dia em que o aluno informou o peso ele é só leitura e só a observação vai (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER'], {
      [`GET /pastas/${PASTA_ID}/peso-sugerido`]: { corpo: { pesoKg: 82.4, data: '2026-10-20' } },
      [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS.map((p) => ({ ...p, registradoPeloAluno: p.data === '2026-10-20' })) },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    await expect(folha.getByLabel('Peso informado pelo aluno (kg): 82,4')).toBeVisible();
    await expect(folha.getByText('O aluno informou o peso deste dia, e ele continua como está.', { exact: false })).toBeVisible();
    await expect(folha.getByRole('textbox', { name: 'Peso (opcional)' })).toHaveCount(0);
    await expect(folha.getByText(SUBSTITUI)).toHaveCount(0);

    // Noutra data o campo volta; de novo no dia do aluno, some.
    const data = folha.getByRole('textbox', { name: 'Data do peso' });
    await data.fill('15/03/2025');
    await expect(folha.getByRole('textbox', { name: 'Peso (opcional)' })).toBeVisible();
    await data.fill('20/10/2026');
    await folha.getByRole('textbox', { name: 'Observação (opcional)' }).fill('Em jejum');
    await page.screenshot({ path: `test-results/evolucao/finalizar-peso-do-aluno-${largura}.png` });
    await folha.getByRole('button', { name: 'Finalizar pasta' }).click();
    await expect(page.getByText('Pasta finalizada e observação registrada.', { exact: true })).toBeVisible();
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/finalizar`);
    expect(post?.corpo).toEqual({ data: '2026-10-20', pesoKg: 82.4, observacao: 'Em jejum' });
    expect(errosDaPagina).toEqual([]);
  });

  test(`finalizar: valor e data editados gravam o peso novo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { pesoSugerido: { pesoKg: 82.4, data: '2026-10-20' } });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    const peso = folha.getByRole('textbox', { name: 'Peso (opcional)' });
    await expect(peso).toHaveValue('82,4');

    // "82,40" é o mesmo número: continua sem edição.
    await peso.fill('82,40');
    await expect(folha.getByText(NOTA_JA_REGISTRADO)).toBeVisible();

    // Outra data é edição: sai a nota, entra a conferência; fora da data da atualização, nada a substituir.
    const data = folha.getByRole('textbox', { name: 'Data do peso' });
    await data.fill('31/10/2026');
    await expect(folha.getByText(NOTA_JA_REGISTRADO)).toHaveCount(0);
    await expect(folha.getByText(/Peso preenchido com o da atualização/)).toBeVisible();
    await expect(folha.getByText(SUBSTITUI)).toHaveCount(0);

    // Valor novo: a nota de conferência some.
    await peso.fill('81,9');
    await expect(folha.getByText(/Peso preenchido com o da atualização/)).toHaveCount(0);
    await folha.getByRole('button', { name: 'Finalizar pasta' }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByText('Pasta finalizada e peso registrado.')).toBeVisible();
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/finalizar`);
    expect(post?.corpo).toEqual({ data: '2026-10-31', pesoKg: 81.9, observacao: null });
    expect(errosDaPagina).toEqual([]);
  });

  test(`finalizar: falha no peso sugerido deixa o campo vazio, sem erro na tela (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirComPasta(page, { pesoSugerido: 'erro' });
    await page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' }).getByRole('button', { name: 'Finalizar pasta' }).click();
    const folha = page.getByRole('dialog', { name: 'Finalizar “Plano 17”' });
    await expect.poll(() => pedidos.some((p) => p.caminho === `/pastas/${PASTA_ID}/peso-sugerido`)).toBe(true);
    await expect(folha.getByRole('textbox', { name: 'Peso (opcional)' })).toHaveValue('');
    await expect(folha.getByRole('textbox', { name: 'Data do peso' })).toHaveValue(hojeNaTela());
    await expect(folha.getByText(/Peso preenchido com o da atualização/)).toHaveCount(0);
    await expect(folha.getByText(/já registrado\)/)).toHaveCount(0);
    await expect(folha.getByText(LINHA_DO_PESO)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`C22: o ?pastaId= sai do endereço, recarregar não reabre e a volta à pasta volta à mesma ficha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirComPasta(page);
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await expect(folha).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos$`));
    await page.reload();
    const linha = page.getByRole('button', { name: /^Pasta Plano 17, aberta/ });
    await expect(linha).toBeVisible();
    await expect(folha).toHaveCount(0);

    // Da ficha para o editor e de volta: a Folha reabre na ficha que já estava aberta.
    await linha.click();
    await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
    await folha.getByRole('button', { name: 'Editar dieta do aluno “Dieta do Plano 17”' }).click();
    // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
    await expect(page).toHaveURL(new RegExp(`/treinador/dietas/${PLANO_ID}/editar$`));
    await voltarAPasta(page, largura);
    await expect(folha).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos$`));
    expect(errosDaPagina).toEqual([]);
  });

  test(`Frente 4 (D6): o nome do plano na pasta abre a visualização, que tem "Editar" para quem pode (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirComPasta(page);
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
    // O botão "Ver" saiu; "Editar" continua na linha de quem tem DIETA_ALTERAR.
    await expect(folha.getByRole('button', { name: 'Ver “Dieta do Plano 17”' })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Editar dieta do aluno “Dieta do Plano 17”' })).toBeVisible();
    await folha.getByRole('link', { name: 'Ver “Dieta do Plano 17”' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/dietas/${PLANO_ID}$`));
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/dietas/${PLANO_ID}/editar$`));
    expect(errosDaPagina).toEqual([]);
  });

  test(`Frente 4 (passo 2): o nome do treino na pasta é link de teclado, com o anel inteiro, e abre a visualização (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const detalhe: PlanoDetalhe<unknown> = { plano: TREINO, rascunho: { sessoes: [{ uid: 't1', nome: 'Treino A', exercicios: [] }] }, versoes: [] };
    const { errosDaPagina, pedidos } = await abrirComPasta(page, {}, PERMISSOES_DA_PASTA, { [`GET /planos-treino/${TREINO.id}`]: { corpo: detalhe } });
    const folha = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
    await folha.getByRole('tab', { name: 'Treino (1)' }).click();
    const nome = folha.getByRole('link', { name: 'Ver “Treino do Plano 17”' });
    await focarPeloTecladoComAnel(page, nome);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${TREINO.id}$`));
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Treino A/ })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/planos-treino'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('web: a atualização ao lado do editor é <a href> que abre em outra aba', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER']);
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);

  const link = page.getByRole('link', { name: /Abrir atualização de 20\/10\/2026 em outra aba/ });
  await expect(link).toHaveAttribute('href', `/treinador/atualizacoes/${ATUALIZACAO_ID}`);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  // Desde 10/12 a atualização é o cartão do editor de treino: o rótulo curto à vista, o nome acessível inteiro (acima).
  await expect(page.getByText('Abrir em outra aba', { exact: true })).toBeVisible();

  // O clique simples também abre outra aba: o editor fica onde está, com o rascunho (a água mora na "Configuração do plano", recolhida).
  await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
  await page.getByLabel('Água por dia (opcional), em litros').fill('2,5');
  // A aba nova não tem a API simulada (o app dela volta ao Entrar ao carregar): a prova é a requisição de navegação.
  const pedido = context.waitForEvent('request', (r) => r.isNavigationRequest() && new URL(r.url()).pathname === `/treinador/atualizacoes/${ATUALIZACAO_ID}`);
  await link.click();
  await pedido;
  // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
  expect(new URL(page.url()).pathname).toBe(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByText('Sair sem salvar?')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('web: sem ATUALIZACAO_LER o editor não mostra a atualização, mas mantém a volta à pasta', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos, errosDaPagina } = await abrir(page, []);
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(passoDaPasta(page)).toBeVisible();
  await expect(page.getByText('Abrir em outra aba', { exact: true })).toHaveCount(0);
  expect(pedidos.some((p) => p.caminho.endsWith('/atualizacao') || p.caminho.endsWith('/atualizacoes'))).toBe(false);
  expect(errosDaPagina).toEqual([]);
});

/**
 * O ⓘ ao lado do "Finalizar pasta" (15/12): o texto saía pela direita da Folha e da janela. Agora é o popover "Como fechar
 * o período", num portal fora da Folha, inteiro na janela: os 6 passos numerados e as duas notas com o ícone de aviso;
 * Esc e clique (ou toque) fora fecham só o popover.
 */
for (const [largura, toque] of [[1280, false], [390, true]] as const) {
  test.describe(`popover "Como fechar o período" (${largura}px${toque ? ', toque' : ''})`, () => {
    test.use({ hasTouch: toque, isMobile: toque });
    test('abre inteiro na janela com os passos e as notas; Esc e clique fora fecham', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { errosDaPagina } = await abrir(page, ['ATUALIZACAO_LER']);
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const pasta = page.getByRole('dialog', { name: 'Pasta de 06/10 a 20/10' });
      const ajuda = pasta.getByRole('button', { name: 'Como fechar o período' });
      const abrirPopover = () => (toque ? ajuda.tap() : ajuda.click());
      await abrirPopover();
      const popover = page.getByRole('dialog', { name: 'Como fechar o período' });
      await expect(popover.getByRole('heading', { name: 'Como fechar o período' })).toBeVisible();
      await expect(popover.getByText('Ordem sugerida para renovar o ciclo', { exact: true })).toBeVisible();
      const itens = popover.getByRole('listitem');
      await expect(itens).toHaveCount(PASSOS_DA_RENOVACAO.length + NOTAS_DA_RENOVACAO.length);
      for (const [i, passo] of PASSOS_DA_RENOVACAO.entries()) await expect(itens.nth(i)).toHaveText(`${i + 1}${passo}`);
      for (const [i, nota] of NOTAS_DA_RENOVACAO.entries()) await expect(itens.nth(PASSOS_DA_RENOVACAO.length + i)).toHaveText(nota);
      const caixa = (await popover.boundingBox())!;
      expect(caixa.x).toBeGreaterThanOrEqual(0);
      expect(caixa.y).toBeGreaterThanOrEqual(0);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(900);

      if (!toque) {
        await page.keyboard.press('Escape');
        await expect(popover).toHaveCount(0);
        await expect(pasta).toBeVisible();
        await expect(ajuda).toBeFocused();
        await abrirPopover();
        await expect(popover).toBeVisible();
      }
      // Fora do popover, dentro da Folha (o período da pasta): fecha só o popover.
      const fora = pasta.getByText(/06\/10 a 20\/10/).first();
      await (toque ? fora.tap() : fora.click());
      await expect(popover).toHaveCount(0);
      await expect(pasta).toBeVisible();
      // A medida do guarda nas dicas da Folha aberta.
      expect(await dicasForaDaJanela(page, 8, toque)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('Editar pasta com atualização já enviada e datas novas: avisa, não bloqueia e abre a cópia (28/12)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, ['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER']);
  await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
  await page.getByRole('button', { name: /^Mais ações da pasta/ }).click();
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'Editar pasta' }).click();
  const editar = page.getByRole('dialog', { name: 'Editar pasta' });
  const aviso = editar.getByText(/^Esta pasta já tem uma atualização enviada em 20\/10(\/2026)?\. Para um novo ciclo, prefira Copiar para outro período\.$/);
  await expect(editar.getByRole('textbox', { name: 'Fim' })).toHaveValue('20/10/2026');
  await expect(aviso).toHaveCount(0);
  await editar.getByRole('textbox', { name: 'Fim' }).fill('05/11/2026');
  await expect(aviso).toBeVisible();
  await expect(editar.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  await editar.getByRole('button', { name: 'Copiar para outro período' }).click();
  const copia = page.getByRole('dialog', { name: 'Copiar para outro período' });
  await expect(copia.getByRole('textbox', { name: 'Início' })).toHaveValue('21/10/2026');
});
