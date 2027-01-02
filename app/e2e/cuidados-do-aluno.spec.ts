import { expect, test, type Page, type Route } from '@playwright/test';

import type { AlertasDoTreino, CuidadoDoAluno, OrientacaoDeCuidado, ParaRevisar } from '../src/api/tipos';
import { fixarHoje, sessaoComTecnicas, sessaoDeAluno, sessaoDeAlunoComTreino } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, semInternet, sessao, simularApi, TREINADOR, voltaAInternet, type PedidoFalso, type RespostasApi } from './api-falsa';
import { cicloInicial, rotasDaAluna, rotasDoCiclo } from './cicloFalso';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Cuidados fora da ficha (`docs/planos/cuidados-de-saude.md`, A2, A4 e E6): o Início, as orientações, "Minha saúde", "Senti dor",
 * a pergunta do ciclo e os avisos no editor de treino. API simulada; só dados fictícios.
 */
const LARGURAS = [390, 1366];
const EQUIPE = [...PERMISSOES_TREINADOR, 'ALUNO_SENSIVEL_LER', 'ALUNO_LER', 'TREINO_LER', 'TREINO_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER'];
const LONGO = 'Texto fictício muito longo para conferir a quebra de linha sem cortar nem sair da tela, repetido várias vezes. '.repeat(4).trim();

/** `E2E_CAPTURAS=<pasta>` grava as telas para a crítica visual. */
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, animations: 'disabled' });
}
async function semRolagemHorizontal(page: Page) {
  const { rolagem, janela } = await page.evaluate(() => ({ rolagem: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
  expect(rolagem).toBeLessThanOrEqual(janela);
}
const de = (pedidos: PedidoFalso[], metodo: string, caminho: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho);

async function equipe(page: Page, largura: number, rotas: RespostasApi) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: EQUIPE })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...rotas,
  });
}

const PARA_REVISAR: ParaRevisar[] = Array.from({ length: 24 }, (_, i) => ({
  alunoId: ALUNO_ID, alunoNome: i === 0 ? 'Aluna Fictícia com um nome bem comprido para testar a quebra da linha' : `Aluna Fictícia ${i}`,
  motivo: (['FALTA_CONFIRMAR', 'SENTI_DOR', 'CORRECAO_PEDIDA', 'LIBERACAO_VENCIDA'] as const)[i % 4], titulo: i === 0 ? LONGO : 'Dor', em: '2026-10-18',
}));

