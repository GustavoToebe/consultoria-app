import { linhaDaSerie } from './linhaDaSerie';
import { expect, test, type Page } from '@playwright/test';
import type { Receita, Serie } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { CLARO, ESCURO, PALETA_DE_IDENTIFICACAO } from '../src/tema/tokens';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

// Clareza do editor de treino (reunião de 30/10): posição do exercício por extenso, mover exercício × mover grupo,
// percentuais por série e a folha de receitas de séries. Só dados fictícios; nada chega ao banco.
const ID_PLANO = 'm0000000-0000-4000-8000-000000000030';
const PASTA_FORCA = 'p0000000-0000-4000-8000-000000000031';

const semCarga = { modo: 'CARGA_TRABALHO' as const, percentualMin: null, percentualMax: null };
const daWs = (percentualMin: number, percentualMax: number | null) => ({ modo: 'PERCENTUAL_WS' as const, percentualMin, percentualMax });
const serie = (uid: string, tipo: string, extra: Partial<Serie> = {}): Serie => ({
  uid, tipo, repsMin: 3, repsMax: 3, carga: semCarga, esforco: null, descansoSegundos: null, tecnica: null, ...extra,
});

/** Três FS com percentuais diferentes por série e uma WS: "3x3 - FS 50% · 70% · 85% a 90% da WS". */
const seriesDoAgachamento: Serie[] = [
  serie('fs-1', 'FEEDER', { carga: daWs(50, null) }),
  serie('fs-2', 'FEEDER', { carga: daWs(70, null) }),
  serie('fs-3', 'FEEDER', { carga: daWs(85, 90) }),
  serie('ws-1', 'WORKING', { repsMin: 3, repsMax: 6, esforco: { rir: 1, rpe: null } }),
];

const receita = (id: string, nome: string, series: Serie[], extra: Partial<Receita> = {}): Receita => ({
  id, tipo: 'SERIES', origem: 'CONSULTORIA', nome, descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: { series }, ...extra,
});

const receitas: Receita[] = [
  receita('m0000000-0000-4000-8000-000000000032', 'Força com preparação', [
    serie('r1-fs', 'FEEDER', { repsMin: 5, repsMax: 5, carga: daWs(60, null) }),
    serie('r1-ws', 'WORKING', { repsMin: 4, repsMax: 6 }),
  ], { pastaId: PASTA_FORCA, descricao: 'Uma de preparação e uma de trabalho.' }),
  receita('m0000000-0000-4000-8000-000000000033', 'Volume fictício', [
    serie('r2-ws', 'WORKING', { repsMin: 8, repsMax: 10 }),
    serie('r2-bo1', 'BACK_OFF', { repsMin: 10, repsMax: 12, carga: daWs(85, null) }),
    serie('r2-bo2', 'BACK_OFF', { repsMin: 10, repsMax: 12, carga: daWs(85, null) }),
  ]),
];

