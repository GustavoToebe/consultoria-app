import { expect, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, ConteudoTreino, EuResponse, Exercicio, ExercicioPlano, Grupo, PastaResumo, PlanoDetalhe, Receita } from '../src/api/tipos';
import type { ModoDoEditor } from '../src/dominio/preferencias';
import { carga, exercicio, grupo, rir, serie, sessao as sessaoDoPlano, tecnica } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { ALUNO, CONSULTORIA, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Dados e aberturas dos e2e e das capturas do modo simples do editor de treino (`docs/planos/modo-simples-do-editor.md` e
 * `modo-simples-lista-unica.md`):
 * um modelo de semana com o `?modo=` e a preferência escolhidos pelo teste, a biblioteca, e a pasta do aluno para o
 * "Novo treino". Toda série tem descanso, menos o aquecimento, que não leva (sem ele o selo "Falta o descanso" ganha do "Avançado"). Só dados fictícios.
 */
export const ID_MODELO = 'm0000000-0000-4000-8000-0000000005a1';
export const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
export const PASTA_ID = 'b0000000-0000-4000-8000-0000000005a1';
export const PLANO_NOVO_ID = 'p0000000-0000-4000-8000-0000000005a1';

const id = (n: number) => `e${String(n).padStart(7, '0')}-0000-4000-8000-0000000005a1`;
const daBiblioteca = (n: number, nome: string, grupoMuscular: string | null, modalidade: Exercicio['modalidade']): Exercicio => ({
  id: id(n), nome, grupoMuscular, equipamento: null, modalidade, videoUrl: null, observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null,
});
export const BIBLIOTECA: Exercicio[] = [
  daBiblioteca(1, 'Supino reto', 'Peito', 'LIVRE'),
  daBiblioteca(2, 'Crucifixo', 'Peito', 'MAQUINA'),
  daBiblioteca(3, 'Supino inclinado', 'Peito', 'LIVRE'),
  daBiblioteca(4, 'Desenvolvimento', 'Ombros', 'LIVRE'),
  daBiblioteca(5, 'Paralelas', 'Tríceps', 'PESO_CORPORAL'),
  daBiblioteca(6, 'Bike', null, 'CARDIO'),
  daBiblioteca(7, 'Esteira', null, 'CARDIO'),
];
const ligado = (n: number) => ({ exercicioId: BIBLIOTECA[n - 1].id, nome: BIBLIOTECA[n - 1].nome, modalidade: BIBLIOTECA[n - 1].modalidade as string });

/** Série de trabalho SEM RIR: o RIR igual em todas aparece na linha; RIR diferente, RPE ou observação da série é Avançado (D19 revista). */
const ws = (uid: string, min: number, max: number, descanso: number) => serie(uid, { repsMin: min, repsMax: max, descansoSegundos: descanso });

/** Supino reto 4 × 10 a 12, 90 s: o exercício das capturas lado a lado (simples). */
export const supinoSimples = (): ExercicioPlano => exercicio('supino', { ...ligado(1), series: [1, 2, 3, 4].map((n) => ws(`supino-${n}`, 10, 12, 90)) });
export const crucifixoSimples = (): ExercicioPlano => exercicio('crucifixo', { ...ligado(2), series: [1, 2, 3].map((n) => ws(`crucifixo-${n}`, 12, 15, 60)) });
/** Crucifixo 3 × 12 a 15, 60 s, com RIR 0 igual nas três séries: simples, com "0 (Falha)" na linha (D19 revista, 02/12). */
export const crucifixoRirIgual = (): ExercicioPlano => exercicio('crucifixo-rir', {
  ...ligado(2), series: [1, 2, 3].map((n) => serie(`crucifixo-rir-${n}`, { repsMin: 12, repsMax: 15, esforco: rir(0), descansoSegundos: 60 })),
});
/** "Crucifixo na polia" 3 × 12 a 15, 60 s, com RIR 2, 1 e 0: RIR diferente entre as séries é Avançado (D19 revista). */
export const crucifixoRirDiferente = (): ExercicioPlano => exercicio('crucifixo-polia', {
  ...ligado(2), nome: 'Crucifixo na polia',
  series: [2, 1, 0].map((r, i) => serie(`crucifixo-polia-${i + 1}`, { repsMin: 12, repsMax: 15, esforco: rir(r), descansoSegundos: 60 })),
});
/** 2 séries de aquecimento, FS em %, WS e Back off em %: avançado ("2 séries de aquecimento, FS, Back off"). */
export const inclinadoAvancado = (): ExercicioPlano => exercicio('inclinado', {
  ...ligado(3), series: [
    serie('inclinado-1', { tipo: 'WARM_UP', repsMin: 15, repsMax: 15, carga: null }),
    serie('inclinado-2', { tipo: 'WARM_UP', repsMin: 12, repsMax: 12, carga: null }),
    serie('inclinado-3', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 70), descansoSegundos: 90 }),
    ws('inclinado-4', 8, 10, 120),
    serie('inclinado-5', { tipo: 'BACK_OFF', repsMin: 10, repsMax: 12, carga: carga('PERCENTUAL_WS', 85), descansoSegundos: 90 }),
  ],
});
/** Duas WS iguais com descanso 90 e 120: um bloco só, com o descanso "1 min 30 s, 2 min" (avançado no simples). */
export const desenvolvimentoDescansos = (): ExercicioPlano => exercicio('desenvolvimento', {
  ...ligado(4), series: [ws('desenvolvimento-1', 10, 12, 90), ws('desenvolvimento-2', 10, 12, 120)],
});
/** Rest-pause na última WS: avançado ("Rest pause"). */
export const paralelasRestPause = (): ExercicioPlano => exercicio('paralelas', {
  ...ligado(5), unidade: 'nenhuma', series: [
    serie('paralelas-1', { repsMin: 8, repsMax: 12, carga: null, descansoSegundos: 90 }),
    serie('paralelas-2', { repsMin: 8, repsMax: 12, carga: null, tecnica: tecnica('REST_PAUSE', { pausas: 1, pausaSegundos: 20 }), descansoSegundos: 90 }),
  ],
});
/** Cardio só com a duração (zona nula): simples. */
export const bikeSoDuracao = (): ExercicioPlano => exercicio('bike', {
  ...ligado(6), progressao: false, unidade: 'nenhuma',
  series: [serie('bike-1', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null } })],
});
/** Cardio com zona: avançado. */
export const esteiraComZona = (): ExercicioPlano => exercicio('esteira', {
  ...ligado(7), progressao: false, unidade: 'nenhuma',
  series: [serie('esteira-1', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 25, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } })],
});