for (const largura of LARGURAS) {
  test(`Início: cuidados para revisar, com muitos itens, e a ficha abre (${largura}px)`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await equipe(page, largura, { 'GET /cuidados/para-revisar': { corpo: PARA_REVISAR } });
    await page.goto('/treinador');
    const cartao = page.getByTestId('cuidados-para-revisar');
    await cartao.scrollIntoViewIfNeeded();
    await expect(cartao.getByRole('button', { name: /^Abrir ficha de / })).toHaveCount(10);
    await semRolagemHorizontal(page);
    await capturar(page, `inicio-cuidados-${largura}`);
    await cartao.getByRole('button', { name: 'Ver todos (24)' }).click();
    await expect(cartao.getByRole('button', { name: /^Abrir ficha de / })).toHaveCount(24);
    await cartao.getByRole('button', { name: 'Abrir ficha de Aluna Fictícia 1: Senti dor' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=ficha`));
    // A volta da ficha busca de novo: o que foi confirmado sai da lista.
    const antes = de(pedidos, 'GET', '/cuidados/para-revisar').length;
    await page.goBack();
    await expect.poll(() => de(pedidos, 'GET', '/cuidados/para-revisar').length).toBeGreaterThan(antes);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Início: a falha aparece e, sem nada a revisar, o cartão não existe (${largura}px)`, async ({ page }) => {
    let falhar = true;
    await equipe(page, largura, {
      'GET /cuidados/para-revisar': (_p, route) => (falhar ? route.fulfill({ status: 500, body: '{}' }) : json(route, [])),
    });
    await page.goto('/treinador');
    const cartao = page.getByTestId('cuidados-para-revisar');
    await cartao.scrollIntoViewIfNeeded();
    await capturar(page, `inicio-cuidados-erro-${largura}`);
    falhar = false;
    await cartao.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(cartao).toHaveCount(0);
  });

  test(`Orientações: vazia, escrever, conflito e falha (${largura}px)`, async ({ page }) => {
    let gravadas: OrientacaoDeCuidado[] = [];
    let conflito = true;
    const { pedidos, errosDaPagina } = await equipe(page, largura, {
      'GET /planejamento/orientacoes': (_p, route) => json(route, gravadas),
      'PUT /planejamento/orientacoes': (p: PedidoFalso, route: Route) => {
        if (conflito) {
          conflito = false;
          const e = erroApi(409, 'Outra pessoa alterou este registro.', 'CONFLITO_EDICAO') as { status: number; corpo: unknown };
          return json(route, e.corpo, e.status);
        }
        gravadas = [{ ...(p.corpo as OrientacaoDeCuidado), versao: 0 }];
        return json(route, gravadas);
      },
    });
    await page.goto('/treinador/planejamento/orientacoes');
    await expect(page.getByText('Sem orientação').first()).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `orientacoes-vazia-${largura}`);
    await page.getByRole('tab', { name: 'Regiões do corpo' }).click();
    await page.getByRole('button', { name: 'Escrever orientação: Joelho' }).click();
    const folha = page.getByRole('dialog', { name: 'Joelho' });
    await folha.getByLabel('Orientação').fill(LONGO);
    await folha.getByRole('radio', { name: 'Não usar' }).click();
    await folha.getByRole('checkbox', { name: 'Impacto' }).click();
    await capturar(page, `orientacoes-folha-${largura}`);
    await folha.getByRole('button', { name: 'Salvar' }).click();
    await expect(folha.getByText('Outra pessoa alterou este registro.')).toBeVisible();
    await expect(folha.getByLabel('Orientação')).toHaveValue(LONGO);
    await folha.getByRole('button', { name: 'Descartar e recarregar' }).click();
    await expect(folha).toHaveCount(0);
    await page.getByRole('button', { name: 'Escrever orientação: Joelho' }).click();
    await folha.getByLabel('Orientação').fill(LONGO);
    await folha.getByRole('radio', { name: 'Não usar' }).click();
    await folha.getByRole('checkbox', { name: 'Impacto' }).click();
    await folha.getByRole('button', { name: 'Salvar' }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByText('Não usar · Orientação escrita · Marcas: Impacto')).toBeVisible();
    expect(de(pedidos, 'PUT', '/planejamento/orientacoes').at(-1)?.corpo).toMatchObject({ alvoTipo: 'REGIAO', alvoCodigo: 'JOELHO', nivelPadrao: 'NAO_USAR', evitarMarcas: ['IMPACTO'], versao: null });
    await capturar(page, `orientacoes-escrita-${largura}`);
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor do treino do aluno: cuidados no alto e aviso no exercício (${largura}px)`, async ({ page }) => {
    const plano = planoDetalhe(false);
    const doPlano = plano.rascunho.sessoes![0].exercicios.map((e) => e.exercicioId!);
    const alertas: AlertasDoTreino = {
      restrito: false, semAlerta: ['Dor no pé'], semRegioes: [doPlano[2]],
      cuidados: [{ id: 'c1', titulo: 'Tendinite', nivel: 'NAO_USAR', informadoPor: 'Aluna Fictícia', origem: 'ALUNO', informadoEm: '2026-10-10T12:00:00Z', orientacao: LONGO, orientacaoDaConsultoria: null }],
      exercicios: [
        { exercicioId: doPlano[0], naoUsar: true, motivos: [{ cuidadoId: 'c1', como: 'PRINCIPAL', detalhe: 'Ombro' }] },
        { exercicioId: doPlano[1], naoUsar: false, motivos: [{ cuidadoId: 'c1', como: 'APOIO', detalhe: 'Ombro' }] },
      ],
    };
    await equipe(page, largura, {
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /alunos/${ALUNO_ID}/cuidados/exercicios`]: { corpo: alertas },
      'GET /exercicios': { corpo: BIBLIOTECA },
      'GET /receitas': { corpo: [] },
      [`GET /planos-treino/${PLANO_ID}`]: { corpo: plano },
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
    const alto = page.getByTestId('cuidados-do-aluno');
    await expect(alto).toContainText('Informado por Aluna Fictícia pelo app em 10/10/2026');
    await expect(alto).toContainText('classificação técnica');
    await expect(page.getByTestId('alerta-de-cuidado').filter({ hasText: 'Ombro: não usar' }).first()).toBeVisible();
    await expect(page.getByTestId('alerta-de-cuidado').filter({ hasText: 'Ombro (apoio): confira' }).first()).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `editor-cuidados-${largura}`);
    await page.getByTestId('alerta-de-cuidado').first().scrollIntoViewIfNeeded();
    await capturar(page, `editor-cuidados-exercicios-${largura}`);
  });
}

