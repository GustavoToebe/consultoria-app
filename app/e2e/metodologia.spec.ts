import { expect, test, type Page } from '@playwright/test';
import type { Configuracao, Receita, Serie } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { CONSULTORIA, json, PERMISSOES_TREINADOR, rotasDaConsultoria, sessao, simularApi, TREINADOR, type ConsultoriaFalsa, type RespostasApi } from './api-falsa';
import { esperarAssentar } from './layoutEstavel';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * O editor mede a largura depois do primeiro quadro e o conteúdo muda de lugar: um toque dado nesse meio se perde (aperta num
 * lugar e solta em outro). Só toca com os cartões e os botões parados.
 */
async function editorAssentado(page: Page) {
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  await esperarAssentar(page, 'css:[data-testid="cartao"], [role="button"]');
}

// Criação completa pela tela, com dados fictícios e API simulada.
for (const largura of [390, 1280]) {
  test(`criar metodologia, tipo de preparação, regra e padrão da técnica (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let modelo: Receita | null = null;
    const id = 'm0000000-0000-4000-8000-000000000002';
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /pastas-modelos': { corpo: [] },
      'GET /receitas': (_p, route) => json(route, modelo ? [modelo] : []),
      'POST /receitas': (p, route) => { modelo = { ...p.corpo as Receita, id, ordem: 1, versao: 1 }; return json(route, modelo, 201); },
      [`GET /receitas/${id}`]: (_p, route) => json(route, modelo),
      [`PUT /receitas/${id}`]: (p, route) => { modelo = { ...modelo!, ...p.corpo as Receita, versao: 2 }; return json(route, modelo); },
    });
    await page.goto('/treinador/planejamento');
    await page.getByRole('radio', { name: 'Metodologias', exact: true }).click();
    await page.getByRole('button', { name: 'Nova metodologia', exact: true }).click();
    await page.getByRole('textbox', { name: 'Nome do modelo', exact: true }).fill('Metodologia fictícia');
    await page.getByRole('button', { name: 'Criar e editar', exact: true }).click();
    await editorAssentado(page);
    // Um "Adicionar" por lista (08/12): o menu dele tem "Criar novo" e "Da lista".
    await page.getByRole('button', { name: 'Adicionar tipo de série', exact: true }).click();
    await page.getByRole('button', { name: /^Criar novo/ }).click();
    // O formulário só pede nome e papel; a regra de percentuais mora no cartão do tipo, depois de criado.
    await page.getByRole('textbox', { name: 'Nome do tipo', exact: true }).fill('Preparação técnica');
    await page.getByRole('radio', { name: 'Preparação', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Regra para \d+ séries?$/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Criar tipo', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Preparação técnica, aberto', exact: true })).toBeVisible();
    // O código é um selo de leitura (11/12).
    await expect(page.getByText('Código: PREPARACAO_TECNICA', { exact: true })).toBeVisible();
    await expect(page.getByText('Regra de percentuais por quantidade', { exact: true })).toBeVisible();
    // O tipo novo nasce "Sem sugestão": a tabela de percentuais só aparece com a carga padrão em % da WS (11/12).
    await expect(page.getByRole('button', { name: /^Regra para \d+ séries?$/ })).toHaveCount(0);
    await page.getByRole('radiogroup', { name: 'Carga padrão', exact: true }).getByRole('radio', { name: '% da WS', exact: true }).click();
    await page.getByRole('textbox', { name: 'Mínimo (%)', exact: true }).fill('85');
    await page.getByRole('button', { name: 'Regra para 1 série', exact: true }).click();
    await page.getByRole('textbox', { name: '1 série · 1ª mín. (%)', exact: true }).fill('80');
    await page.getByRole('textbox', { name: '1 série · 1ª máx. (%)', exact: true }).fill('90');
    await page.getByRole('textbox', { name: 'Explicação para o aluno', exact: true }).fill('Preparação do exemplo fictício.');
    await page.getByRole('button', { name: 'Preparação técnica, aberto', exact: true }).click();
    await page.getByRole('button', { name: 'Rest pause, recolhido', exact: true }).click();
    await page.getByRole('textbox', { name: 'Pausa (s)', exact: true }).fill('30');
    await page.getByRole('textbox', { name: 'Quantas pausas', exact: true }).fill('2');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('metodologia-criada.png'), fullPage: true });
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const salvo = modelo!.conteudo as Configuracao;
    expect(salvo.tipos.at(-1)).toMatchObject({ codigo: 'PREPARACAO_TECNICA', nome: 'Preparação técnica', papel: 'PREPARACAO', regraPercentuais: { '1': [{ min: 80, max: 90 }] } });
    expect(salvo.tecnicas[0].padrao).toMatchObject({ pausaSegundos: 30, pausas: 2 });
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

const ID_METODOLOGIA = 'm0000000-0000-4000-8000-000000000010';
const ID_SERIES = 'm0000000-0000-4000-8000-000000000011';
const ID_PLANO = 'm0000000-0000-4000-8000-000000000012';

function receita(id: string, tipo: Receita['tipo'], nome: string, conteudo: unknown): Receita {
  return { id, tipo, origem: 'CONSULTORIA', nome, descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo };
}

function serieDaPiramide(uid: string, reps: number): Serie {
  return {
    uid,
    tipo: 'WORKING',
    repsMin: reps,
    repsMax: reps,
    carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null },
    esforco: null,
    descansoSegundos: null,
    tecnica: { tipo: 'PIRAMIDE_DECRESCENTE' },
  };
}

async function abrirModelo(page: Page, atual: Receita, lista: (tipo: string | null) => Receita[], outras: Receita[] = [], extra: { rotas?: RespostasApi; eu?: Parameters<typeof sessao>[2] } = {}) {
  const porId = new Map([atual, ...outras].map((r) => [r.id, r]));
  const rotas: Record<string, (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => Promise<void>> = {};
  for (const [id, item] of porId) {
    rotas[`GET /receitas/${id}`] = (_p, route) => json(route, item);
  }
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'], ...extra.eu })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [] },
    ...extra.rotas,
    'GET /receitas': (p, route) => json(route, lista(p.busca.get('tipo'))),
    ...rotas,
    [`PUT /receitas/${atual.id}`]: (p, route) => {
      Object.assign(atual, p.corpo as Receita, { versao: atual.versao + 1 });
      return json(route, atual);
    },
  });
  await page.goto(`/treinador/planejamento/modelo/${atual.id}/editar`);
  await editorAssentado(page);
  return api;
}

for (const largura of [390, 1280]) {
  test(`catálogo: tipos da lista, desfazer e técnicas que permanecem (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const metodologia = receita(ID_METODOLOGIA, 'METODOLOGIA', 'Metodologia fictícia', structuredClone(CONFIGURACAO_PADRAO));
    const series = receita(ID_SERIES, 'SERIES', 'Séries fictícias', { series: [serieDaPiramide('serie-inicial', 8)] });
    const api = await abrirModelo(page, metodologia, (tipo) => (tipo === 'METODOLOGIA' ? [metodologia] : tipo === 'SERIES' ? [series] : []), [series]);

    await page.getByRole('button', { name: 'Adicionar tipo de série', exact: true }).click();
    await page.getByRole('button', { name: /^Da lista/ }).click();
    await expect(page.getByRole('checkbox', { name: 'Aquecimento, já está na metodologia' })).toBeDisabled();
    await page.getByRole('checkbox', { name: 'Ativação', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Finalizadora', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar (2)', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Ativação, recolhido', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Finalizadora, recolhido', exact: true })).toBeVisible();
    // Excluir mora no ⋯ da linha (08/12): tira na hora e a faixa oferece desfazer.
    await page.getByRole('button', { name: 'Mais ações de Ativação', exact: true }).click();
    await page.getByRole('button', { name: /^Excluir tipo/ }).click();
    await expect(page.getByRole('button', { name: 'Ativação, recolhido', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Ativação, recolhido', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Mais ações de Forced reps', exact: true }).click();
    await page.getByRole('button', { name: /^Excluir técnica/ }).click();
    await page.getByRole('button', { name: 'Adicionar técnica', exact: true }).click();
    await page.getByRole('button', { name: /^Da lista/ }).click();
    await page.getByRole('checkbox', { name: '21s', exact: true }).click();
    await page.getByRole('checkbox', { name: 'GVT (10×10)', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar (2)', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    await expect(page.getByText('Modelo salvo.', { exact: true })).toBeVisible();
    await page.goto(`/treinador/planejamento/modelo/${ID_METODOLOGIA}/editar`);
    await expect(page.getByRole('button', { name: '21s, recolhido', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'GVT (10×10), recolhido', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Forced reps, recolhido', exact: true })).toHaveCount(0);

    await page.goto(`/treinador/planejamento/modelo/${ID_SERIES}/editar`);
    await editorAssentado(page);
    // A técnica da série é uma lista suspensa: com ela aberta, só as técnicas da metodologia aparecem. Nada nasce aberto
    // (11/12): abre a série 1.
    await linhaDaSerie(page, /^Série 1 · /).click();
    await page.getByRole('button', { name: /^Técnica da série: / }).click();
    const tecnicasDoPainel = page.getByRole('listbox', { name: 'Técnica da série', exact: true });
    await expect(tecnicasDoPainel.getByRole('option', { name: '21s', exact: true })).toBeVisible();
    await expect(tecnicasDoPainel.getByRole('option', { name: 'GVT (10×10)', exact: true })).toBeVisible();
    await expect(tecnicasDoPainel.getByRole('option', { name: 'Forced reps', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`catálogo: criar grupo sem combinações e pirâmide decrescente (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const semCombinacao: Configuracao = { ...structuredClone(CONFIGURACAO_PADRAO), combinacoes: [] };
    const exercicio = (uid: string, nome: string) => ({
      uid, exercicioId: null, nome, modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: null,
      series: [serieDaPiramide(`${uid}-s`, 8)],
    });
    const plano = receita(ID_PLANO, 'PLANO_TREINO', 'Semana fictícia', {
      objetivo: null,
      orientacoes: null,
      metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: semCombinacao },
      sessoes: [{
        uid: 'sessao-1', nome: 'Treino A', diaSemana: 1, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
        exercicios: [exercicio('ex-1', 'Supino fictício'), exercicio('ex-2', 'Remada fictícia')],
      }],
    });
    const piramide = receita('m0000000-0000-4000-8000-000000000013', 'SERIES', 'Pirâmide decrescente', {
      series: [
        serieDaPiramide('11111111-1111-4111-8111-111111111111', 8),
        serieDaPiramide('22222222-2222-4222-8222-222222222222', 10),
        serieDaPiramide('33333333-3333-4333-8333-333333333333', 12),
      ],
    });
    const api = await abrirModelo(page, plano, (tipo) => (tipo === 'SERIES' ? [piramide] : []));
    await expect(page.getByText('A metodologia não tem combinações.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Criar grupo', exact: true })).toBeDisabled();

    // Em duas colunas o exercício se escolhe na lista; no estreito o título do cartão abre.
    if (largura >= 960) await page.getByRole('button', { name: /^Exercício 1 de 2: Supino fictício/ }).click();
    else await page.getByRole('button', { name: 'Editar Supino fictício', exact: true }).click();
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    // A receita se escolhe na lista (27/11; no celular abre a prévia) e o rodapé aplica.
    await page.getByRole('option', { name: /^Pirâmide decrescente:/ }).click();
    await page.getByRole('button', { name: 'Substituir a série por Pirâmide decrescente', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Substituir (a série|as \d+ séries) por / })).toHaveCount(0);
    // A receita vira três abas, uma por faixa de repetições, todas "WS + Pirâmide decrescente"; a de 10 reps é a segunda.
    await expect(linhaDaSerie(page, /^Série \d · WS/)).toHaveCount(3);
    await linhaDaSerie(page, /^Série 2 · WS/).click();
    await expect(linhaDaSerie(page, /^Série 2 · WS/, true)).toBeVisible();
    // A linha aberta diz as repetições no nome acessível e a técnica junto da quantidade ("1 série · pirâmide decrescente").
    await expect(linhaDaSerie(page, /^Série 2 · WS, 1 série, repetições 10 reps/, true).getByText(/^1 série · pirâmide decrescente/)).toBeVisible();
    // Séries no padrão da dieta (19/11): o título "Editando: Série N · tipo" saiu; vale o nome acessível do bloco aberto.
    await expect(page.getByRole('region', { name: /^Editando série 2(,|$)/ })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`carga fixa como padrão do tipo: oferece, valida os kg e grava (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const metodologia = receita(ID_METODOLOGIA, 'METODOLOGIA', 'Metodologia fictícia', structuredClone(CONFIGURACAO_PADRAO));
    const api = await abrirModelo(page, metodologia, (tipo) => (tipo === 'METODOLOGIA' ? [metodologia] : []));
    await page.getByRole('button', { name: 'Back off, recolhido', exact: true }).click();
    const carga = page.getByRole('radiogroup', { name: 'Carga padrão', exact: true });
    // Back off: % da WS | Carga fixa | Sem sugestão.
    await expect(carga.getByRole('radio')).toHaveText([/% da WS/, /Carga fixa/, /Sem sugestão/]);
    await carga.getByRole('radio', { name: 'Carga fixa (kg)', exact: true }).click();
    const kg = page.getByRole('textbox', { name: 'Peso da carga fixa padrão (kg)', exact: true });
    await kg.fill('0');
    await expect(page.getByText('Carga fixa: maior que zero e até 1000 kg.', { exact: true }).first()).toBeVisible();
    await kg.fill('22,5');
    await expect(page.getByText('Carga fixa: maior que zero e até 1000 kg.', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const backOff = (metodologia.conteudo as Configuracao).tipos.find((t) => t.codigo === 'BACK_OFF')!;
    expect(backOff.cargaPadrao).toEqual({ modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 22.5 });
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`listas: ⋯ da linha (mover e excluir), "Da lista" sem itens, Geral e troca salva na hora (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const metodologia = receita(ID_METODOLOGIA, 'METODOLOGIA', 'Metodologia fictícia', structuredClone(CONFIGURACAO_PADRAO));
    const consultoria: ConsultoriaFalsa = { consultoria: { ...CONSULTORIA } };
    const api = await abrirModelo(page, metodologia, (tipo) => (tipo === 'METODOLOGIA' ? [metodologia] : []), [], {
      rotas: rotasDaConsultoria(consultoria),
      eu: { perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MARCA_ALTERAR'] },
    });
    const tipos = CONFIGURACAO_PADRAO.tipos.map((t) => t.nome);
    // Cada cartão de lista diz quantos itens tem; a linha mostra só o abrir e o ⋯ (nada de lixeira nem setas à vista).
    await expect(page.getByText(`Tipos de série · ${tipos.length}`, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Remover|Subir|Descer) / })).toHaveCount(0);
    // O subtítulo da técnica é o começo da explicação, nunca "Técnica · nome".
    await expect(page.getByText(/^Técnica · /)).toHaveCount(0);

    // Mover pelo ⋯: o primeiro tipo desce uma posição; na ponta, "Mover para cima" não aparece.
    await page.getByRole('button', { name: `Mais ações de ${tipos[0]}`, exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mover para cima/ })).toHaveCount(0);
    await page.getByRole('button', { name: /^Mover para baixo, Descer o tipo / }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Excluir pelo ⋯ (vermelho só dentro do menu) tira na hora e o "Desfazer" devolve.
    const combinacao = CONFIGURACAO_PADRAO.combinacoes![0].nome;
    await page.getByRole('button', { name: `Mais ações de ${combinacao}`, exact: true }).click();
    await page.getByRole('button', { name: /^Excluir combinação/ }).click();
    await expect(page.getByRole('button', { name: `${combinacao}, recolhido`, exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.getByRole('button', { name: `${combinacao}, recolhido`, exact: true })).toBeVisible();

    // Todas as combinações do catálogo já estão: "Da lista" fica desabilitado com o motivo no próprio item.
    await page.getByRole('button', { name: 'Adicionar combinação', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Da lista, Todas as combinações do catálogo já estão aqui.', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // A troca do aluno grava na hora, sem o "Salvar modelo".
    await expect(page.getByText('Salva na hora', { exact: true })).toBeVisible();
    await page.getByRole('switch', { name: 'Aluno pode trocar por qualquer exercício do catálogo' }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca').length).toBe(1);
    expect(consultoria.consultoria.alunoTrocaLivre).toBe(false);
    expect(api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/receitas/'))).toHaveLength(0);

    // O Geral vai com o modelo.
    await page.getByRole('textbox', { name: /^Rodapé do PDF/ }).fill('Rodapé fictício.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/receitas/')).length).toBe(1);
    const salvo = metodologia.conteudo as Configuracao;
    expect(salvo.rodapePdf).toBe('Rodapé fictício.');
    expect(salvo.tipos.map((t) => t.nome)).toEqual([tipos[1], tipos[0], ...tipos.slice(2)]);
    expect(salvo.combinacoes?.map((k) => k.nome)).toEqual(CONFIGURACAO_PADRAO.combinacoes!.map((k) => k.nome));
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}
