import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ConteudoMobilidadeApi, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';
import { caixaParada } from './layoutEstavel';

/**
 * Sobras do editor em lista + inspetor (`docs/planos/editor-treino-inspetor.md`, S1 a S5): o grupo de exercícios abre no
 * inspetor, a prescrição da série lado a lado conforme a largura, e a dieta e a mobilidade no mesmo layout. Duas colunas a
 * partir de 960 px de conteúdo (1920, 1440 e 1280); 1024 e 390 empilham. Em 1920 o editor usa todo o espaço útil (04/11). Dados fictícios. Com `CAPTURAS=<pasta>`, guarda as telas.
 */

const LARGURAS = [1920, 1440, 1280, 1024, 390] as const;
const duasColunas = (largura: number) => largura >= 1280;

async function tema(page: Page, escuro: boolean) {
  if (!escuro) return;
  await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.CAPTURAS;
  if (!pasta) return;
  // A rolagem é de um ScrollView: a tela alta mostra o editor inteiro numa captura.
  const { width } = page.viewportSize() ?? { width: 1280 };
  await page.setViewportSize({ width, height: 2600 });
  await page.screenshot({ path: `${pasta}/${nome}.png` });
}

// ---- Treino: grupo no inspetor e prescrição lado a lado ----

async function abrirTreino(page: Page) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByText('Peito e tríceps', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

for (const largura of LARGURAS) {
  test(`treino: linha do grupo compacta e a edição do grupo ${duasColunas(largura) ? 'no inspetor' : 'embaixo dela'} (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { naoTratadas, errosDaPagina } = await abrirTreino(page);
    const linha = page.getByRole('button', { name: /^Grupo Superset/ });
    await expect(linha).toBeVisible();
    // Fechado, a lista não traz os controles do grupo.
    await expect(page.getByRole('button', { name: /^Desfazer o grupo Superset/ })).toHaveCount(0);
    await linha.click();
    await expect(page.getByRole('button', { name: /^Desfazer o grupo Superset/ })).toBeVisible();
    await expect(page.getByLabel(/Descanso depois do grupo/).first()).toHaveValue('90');
    if (duasColunas(largura)) {
      // O grupo toma o lugar do exercício no inspetor; escolher um exercício volta a ele.
      // Séries no padrão da dieta (19/11): o título "Editando: Série N · tipo" saiu; vale o nome acessível do bloco aberto.
      await expect(page.getByRole('region', { name: /^Editando série 1(,|$)/ })).toHaveCount(0);
      await page.getByRole('button', { name: /^Exercício 1 de 7: Supino reto com barra/ }).click();
      // Nada nasce aberto (11/12): abre a série 1.
      await linhaDaSerie(page, /^Série 1 · /).click();
      await expect(page.getByRole('region', { name: /^Editando série 1(,|$)/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Desfazer o grupo Superset/ })).toHaveCount(0);
    }
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, escuro] of [[1920, false], [1920, true], [1440, false], [1280, false], [1280, true], [1024, false], [390, false], [390, true]] as const) {
  // Série aberta da leva 3 (SERIE-ABERTA, seção 1): as três faixas com título (h3) viraram linhas de configuração, cada uma
  // um grupo nomeado pelo nome à esquerda (`LinhaDoFormulario`): Tipo e técnica, Volume (Séries e Descanso), Repetições,
  // Carga e RIR e Observação. De 1440 px para cima (27/12, menu aberto) as Repetições vão dentro do Volume, entre os dois.
  test(`treino: as linhas da série (Tipo e técnica, Volume, Repetições, Carga e RIR) cabem em ${largura}px${escuro ? ', escuro' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await tema(page, escuro);
    const { naoTratadas, errosDaPagina } = await abrirTreino(page);
    if (!duasColunas(largura)) await page.getByRole('button', { name: 'Editar Supino reto com barra', exact: true }).click();
    // Nada nasce aberto (11/12): abre a série 1.
    await linhaDaSerie(page, /^Série 1 · /).click();
    const aberta = page.getByRole('region', { name: /^Editando série 1(,|$)/ });
    await expect(aberta).toBeVisible();
    const caixa = async (b: ReturnType<Page['getByRole']>, nome: string) => {
      const r = await caixaParada(b.first());
      if (!r) throw new Error(`sem ${nome}`);
      return r;
    };
    const linha = (nome: string) => caixa(aberta.getByRole('group', { name: nome, exact: true }), nome);
    const juntas = largura >= 1440;
    if (juntas) await expect(aberta.getByRole('group', { name: 'Repetições', exact: true })).toHaveCount(0);
    const [tipo, volume, carga] = [await linha('Tipo e técnica'), await linha('Volume'), await linha('Carga e RIR')];
    // Uma linha embaixo da outra, alinhadas à esquerda; nada das sete caixas nem das faixas com título de antes.
    expect(volume.y).toBeGreaterThan(tipo.y + 40);
    if (juntas) expect(carga.y).toBeGreaterThan(volume.y + 40);
    else {
      const repeticoes = await linha('Repetições');
      expect(repeticoes.y).toBeGreaterThan(volume.y + 40);
      expect(carga.y).toBeGreaterThan(repeticoes.y + 40);
    }
    expect(Math.abs(tipo.x - carga.x)).toBeLessThan(2);
    for (const antiga of ['Esforço', 'Carga de cada série', 'Tipo e técnica', 'Estrutura']) await expect(page.getByRole('heading', { name: antiga, exact: true })).toHaveCount(0);
    // Séries e descanso lado a lado na linha Volume; as repetições entre os dois ou na linha de baixo; nada passa da borda.
    const maximo = await caixa(page.getByRole('textbox', { name: 'Reps máx.', exact: true }), 'Reps máx.');
    const descanso = await caixa(page.getByRole('button', { name: /^Descanso: .*. Escolher.$/ }), 'Descanso');
    const series = await caixa(page.getByRole('button', { name: /^Séries: .*. Escolher.$/ }), 'Séries');
    expect(Math.abs(descanso.y - series.y)).toBeLessThan(2);
    expect(descanso.x).toBeGreaterThan(series.x + series.width);
    if (juntas) {
      expect(maximo.y).toBeLessThan(series.y + series.height);
      expect(maximo.x).toBeGreaterThan(series.x + series.width);
      expect(maximo.x + maximo.width).toBeLessThan(descanso.x);
    } else expect(maximo.y).toBeGreaterThan(series.y + series.height);
    for (const r of [series, descanso, maximo]) expect(r.x + r.width).toBeLessThanOrEqual(largura);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await capturar(page, `treino-${largura}${escuro ? '-escuro' : ''}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// ---- Dieta ----

const DIETA_ID = 'p0000000-0000-4000-8000-0000000000d1';

function alimento(uid: string, nome: string, kcal: number): ItemDieta {
  return { uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina: 10, carboidrato: 20, gordura: 5, manual: true };
}

const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null, variacoes: [],
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'c-a', rotulo: 'A', itens: [alimento('pao', 'Pão fictício', 150)] }] },
    {
      uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null,
      opcoes: [
        { uid: 'a-a', rotulo: 'A', itens: [alimento('arroz', 'Arroz fictício', 190)] },
        { uid: 'a-b', rotulo: 'B', itens: [alimento('batata', 'Batata fictícia', 170)] },
      ],
    },
  ],
};

const DETALHE_DIETA: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: DIETA_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: DIETA,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

for (const [largura, escuro] of [[1920, false], [1920, true], [1440, false], [1280, false], [1280, true], [1024, false], [390, false], [390, true]] as const) {
  test(`dieta: refeições ${duasColunas(largura) ? 'na lista e a escolhida no inspetor' : 'empilhadas, abrindo uma a uma'} (${largura}px${escuro ? ', escuro' : ''})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await tema(page, escuro);
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /alimentos': { corpo: [] },
      'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DETALHE_DIETA },
    });
    await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
    await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const itemDaLista = (n: number, titulo: string) => page.getByRole('button', { name: new RegExp(`^Refeição ${n} de 2: ${titulo}`) });
    if (duasColunas(largura)) {
      await expect(itemDaLista(1, '07:00 · Café da manhã')).toHaveAttribute('aria-current', 'true');
      await expect(page.getByRole('heading', { name: '07:00 · Café da manhã', level: 3 })).toBeVisible();
      await expect(page.getByRole('button', { name: /Abrir todas|Fechar todas/ })).toHaveCount(0);
      await itemDaLista(2, '12:00 · Almoço').click();
      await expect(itemDaLista(2, '12:00 · Almoço')).toHaveAttribute('aria-current', 'true');
      await expect(page.getByRole('textbox', { name: 'Nome' }).first()).toHaveValue('Almoço');
      // As duas opções do almoço viram duas abas (opções em abas, 19/11), não colunas lado a lado.
      await expect(page.getByRole('tablist', { name: 'Opções de 12:00 · Almoço' }).getByRole('tab')).toHaveCount(2);
      if (largura === 1920) {
        // Sem teto de 1440: a linha de "Refeições" vai até a beirada da área útil (1920 − 16 de recuo).
        // A última ação da linha (15/12: a "Lista de compras" saiu da dieta do aluno; o "Trazer pronto" ficou no fim).
        const compras = await caixaParada(page.getByRole('button', { name: 'Trazer pronto', exact: true }));
        expect((compras?.x ?? 0) + (compras?.width ?? 0)).toBeGreaterThan(1850);
      }
      // Adicionar escolhe a refeição nova.
      await page.getByRole('button', { name: 'Adicionar refeição' }).click();
      await expect(page.getByRole('button', { name: /^Refeição 3 de 3: Refeição 3/ })).toHaveAttribute('aria-current', 'true');
    } else {
      await expect(page.getByRole('button', { name: /^Refeição \d de/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Abrir todas' })).toBeVisible();
      await page.getByRole('button', { name: '12:00 · Almoço, fechado' }).click();
      await expect(page.getByRole('tab', { name: /^Opção B,/ })).toBeVisible();
      await expect(page.getByRole('button', { name: '07:00 · Café da manhã, fechado' })).toBeVisible();
    }
    await capturar(page, `dieta-${largura}${escuro ? '-escuro' : ''}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// ---- Mobilidade ----

const MOB_ID = 'p0000000-0000-4000-8000-0000000000e1';

const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: null,
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
      { uid: 'i2', nome: 'Lunge', prescricao: '2 x 20s cada lado', videoUrl: null },
    ] },
    // Item sem nome: a lista marca a seção para corrigir (é o que trava o salvar).
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: '', prescricao: '30s', videoUrl: null }] },
  ],
};

const DETALHE_MOB: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: MOBILIDADE,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000e1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

for (const [largura, escuro] of [[1920, false], [1920, true], [1440, false], [1280, false], [1280, true], [1024, false], [390, false], [390, true]] as const) {
  test(`mobilidade: seções ${duasColunas(largura) ? 'na lista e a escolhida no inspetor' : 'empilhadas'} (${largura}px${escuro ? ', escuro' : ''})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await tema(page, escuro);
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: DETALHE_MOB },
    });
    await page.goto(`/treinador/mobilidades/${MOB_ID}/editar`);
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // As seções em abas (14/12): nome acessível "Título, N itens[, precisa corrigir]"; o item sem nome marca a seção.
    const aquecimento = page.getByRole('tab', { name: 'Aquecimento, 2 itens', exact: true });
    const alongamento = page.getByRole('tab', { name: 'Alongamento, 1 item, precisa corrigir', exact: true });
    await expect(aquecimento).toHaveAttribute('aria-selected', 'true');
    await expect(alongamento).not.toHaveAttribute('aria-selected', 'true');
    const item = page.getByTestId('item-aberto');
    const linha = (n: number, total: number, nome: string) => page.getByRole('button', { name: new RegExp(`^Item ${n} de ${total}: ${nome}`) });
    if (duasColunas(largura)) {
      // A lista dos itens à esquerda e o escolhido (o 1º) no centro.
      await expect(page.getByTestId('lista-de-itens')).toBeVisible();
      await expect(item).toContainText('Item 1 de 2 · Aquecimento');
      await alongamento.click();
      await expect(alongamento).toHaveAttribute('aria-selected', 'true');
      await expect(aquecimento).not.toHaveAttribute('aria-selected', 'true');
      await expect(item).toContainText('Item 1 de 1 · Alongamento');
      await expect(page.getByTestId('lista-de-itens').getByText('Corrigir', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Adicionar seção' }).click();
      await expect(page.getByRole('textbox', { name: 'Título da seção 3' })).toHaveValue('');
      await expect(page.getByRole('tab', { name: /^Seção 3, / })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tablist', { name: 'Seções da mobilidade' }).locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
    } else {
      // Empilhado: a lista sem o item aberto; tocar abre o item logo embaixo.
      await expect(page.getByTestId('lista-de-itens')).toHaveCount(0);
      await expect(item).toHaveCount(0);
      await linha(1, 2, 'Gato-vaca').click();
      await expect(item).toContainText('Item 1 de 2 · Aquecimento');
      await alongamento.click();
      await expect(linha(1, 1, 'Item 1')).toBeVisible();
    }
    await capturar(page, `mobilidade-${largura}${escuro ? '-escuro' : ''}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