const meu = (id: string, p: Partial<CuidadoDoAluno> = {}): CuidadoDoAluno => ({
  id, tipo: 'LESAO', codigo: null, nomeDoAlimento: null, oQue: 'Tendinite', regiao: 'OMBRO', regiaoTexto: null, lado: 'DIREITO', gravidadeInformada: null,
  intensidade: null, inicio: '2026-10-01', situacao: 'CONFIRMADO', orientacao: null, origem: 'FICHA', informadoPor: 'Treinador Exemplo',
  informadoEm: '2026-10-01T12:00:00Z', versao: 1, correcaoPedida: false, grupoDoAlimento: null, ...p,
});

async function conta(page: Page, largura: number, rotas: RespostasApi) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO)), ...rotas });
  await page.goto('/aluno/conta?secao=saude');
  await expect(page.getByTestId('minha-saude')).toBeVisible();
  return api;
}

for (const largura of LARGURAS) {
  test(`Minha saúde: vazia, adicionar e a lista grande (${largura}px)`, async ({ page }) => {
    let lista: CuidadoDoAluno[] = [];
    const { pedidos, errosDaPagina } = await conta(page, largura, {
      'GET /aluno/cuidados': (_p, route) => json(route, lista),
      'POST /aluno/cuidados': (_p, route) => {
        lista = [
          meu('novo', { situacao: 'INFORMADO', origem: 'ALUNO', informadoPor: ALUNO.nome }),
          meu('longo', { oQue: LONGO, orientacao: LONGO }),
          meu('fim', { situacao: 'DESCARTADO' }),
        ];
        return json(route, lista[0]);
      },
    });
    const bloco = page.getByTestId('minha-saude');
    await expect(bloco.getByText('Nada registrado ainda.')).toBeVisible();
    await capturar(page, `minha-saude-vazia-${largura}`);
    await bloco.getByRole('button', { name: 'Adicionar' }).click();
    await bloco.getByRole('radio', { name: 'Condição de saúde' }).click();
    await bloco.getByLabel('Detalhe').fill('Condição fictícia');
    await capturar(page, `minha-saude-formulario-${largura}`);
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(bloco.getByText('Falta confirmar')).toBeVisible();
    await expect(bloco.getByText('Encerrado pela equipe')).toBeVisible();
    await expect(bloco.getByRole('button', { name: /^Pedir correção:/ })).toHaveCount(1);
    await semRolagemHorizontal(page);
    await capturar(page, `minha-saude-lista-${largura}`);
    expect(de(pedidos, 'POST', '/aluno/cuidados')).toHaveLength(1);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Minha saúde: a falha se diz e dá para tentar de novo (${largura}px)`, async ({ page }) => {
    let falhar = true;
    await conta(page, largura, { 'GET /aluno/cuidados': (_p, route) => (falhar ? route.fulfill({ status: 500, body: '{}' }) : json(route, [])) });
    const bloco = page.getByTestId('minha-saude');
    await expect(bloco.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await capturar(page, `minha-saude-erro-${largura}`);
    falhar = false;
    await bloco.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(bloco.getByText('Nada registrado ainda.')).toBeVisible();
  });

  test(`Senti dor sem internet: fica guardado e vai uma vez quando a conexão volta (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    let semRede = true;
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAlunoComTreino(page, sessaoComTecnicas())),
      'POST /aluno/cuidados/dor': (_p, route) => (semRede ? semInternet(page, route) : route.fulfill({ status: 204 })),
    });
    await page.goto('/aluno/sessao/tecnicas/exemplo?data=2026-10-19');
    await page.getByRole('button', { name: /^Senti dor em / }).click();
    const folha = page.getByRole('dialog', { name: 'Senti dor' });
    await expect(folha.getByText('Dor forte? Pare o treino e procure atendimento.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Registrar' })).toBeDisabled();
    await folha.getByRole('radio', { name: 'Joelho' }).click();
    await folha.getByRole('radiogroup', { name: 'Intensidade (0 a 10)' }).getByRole('radio', { name: '7', exact: true }).click();
    await capturar(page, `senti-dor-${largura}`);
    await folha.getByRole('button', { name: 'Registrar' }).click();
    await expect(folha.getByText('Relato registrado.', { exact: false })).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar' }).last().click();
    await expect.poll(() => de(pedidos, 'POST', '/aluno/cuidados/dor').length).toBeGreaterThan(0);
    semRede = false;
    const antes = de(pedidos, 'POST', '/aluno/cuidados/dor').length;
    await voltaAInternet(page);
    await expect.poll(() => de(pedidos, 'POST', '/aluno/cuidados/dor').length).toBe(antes + 1);
    const enviados = de(pedidos, 'POST', '/aluno/cuidados/dor').map((p) => (p.corpo as { pedidoId: string }).pedidoId);
    expect(new Set(enviados).size).toBe(1);
    expect(de(pedidos, 'POST', '/aluno/cuidados/dor').at(-1)?.corpo).toMatchObject({ regiao: 'JOELHO', intensidade: 7, data: '2026-10-19' });
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`do ciclo para os cuidados: só com o "Informar", dizendo quem vê (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.clock.setFixedTime(new Date('2027-01-03T12:00:00-03:00'));
    const ciclo = { atual: { ...cicloInicial(), ativo: true, consentimentoVersao: 2, compartilhamento: 'NADA' as const, momentos: [{ id: 'm1', tipo: 'CICLO_NATURAL' as const, inicio: '2026-09-01' }], mostrarConvite: false } };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo),
      'GET /aluno/cuidados': { corpo: [] },
      'POST /aluno/cuidados': (_p, route) => json(route, meu('g', { tipo: 'GESTACAO_E_POS_PARTO', oQue: 'Gestante' })),
    });
    await page.goto('/aluno/ciclo');
    await page.getByRole('button', { name: 'Configurações do ciclo' }).click();
    const configuracoes = page.getByRole('dialog', { name: 'Configurações do ciclo' });
    await configuracoes.getByRole('button', { name: 'Mudar momento' }).click();
    await configuracoes.getByRole('button', { name: /Meu momento/ }).click();
    await page.getByRole('option', { name: 'Gestante' }).or(page.getByRole('button', { name: 'Gestante', exact: true })).or(page.getByRole('radio', { name: 'Gestante' })).first().click();
    await configuracoes.getByRole('button', { name: 'Salvar momento' }).click();
    const pergunta = page.getByRole('dialog', { name: 'Cuidados de saúde' });
    await expect(pergunta).toContainText('Seu treinador vai ver esse cuidado, mesmo que você não compartilhe o ciclo.');
    expect(de(pedidos, 'POST', '/aluno/cuidados')).toHaveLength(0);
    await capturar(page, `ciclo-pergunta-${largura}`);
    await pergunta.getByRole('button', { name: 'Informar' }).click();
    await expect(pergunta).toHaveCount(0);
    expect(de(pedidos, 'POST', '/aluno/cuidados')[0].corpo).toMatchObject({ tipo: 'GESTACAO_E_POS_PARTO', oQue: 'Gestante' });
    expect(Object.keys(de(pedidos, 'POST', '/aluno/cuidados')[0].corpo as object).sort()).toEqual(['oQue', 'pedidoId', 'tipo']);
    expect(errosDaPagina).toEqual([]);
  });
}