const metodologia = { id: 'r0000000-0000-4000-8000-0000000005a1', nome: 'Metodologia fictícia', configuracao: CONFIGURACAO_PADRAO };

export function conteudo(...sessoes: ConteudoTreino['sessoes']): ConteudoTreino {
  return { metodologia, objetivo: null, orientacoes: null, sessoes };
}
export const dia = (uid: string, nome: string, diaSemana: number, exercicios: ExercicioPlano[], grupos: Grupo[] = []) => sessaoDoPlano(uid, exercicios, grupos, { nome, diaSemana });

/** Superset criado no Avançado (`ss`): Supino inclinado e Desenvolvimento, simples por série, mas em grupo (linha "Avançado · Superset"). */
export const GRUPO_DO_SUPERSET = 'ss';
export const supersetDoAvancado = (): { exercicios: ExercicioPlano[]; grupo: Grupo } => ({
  exercicios: [
    exercicio('ss-inclinado', { ...ligado(3), grupoUid: GRUPO_DO_SUPERSET, series: [1, 2, 3].map((n) => ws(`ss-inclinado-${n}`, 8, 10, 90)) }),
    exercicio('ss-desenvolvimento', { ...ligado(4), grupoUid: GRUPO_DO_SUPERSET, series: [1, 2, 3].map((n) => ws(`ss-desenvolvimento-${n}`, 8, 10, 90)) }),
  ],
  grupo: grupo(GRUPO_DO_SUPERSET, 'SUPERSET'),
});

