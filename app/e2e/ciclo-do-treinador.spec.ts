import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, CicloCompartilhado, CicloDoTreinador, DiaDeCicloApi, PastaResumo } from '../src/api/tipos';
import type { Preferencias } from '../src/dominio/preferencias';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ALUNO_ID as ALUNO_DO_TREINO, BIBLIOTECA, PLANO_ID as TREINO_ID, planoDetalhe } from './editor-inspetor.dados';
import { historicoAssentado } from './historico';
import { ALUNO_ID as ALUNO_DA_DIETA, detalhe, DIETA, PLANO_ID as DIETA_ID } from './modo-somente-leitura-dieta.dados';
import { API_DA_REVISAO, ID_DA_REVISAO } from './sem-faixa-vazia/dados-a/revisao';

/**
 * E5 de `docs/planos/ciclo-refeito.md`: o que o treinador vê do ciclo em cada nível que a aluna escolheu, na ficha, na folha "Ver
 * ciclo", na pasta, nos editores e na revisão. Hoje é 03/01/2027, com os ciclos de 28, 30 e 28 dias do plano. Dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const ALUNO_DA_REVISAO = 'a0000000-0000-4000-8000-0000000000d2';
const REGISTROS = [['2026-12-26', '2026-12-30'], ['2026-11-28', '2026-12-02'], ['2026-10-29', '2026-11-02'], ['2026-10-01', '2026-10-05']]
  .map(([inicio, fim]) => ({ inicio, fim }));
const dia = (data: string, resto: Partial<DiaDeCicloApi>): DiaDeCicloApi => ({ id: data, data, fluxo: null, colica: null, sintomas: [], observacao: null, ...resto });

const FASE: CicloCompartilhado = {
  situacao: 'COMPARTILHA', momento: { tipo: 'CICLO_NATURAL', inicio: '2026-09-20' }, duracaoHabitual: null, mostrarFases: true, registros: REGISTROS,
};
const TUDO: CicloCompartilhado = {
  ...FASE,
  momentos: [{ id: 'm1', tipo: 'CICLO_NATURAL', inicio: '2026-09-20' }],
  dias: [
    dia('2027-01-02', { colica: 'LEVE', sintomas: ['INCHACO', 'CANSACO'], observacao: 'Dia fictício' }),
    dia('2026-12-28', { fluxo: 'MEDIO', colica: 'LEVE' }), dia('2026-10-10', { sintomas: ['INCHACO'] }),
  ],
};
const GESTANTE: CicloCompartilhado = { ...FASE, momento: { tipo: 'GESTANTE', inicio: '2026-11-10' }, registros: [] };
const NAO: CicloDoTreinador = { situacao: 'NAO_COMPARTILHA' };

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null, ativo: true, temAcesso: true,
  conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, sexo: 'FEMININO',
};
const PASTA: PastaResumo = { id: 'p0000000-0000-4000-8000-000000000001', alunoId: ALUNO_ID, titulo: 'Pasta de janeiro', inicio: '2026-12-20', fim: '2027-01-20', concluidaEm: null };
const TEXTOS = { menstrual: null, folicular: 'Texto fictício da folicular.', ovulatoria: null, lutea: null };
const PERMISSOES = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'BIBLIOTECA_LER', 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'];

const LARGURAS = [390, 1280] as const;
const TEMAS = ['CLARO', 'ESCURO'] as const;
type Tema = Preferencias['tema'];
const CARTAO = 'Ciclo nas próximas semanas';

async function montar(page: Page, largura: number, ciclo: RespostasApi[string] | CicloDoTreinador, { tema = 'CLARO', ligado = true, permissoes = PERMISSOES }: { tema?: Tema; ligado?: boolean; permissoes?: string[] } = {}) {
  await page.clock.setFixedTime(new Date('2027-01-03T12:00:00-03:00'));
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify({ tema })]);
  const resposta = typeof ciclo === 'object' && 'situacao' in ciclo ? { corpo: ciclo } : ciclo;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { cicloHabilitado: ligado, permissoes })),
    ...API_DA_REVISAO,
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /consultoria': { corpo: { ...MARCA, textosFasesCiclo: TEXTOS } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /alimentos/fatores': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [PASTA] },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [{ id: 'w1', data: '2027-01-02', pesoKg: 70, variacao: null, observacao: null }, { id: 'w2', data: '2026-12-20', pesoKg: 70.4, variacao: null, observacao: null }] },
    [`GET /alunos/${ALUNO_DA_REVISAO}/pastas`]: { corpo: [{ ...PASTA, id: 'f0000000-0000-4000-8000-0000000000d1', alunoId: ALUNO_DA_REVISAO, inicio: '2026-09-21', fim: '2026-10-18' }] },
    ...Object.fromEntries([ALUNO_DO_TREINO, ALUNO_DA_DIETA].flatMap((id) => [
      [`GET /alunos/${id}`, { corpo: { ...FICHA, id, nome: 'Aluna Fictícia' } }], [`GET /alunos/${id}/foto-perfil`, erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO')],
      [`GET /alunos/${id}/pesos`, { corpo: [] }],
    ])),
    [`GET /planos-treino/${TREINO_ID}`]: { corpo: planoDetalhe(false) },
    [`GET /planos-dieta/${DIETA_ID}`]: { corpo: detalhe(DIETA) },
    ...Object.fromEntries([ALUNO_ID, ALUNO_DO_TREINO, ALUNO_DA_DIETA, ALUNO_DA_REVISAO].map((id) => [`GET /alunos/${id}/ciclo`, resposta])),
  });
  return {
    ...api,
    consultas: () => api.pedidos.filter((p) => /\/ciclo(\/|\?|$)/.test(p.caminho)),
    escritas: () => api.pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`),
  };
}

async function abrirFicha(page: Page) {
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByText('Nova atualização a cada').first()).toBeVisible();
}
async function abrirPasta(page: Page) {
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=planos`);
  await page.getByText('Pasta de janeiro').click();
}
async function abrirTreino(page: Page) {
  await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
}
async function abrirDieta(page: Page) {
  await page.goto(`/treinador/dietas/${DIETA_ID}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Dieta de Aluna Fictícia' })).toBeVisible();
}
const linhaDaFicha = (page: Page) => page.getByLabel(/^Ciclo menstrual: /);
const folha = (page: Page) => page.getByRole('dialog', { name: 'Ciclo menstrual' });
const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByText(CARTAO, { exact: true }) }).last();
const semEstourar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

/** `E2E_CAPTURAS=<pasta>` grava as telas para a crítica visual. */
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, animations: 'disabled' });
}

