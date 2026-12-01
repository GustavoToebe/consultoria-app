/* eslint-disable @typescript-eslint/no-require-imports */
import { CircleAlert, CircleCheck } from 'lucide-react-native';

import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { ItemDaListaDeExercicios, ListaDeExercicios, seloDoItem } from './ListaDeExercicios';

/** Lista de exercícios (SERIE-ABERTA 0.5 e 0.6): título com a contagem, linha do exercício e o selo "Falta o descanso". */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('./CartaoSessao', () => ({ AdicionarProximoExercicio: () => null }));
// O item visual é do editor (peça compartilhada): aqui só importam as props que a lista monta.
jest.mock('../plano/ItemDaListaDoEditor', () => ({
  ItemDaListaDoEditor: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: 'item', ...p }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');

function propsDoItem(e: ExercicioPlano, extra: Partial<Parameters<typeof ItemDaListaDeExercicios>[0]> = {}) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<ItemDaListaDeExercicios exercicio={e} posicao={0} total={7} config={CONFIGURACAO_PADRAO} escolhido={false} comProblema={false} aoEscolher={() => undefined} {...extra} />);
  });
  return raiz.root.findByProps({ testID: 'item' }).props as { selo?: { texto: string; tipo: string }; linha: string; rotulo: string; Icone?: unknown };
}

const comDescanso = (uid: string) => serie(uid, { descansoSegundos: 90 });
// O descanso é opcional: só o cluster sem descanso acusa.
const clusterSemDescanso = (uid: string) => serie(uid, { descansoSegundos: null, tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 } });

describe('seloDoItem', () => {
  const pronto = { tipo: 'sucesso' as const, texto: 'Pronto', Icone: CircleCheck };
  it('só a pendência ganha selo; problema e carga vêm antes do descanso', () => {
    expect(seloDoItem(pronto, false)).toBeUndefined();
    expect(seloDoItem(pronto, true)).toEqual({ tipo: 'atencao', texto: 'Falta o descanso' });
    const problema = { tipo: 'perigo' as const, texto: '1 problema a corrigir', Icone: CircleAlert };
    expect(seloDoItem(problema, true)).toBe(problema);
  });
});

describe('ItemDaListaDeExercicios', () => {
  it('cluster sem descanso no exercício solto: selo âmbar "Falta o descanso", também no rótulo', () => {
    const p = propsDoItem(exercicio('a', { nome: 'Agachamento livre', series: [comDescanso('s1'), clusterSemDescanso('s2')] }));
    expect(p.selo).toEqual({ tipo: 'atencao', texto: 'Falta o descanso' });
    expect(p.rotulo).toBe(`Exercício 1 de 7: Agachamento livre, Falta o descanso. ${p.linha}`);
  });

  it('C20: o selo segue o descanso do cluster, bloco a bloco (um preenchido ainda acusa o outro; todos, sem selo)', () => {
    const outro = (uid: string, d: number | null) => ({ ...clusterSemDescanso(uid), tipo: 'BACK_OFF', descansoSegundos: d });
    const um = propsDoItem(exercicio('a', { nome: 'Agachamento livre', series: [{ ...clusterSemDescanso('s1'), descansoSegundos: 120 }, outro('s2', null)] }));
    expect(um.selo?.texto).toBe('Falta o descanso');
    const todos = propsDoItem(exercicio('a', { nome: 'Agachamento livre', series: [{ ...clusterSemDescanso('s1'), descansoSegundos: 120 }, outro('s2', 90)] }));
    expect(todos.selo).toBeUndefined();
  });

  it('série comum sem descanso: sem selo', () => {
    expect(propsDoItem(exercicio('a', { nome: 'Supino', series: [serie('s1', { descansoSegundos: null })] })).selo).toBeUndefined();
  });

  it('todas com descanso: sem selo e a linha nova do exercício', () => {
    const p = propsDoItem(exercicio('a', { nome: 'Supino', series: [comDescanso('s1'), comDescanso('s2'), comDescanso('s3')] }));
    expect(p.selo).toBeUndefined();
    expect(p.linha).toBe('3 séries · 3 WS · 90 s');
  });

  it('cardio leva o ícone antes do título e o resumo "Cardio · …"; musculação, sem ícone', () => {
    const cardio = propsDoItem(exercicio('c', { nome: 'Esteira', modalidade: 'CARDIO', unidade: 'nenhuma', series: [serie('b1', { cardio: { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } })] }));
    expect(cardio.Icone).toEqual(expect.any(Function));
    expect(cardio.linha).toMatch(/^Cardio · /);
    expect(propsDoItem(exercicio('a', { nome: 'Supino', series: [comDescanso('s1')] })).Icone).toBeUndefined();
  });

  it('membro de grupo com descanso só do grupo não acusa; sem a prop, o membro de grupo também não', () => {
    const e = exercicio('a', { grupoUid: 'g', series: [clusterSemDescanso('s1')] });
    expect(propsDoItem(e, { descansoPorSerie: false }).selo).toBeUndefined();
    expect(propsDoItem(e).selo).toBeUndefined();
    expect(propsDoItem(e, { descansoPorSerie: true }).selo?.texto).toBe('Falta o descanso');
  });
});

describe('ListaDeExercicios', () => {
  it('título "Exercícios · N" com o total; sem total, sem título', () => {
    const adicionar = { aoNovoExercicio: () => undefined, aoNovoCardio: () => undefined, aoCriarGrupo: () => undefined, motivoSemGrupo: null };
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => { raiz = Renderer.create(<ListaDeExercicios adicionar={adicionar} total={7}><RN.Text>item</RN.Text></ListaDeExercicios>); });
    expect(raiz.root.findAllByType(RN.Text).map((t) => t.props.children)).toEqual(['Exercícios · 7', 'item']);
    Renderer.act(() => { raiz.update(<ListaDeExercicios adicionar={adicionar}><RN.Text>item</RN.Text></ListaDeExercicios>); });
    expect(raiz.root.findAllByType(RN.Text).map((t) => t.props.children)).toEqual(['item']);
  });
});

describe('ItemDaListaDeExercicios: modo Simples', () => {
  const comAquecimento = exercicio('a', { nome: 'Supino', series: [serie('a1', { tipo: 'WARM_UP', descansoSegundos: 60 }), comDescanso('s1'), comDescanso('s2')] });
  it('exercício avançado ganha o selo neutro "Avançado"; sem a prop, nada muda', () => {
    expect(propsDoItem(comAquecimento, { simples: true }).selo).toEqual({ tipo: 'neutro', texto: 'Avançado' });
    expect(propsDoItem(comAquecimento).selo).toBeUndefined();
  });
  it('exercício simples fica sem selo; a pendência vence o "Avançado"', () => {
    expect(propsDoItem(exercicio('b', { nome: 'Remada', series: [comDescanso('s1'), comDescanso('s2')] }), { simples: true }).selo).toBeUndefined();
    const avancadoComPendencia = exercicio('c', { nome: 'Agachamento livre', series: [comDescanso('s1'), clusterSemDescanso('s2')] });
    expect(propsDoItem(avancadoComPendencia, { simples: true }).selo?.texto).toBe('Falta o descanso');
  });
});