/** Segunda com o supino simples, o crucifixo simples, o inclinado avançado e o desenvolvimento com dois descansos; quarta vazia. */
export const semanaDasCapturas = () => conteudo(
  dia('seg', 'Peito', 1, [supinoSimples(), crucifixoSimples(), inclinadoAvancado(), desenvolvimentoDescansos()]),
  dia('qua', 'Costas', 3, []),
);

export type Tema = 'CLARO' | 'ESCURO' | 'AREIA';

/**
 * O modo do editor na conta (`docs/planos/modo-simples-padrao-e-conta.md`), guardado por página: o `PUT /eu/modo-do-editor`
 * grava e o `GET /eu` devolve o gravado (a API omite o nulo). Abrir de novo na mesma página mantém o que a tela gravou, como o
 * aparelho; `envios` lista o corpo de cada PUT aceito, na ordem; `foraDoAr` faz o PUT responder 503 sem gravar.
 */
const CONTAS = new WeakMap<Page, { modo: ModoDoEditor | null; envios: (ModoDoEditor | null)[]; foraDoAr?: boolean }>();
export const contaDoModo = (page: Page) => CONTAS.get(page);
/** Começa a conta da página com `modo` (antes de abrir; depois, a abertura não a troca). */
export function iniciarContaDoModo(page: Page, modo: ModoDoEditor | null) {
  if (!CONTAS.has(page)) CONTAS.set(page, { modo, envios: [] });
}

/** Troca o `GET /eu` de `rotas` pelo da conta da página e acrescenta o `PUT /eu/modo-do-editor`; `inicial` só na primeira abertura. */
export function comContaDoModo(page: Page, rotas: RespostasApi, inicial: ModoDoEditor | null): RespostasApi {
  iniciarContaDoModo(page, inicial);
  const conta = CONTAS.get(page)!;
  const eu = (rotas['GET /eu'] as { corpo: EuResponse }).corpo;
  return {
    ...rotas,
    'GET /eu': (_p, route) => json(route, { ...eu, ...(conta.modo ? { modoDoEditor: conta.modo } : {}) }),
    'PUT /eu/modo-do-editor': (p, route) => {
      if (conta.foraDoAr) return json(route, erroApi(503, 'Fora do ar.').corpo, 503);
      conta.modo = (p.corpo as { modoDoEditor: ModoDoEditor | null }).modoDoEditor ?? null;
      conta.envios.push(conta.modo);
      return json(route, { modoDoEditor: conta.modo });
    },
  };
}

/** `GET /consultoria` com o padrão do editor da consultoria; sem ele, a resposta de sempre (sem o campo = Avançado). */
export const consultoriaComPadrao = (padrao?: ModoDoEditor): RespostasApi =>
  padrao ? { 'GET /consultoria': { corpo: { ...CONSULTORIA, modoDoEditor: padrao } } } : {};

export interface Abertura {
  largura: number;
  conteudo: ConteudoTreino;
  /** `?modo=` da URL; sem ele, vale a preferência (nula = Avançado). */
  modo?: 'simples' | 'avancado';
  tema?: Tema;
  /** Outras preferências do aparelho (`modoDoEditor`, `corDasSeries`…). */
  preferencias?: Record<string, unknown>;
  /** Modelos de "Dia de treino" para o "Ou comece de um dia pronto". */
  dias?: Receita[];
  altura?: number;
  /** Padrão do editor da consultoria (`GET /consultoria`); sem ele, a API sem o campo (Avançado). */
  padrao?: ModoDoEditor;
  /** `SESSAO_TREINO` abre o "Dia de treino" (uma sessão só, sem a linha "Sessões"); sem ele, a semana. */
  tipo?: 'PLANO_TREINO' | 'SESSAO_TREINO';
  /** Permissões a mais (ex.: `BIBLIOTECA_ALTERAR`). */
  permissoes?: string[];
}