for (const largura of LARGURAS) {
  for (const tema of TEMAS) {
    test(`Tudo: ficha, folha e pasta, só para ler (${largura}, ${tema})`, async ({ page }) => {
      const api = await montar(page, largura, TUDO, { tema });
      await abrirFicha(page);
      await expect(linhaDaFicha(page)).toBeVisible();
      await expect(page.getByText('Dia 9 · Folicular, estimativa')).toBeVisible();
      await expect(page.getByText('Ciclo natural · Menstruação prevista entre 23 e 25/01 (estimativa)')).toBeVisible();
      await expect(page.getByText(/^Últimos 7 dias: cólica leve, 2 dias/)).toBeVisible();
      await semEstourar(page);
      await page.getByRole('button', { name: 'Ver ciclo' }).scrollIntoViewIfNeeded();
      await capturar(page, `ficha-tudo-${largura}-${tema}`);

      await page.getByRole('button', { name: 'Ver ciclo' }).click();
      const aberta = folha(page);
      await expect(aberta.getByText('Últimos 3 ciclos')).toBeVisible();
      const resumo = aberta.getByTestId('resumo-do-ciclo');
      await expect(resumo.getByText('de 28 a 30')).toBeVisible();
      await expect(resumo.getByText('O que ela mais marcou')).toBeVisible();
      await expect(resumo.getByText('Inchaço: 1 dia')).toBeVisible();
      await expect(aberta.getByTestId('dia-do-ciclo')).toContainText('Nada registrado neste dia.');
      await aberta.getByRole('button', { name: /^02 de janeiro de 2027/ }).click();
      await expect(aberta.getByTestId('dia-do-ciclo')).toContainText('Registro de 02/01/2027');
      await expect(aberta.getByTestId('dia-do-ciclo')).toContainText('Dia fictício');
      await expect(aberta.getByRole('button', { name: /^23 de janeiro de 2027, previsão da menstruação/ })).toBeDisabled();
      await expect(aberta.getByText('26/12/2026 a 30/12/2026')).toBeVisible();
      await expect(aberta.getByText('Ciclo natural, desde 20/09/2026')).toBeVisible();
      await expect(aberta.getByRole('button', { name: /Salvar|Editar|Excluir/ })).toHaveCount(0);
      await capturar(page, `folha-tudo-${largura}-${tema}`);
      await aberta.getByRole('button', { name: 'Mês anterior' }).click();
      await aberta.getByRole('button', { name: '28 de dezembro de 2026, menstruação, com registro' }).click();
      await expect(aberta.getByTestId('dia-do-ciclo')).toContainText('Dia 3 · Menstrual');
      await capturar(page, `folha-registrada-${largura}-${tema}`);
      await aberta.getByText('Ciclo natural, desde 20/09/2026').scrollIntoViewIfNeeded();
      await capturar(page, `folha-tudo-fim-${largura}-${tema}`);
      await page.keyboard.press('Escape');
      await expect(aberta).toHaveCount(0);
      await historicoAssentado(page);

      await abrirPasta(page);
      await page.getByRole('button', { name: `${CARTAO}, recolhido` }).click();
      const faixa = cartao(page);
      await expect(faixa.getByText('Folicular, até 08/01')).toBeVisible();
      await expect(faixa.getByText('Texto fictício da folicular.')).toBeVisible();
      await faixa.getByRole('button', { name: 'Próxima fase' }).click();
      await expect(faixa.getByRole('button', { name: 'Ovulatória, 09 a 11/01' })).toHaveAttribute('aria-pressed', 'true');
      await expect(faixa.getByText('Sem texto da consultoria para esta fase.')).toBeVisible();
      await faixa.getByRole('button', { name: 'Previsão da menstruação, 23 a 25/01' }).click();
      await expect(faixa.getByText('Previsão da menstruação, 23 a 25/01')).toBeVisible();
      await semEstourar(page);
      await capturar(page, `pasta-tudo-${largura}-${tema}`);
      expect(api.escritas()).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`Só o momento e a fase: nada dos dias, e nada diz que falta (${largura})`, async ({ page }) => {
    await montar(page, largura, FASE);
    await abrirFicha(page);
    await expect(page.getByText('Dia 9 · Folicular, estimativa')).toBeVisible();
    await expect(page.getByText(/^Últimos 7 dias/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver ciclo' }).click();
    const aberta = folha(page);
    await expect(aberta.getByText('26/12/2026 a 30/12/2026')).toBeVisible();
    await expect(aberta.getByText(/sintoma|Fluxo|Observação|Momentos|Duração|Resumo|mais marcou|Com registro|Nada registrado/)).toHaveCount(0);
    await expect(aberta.getByTestId('resumo-do-ciclo')).toHaveCount(0);
    await capturar(page, `item25-treinador-sem-resumo-${largura}`);
    await expect(aberta.getByRole('button', { name: /^\d{2} de / })).toHaveCount(0);
    await expect(aberta.getByRole('img', { name: '03 de janeiro de 2027, hoje, Folicular, estimativa' })).toBeVisible();
    await capturar(page, `folha-fase-${largura}`);
  });

  test(`editores de treino e de dieta: a mesma faixa, sem mudar o plano (${largura})`, async ({ page }) => {
    const api = await montar(page, largura, FASE);
    for (const [nome, abrir] of [['treino', abrirTreino], ['dieta', abrirDieta]] as const) {
      await abrir(page);
      await page.getByRole('button', { name: `${CARTAO}, recolhido` }).click();
      const faixa = cartao(page);
      const prevista = faixa.getByRole('button', { name: 'Previsão da menstruação, 23 a 25/01' });
      await prevista.click();
      await expect(prevista).toHaveAttribute('aria-pressed', 'true');
      // 23/01 é o 21º dos 42 dias da faixa: 20/42 da largura.
      const posicao = await prevista.evaluate((e) => { const t = e.parentElement!.getBoundingClientRect(); return (e.getBoundingClientRect().x - t.x) / t.width; });
      expect(posicao).toBeCloseTo(20 / 42, 1);
      await semEstourar(page);
      await capturar(page, `${nome}-fase-${largura}`);
    }
    expect(api.escritas()).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`outro momento: só o nome dele, sem dia, fase nem previsão (${largura})`, async ({ page }) => {
    await montar(page, largura, GESTANTE);
    await abrirFicha(page);
    await expect(linhaDaFicha(page)).toContainText('Gestante');
    await expect(page.getByText('Informado por ela, desde 10/11/2026')).toBeVisible();
    await expect(page.getByText(/Dia \d+ ·|Menstruação prevista/)).toHaveCount(0);
    await abrirPasta(page);
    await expect(page.getByText('Momento informado: Gestante')).toBeVisible();
    await expect(page.getByText(CARTAO)).toHaveCount(0);
    await capturar(page, `pasta-gestante-${largura}`);
  });

  test(`não compartilha: uma frase na ficha e nada nas outras telas (${largura})`, async ({ page }) => {
    await montar(page, largura, NAO);
    await abrirFicha(page);
    await expect(page.getByText('A aluna não compartilha o ciclo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver ciclo' })).toHaveCount(0);
    for (const abrir of [abrirPasta, abrirTreino, abrirDieta]) {
      await abrir(page);
      await expect(page.getByText(/Ciclo menstrual|Ciclo nas próximas semanas/)).toHaveCount(0);
    }
  });

  test(`retirou o compartilhamento com a ficha aberta: a folha não abre (${largura})`, async ({ page }) => {
    let retirou = false;
    await montar(page, largura, (_p, route) => json(route, retirou ? NAO : TUDO));
    await abrirFicha(page);
    await expect(linhaDaFicha(page)).toBeVisible();
    retirou = true;
    await page.getByRole('button', { name: 'Ver ciclo' }).click();
    await expect(page.getByText('A aluna não compartilha o ciclo')).toBeVisible();
    await expect(folha(page)).toHaveCount(0);
  });

  test(`falha do servidor: a linha diz e tenta de novo (${largura})`, async ({ page }) => {
    let falhar = true;
    const api = await montar(page, largura, (_p, route) => (falhar ? json(route, { status: 500, message: 'Erro interno.' }, 500) : json(route, FASE)));
    await abrirFicha(page);
    await expect(page.getByText('Não foi possível carregar', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tentar de novo carregar o ciclo menstrual' }).scrollIntoViewIfNeeded();
    await capturar(page, `ficha-erro-${largura}`);
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo carregar o ciclo menstrual' }).click();
    await expect(page.getByText('Dia 9 · Folicular, estimativa')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1366]) {
  for (const tema of TEMAS) {
    test(`resumo na folha do treinador, só com Tudo (${largura}, ${tema})`, async ({ page }) => {
      const api = await montar(page, largura, TUDO, { tema });
      await abrirFicha(page);
      await page.getByRole('button', { name: 'Ver ciclo' }).click();
      const resumo = folha(page).getByTestId('resumo-do-ciclo');
      await expect(resumo.getByRole('img', { name: 'Ciclo iniciado em 29/10: 30 dias, menstruação de 5 dias' })).toBeVisible();
      await expect(resumo.getByText('Inchaço: 1 dia')).toBeVisible();
      await folha(page).getByText('Últimos 3 ciclos').scrollIntoViewIfNeeded();
      await semEstourar(page);
      await capturar(page, `item25-treinador-resumo-${largura}-${tema}`);
      expect(api.escritas()).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('sem registro recente: o cartão diz isso, sem faixa', async ({ page }) => {
  await montar(page, 390, { ...FASE, registros: REGISTROS.slice(-1) });
  await abrirPasta(page);
  await page.getByRole('button', { name: `${CARTAO}, recolhido` }).click();
  await expect(cartao(page).getByText(/Sem registro recente/)).toBeVisible();
  await expect(cartao(page).getByRole('button', { name: /Folicular|Próxima fase/ })).toHaveCount(0);
  await capturar(page, 'pasta-sem-registro-390');
});

for (const [nivel, ciclo, sintomas] of [['Tudo', TUDO, 1], ['Só o momento e a fase', FASE, 0]] as const) {
  test(`revisão da atualização, ${nivel}: a leitura é a da data do envio`, async ({ page }) => {
    await montar(page, 1280, ciclo);
    await page.goto(`/treinador/atualizacoes/${ID_DA_REVISAO}`);
    const linha = page.getByTestId('ciclo-na-atualizacao').first();
    await expect(linha).toContainText(/Dia 18 · /);
    await expect(linha.getByText('Sintomas no período da pasta: Inchaço: 1 dia')).toHaveCount(sintomas);
    await linha.scrollIntoViewIfNeeded();
    await capturar(page, `revisao-${sintomas ? 'tudo' : 'fase'}-1280`);
  });
}

const SEM_SINAL = /Ciclo menstrual|Ciclo nas próximas semanas|não compartilha o ciclo|fases do ciclo/i;
for (const [caso, opcoes] of [
  ['módulo desligado na plataforma', { ligado: false }],
  ['sem permissão de dado sensível', { permissoes: PERMISSOES.filter((p) => p !== 'ALUNO_SENSIVEL_LER') }],
] as const) {
  test(`${caso}: nenhum sinal do ciclo e nenhuma consulta`, async ({ page }) => {
    const api = await montar(page, 1280, TUDO, opcoes);
    const ligado = 'permissoes' in opcoes;
    await abrirFicha(page);
    await expect(page.getByText(SEM_SINAL)).toHaveCount(0);
    for (const abrir of [abrirPasta, abrirTreino, abrirDieta]) {
      await abrir(page);
      await expect(page.getByText(SEM_SINAL)).toHaveCount(0);
    }
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
    // Sem o dado sensível, a aba Evolução e a revisão nem abrem.
    await expect(ligado ? page.getByRole('heading', { name: 'Próximo passo', exact: true }) : page.getByRole('heading', { name: 'Peso', exact: true }).first()).toBeVisible();
    await expect(page.getByText(SEM_SINAL)).toHaveCount(0);
    await page.goto(`/treinador/atualizacoes/${ID_DA_REVISAO}`);
    await expect(page.getByText(ligado ? 'Sem acesso a esta tela' : 'Resumo do período', { exact: true })).toBeVisible();
    await expect(page.getByText(SEM_SINAL)).toHaveCount(0);
    expect(api.consultas()).toEqual([]);
  });
}

for (const ligado of [true, false]) {
  test(`Ajuda do treinador com o módulo ${ligado ? 'ligado' : 'desligado'}`, async ({ page }) => {
    await montar(page, 390, NAO, { ligado });
    await page.goto('/treinador/ajuda');
    await page.getByRole('searchbox').or(page.getByRole('textbox')).first().fill('ciclo menstrual');
    await expect(page.getByText('Ciclo menstrual da aluna')).toHaveCount(ligado ? 1 : 0);
  });
}