async function planoComDoisExercicios(page: Page, listaDeReceitas: Receita[] = receitas, seriesDaRemada: Serie[] = [serie('ws-r', 'WORKING', { repsMin: 8, repsMax: 12 })]) {
  const plano: Receita = {
    id: ID_PLANO, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: {
      objetivo: null, orientacoes: null,
      metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) },
      sessoes: [{
        uid: 'sessao-1', nome: 'Treino A', diaSemana: 1, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
        exercicios: [
          { uid: 'ex-1', exercicioId: null, nome: 'Agachamento fictício', modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: null, series: seriesDoAgachamento },
          { uid: 'ex-2', exercicioId: null, nome: 'Remada fictícia', modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: null, series: seriesDaRemada },
        ],
      }],
    },
  };
  // A prévia do aluno "Sempre aberta" (28/11): na Automática ela começa minimizada com a série abaixo de 1360 px, e o editor
  // confere os cartões dela. Junta ao que o teste já gravou (o tema), sem apagar. Minimizar: `e2e/previa-da-serie.spec.ts`.
  await page.addInitScript((id) => {
    const chave = `treinos:${id}:preferencias`;
    localStorage.setItem(chave, JSON.stringify({ ...JSON.parse(localStorage.getItem(chave) ?? '{}'), previaNoEditor: 'SEMPRE_ABERTA' }));
  }, TREINADOR.id);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [{ id: PASTA_FORCA, nome: 'Força', versao: 1 }] },
    'GET /exercicios': { corpo: [] },
    'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'SERIES' ? listaDeReceitas : []),
    [`GET /receitas/${ID_PLANO}`]: (_p, route) => json(route, plano),
    [`PUT /receitas/${ID_PLANO}/conteudo`]: (p, route) => { Object.assign(plano, p.corpo as Receita, { versao: plano.versao + 1 }); return json(route, plano); },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID_PLANO}`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return api;
}

/**
 * Em duas colunas (1280) o exercício se escolhe tocando no item da lista; no estreito (390) o título do cartão abre e fecha
 * (um por vez). O item da lista tem a posição e o total no nome acessível.
 */
async function escolherExercicio(page: Page, largura: number, posicao: number, total: number, nome: string) {
  if (largura >= 960) await page.getByRole('button', { name: new RegExp(`^Exercício ${posicao} de ${total}: ${nome}`) }).click();
  else await page.getByRole('button', { name: `Editar ${nome}`, exact: true }).click();
}

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [390, 1280]) {
  test(`editor: posição do exercício, mover exercício × grupo e percentuais por série (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await planoComDoisExercicios(page);
    // Contadores (27/11): o plano inteiro na linha de Sessões e os totais da sessão aberta no cabeçalho dela, depois do dia
    // e do tipo (o "· " na frente só existe no cabeçalho; a faixa compacta do resumo pode repetir os totais).
    await expect(page.getByText('1 sessão · 2 exercícios · 5 séries', { exact: true })).toBeVisible();
    await expect(page.getByText(/· 2 exercícios · 5 séries · \d+ de trabalho$/)).toBeVisible();
    // A posição por extenso, sem confundir com o número da série: no estreito, em texto pequeno no alto de cada cartão, com
    // o nome embaixo; em duas colunas, no nome acessível de cada item da lista (e no alto do exercício escolhido).
    await expect(page.getByText(/^Exercício 1 de 2( ·|$)/).first()).toBeVisible();
    if (largura >= 960) {
      await expect(page.getByRole('button', { name: /^Exercício 1 de 2: Agachamento fictício/ })).toHaveAttribute('aria-current', 'true');
      await expect(page.getByRole('button', { name: /^Exercício 2 de 2: Remada fictícia/ })).toBeVisible();
    } else {
      await expect(page.getByText(/^Exercício 2 de 2( ·|$)/).first()).toBeVisible();
    }
    await escolherExercicio(page, largura, 1, 2, 'Agachamento fictício');
    // arrastar (18/11): subir e descer saíram da linha e ficam no ⋯ ("Mover para cima/baixo"), com o nome do exercício
    // ("Subir X") ou "série N" no nome acessível. O primeiro não sobe: a ação some do menu.
    // "Trocar exercício" (19/11): o nome acessível começa pelo texto visível (WCAG 2.5.3); a partir de 768 px é botão com texto,
    // abaixo disso só o ícone com o mesmo nome. O nome antigo ("Trocar <nome>") não existe mais.
    const trocar = page.getByRole('button', { name: 'Trocar exercício: Agachamento fictício', exact: true });
    await expect(trocar).toBeVisible();
    await expect(trocar.getByText('Trocar exercício', { exact: true })).toHaveCount(largura >= 768 ? 1 : 0);
    await expect(page.getByRole('button', { name: 'Trocar Agachamento fictício', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações de Agachamento fictício', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mover para cima, Subir Agachamento fictício/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Mover para baixo, Descer Agachamento fictício/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Mais ações da série 1', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mover para cima, Subir série 1/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Mover para baixo, Descer série 1/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^Mover para baixo, Descer série 1/ })).toHaveCount(0);
    // Só a seta, em todas as larguras (o nome acessível diz o quê).
    await expect(page.getByText('Mover exercício', { exact: true })).toHaveCount(0);
    // O grupo: uma linha por grupo ("Série 1 · FS"), já aberta no 1º, com o tipo, as séries e os percentuais de cada série;
    // a prévia do aluno (F-006) tem um cartão por percentual.
    await expect(linhaDaSerie(page, /^Série 1 · FS, 3 séries, repetições 3 reps.*, carga 50% · 70% · 85% a 90% da WS/, true)).toBeVisible();
    const previa = page.getByRole('group', { name: 'Prévia para o aluno' });
    for (const uid of ['fs-1', 'fs-2', 'fs-3']) await expect(previa.getByTestId(`serie-${uid}`)).toBeVisible();
    // A série aberta diz o que se edita; a faixa "Exercício 1 · nome" saiu (o exercício já está no alto do cartão).
    // Séries no padrão da dieta (19/11): o título "Editando: Série N · tipo" saiu; vale o nome acessível do bloco aberto.
    await expect(page.getByRole('region', { name: 'Editando série 1, Preparação · FS', exact: true })).toBeVisible();
    await expect(page.getByText('Exercício 1 · Agachamento fictício', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Série 3 · Mínimo (%)', exact: true })).toHaveValue('85');
    await expect(page.getByRole('textbox', { name: 'Série 3 · Máximo (%)', exact: true })).toHaveValue('90');
    expect(await semRolagemDeLado(page)).toBe(true);
    // C2: o botão de excluir do exercício tem 44 px ou mais de alvo. 26/11: "Excluir exercício" tonal (`perigo`), ao lado do ⋯.
    const lixo = page.getByRole('button', { name: 'Excluir exercício: Agachamento fictício', exact: true });
    const alvo = (await lixo.boundingBox())!;
    expect(Math.min(alvo.width, alvo.height)).toBeGreaterThanOrEqual(43.5);
    await expect(lixo.getByText('Excluir exercício', { exact: true })).toBeVisible();
    const mais = (await page.getByRole('button', { name: 'Mais ações de Agachamento fictício', exact: true }).boundingBox())!;
    expect(Math.abs(mais.y + mais.height / 2 - (alvo.y + alvo.height / 2))).toBeLessThan(4);
    await page.screenshot({ path: testInfo.outputPath('editor-clareza.png'), fullPage: true });
    // Descer a série 1 (o grupo FS) muda só a ordem das séries do exercício.
    // arrastar (18/11): pelo ⋯ da série aberta.
    await page.getByRole('button', { name: 'Mais ações da série 1', exact: true }).click();
    await page.getByRole('button', { name: /^Mover para baixo, Descer série 1/ }).click();
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const corpo = api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: { sessoes: { exercicios: { nome: string; series: Serie[] }[] }[] } };
    const [agachamento, remada] = corpo.conteudo.sessoes[0].exercicios;
    expect(agachamento.nome).toBe('Agachamento fictício');
    expect(agachamento.series.map((s) => s.uid)).toEqual(['ws-1', 'fs-1', 'fs-2', 'fs-3']);
    expect(remada.series.map((s) => s.uid)).toEqual(['ws-r']);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`editor: receita de séries com busca, sequência, aviso, aplicar e desfazer (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await planoComDoisExercicios(page);
    await escolherExercicio(page, largura, 2, 2, 'Remada fictícia');
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    // As duas têm mais de um papel: aba Completas (27/11). Cada linha da lista diz a composição nos selos; a prévia da
    // escolhida traz a sequência e a coleção (só quando há uma) e, como a remada já tem uma série, o rodapé tem as duas
    // ações (C81): substituir ou acrescentar ao fim, com o aviso curto.
    await expect(page.getByRole('tab', { name: /^Completas/ })).toHaveAttribute('aria-selected', 'true');
    const opcao = (nome: string) => page.getByRole('option', { name: new RegExp(`^${nome}:`) });
    await expect(page.getByRole('option', { name: 'Força com preparação: FS ×1, WS ×1', exact: true })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Volume fictício: WS ×1, Back off ×2', exact: true })).toBeVisible();
    if (largura < 768) await opcao('Força com preparação').click();
    await expect(page.getByText('Coleção: Força', { exact: true })).toBeVisible();
    await expect(page.getByText('Sequência', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Este exercício já tem 1 série.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Substituir a série por / })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Acrescentar ao fim as séries de / })).toHaveCount(1);
    // A outra não tem coleção: a linha some.
    if (largura < 768) await page.getByRole('button', { name: 'Voltar à lista', exact: true }).click();
    await opcao('Volume fictício').click();
    await expect(page.getByText(/^Coleção:/)).toHaveCount(0);
    if (largura < 768) await page.getByRole('button', { name: 'Voltar à lista', exact: true }).click();
    // Busca pela composição ("back off") e pelo nome, sem acento.
    const busca = page.getByRole('textbox', { name: 'Buscar receita', exact: true });
    await busca.fill('back off');
    await expect(opcao('Volume fictício')).toBeVisible();
    await expect(opcao('Força com preparação')).toHaveCount(0);
    await busca.fill('forca');
    await expect(opcao('Força com preparação')).toBeVisible();
    await expect(opcao('Volume fictício')).toHaveCount(0);
    await busca.fill('nada assim');
    await expect(page.getByText('Nenhuma receita com essa busca.', { exact: true })).toBeVisible();
    await busca.fill('back off');
    expect(await semRolagemDeLado(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('folha-receitas.png'), fullPage: true });
    if (largura < 768) await opcao('Volume fictício').click();
    await page.getByRole('button', { name: 'Substituir a série por Volume fictício', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Substituir a série por / })).toHaveCount(0);
    await expect(page.getByText('Receita “Volume fictício” aplicada.', { exact: true })).toBeVisible();
    // A receita vira duas linhas (uma por grupo); a aberta é a última, e a linha dela traz a faixa dos números.
    await expect(linhaDaSerie(page, /^Série \d/)).toHaveCount(2);
    await expect(linhaDaSerie(page, /^Série 2 · Back off, 2 séries, repetições 10 a 12 reps/, true)).toBeVisible();
    await linhaDaSerie(page, /^Série 1 · WS/).click();
    await expect(linhaDaSerie(page, /^Série 1 · WS, 1 série, repetições 8 a 10 reps/, true)).toBeVisible();
    // Desfazer volta as séries de antes.
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(linhaDaSerie(page, /^Série \d/)).toHaveCount(1);
    await expect(linhaDaSerie(page, /^Série 2 · Back off/)).toHaveCount(0);
    await expect(linhaDaSerie(page, /^Série 1 · WS, 1 série, repetições 8 a 12 reps/)).toBeVisible();
    // Nada foi gravado: aplicar e desfazer só mexem no rascunho da tela.
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  // C81 (D4, D15): com séries, a receita pode entrar depois das existentes, com uids novos, e o Desfazer volta.
  test(`editor: receita acrescentada ao fim das séries e desfeita (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await planoComDoisExercicios(page);
    await escolherExercicio(page, largura, 2, 2, 'Remada fictícia');
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    await page.getByRole('option', { name: /^Volume fictício:/ }).click();
    await page.getByRole('button', { name: 'Acrescentar ao fim as séries de Volume fictício', exact: true }).click();
    await expect(page.getByText('Receita “Volume fictício” acrescentada ao fim.', { exact: true })).toBeVisible();
    // A WS de antes continua a primeira; depois dela, a WS e os dois Back off da receita (a aberta é a última).
    await expect(linhaDaSerie(page, /^Série \d/)).toHaveCount(3);
    await expect(linhaDaSerie(page, /^Série 1 · WS/)).toBeVisible();
    await expect(linhaDaSerie(page, /^Série 3 · Back off/, true)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`receita-acrescentada-${largura}.png`), fullPage: true });
    // Desfazer volta só a série de antes, sem gravar nada.
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(linhaDaSerie(page, /^Série \d/)).toHaveCount(1);
    await expect(linhaDaSerie(page, /^Série 1 · WS, 1 série, repetições 8 a 12 reps/)).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
    // Acrescentada de novo e salva: a série de antes fica primeiro e as da receita entram com uids novos.
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    await page.getByRole('option', { name: /^Volume fictício:/ }).click();
    await page.getByRole('button', { name: 'Acrescentar ao fim as séries de Volume fictício', exact: true }).click();
    await expect(linhaDaSerie(page, /^Série \d/)).toHaveCount(3);
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const salvo = api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: { sessoes: { exercicios: { series: Serie[] }[] }[] } };
    const uids = salvo.conteudo.sessoes[0].exercicios[1].series.map((s) => s.uid);
    expect(uids).toHaveLength(4);
    expect(uids[0]).toBe('ws-r');
    expect(new Set(uids).size).toBe(4);
    expect(uids.some((u) => u.startsWith('r2-'))).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`editor: receita sem séries é uma ação só; acima de 30 séries, acrescentar fica desabilitado com o motivo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // Sem séries: "Usar receita" fica no estado vazio (D13), uma vez só, e o rodapé da folha só tem "Usar receita".
    await planoComDoisExercicios(page, receitas, []);
    await escolherExercicio(page, largura, 2, 2, 'Remada fictícia');
    await expect(page.getByText('Nenhuma série ainda.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    await page.getByRole('option', { name: /^Volume fictício:/ }).click();
    await expect(page.getByRole('button', { name: 'Usar receita Volume fictício', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Substituir/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Acrescentar ao fim/ })).toHaveCount(0);
    await expect(page.getByText(/^Este exercício já tem/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Usar receita Volume fictício', exact: true }).click();
    await expect(page.getByText('Receita “Volume fictício” aplicada.', { exact: true })).toBeVisible();
    await expect(linhaDaSerie(page, /^Série \d/)).toHaveCount(2);
  });

  test(`editor: receita que passaria de 30 séries não acrescenta e diz por quê (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const muitas = Array.from({ length: 28 }, (_, i) => serie(`ws-${i}`, 'WORKING', { repsMin: 8, repsMax: 12 }));
    await planoComDoisExercicios(page, receitas, muitas);
    await escolherExercicio(page, largura, 2, 2, 'Remada fictícia');
    await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
    // 28 + 3 passa do máximo; 28 + 2 cabe. Substituir continua valendo nas duas.
    await page.getByRole('option', { name: /^Volume fictício:/ }).click();
    await expect(page.getByRole('button', { name: 'Acrescentar ao fim as séries de Volume fictício', exact: true })).toBeDisabled();
    await expect(page.getByText('Passaria de 30 séries, o máximo: o exercício tem 28 e a receita traz 3.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Substituir as 28 séries por Volume fictício', exact: true })).toBeEnabled();
    expect(await semRolagemDeLado(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`receita-limite-${largura}.png`), fullPage: true });
    if (largura < 768) await page.getByRole('button', { name: 'Voltar à lista', exact: true }).click();
    await page.getByRole('option', { name: /^Força com preparação:/ }).click();
    await expect(page.getByRole('button', { name: 'Acrescentar ao fim as séries de Força com preparação', exact: true })).toBeEnabled();
  });
}