/** Abre o modelo de semana; `salvos()` devolve o conteúdo de cada PUT, na ordem. */
export async function abrirModelo(page: Page, a: Abertura) {
  await page.setViewportSize({ width: a.largura, height: a.altura ?? (a.largura < 768 ? 844 : 1000) });
  const prefs = { tema: a.tema ?? 'CLARO', ...a.preferencias };
  await page.addInitScript(([u, p]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify(p)), [TREINADOR.id, prefs] as const);
  let atual: Receita = { id: ID_MODELO, tipo: a.tipo ?? 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: a.conteudo };
  const salvos: ConteudoTreino[] = [];
  // A conta já tem o modo do aparelho: abrir não sobe nada.
  const conta = comContaDoModo(page, await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER', ...(a.permissoes ?? [])] }),
    (a.preferencias?.modoDoEditor as ModoDoEditor | undefined) ?? null);
  const api = await simularApi(page, {
    ...conta,
    ...consultoriaComPadrao(a.padrao),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'SESSAO_TREINO' ? (a.dias ?? []) : []),
    [`GET /receitas/${ID_MODELO}`]: (_p, route) => json(route, atual),
    [`PUT /receitas/${ID_MODELO}/conteudo`]: (p, route) => {
      const corpo = p.corpo as Receita;
      salvos.push(corpo.conteudo as ConteudoTreino);
      atual = { ...atual, ...corpo, versao: atual.versao + 1 };
      return json(route, atual);
    },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID_MODELO}/editar${a.modo ? `?modo=${a.modo}` : ''}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true }).first()).toBeVisible();
  await expect(segmentoDoModo(page)).toBeVisible();
  return { api, salvos };
}

export const segmentoDoModo = (page: Page) => page.getByRole('radiogroup', { name: 'Modo do editor', exact: true });
export const radioDoModo = (page: Page, modo: 'Simples' | 'Avançado') => segmentoDoModo(page).getByRole('radio', { name: modo, exact: true });
/** O aviso de voltar ao Simples é uma `Folha` (02/12): diálogo com o nome do título. */
export const painelDeVoltar = (page: Page) => page.getByRole('dialog', { name: 'Mudar para o modo Simples?' });
/** A linha do exercício no aviso de voltar (nome e recursos, " · "). */
export const linhaDoAviso = (painel: Locator, nome: string) => painel.getByRole('listitem').filter({ has: painel.page().getByText(nome, { exact: true }) });
/** Cartão do modo no "Novo treino": o nome acessível começa com "Simples" (", recomendado" sem preferência) ou "Avançado". */
export const cartaoDoModo = (folha: Locator, modo: 'Simples' | 'Avançado') => folha.getByRole('radiogroup', { name: 'Como você quer montar' }).getByRole('radio', { name: new RegExp(`^${modo}[,.]`) });
export const naoSalvo = (page: Page) => page.getByText('Alterações não salvas', { exact: true });

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Avançado: lista + inspetor (o editor largo) ou cartões empilhados; decide pelo que está na tela, não pela janela. */
export const duasColunas = async (page: Page) => (await page.getByRole('group', { name: 'Exercícios da sessão' }).count()) > 0;

/** Avançado: escolhe o exercício (item da lista em duas colunas ou "Editar X" do cartão empilhado). No Simples não faz nada (não há o que abrir). */
export async function abrirExercicio(page: Page, nome: string) {
  const naLista = page.getByRole('button', { name: new RegExp(`^Exercício \\d+ de \\d+: ${esc(nome)}`) });
  if (await duasColunas(page)) { await naLista.first().click(); return; }
  const editar = page.getByRole('button', { name: `Editar ${nome}`, exact: true });
  if (await editar.count()) await editar.click();
}

/** O exercício pelo `nativeID` `exercicio-<uid>` (`idDoExercicio`): a linha no Simples, o cartão/inspetor no Avançado. */
export const topoDo = (page: Page, uid: string): Locator => page.locator(`[id="exercicio-${uid}"]`);

