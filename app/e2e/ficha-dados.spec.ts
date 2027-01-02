import { expect, test, type Page } from '@playwright/test';

import type { ContratacaoResponse, CobrancaResponse } from '../src/api/financeiroTipos';
import type { AlunoDetalhe, Cuidado } from '../src/api/tipos';
import { PALETAS } from '../src/tema/tokens';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { ALUNO_FINANCEIRO_ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';
import { ENTORSE, TENDINITE } from './cuidados-falsos';

/**
 * Ficha do aluno › Dados (23/11, `docs/planos/ficha-do-aluno-dados.md`): duas colunas independentes (3:2) a partir da faixa
 * normal da `Tela` (24/11, `docs/planos/ficha-dados-colunas-independentes.md`: Identificação › Contato › Plano à
 * esquerda; Acompanhamento › Objetivo › Acesso › Prazo de acesso (24/12) à direita; a Anamnese (15/12) e os Cuidados de saúde embaixo das duas, na largura
 * delas; nas três colunas de 2560 e 3440, na pilha do meio, também no `tela-larga-ficha.spec.ts`; na edição sem o financeiro,
 * uma coluna só na largura da esquerda, com os Cuidados de saúde) e, no celular, uma coluna na ordem Cuidados de saúde ›
 * Plano › Acesso › Prazo › Anamnese;
 * acesso compacto com o último login; vigência com o texto equivalente, âmbar a 15 dias e "Encerrado em" na parcela única passada do término; as últimas 3
 * cobranças com "Ver todas no Financeiro"; os cuidados de saúde têm specs próprios (`ficha-cuidados-tabela` e `ficha-folha-de-cuidado`); e o vazio. Relógio em 19/10/2026; só dados
 * fictícios, API simulada. ficha do aluno: dados (23/11)
 */

const ID = ALUNO_FINANCEIRO_ID;

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, ultimoAcesso: { tipo: 'LOGIN', em: '2026-10-17T15:30:00Z' },
};

const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-0000000000d1',
  planoNome: 'Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 99_700, motivoValor: null, inicio: '2026-10-19', diaVencimento: 19,
  situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
  terminoVigencia: '2027-01-19', diasRestantesVigencia: 92, alertaRenovacao: 'EM_DIA',
};

const cobranca = (n: number, competencia: string, situacao: CobrancaResponse['situacao']): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-0000000000e${n}`, contratacaoId: CONTRATACAO.id, alunoId: ID, alunoNome: ALUNO.nome,
  planoNome: 'Trimestral', competencia, vencimento: competencia, valorCentavos: 99_700, situacao, vencida: false, diasDeAtraso: null,
  pagoEm: situacao === 'PAGA' ? competencia : null, forma: situacao === 'PAGA' ? 'PIX_DIRETO' : null,
});

const OBSERVACAO_LONGA = 'Evitar desenvolvimento acima da cabeça e supino com pegada aberta até a liberação do fisioterapeuta. '
  + 'Reavaliar a amplitude a cada duas semanas e registrar a dor relatada pelo aluno.';
const ATIVO: Cuidado = { ...TENDINITE, orientacao: OBSERVACAO_LONGA };

interface Opcoes {
  largura: number;
  tema?: 'CLARO' | 'ESCURO';
  contratacoes?: ContratacaoResponse[];
  cobrancas?: CobrancaResponse[];
  cuidados?: Cuidado[];
  /** Perfil sem o financeiro (sem o Plano contratado) e, com `semSensivel`, sem `ALUNO_SENSIVEL_LER`/`_ALTERAR`. */
  semFinanceiro?: boolean;
  semSensivel?: boolean;
}

async function abrir(page: Page, o: Opcoes) {
  await page.setViewportSize({ width: o.largura, height: 1000 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  let cuidados = [...(o.cuidados ?? [])];
  const financeiro = estadoFinanceiro({ contratacoes: o.contratacoes ?? [], cobrancas: o.cobrancas ?? [] });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: !o.semFinanceiro, recebimentoOnlineHabilitado: false,
      permissoes: [...PERMISSOES_TREINADOR.filter((p) => !o.semSensivel || !p.startsWith('ALUNO_SENSIVEL_')), ...(o.semFinanceiro ? [] : ['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'])],
    })),
    ...rotasDoFinanceiro(financeiro), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/cuidados`]: (_p, route) => route.fulfill({ json: cuidados }),
    [`DELETE /alunos/${ID}/cuidados/{id}`]: (p, route) => {
      cuidados = cuidados.filter((c) => c.id !== p.caminho.split('/').at(-1));
      return route.fulfill({ status: 204 });
    },
  });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Dados do aluno' })).toBeVisible();
  return api;
}

