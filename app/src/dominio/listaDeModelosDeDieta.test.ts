import type { ConteudoDieta, ItemDieta, Receita, Refeicao } from '../api/tipos';
import {
  contagemPorAba, filtroEfetivo, filtrosDeObjetivo, modelosDaAba, modelosDaLista, objetivoDoModelo, resumoDoModelo, TODOS_OS_OBJETIVOS,
} from './listaDeModelosDeDieta';

const item = (uid: string, kcal: number | null): ItemDieta =>
  ({ uid, alimentoId: null, nome: `Item ${uid}`, quantidade: 100, unidade: 'g', kcal, proteina: 1, carboidrato: 1, gordura: 1, manual: false });
const refeicao = (uid: string, ...itens: ItemDieta[]): Refeicao =>
  ({ uid, nome: `Refeição ${uid}`, horario: null, observacao: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const conteudo = (parcial: Partial<ConteudoDieta> = {}): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null,
  refeicoes: [refeicao('r1', item('i1', 500))], variacoes: [], suplementacao: [], ergogenicos: null, ...parcial,
});
const modelo = (id: string, nome: string, origem: Receita['origem'], c: ConteudoDieta = conteudo(), descricao: string | null = null): Receita =>
  ({ id, tipo: 'PLANO_DIETA', origem, nome, descricao, pastaId: null, ordem: 1, versao: 1, conteudo: c });

// Nomes e objetivos dos 11 modelos padrão (api/src/main/resources/receitas-padrao/dietas/*.json).
const PADRAO = [
  ['Emagrecimento 1800 kcal', 'Emagrecimento'], ['Manutenção 2200 kcal', 'Manutenção'], ['Ganho de massa 3000 kcal', 'Ganho de massa muscular'],
  ['Emagrecimento 1500 kcal', 'Emagrecimento'], ['Emagrecimento 1600 kcal', 'Emagrecimento'], ['Emagrecimento 2000 kcal', 'Emagrecimento'],
  ['Manutenção 2400 kcal', 'Manutenção'], ['Manutenção 2600 kcal', 'Manutenção'], ['Ganho de massa 2800 kcal', 'Ganho de massa muscular'],
  ['Ganho de massa 3200 kcal', 'Ganho de massa muscular'], ['Ganho de massa 3500 kcal', 'Ganho de massa muscular'],
].map(([nome, objetivo], i) => modelo(`p${i}`, nome, 'PADRAO', conteudo({ objetivo }), 'Modelo-rascunho para o treinador revisar e ajustar.'));

test('os 11 modelos padrão caem nos três objetivos, pelo campo e pelo nome', () => {
  const contagem = (o: string) => PADRAO.filter((r) => objetivoDoModelo(r) === o).length;
  expect([contagem('EMAGRECIMENTO'), contagem('MANUTENCAO'), contagem('GANHO_DE_MASSA')]).toEqual([4, 3, 4]);
  // Sem o campo, o nome basta (com e sem acento).
  expect(PADRAO.map((r) => objetivoDoModelo({ ...r, conteudo: conteudo() }))).toEqual(PADRAO.map(objetivoDoModelo));
  expect(objetivoDoModelo(modelo('x', 'manutencao leve', 'CONSULTORIA'))).toBe('MANUTENCAO');
});

test('o campo objetivo vale mais que o nome; nenhum dos dois = sem objetivo', () => {
  expect(objetivoDoModelo(modelo('a', 'Dieta da casa', 'CONSULTORIA', conteudo({ objetivo: 'Emagrecimento saudável' })))).toBe('EMAGRECIMENTO');
  expect(objetivoDoModelo(modelo('b', 'Ganho de massa 3000', 'CONSULTORIA', conteudo({ objetivo: 'Manutenção' })))).toBe('MANUTENCAO');
  expect(objetivoDoModelo(modelo('c', 'Ganho de massa 3000', 'CONSULTORIA', conteudo({ objetivo: 'Performance' })))).toBe('GANHO_DE_MASSA');
  expect(objetivoDoModelo(modelo('d', 'Low carb', 'CONSULTORIA', conteudo({ objetivo: 'Performance' })))).toBeNull();
  expect(objetivoDoModelo(modelo('e', 'Low carb', 'CONSULTORIA', null as unknown as ConteudoDieta))).toBeNull();
});

const CASA = modelo('c1', 'Dieta da casa', 'CONSULTORIA', conteudo(), 'Base para quem treina cedo');
const MASSA = modelo('c2', 'Hipertrofia', 'CONSULTORIA', conteudo({ objetivo: 'Ganho de massa' }));
const TODOS = [PADRAO[0], PADRAO[1], CASA, MASSA, { ...PADRAO[2], tipo: 'REFEICAO' as const }];