// ---- Lista única do Simples (`docs/planos/modo-simples-lista-unica.md`) ----

/** A linha do exercício no Simples ("Exercício 2: Crucifixo"); o `$` não deixa "Crucifixo" casar com "Crucifixo na polia". */
export const linhaSimples = (page: Page, nome: string) => page.getByRole('group', { name: new RegExp(`^Exercício \\d+: ${esc(nome)}$`) });

export type CampoDaLinha = 'Séries' | 'Repetições' | 'Descanso' | 'Duração';
/** Campo da linha com o rótulo dentro: o nome acessível é "Séries: 4. Escolher." (o exercício está no grupo da linha). */
export const controle = (linha: Locator, campo: CampoDaLinha) => linha.getByRole('button', { name: new RegExp(`^${campo}: .*\\. Escolher\\.$`) });

/** Abre um campo da linha e escolhe a opção da lista. */
export async function escolherNaLinha(linha: Locator, campo: CampoDaLinha, opcao: string) {
  const page = linha.page();
  await controle(linha, campo).click();
  await page.getByRole('option', { name: opcao, exact: true }).click();
  await expect(page.getByRole('option')).toHaveCount(0);
}

/** Abre um campo da linha e digita no "Digite ou escolha" (Enter escolhe a opção do que foi digitado). */
export async function digitarNaLinha(linha: Locator, campo: CampoDaLinha, texto: string) {
  const page = linha.page();
  await controle(linha, campo).click();
  await page.getByRole('textbox', { name: 'Digite ou escolha', exact: true }).fill(texto);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Digite ou escolha', exact: true })).toHaveCount(0);
}

/** Abre o ⋯ da linha e devolve a folha de ações (título = nome do exercício). */
export async function menuDaLinha(page: Page, nome: string) {
  await page.getByRole('button', { name: `Mais ações de ${nome}`, exact: true }).click();
  const folha = page.getByRole('dialog', { name: nome, exact: true });
  await expect(folha).toBeVisible();
  return folha;
}

/** Item do ⋯ pelo começo do nome (o `ItemDeLista` junta o detalhe: "Mover para cima, Subir X uma posição."). */
export const acaoDoMenu = (folha: Locator, rotulo: string) => folha.getByRole('button', { name: new RegExp(`^${esc(rotulo)}`) });

/** Os nomes das linhas do Simples, na ordem da tela. */
export const ordemDaLista = (page: Page) =>
  page.getByTestId('linha-do-simples').evaluateAll((ls) => ls.map((l) => (l.getAttribute('aria-label') ?? '').replace(/^Exercício \d+: /, '')));

/** Escolhe da biblioteca aberta e adiciona: "Escolher exercício" marca e pede "Adicionar exercício"; "Escolher cardio" adiciona no toque. */
export async function escolherDaBiblioteca(page: Page, nome: string) {
  const folha = page.getByRole('dialog', { name: /^Escolher (exercício|cardio)$/ });
  await expect(folha).toBeVisible();
  const adicionar = folha.getByRole('button', { name: 'Adicionar exercício', exact: true });
  const multiplo = (await adicionar.count()) > 0;
  await folha.getByRole('option', { name: new RegExp(`^${esc(nome)},`) }).click();
  if (multiplo) await adicionar.click();
  await expect(folha).toHaveCount(0);
}

export const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

// ---- Pasta do aluno ("Novo treino") ----

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const PASTA: PastaResumo = { id: PASTA_ID, alunoId: ALUNO_ID, titulo: 'Plano fictício', inicio: '2026-11-02', fim: '2026-11-29', concluidaEm: null };