const rgb = (hex: string) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;

// ficha: colunas independentes (24/11). Medido no contorno do cartão (o título do Plano tem a descrição embaixo).
// O Cuidados de saúde fica abaixo das duas colunas, na largura delas somada (ficha: histórico embaixo, 24/11).
// "Redes sociais" aparece sempre desde 01/12 ("Nenhuma rede informada" sem rede), logo abaixo do Contato.
const ESQUERDA = ['Identificação', 'Contato e endereço', 'Redes sociais', 'Plano contratado'];
const DIREITA = ['Configuração do acompanhamento', 'Objetivo e observações', 'Acesso ao app', 'Prazo de acesso'];
const caixaDoCartao = async (page: Page, titulo: string) =>
  (await caixaParada(page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).first()))!;
const vaos = (caixas: { y: number; height: number }[]) => caixas.slice(1).map((c, i) => Math.round(c.y - (caixas[i].y + caixas[i].height)));

for (const largura of [1280, 1920]) {
  test(`${largura}px: duas colunas independentes (3:2), mesmo topo, ordem de cada coluna e o mesmo vão entre os cartões`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, { largura, contratacoes: [CONTRATACAO], cobrancas: [cobranca(1, '2026-10-19', 'ABERTA')], cuidados: [ATIVO, ENTORSE] });
    await expect(page.getByRole('heading', { name: 'Cuidados de saúde' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Anamnese', exact: true })).toBeVisible();
    await expect(page.getByLabel('Valor: R$ 997,00 por trimestre')).toBeVisible();
    // As listas de dados da coluna estreita trocam de "em linha" para empilhado no próprio onLayout, uma a uma, e as caixas
    // saem de leituras separadas: só valem com o layout parado (falha de 30/11, vão Acesso → Anamnese medido com 16 px de erro).
    await expect(async () => {
      const esquerda = await Promise.all(ESQUERDA.map((t) => caixaDoCartao(page, t)));
      const direita = await Promise.all(DIREITA.map((t) => caixaDoCartao(page, t)));
      // As duas colunas começam no mesmo topo e a direita vem depois da esquerda.
      expect(Math.abs(esquerda[0].y - direita[0].y)).toBeLessThanOrEqual(1);
      expect(direita[0].x).toBeGreaterThan(esquerda[0].x + esquerda[0].width);
      for (const coluna of [esquerda, direita]) {
        // Uma pilha: mesma borda esquerda, na ordem, e o mesmo vão entre cada par, sem alinhar com a outra coluna: 24 px na
        // mais alta e, na mais curta, a sobra repartida entre os vãos para as duas acabarem juntas (texto B, 15/12).
        for (const c of coluna) expect(Math.abs(c.x - coluna[0].x)).toBeLessThanOrEqual(1);
        for (const v of vaos(coluna)) {
          expect(v).toBeGreaterThanOrEqual(23);
          expect(Math.abs(v - vaos(coluna)[0])).toBeLessThanOrEqual(1);
        }
      }
      // Uma proporção para a página toda: 3 para 2.
      expect(esquerda[0].width / direita[0].width).toBeGreaterThan(1.45);
      expect(esquerda[0].width / direita[0].width).toBeLessThan(1.55);
      // A Anamnese (15/12) 24 px abaixo da coluna mais alta e o Histórico 24 px abaixo dela, os dois da borda esquerda da 1ª
      // à direita da 2ª; o Histórico em tabela.
      const anamnese = await caixaDoCartao(page, 'Anamnese');
      const historico = await caixaDoCartao(page, 'Cuidados de saúde');
      const fundo = Math.max(...[esquerda.at(-1)!, direita.at(-1)!].map((c) => c.y + c.height));
      expect(Math.abs(anamnese.y - fundo - 24)).toBeLessThanOrEqual(1);
      expect(Math.abs(historico.y - (anamnese.y + anamnese.height) - 24)).toBeLessThanOrEqual(1);
      for (const c of [anamnese, historico]) {
        expect(Math.abs(c.x - esquerda[0].x)).toBeLessThanOrEqual(1);
        expect(Math.abs(c.x + c.width - (direita[0].x + direita[0].width))).toBeLessThanOrEqual(1);
      }
    }).toPass({ timeout: 10_000 });
    // (25/11: as duas colunas não têm mais teto de 1400; a borda direita acima já prova que o histórico segue a largura delas.)
    await expect(page.getByRole('table', { name: 'Cuidados de saúde' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Cuidados de saúde' })).toHaveCount(0);
    // Montou uma vez só, já no arranjo certo (sem montar numa coluna e remontar em duas).
    expect(pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ID}/anamneses`)).toHaveLength(1);
    expect(errosDaPagina).toEqual([]);
  });
}

// Coluna única (24/11): na edição sem o financeiro a coluna da esquerda fica vazia (as seções saem e não há Plano contratado);
// a aba fica numa coluna só, na largura que a esquerda tem nas duas colunas com os mesmos dados (3/5 da aba, ~580 px em 1280
// e ~826 em 1920), e o Cuidados de saúde a acompanha. Na leitura a esquerda tem Identificação e Contato: duas colunas.
for (const semSensivel of [false, true]) {
  for (const [largura, tema] of [[1280, 'CLARO'], [1280, 'ESCURO'], [1920, 'ESCURO']] as const) {
    const perfil = semSensivel ? 'sem financeiro e sem sensível' : 'sem financeiro';
    test(`${largura}px (${tema.toLowerCase()}), ${perfil}: na edição uma coluna só, na largura da esquerda, e os Cuidados de saúde junto`, async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { largura, tema, semFinanceiro: true, semSensivel, cuidados: [ATIVO, ENTORSE] });
      await expect(page.getByRole('heading', { name: 'Acesso ao app', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Plano contratado', exact: true })).toHaveCount(0);
      if (!semSensivel) await expect(page.getByRole('heading', { name: 'Cuidados de saúde' })).toBeVisible();
      // Leitura: as mesmas duas colunas 3:2; a largura da esquerda é o teto da coluna única.
      const ident = await caixaDoCartao(page, 'Identificação');
      const config = await caixaDoCartao(page, 'Configuração do acompanhamento');
      expect(Math.abs(ident.y - config.y)).toBeLessThanOrEqual(1);
      expect(ident.width / config.width).toBeGreaterThan(1.45);
      expect(ident.width / config.width).toBeLessThan(1.55);
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/leitura-${semSensivel ? 'sem-sensivel' : 'com-sensivel'}-${largura}-${tema.toLowerCase()}.png` });

      await page.getByRole('button', { name: 'Editar dados' }).click();
      await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
      await expect(async () => {
        const acesso = await caixaDoCartao(page, 'Acesso ao app');
        // A coluna única começa na borda da aba e para na largura da esquerda (nunca até 1400).
        expect(Math.abs(acesso.x - ident.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(acesso.width - ident.width)).toBeLessThanOrEqual(1);
        if (semSensivel) return;
        const anamnese = await caixaDoCartao(page, 'Anamnese');
        const historico = await caixaDoCartao(page, 'Cuidados de saúde');
        for (const c of [anamnese, historico]) {
          expect(Math.abs(c.x - acesso.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(c.width - acesso.width)).toBeLessThanOrEqual(1);
        }
        expect(Math.abs(historico.y - (anamnese.y + anamnese.height) - 24)).toBeLessThanOrEqual(1);
      }).toPass({ timeout: 10_000 });
      if (semSensivel) {
        await expect(page.getByRole('heading', { name: 'Anamnese', exact: true })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Cuidados de saúde' })).toHaveCount(0);
      } else {
        // Na largura da coluna única: em 1280 (~580 px) a tabela dos cuidados não cabe (760) e vira cartões; em 1920, tabela.
        await expect(page.getByRole(largura >= 1920 ? 'table' : 'list', { name: 'Cuidados de saúde' }).first()).toBeVisible();
        // Entrar na edição não remonta os blocos (não buscam de novo).
        expect(pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ID}/anamneses`)).toHaveLength(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // Captura com a coluna única no meio da tela (o formulário em cima é alto; a página rola por dentro).
      if (process.env.CAPTURAS) await page.getByRole('heading', { name: semSensivel ? 'Acesso ao app' : 'Anamnese', exact: true }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/edicao-${semSensivel ? 'sem-sensivel' : 'com-sensivel'}-${largura}-${tema.toLowerCase()}.png`, });
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// 2560 e 3440 (três pilhas, inalterado): o Histórico segue na pilha do meio, logo abaixo do Plano, e nada fica embaixo.
for (const largura of [2560, 3440]) {
  test(`${largura}px: três pilhas, o Cuidados de saúde na do meio, abaixo do Plano`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura, contratacoes: [CONTRATACAO], cuidados: [ATIVO, ENTORSE] });
    await expect(page.getByRole('heading', { name: 'Cuidados de saúde' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Anamnese', exact: true })).toBeVisible();
    await expect(async () => {
      const [ident, plano, historico, config] = await Promise.all(['Identificação', 'Plano contratado', 'Cuidados de saúde', 'Configuração do acompanhamento'].map((t) => caixaDoCartao(page, t)));
      expect(Math.abs(historico.x - plano.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(historico.width - plano.width)).toBeLessThanOrEqual(1);
      // 24 px ou mais: na pilha mais curta a sobra vai para os vãos (texto B, 15/12).
      expect(historico.y - (plano.y + plano.height)).toBeGreaterThanOrEqual(23);
      expect(plano.x).toBeGreaterThan(ident.x + ident.width);
      expect(config.x).toBeGreaterThan(historico.x + historico.width);
    }).toPass({ timeout: 10_000 });
    await expect(page.getByRole('table', { name: 'Cuidados de saúde' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

// 1200: a faixa compacta com a aba ainda larga (~928 px): os Dados também numa coluna, sem vão ao lado.
for (const largura of [390, 1200]) {
  test(`${largura}px: uma coluna, os Dados e depois Cuidados de saúde › Plano › Acesso › Prazo › Anamnese, sem repetir o cuidado`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura, contratacoes: [CONTRATACAO], cuidados: [ATIVO, ENTORSE] });
    await expect(page.getByRole('heading', { name: 'Cuidados de saúde' })).toBeVisible();
    const ordem = await Promise.all([...ESQUERDA.slice(0, 2), ...DIREITA.slice(0, 2), 'Cuidados de saúde', 'Plano contratado', 'Acesso ao app', 'Prazo de acesso', 'Anamnese'].map((t) => caixaDoCartao(page, t)));
    for (let i = 1; i < ordem.length; i++) expect(ordem[i].y).toBeGreaterThan(ordem[i - 1].y);
    for (const c of ordem) expect(Math.abs(c.x - ordem[0].x)).toBeLessThanOrEqual(1);
    await expect(page.getByText('Tendinite', { exact: true })).toHaveCount(1);
    // O resolvido só aparece ao abrir "Resolvidos (1)".
    await expect(page.getByText('Entorse leve', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  // ficha: acesso ao app (24/11): lista de dados (Situação, E-mail de acesso, Último login, Senha), ações na coluna da direita.
  test(`${largura}px: acesso em lista, o e-mail uma vez com o copiar e o último login em Brasília, com a data exata`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura });
    const acesso = page.getByLabel('Acesso ao app', { exact: true });
    await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();
    await expect(acesso.getByText(ALUNO.email)).toHaveCount(1);
    await expect(acesso.getByRole('button', { name: 'Copiar e-mail de acesso' })).toBeVisible();
    await expect(acesso.getByLabel('Último login: 17/10 12:30 (17/10/2026 às 12:30)', { exact: true })).toBeVisible();
    await expect(acesso.getByLabel('Senha: definida', { exact: true })).toBeVisible();
    await expect(acesso.getByText('••••••', { exact: true })).toBeVisible();
    // 05/12: a senha voltou para a linha Senha; o envio do acesso pelo WhatsApp fica no rodapé do cartão.
    await expect(acesso.getByRole('button', { name: 'Definir nova senha' })).toBeVisible();
    await expect(acesso.getByRole('button', { name: 'Enviar acesso no WhatsApp' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: plano com valor em destaque, vigência com texto equivalente e as últimas 3 cobranças`, async ({ page }) => {
    const cobrancas = [cobranca(1, '2026-07-19', 'PAGA'), cobranca(2, '2026-08-19', 'PAGA'), cobranca(3, '2026-09-19', 'PAGA'), cobranca(4, '2026-10-19', 'ABERTA')];
    const { errosDaPagina } = await abrir(page, { largura, contratacoes: [CONTRATACAO], cobrancas });
    await expect(page.getByLabel('Valor: R$ 997,00 por trimestre')).toBeVisible();
    await expect(page.getByText('R$ 997,00', { exact: true }).first()).toBeVisible();
    await expect(page.getByLabel('Vigência de 19/10/2026 a 19/01/2027: 92 dias restantes')).toBeVisible();
    await expect(page.getByText('92 dias restantes', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Vencimento: Todo dia 19', { exact: true })).toBeVisible();
    // O nome do plano já é a periodicidade: a linha "Periodicidade" some.
    await expect(page.getByLabel('Periodicidade: Trimestral')).toHaveCount(0);
    for (const nome of ['Alterar', 'Pausar', 'Encerrar']) await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
    // As 3 mais recentes por vencimento; a de julho fica no Financeiro.
    const linhas = page.getByRole('button', { name: /^Abrir cobrança de/ });
    await expect(linhas).toHaveCount(3);
    await expect(linhas.first()).toHaveAccessibleName('Abrir cobrança de 10/2026, A vencer');
    await expect(page.getByRole('button', { name: /^Abrir cobrança de 07\/2026/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Ver todas no Financeiro' })).toHaveAttribute('href', `/treinador/financeiro?aba=cobrancas&alunoId=${ID}`);
    await linhas.first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('vigência (plano trimestral): com 15 dias, texto e barra em âmbar; com 16, neutra', async ({ page }) => {
  const atencao = rgb(PALETAS.CLARO.cores.atencao);
  const { errosDaPagina } = await abrir(page, { largura: 1280, contratacoes: [{ ...CONTRATACAO, diasRestantesVigencia: 15 }] });
  await expect(page.getByText('15 dias restantes', { exact: true })).toHaveCSS('color', atencao);
  expect(errosDaPagina).toEqual([]);

  const folgada = await page.context().newPage();
  const daFolgada = await abrir(folgada, { largura: 1280, contratacoes: [{ ...CONTRATACAO, diasRestantesVigencia: 16 }] });
  await expect(folgada.getByText('16 dias restantes', { exact: true })).not.toHaveCSS('color', atencao);
  expect(daFolgada.errosDaPagina).toEqual([]);
});

/** Parcela única que terminou em 16/10/2026 (3 dias antes de "hoje"): a API não alerta, e a ficha diz "Encerrado em". */
const PARCELA_UNICA_ENCERRADA: ContratacaoResponse = {
  ...CONTRATACAO, planoNome: 'Parcela única', periodicidade: 'PARCELA_UNICA', valorCentavos: 70_000, inicio: '2026-09-16',
  terminoVigencia: '2026-10-16', diasRestantesVigencia: -3, alertaRenovacao: null,
};

for (const [largura, tema] of [[1280, 'CLARO'], [1280, 'ESCURO'], [390, 'CLARO'], [390, 'ESCURO']] as const) {
  test(`${largura}px (${tema.toLowerCase()}): parcela única passada do término mostra "Encerrado em" em âmbar, nunca "Vencida"`, async ({ page }) => {
    const atencao = rgb(PALETAS[tema].cores.atencao);
    const { errosDaPagina } = await abrir(page, { largura, tema, contratacoes: [PARCELA_UNICA_ENCERRADA] });
    const texto = page.getByText('Encerrado em 16/10/2026', { exact: true });
    await expect(texto).toBeVisible();
    await expect(texto).toHaveCSS('color', atencao);
    await expect(page.getByLabel('Vigência de 16/09/2026 a 16/10/2026: encerrado em 16/10/2026')).toBeVisible();
    await expect(page.getByText(/Vencida há|dias? restantes?/)).toHaveCount(0);
    // Sem alerta de renovação não há "Avisar no WhatsApp".
    await expect(page.getByRole('button', { name: /Avisar no WhatsApp/ })).toHaveCount(0);
    if (process.env.CAPTURAS) {
      await texto.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.CAPTURAS}/ficha-encerrado-${largura}-${tema.toLowerCase()}.png` });
    }
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`${largura}px: plano mensal sem barra de vigência, nem dias restantes nem a cor (Gustavo, 23/11); o resto fica`, async ({ page }) => {
    const mensal: ContratacaoResponse = {
      ...CONTRATACAO, planoNome: 'Consultoria mensal', periodicidade: 'MENSAL', valorCentavos: 15_000, inicio: '2026-08-05', diaVencimento: 5,
      terminoVigencia: '2026-09-05', diasRestantesVigencia: -44, alertaRenovacao: null,
    };
    const { errosDaPagina } = await abrir(page, { largura, contratacoes: [mensal], cobrancas: [cobranca(1, '2026-10-05', 'ABERTA')] });
    await expect(page.getByText('Consultoria mensal', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Valor: R$ 150,00 por mês')).toBeVisible();
    await expect(page.getByLabel('Vencimento: Todo dia 5', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Periodicidade: Mensal', { exact: true })).toBeVisible();
    await expect(page.getByLabel(/^Vigência de/)).toHaveCount(0);
    await expect(page.getByText(/dias restantes|Vencida há|Encerrado em|^Término /)).toHaveCount(0);
    for (const nome of ['Alterar', 'Pausar', 'Encerrar']) await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Abrir cobrança de/ })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Responsável financeiro' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: plano pausado ou encerrado sem barra de vigência (Gustavo, 23/11); a pausada mantém nome, selo, valor e o resto`, async ({ page }) => {
    const pausada: ContratacaoResponse = { ...CONTRATACAO, situacao: 'PAUSADA', diasRestantesVigencia: 10 };
    const { errosDaPagina } = await abrir(page, { largura, contratacoes: [pausada], cobrancas: [cobranca(1, '2026-10-19', 'ABERTA')] });
    await expect(page.getByText('Trimestral', { exact: true })).toBeVisible();
    await expect(page.getByText('Pausada', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Valor: R$ 997,00 por trimestre')).toBeVisible();
    await expect(page.getByLabel('Vencimento: Todo dia 19', { exact: true })).toBeVisible();
    await expect(page.getByLabel(/^Vigência de/)).toHaveCount(0);
    await expect(page.getByText(/dias? restantes?|Vencida há|Encerrado em|^Término /)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retomar', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Abrir cobrança de/ })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Responsável financeiro' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);

    const outra = await page.context().newPage();
    const encerrada: ContratacaoResponse = { ...CONTRATACAO, situacao: 'ENCERRADA', encerradaEm: '2026-10-19T12:00:00Z', diasRestantesVigencia: 10 };
    const daOutra = await abrir(outra, { largura, contratacoes: [encerrada], cobrancas: [cobranca(1, '2026-10-19', 'PAGA')] });
    await expect(outra.getByText('Nenhum plano comercial contratado. 1 contratação encerrada.')).toBeVisible();
    await expect(outra.getByLabel(/^Vigência de/)).toHaveCount(0);
    await expect(outra.getByText(/dias? restantes?|Vencida há|Encerrado em|^Término /)).toHaveCount(0);
    await expect(outra.getByRole('button', { name: /^Abrir cobrança de/ })).toHaveCount(1);
    await expect(outra.getByRole('heading', { name: 'Responsável financeiro' })).toBeVisible();
    expect(daOutra.errosDaPagina).toEqual([]);
  });

  test(`${largura}px: vazio — sem plano e sem cuidados`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura });
    await expect(page.getByText('Nenhum plano comercial contratado.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Contratar plano' })).toBeVisible();
    await expect(page.getByText('Nenhum cuidado cadastrado', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cadastrar', exact: true })).toBeVisible();
    await expect(page.getByText(/no total/)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}