/* Frente G, passo 6 (D16, C16), refeito em 27/11: "Usar receita" em duas abas (Completas e Partes), cada receita uma
 * vez, com os selos da composição na cor do tipo (selo de texto + cor). */
const cluster = { tipo: 'CLUSTER' as const, pausaSegundos: 15, blocos: [4, 4] };
const restPause = { tipo: 'REST_PAUSE' as const, pausaSegundos: 20, pausas: 1 };
const RECEITAS_EM_BLOCOS: Receita[] = [
  receitas[0],
  receita('m0000000-0000-4000-8000-000000000040', 'Aquecimento fictício', [serie('aq', 'WARM_UP', { repsMin: 10, repsMax: 15 })]),
  receita('m0000000-0000-4000-8000-000000000041', 'Back off fictício', [serie('bo', 'BACK_OFF', { repsMin: 8, repsMax: 10 })]),
  receita('m0000000-0000-4000-8000-000000000042', 'Cluster fictício', [serie('cl', 'WORKING', { repsMin: 8, repsMax: 8, tecnica: cluster })]),
  receita('m0000000-0000-4000-8000-000000000043', 'Rest pause fictício', [serie('rp', 'WORKING', { repsMin: 6, repsMax: 8, tecnica: restPause })]),
];
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

for (const nomeDoTema of ['claro', 'escuro'] as const) {
  for (const largura of [390, 1280]) {
    test(`usar receita: seções por bloco e técnica, sequência colorida por tipo (${nomeDoTema}, ${largura}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, nomeDoTema === 'escuro' ? 'ESCURO' : 'CLARO']);
      const api = await planoComDoisExercicios(page, RECEITAS_EM_BLOCOS);
      await escolherExercicio(page, largura, 2, 2, 'Remada fictícia');
      await page.getByRole('button', { name: 'Usar receita de séries', exact: true }).click();
      // Completas (mais de um papel) e Partes (o resto); cada receita uma vez.
      const opcao = (nome: string) => page.getByRole('option', { name: new RegExp(`^${nome}:`) });
      await expect(page.getByRole('tab', { name: /^Completas/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('option')).toHaveCount(1);
      await expect(opcao('Força com preparação')).toHaveCount(1);
      // O selo do tipo na cor dele (FS azul, WS índigo, Back off magenta, Aquecimento ciano), com o nome escrito.
      const paleta = PALETA_DE_IDENTIFICACAO[nomeDoTema];
      await expect(opcao('Força com preparação').getByText('FS ×1', { exact: true })).toHaveCSS('color', rgb(paleta.AZUL));
      await page.getByRole('tab', { name: /^Partes/ }).click();
      await expect(page.getByRole('option')).toHaveCount(4);
      for (const nome of ['Aquecimento fictício', 'Back off fictício', 'Cluster fictício', 'Rest pause fictício']) {
        await expect(opcao(nome)).toHaveCount(1);
      }
      for (const [nome, selo, cor] of [['Back off fictício', 'Back off ×1', paleta.MAGENTA], ['Aquecimento fictício', 'Aquecimento ×1', paleta.CIANO], ['Cluster fictício', 'WS ×1', paleta.INDIGO]] as const) {
        await expect(opcao(nome).getByText(selo, { exact: true })).toHaveCSS('color', rgb(cor));
      }
      // Chip de técnica e busca procuram dentro da aba.
      await page.getByRole('radio', { name: 'Cluster', exact: true }).click();
      await expect(page.getByRole('option')).toHaveCount(1);
      await page.getByRole('radio', { name: 'Todos', exact: true }).click();
      const busca = page.getByRole('textbox', { name: 'Buscar receita', exact: true });
      await busca.fill('cluster');
      await expect(opcao('Cluster fictício')).toBeVisible();
      await expect(opcao('Rest pause fictício')).toHaveCount(0);
      await busca.fill('aquecimento');
      await expect(opcao('Aquecimento fictício')).toBeVisible();
      await busca.fill('');
      expect(await semRolagemDeLado(page)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`usar-receita-${nomeDoTema}-${largura}.png`), fullPage: true });
      await opcao('Back off fictício').click();
      await page.getByRole('button', { name: 'Substituir a série por Back off fictício', exact: true }).click();
      await expect(page.getByText('Receita “Back off fictício” aplicada.', { exact: true })).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas).toEqual([]);
    });
  }
}

// Guia premium (11/11, pág. 4): o estado normal não ganha selo colorido. O "Fora da biblioteca" é um selo neutro na
// faixa do exercício: só o texto secundário, sem pílula (o contraste sobre a faixa é conferido em
// `ui/contrasteDasPecas.test.ts`). Quem tem fundo opaco é o selo de situação (`*Suave`).
for (const [tema, cores] of [['CLARO', CLARO], ['ESCURO', ESCURO]] as const) {
  test(`editor: selo neutro na faixa do exercício é texto secundário, sem pílula (${tema.toLowerCase()})`, async ({ page }) => {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
    await planoComDoisExercicios(page);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(cores.textoSuave.slice(i, i + 2), 16));
    const selo = page.getByText('Fora da biblioteca', { exact: true }).first();
    await expect(selo).toBeVisible();
    await expect(selo).toHaveCSS('color', `rgb(${r}, ${g}, ${b})`);
    await expect(selo.locator('..')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  });
}

for (const largura of [390, 1280]) {
  test(`editor: "Excluir sessão" fica ao lado do ⋯, com "Desfazer", e "Adicionar exercício" vem primeiro, com "Adicionar cardio" ao lado (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await planoComDoisExercicios(page);
    // 26/11: "Excluir sessão" é botão de perigo no cabeçalho, ao lado do ⋯ (não mais dentro dele); o ⋯ fica com "Salvar como".
    const excluir = page.getByRole('button', { name: /^Excluir sessão: / });
    await expect(excluir).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Mais ações da sessão/ })).toHaveCount(1);
    await page.getByRole('button', { name: 'Adicionar sessão', exact: true }).click();
    await expect(excluir).toHaveCount(1);
    await expect(excluir.getByText('Excluir sessão', { exact: true })).toBeVisible();
    const mais = (await page.getByRole('button', { name: /^Mais ações da sessão/ }).first().boundingBox())!;
    const lixo = (await excluir.boundingBox())!;
    expect(Math.abs(mais.y + mais.height / 2 - (lixo.y + lixo.height / 2))).toBeLessThan(4);
    expect(lixo.x).toBeGreaterThan(mais.x);
    expect(await semRolagemDeLado(page)).toBe(true);
    await page.getByRole('button', { name: /^Mais ações da sessão/ }).first().click();
    await expect(page.getByText('Remover sessão', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Sessão nova e vazia: o convite "Monte esta sessão" com "Adicionar exercício" primeiro, "Usar modelo" e "Adicionar
    // cardio" (10/11).
    await expect(page.getByText('Monte esta sessão', { exact: true })).toBeVisible();
    const antes = (a: { x: number; y: number }, b: { x: number; y: number }) => a.y < b.y || (a.y === b.y && a.x < b.x);
    const adicionar = (await page.getByRole('button', { name: 'Adicionar exercício', exact: true }).boundingBox())!;
    const modelos = (await page.getByRole('button', { name: 'Usar modelo', exact: true }).boundingBox())!;
    const cardio = (await page.getByRole('button', { name: 'Adicionar cardio', exact: true }).boundingBox())!;
    expect(antes(adicionar, modelos)).toBe(true);
    expect(antes(modelos, cardio)).toBe(true);
    await excluir.click();
    await expect(page.getByText(/Sessão “.*” removida\./)).toBeVisible();
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mais ações da sessão/ }).first()).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`editor: a metodologia aparece uma vez só, dentro de "Configuração do plano" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await planoComDoisExercicios(page);
    // A coluna dos exercícios não repete a metodologia (04/11); ela mora só na configuração, recolhida aqui, que mostra
    // o resumo "Objetivo · Metodologia" na faixa (10/11).
    await expect(page.getByText(/Metodologia fictícia/)).toHaveCount(1);
    await expect(page.getByText(/^(Sem objetivo|Objetivo: .*) · Metodologia: Metodologia fictícia$/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trocar a metodologia', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
    await expect(page.getByText(/Metodologia fictícia/)).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Metodologia: Metodologia fictícia\./ })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}