const PLANO_CRIADO: PlanoDetalhe<ConteudoTreino> = {
  plano: {
    id: PLANO_NOVO_ID, alunoId: ALUNO_ID, pastaId: PASTA_ID, titulo: 'Plano fictício', inicio: '2026-11-02', fim: '2026-11-29', ativo: false,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: { objetivo: null, orientacoes: null, sessoes: [] },
  versoes: [],
};

/**
 * Ficha do aluno com uma pasta sem planos. `preferencias` só é gravada se o aparelho ainda não tiver nenhuma (como o
 * `primeirosPassos` do `sessao()`): voltar à ficha não apaga o que a tela gravou.
 */
export async function abrirPasta(page: Page, largura: number, tema: Tema = 'CLARO', preferencias: Record<string, unknown> = {}, padrao?: ModoDoEditor) {
  // A pasta é de novembro de 2026: o relógio fica no mesmo ano, senão o nome dela passa a trazer o ano.
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00-03:00'));
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await page.addInitScript(([u, p]) => {
    try {
      const chave = `treinos:${u}:preferencias`;
      if (localStorage.getItem(chave) === null) localStorage.setItem(chave, JSON.stringify(p));
    } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, { tema, ...preferencias }] as const);
  const conta = comContaDoModo(page, await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'PASTA_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR'] }),
    (preferencias.modoDoEditor as ModoDoEditor | undefined) ?? null);
  const api = await simularApi(page, {
    ...conta,
    ...consultoriaComPadrao(padrao),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [] },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [PASTA] },
    [`GET /alunos/${ALUNO_ID}/planos-treino`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: { corpo: [] },
    [`POST /alunos/${ALUNO_ID}/planos-treino`]: { corpo: PLANO_CRIADO },
    [`GET /planos-treino/${PLANO_NOVO_ID}`]: { corpo: PLANO_CRIADO },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=planos`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^Pasta Plano fictício, aberta/ }).click();
  const pasta = page.getByRole('dialog', { name: 'Pasta de 02/11 a 29/11' });
  await expect(pasta).toBeVisible();
  return { api, pasta };
}

/** "Novo treino" (ou outro "Nova …") da pasta aberta; devolve a folha. */
export async function novoNaPasta(page: Page, pasta: Locator, botao = 'Novo treino', aba?: RegExp) {
  if (aba) await pasta.getByRole('tab', { name: aba }).click();
  await pasta.getByRole('button', { name: botao, exact: true }).first().click();
  const titulo = botao === 'Novo treino' ? /^Novo treino na pasta/ : botao === 'Nova dieta' ? /^Nova dieta na pasta/ : /^Nova mobilidade na pasta/;
  const folha = page.getByRole('dialog', { name: titulo });
  await expect(folha).toBeVisible();
  return folha;
}

// ---- Aparência e preferências e Configurações (modo do editor na conta e padrão da consultoria) ----

/** Aparência e preferências do treinador com a conta simulada (`local` também na conta) e o padrão da consultoria. */
export async function abrirAjustes(page: Page, largura: number, local: ModoDoEditor | null, padrao: ModoDoEditor, tema: Tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await page.addInitScript(([u, p]) => {
    const chave = `treinos:${u}:preferencias`;
    if (localStorage.getItem(chave) === null) localStorage.setItem(chave, JSON.stringify(p));
  }, [TREINADOR.id, { tema, modoDoEditor: local }] as const);
  const api = await simularApi(page, {
    ...comContaDoModo(page, await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR }), local),
    ...consultoriaComPadrao(padrao),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  });
  await page.goto('/treinador/ajustes', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  return api;
}

/** Configurações do treinador com ou sem `MARCA_ALTERAR` e administrador; `rotas` por cima (o `GET /consultoria` da tela). */
export async function abrirConfiguracoes(page: Page, largura: number, opcoes: { marcaAlterar: boolean; administrador: boolean; rotas?: RespostasApi; tema?: Tema }, caminho: string) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, opcoes.tema ?? 'CLARO'] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, ...(opcoes.marcaAlterar ? ['MARCA_ALTERAR'] : [])],
      perfil: { id: 'p1', nome: opcoes.administrador ? 'Administrador' : 'Treinador', acessoTotal: opcoes.administrador },
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    ...opcoes.rotas,
  });
  await page.goto(caminho, { waitUntil: 'domcontentloaded' });
  return api;
}
