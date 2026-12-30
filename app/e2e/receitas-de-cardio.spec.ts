import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { Cardio, ConteudoTreino, Exercicio, Receita, Serie } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { escolherDuracao } from './duracaoDoCardio';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/*
 * Receitas de cardio: a folha "Usar receita" no modo cardio (só as de cardio, com o tempo, os selos e o desenho), aplicar, acrescentar,
 * desfazer, salvar a da consultoria, a medida que o exercício não usa, a chave do intervalado desligada e o modelo no Planejamento.
 * Só dados fictícios; a API é simulada. Capturas em `E2E_CAPTURAS`.
 */
const BASE = process.env.E2E_CAPTURAS;
const continuo = (duracaoMin: number | null, extra: Partial<Cardio> = {}): Cardio => ({ duracaoMin, distanciaKm: null, ritmo: null, zona: 2, intervalos: null, ...extra });
const TIROS: Cardio = {
  duracaoMin: null, distanciaKm: null, ritmo: null, zona: 5, modo: 'INTERVALADO', protocolo: 'CURTO', aquecimentoSeg: 300, desaquecimentoSeg: 300,
  intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 10 },
};
const bloco = (uid: string, cardio: Cardio): Serie => ({
  uid, tipo: null, repsMin: null, repsMax: null, amrap: null, carga: null, esforco: null, descansoSegundos: null, tecnica: null, alvoExtra: null, cardio,
});
const receita = (n: number, nome: string, series: Serie[], extra: Partial<Receita> = {}): Receita => ({
  id: `m0000000-0000-4000-8000-0000000002${n}`, tipo: 'SERIES', origem: 'PADRAO', nome, descricao: null, pastaId: null, ordem: n, versao: 1, conteudo: { series }, ...extra,
});
const DE_SERIES = { ...bloco('ws', continuo(1)), tipo: 'WORKING', repsMin: 8, repsMax: 10, cardio: null } as Serie;
const DISTANCIA = receita(14, 'Cinco quilômetros', [bloco('d', continuo(null, { distanciaKm: 5 }))], { origem: 'CONSULTORIA' });
const RECEITAS: Receita[] = [
  receita(10, 'Força fictícia', [DE_SERIES]),
  receita(11, 'Leve fictício', [bloco('l', continuo(30))]),
  receita(12, 'Tiros fictícios', [bloco('t', TIROS)]),
  receita(13, 'Tiros e leve', [bloco('t1', TIROS), bloco('t2', continuo(15))]),
  DISTANCIA,
  receita(15, 'Séries com cardio', [DE_SERIES, bloco('m', continuo(10))]),
];

async function abrir(page: Page, largura: number, { series = [bloco('b1', continuo(20))], receitas = RECEITAS, liberado = true, medidas, falhar = false }: {
  series?: Serie[]; receitas?: Receita[]; liberado?: boolean; medidas?: Exercicio['medidasDeCardio']; falhar?: boolean;
} = {}) {
  await page.setViewportSize({ width: largura, height: largura < 960 ? 844 : 1000 });
  const detalhe = planoDetalhe(false);
  const dia = detalhe.rascunho.sessoes[0];
  const conteudo: ConteudoTreino = { ...detalhe.rascunho, sessoes: [{ ...dia, grupos: [], exercicios: dia.exercicios.filter((e) => ['esteira', 'crucifixo'].includes(e.uid)).map((e) => (e.uid === 'esteira' ? { ...e, series } : e)) }] };
  let erro = falhar;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR'], ...(liberado ? { cardioIntervaladoHabilitado: true } : {}),
    })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: medidas === undefined ? BIBLIOTECA : BIBLIOTECA.map((e) => (e.nome === 'Esteira' ? { ...e, medidasDeCardio: medidas } : e)) },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': (p, route) => {
      if (p.busca.get('tipo') !== 'SERIES') return json(route, []);
      if (erro) { erro = false; const e = erroApi(500, 'Erro interno.'); return json(route, e.corpo, e.status); }
      return json(route, receitas);
    },
    'POST /receitas': (p, route) => json(route, { ...RECEITAS[1], ...p.corpo as Receita, id: 'm0000000-0000-4000-8000-000000000299', origem: 'CONSULTORIA' }, 201),
    [`GET /planos-treino/${PLANO_ID}`]: { corpo: { ...detalhe, rascunho: conteudo } },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  await selecionar(page, 'Esteira', largura);
  await expect(page.getByText('Prescrição do cardio', { exact: true })).toBeVisible();
  return api;
}