test('abas pela origem, contagem pela busca (nome e descrição, sem acento)', () => {
  expect(contagemPorAba(TODOS, '')).toEqual({ TODOS: 4, PADRAO: 2, CONSULTORIA: 2 });
  expect(contagemPorAba(TODOS, 'manutencao')).toEqual({ TODOS: 1, PADRAO: 1, CONSULTORIA: 0 });
  expect(contagemPorAba(TODOS, 'TREINA cedo')).toEqual({ TODOS: 1, PADRAO: 0, CONSULTORIA: 1 });
  expect(modelosDaAba(TODOS, 'PADRAO').map((r) => r.id)).toEqual(['p0', 'p1']);
  expect(modelosDaAba(TODOS, 'TODOS')).toHaveLength(4);
});

test('chips só com os objetivos presentes; modelo sem objetivo só no "Todos"', () => {
  expect(filtrosDeObjetivo(modelosDaAba(TODOS, 'TODOS')).map((f) => f.rotulo)).toEqual(['Todos', 'Emagrecimento', 'Manutenção', 'Ganho de massa']);
  // Um objetivo só, com um modelo sem objetivo: o chip ainda filtra.
  expect(filtrosDeObjetivo(modelosDaAba(TODOS, 'CONSULTORIA')).map((f) => f.valor)).toEqual([TODOS_OS_OBJETIVOS, 'GANHO_DE_MASSA']);
  // Um objetivo que todos têm, ou nenhum: nada a filtrar.
  expect(filtrosDeObjetivo([MASSA])).toEqual([]);
  expect(filtrosDeObjetivo([CASA])).toEqual([]);
  expect(modelosDaLista(TODOS, { aba: 'TODOS', busca: '', filtro: 'GANHO_DE_MASSA' }).map((r) => r.id)).toEqual(['c2']);
  expect(modelosDaLista(TODOS, { aba: 'TODOS', busca: 'casa', filtro: TODOS_OS_OBJETIVOS }).map((r) => r.id)).toEqual(['c1']);
  // Chip que não existe na aba (trocou de aba) vale como "Todos".
  expect(filtroEfetivo(modelosDaAba(TODOS, 'CONSULTORIA'), 'EMAGRECIMENTO')).toBe(TODOS_OS_OBJETIVOS);
  expect(modelosDaLista(TODOS, { aba: 'CONSULTORIA', busca: '', filtro: 'EMAGRECIMENTO' }).map((r) => r.id)).toEqual(['c1', 'c2']);
});

test('resumo: kcal da opção A, faixa por variação, soma parcial dos itens com kcal e "—" só sem nenhum valor, nunca 0', () => {
  const texto = (c: unknown) => resumoDoModelo(c).texto;
  expect(resumoDoModelo(conteudo({ refeicoes: [refeicao('a', item('1', 300.4), item('2', 1520)), refeicao('b')] }))).toEqual({ texto: '1820 kcal · 2 refeições', semKcal: null });
  // A opção B não entra na soma.
  const comOpcoes: Refeicao = { ...refeicao('a', item('1', 400)), opcoes: [{ uid: 'oa', rotulo: 'A', itens: [item('1', 400)] }, { uid: 'ob', rotulo: 'B', itens: [item('2', 9000)] }] };
  expect(texto(conteudo({ refeicoes: [comOpcoes] }))).toBe('400 kcal · 1 refeição');
  // Item sem kcal: a soma é a dos que têm, marcada como parcial com os nomes de quem ficou de fora (nunca "—" com algum valor).
  expect(resumoDoModelo(conteudo({ refeicoes: [refeicao('a', item('1', 300), item('2', null))] }))).toEqual({ texto: '300 kcal · 1 refeição', semKcal: 'Item 2 sem kcal.' });
  expect(texto(conteudo({ refeicoes: [refeicao('a', item('1', null), item('2', null))] }))).toBe('— kcal · 1 refeição');
  const variacoes = (k1: number | null, k2: number) => conteudo({
    refeicoes: [],
    variacoes: [
      { uid: 'v1', rotulo: 'Treino', dias: [1, 3, 5], refeicoes: [refeicao('a', item('1', k1))] },
      { uid: 'v2', rotulo: 'Descanso', dias: [2, 4], refeicoes: [refeicao('b', item('2', k2))] },
    ],
  });
  expect(texto(variacoes(2100, 1650))).toBe('1650 a 2100 kcal · 2 variações');
  expect(texto(variacoes(1800, 1800))).toBe('1800 kcal · 2 variações');
  expect(texto(variacoes(null, 1800))).toBe('— kcal · 2 variações');
  expect(texto(conteudo({ refeicoes: [] }))).toBe('Sem refeições');
  expect(texto(null)).toBe('Sem refeições');
});