const selecionar = (page: Page, nome: string, largura: number) => (largura < 960
  ? page.getByRole('button', { name: `Editar ${nome}`, exact: true })
  : page.getByRole('button', { name: new RegExp(`^Exercício \\d de \\d: ${nome}`) })).click();
const usar = (page: Page) => page.getByRole('button', { name: 'Usar receita de cardio', exact: true });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Usar receita de cardio' });
const opcao = (page: Page, nome: string) => folha(page).getByRole('option', { name: new RegExp(`^${nome}:`) });
const linhas = (page: Page) => page.getByRole('button', { name: /^Bloco \d+ · / });
const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const capturar = async (page: Page, caso: string, largura: number) => { if (BASE) await page.screenshot({ path: path.join(BASE, `receitas-de-cardio-${caso}-${largura}.png`) }); };

for (const largura of [390, 1280]) {
  test(`cardio só mostra receita de cardio; substituir, acrescentar e desfazer (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura);
    await capturar(page, 'cabecalho', largura);
    await usar(page).click();
    const f = folha(page);
    await expect(f.getByRole('tab', { name: /^Prontas/ })).toHaveAttribute('aria-selected', 'true');
    await expect(f.getByRole('option')).toHaveCount(3);
    await expect(opcao(page, 'Tiros e leve')).toHaveAccessibleName('Tiros e leve: ~35 min, HIIT curto, Contínuo');
    await expect(f.getByText(/Força fictícia|Séries com cardio/)).toHaveCount(0);
    // Só os chips que existem.
    await expect(f.getByRole('radio')).toHaveText(['Todas', 'Contínuo', 'HIIT curto', 'Mais de um bloco']);
    await capturar(page, 'lista', largura);
    await f.getByRole('radio', { name: 'Mais de um bloco', exact: true }).click();
    await expect(f.getByRole('option')).toHaveCount(1);
    await opcao(page, 'Tiros e leve').click();
    // A prévia: um desenho por bloco, com os tempos.
    await expect(f.getByTestId('desenho-do-treino')).toHaveCount(2);
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, 'previa', largura);
    await f.getByRole('button', { name: 'Acrescentar ao fim os blocos de Tiros e leve', exact: true }).click();
    await expect(f).toHaveCount(0);
    await expect(linhas(page)).toHaveCount(3);
    const aviso = page.getByRole('alert').filter({ hasText: 'Receita “Tiros e leve” acrescentada ao fim.' });
    await aviso.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(linhas(page)).toHaveCount(1);

    await usar(page).click();
    await opcao(page, 'Leve fictício').click();
    await f.getByRole('button', { name: 'Substituir o bloco por Leve fictício', exact: true }).click();
    await expect(linhas(page)).toHaveCount(1);
    await expect(linhas(page)).toHaveAccessibleName(/30 min/);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`sem blocos, a receita vem ao lado do bloco novo; musculação não mostra a de cardio (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, { series: [] });
    await expect(usar(page)).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Novo bloco de cardio', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Salvar como receita/ })).toHaveCount(0);
    await capturar(page, 'vazio', largura);
    await usar(page).click();
    await opcao(page, 'Tiros fictícios').click();
    await folha(page).getByRole('button', { name: 'Usar receita Tiros fictícios', exact: true }).click();
    await expect(linhas(page)).toHaveCount(1);
    await expect(linhas(page)).toHaveAccessibleName(/HIIT curto/);

    await selecionar(page, 'Crucifixo na máquina', largura);
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    const deSeries = page.getByRole('dialog', { name: 'Usar receita', exact: true });
    await expect(deSeries.getByRole('option')).toHaveCount(1);
    await expect(deSeries.getByRole('option', { name: /^Força fictícia/ })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`salvar como receita de cardio manda os blocos; incompleto fica desabilitado com o motivo (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, { series: [bloco('b1', TIROS), bloco('b2', continuo(15))] });
    const salvar = page.getByRole('button', { name: 'Salvar como receita de cardio', exact: true });
    await salvar.click();
    const f = page.getByRole('dialog', { name: 'Salvar como receita de cardio' });
    await f.getByRole('textbox', { name: 'Nome do modelo', exact: true }).fill('Meus tiros');
    await f.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/receitas').map((p) => p.corpo)).toMatchObject([
      { tipo: 'SERIES', nome: 'Meus tiros', conteudo: { series: [{ cardio: { protocolo: 'CURTO' } }, { cardio: { duracaoMin: 15 } }] } },
    ]);
    await page.keyboard.press('Escape');
    await expect(f).toHaveCount(0);
    await page.getByRole('button', { name: 'Novo bloco de cardio', exact: true }).click();
    await expect(salvar).toBeDisabled();
    await expect(page.getByText('Complete os blocos antes.', { exact: true })).toBeVisible();
    await capturar(page, 'incompleto', largura);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`a distância não entra no exercício que não a usa, e a pessoa é avisada (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, { series: [], medidas: ['RITMO'] });
    await usar(page).click();
    const f = folha(page);
    await f.getByRole('tab', { name: /^Da consultoria/ }).click();
    await opcao(page, 'Cinco quilômetros').click();
    await expect(f.getByText('Este exercício não usa distância: ela fica de fora. Escolha a duração depois de aplicar.', { exact: true })).toBeVisible();
    await capturar(page, 'medida-de-fora', largura);
    await f.getByRole('button', { name: 'Usar receita Cinco quilômetros', exact: true }).click();
    await expect(page.getByText('Receita “Cinco quilômetros” aplicada sem a distância, que este exercício não usa.', { exact: true })).toBeVisible();
    // O bloco que ficou sem duração abre em tom neutro, como o bloco novo.
    await expect(page.getByRole('button', { name: /^Duração: / })).toBeVisible();
    await expect(page.getByText('Informe a duração ou a distância.', { exact: true })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`intervalado desligado só mostra as contínuas; no limite de blocos, acrescentar diz o motivo (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, { liberado: false, series: Array.from({ length: 30 }, (_, i) => bloco(`b${i}`, continuo(5))) });
    await usar(page).click();
    const f = folha(page);
    await expect(f.getByRole('option')).toHaveCount(1);
    await opcao(page, 'Leve fictício').click();
    await expect(f.getByRole('button', { name: 'Acrescentar ao fim os blocos de Leve fictício', exact: true })).toBeDisabled();
    await expect(f.getByText('Passaria de 30 blocos, o máximo: o exercício tem 30 e a receita traz 1.', { exact: true })).toBeVisible();
    await expect(f.getByRole('button', { name: 'Substituir os 30 blocos por Leve fictício', exact: true })).toBeEnabled();
    await capturar(page, 'limite', largura);
  });

  test(`erro da API tenta de novo; sem receita de cardio, diz como criar (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, { falhar: true, receitas: [RECEITAS[0]] });
    await usar(page).click();
    await folha(page).getByRole('button', { name: 'Tentar de novo', exact: true }).click();
    await expect(folha(page).getByText('Nenhuma receita de cardio ainda', { exact: true })).toBeVisible();
    await expect(folha(page).getByRole('option')).toHaveCount(0);
  });

  test(`no Planejamento, a receita de cardio mostra e edita os blocos, nunca a tabela de séries (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let modelo = { ...RECEITAS[3], origem: 'CONSULTORIA' } as Receita;
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'], cardioIntervaladoHabilitado: true })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /pastas-modelos': { corpo: [] },
      'GET /receitas': { corpo: [{ ...modelo, tipo: 'METODOLOGIA', conteudo: CONFIGURACAO_PADRAO }] },
      [`GET /receitas/${modelo.id}`]: (_p, route) => json(route, modelo),
      [`PUT /receitas/${modelo.id}`]: (p, route) => { modelo = { ...modelo, ...p.corpo as Receita, versao: 2 }; return json(route, modelo); },
    });
    await page.goto(`/treinador/planejamento/modelo/${modelo.id}`);
    await expect(page.getByText('Prescrição do cardio', { exact: true })).toBeVisible();
    await expect(page.getByTestId('desenho-do-treino')).toHaveCount(2);
    await expect(page.getByText('Séries', { exact: true })).toHaveCount(0);
    await capturar(page, 'planejamento-ver', largura);

    await page.goto(`/treinador/planejamento/modelo/${modelo.id}/editar`);
    await expect(linhas(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Nova série', exact: true })).toHaveCount(0);
    await linhas(page).nth(1).click();
    await capturar(page, 'planejamento-editar', largura);
    await escolherDuracao(page, '20');
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toMatchObject([
      { conteudo: { series: [{ cardio: { protocolo: 'CURTO' } }, { cardio: { duracaoMin: 20 } }] } },
    ]);
    await page.getByRole('button', { name: 'Novo bloco de cardio', exact: true }).click();
    // No PC o motivo do botão do cabeçalho é a dica, ao apontar ou focar (o mesmo do `editor-mobilidade.spec.ts`).
    const salvar = page.getByRole('button', { name: 'Salvar modelo', exact: true });
    await expect(salvar).toBeDisabled();
    if (largura >= 960) await salvar.hover();
    await expect((largura >= 960 ? page.getByTestId('dica-do-botao') : page).getByText('Complete ou corrija os blocos antes de salvar.', { exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}
