import { useState } from 'react';

import type { Carga, ExercicioPlano, Serie } from '../api/tipos';
import { carga, exercicio as exercicioDeTeste, serie as serieDeTeste } from '../dominio/exemplosDeTreino.apoioTeste';
import { TEXTO_CARGA_ILEGIVEL } from '../dominio/modoDeCarga';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { ExercicioAluno, type DadosSerie } from './ExercicioAluno';

/**
 * Série com forma de carga que o app não conhece (treinador mais novo que o app instalado): o cartão real não oferece o
 * campo de peso, não sugere carga, mostra "Carga: atualize o app para ver" uma vez e o ✓ grava a série com a carga em
 * branco. Mesmo harness do `ExercicioAluno.cargas.test.tsx`, sem refatorar a tela.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Escolha', () => ({ Escolha: () => null }));
// O `AlunoProvider` real lê o aparelho; aqui o exercício fica em kg.
jest.mock('../offline/AlunoProvider', () => ({ useAparelhosDoAluno: () => ({ aparelhos: [], alterar: () => Promise.resolve(), resolverConflito: () => Promise.resolve() }), usePlacasDoExercicio: () => ({ emPlacas: false, pesoDaPlacaKg: null, definir: () => Promise.resolve({ ok: true }) }) }));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('../ui/ChipsDeFiltro', () => ({ ChipsDeUmaOpcao: () => null, ChipsMultiplos: () => null }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
jest.mock('@rn-primitives/label', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../ui/Botao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Botao: ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) => require('react-native').Pressable && require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));
jest.mock('./SeloComExplicacao', () => ({ SeloComExplicacao: () => null }));
jest.mock('../ui/Folha', () => ({ Folha: ({ visivel, children }: { visivel: boolean; children: unknown }) => (visivel ? children : null) }));
jest.mock('./TipoDaSerieComExplicacao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  TipoDaSerieComExplicacao: ({ nome }: { nome: string }) => require('react').createElement(require('react-native').Text, null, nome),
}));
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../tema/tokens').coresDeIdentificacao(require('../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const CONFIG = { arredondamentoKg: 0.5, tipoTrabalho: 'WS' };
const DATA = '2026-11-02';

/** Forma de carga que só existe em tempo de execução: o tipo `Carga['modo']` não a conhece. */
const desconhecida = { modo: 'MODO_QUE_NAO_EXISTE', percentualMin: 80, percentualMax: null, chaveNova: 1 } as unknown as Carga;
const ws = (uid: string): Serie => serieDeTeste(uid, { tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: carga('CARGA_TRABALHO') });
const nova = (uid: string, extra: Partial<Serie> = {}): Serie => serieDeTeste(uid, { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: desconhecida, ...extra });
const treino = (...series: Serie[]): ExercicioPlano => exercicioDeTeste('ex', { exercicioId: 'x', nome: 'Remada', modalidade: 'MAQUINA', series });

type Gravacao = { serieUid: string; dados: DadosSerie };

function Harness({ exercicio, gravacoes }: { exercicio: ExercicioPlano; gravacoes: Gravacao[] }) {
  const [registros, setRegistros] = useState<Map<string, RegistroLocal>>(new Map());
  return (
    <ExercicioAluno
      exercicio={exercicio}
      data={DATA}
      cargaDoDia={40}
      ultima={null}
      registroDe={(uid) => registros.get(uid)}
      config={CONFIG}
      aoMudarCargaDoDia={() => undefined}
      aoRegistrar={(serieUid, dados) => {
        gravacoes.push({ serieUid, dados });
        setRegistros((antes) => new Map(antes).set(serieUid, {
          id: `r-${serieUid}`,
          planoVersaoId: 'v1',
          sessaoUid: 's1',
          exercicioUid: 'ex',
          serieUid,
          exercicioId: 'x',
          trabalho: false,
          data: DATA,
          carga: dados.carga,
          repeticoes: dados.repeticoes,
          concluida: dados.concluida,
          observacao: null,
          etapas: dados.etapas ?? null,
          referenciaCarga: dados.referenciaCarga ?? null,
          referenciaOrigem: dados.referenciaOrigem ?? null,
          alteradoEm: '2026-11-02T12:00:00.000Z',
          situacao: 'LOCAL',
          motivo: null,
        }));
      }}
      chaveDaExecucao={(uid) => `v1|${uid}|${DATA}`}
    />
  );
}

type Arvore = import('react-test-renderer').ReactTestRenderer;
const montados: Arvore[] = [];
afterEach(async () => {
  await Renderer.act(async () => {
    montados.splice(0).forEach((m) => m.unmount());
  });
});

const juntar = (filhos: unknown): string => (Array.isArray(filhos) ? filhos.map(juntar).join('') : typeof filhos === 'string' || typeof filhos === 'number' ? String(filhos) : filhos && typeof filhos === 'object' && 'props' in filhos ? juntar((filhos as { props: { children?: unknown } }).props.children) : '');

async function montar(exercicio: ExercicioPlano) {
  const gravacoes: Gravacao[] = [];
  let arvore!: Arvore;
  await Renderer.act(async () => {
    arvore = Renderer.create(<Harness exercicio={exercicio} gravacoes={gravacoes} />);
    montados.push(arvore);
  });
  const com = (rotulo: string) => arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo);
  /** Todo texto visível, em ordem (os `Text` aninhados viram uma frase só). */
  const textos = () => arvore.root.findAll((x) => (x.type as unknown) === 'Text' && (x.parent?.type as unknown) !== 'Text').map((n) => juntar(n.props.children));
  return {
    gravacoes,
    textos,
    temCampo: (rotulo: string) => com(rotulo).some((x) => typeof x.props.onChangeText === 'function'),
    digitar: (rotulo: string, texto: string) => Renderer.act(async () => {
      com(rotulo).find((x) => typeof x.props.onChangeText === 'function')!.props.onChangeText(texto);
    }),
    /** Toca pelo nome; o ✓ da série ("Marcar série N como feita") ganha o motivo no nome quando está desabilitado. */
    marcar: (rotulo: string) => Renderer.act(async () => {
      const alvo = arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && (x.props.accessibilityLabel === rotulo || x.props.accessibilityLabel.startsWith(`${rotulo}:`)) && typeof x.props.onPress === 'function')[0];
      if (!alvo) throw new Error(`Sem "${rotulo}" na tela`);
      alvo.props.onPress();
    }),
    /** Quantas vezes o texto da carga ilegível aparece na tela. */
    vezesDoTexto: () => textos().filter((x) => x.includes(TEXTO_CARGA_ILEGIVEL)).length,
    /** O nome da linha fechada da série N ("Série N, <tipo>, <prévia>, abrir para registrar"), ou `undefined` se ela está aberta. */
    linhaFechada: (n: number) => linhaFechada(n)?.props.accessibilityLabel as string | undefined,
    /** Toca na linha fechada da série N (sanfona): ela passa a ser a aberta. */
    abrir: (n: number) => Renderer.act(async () => {
      const alvo = linhaFechada(n);
      if (!alvo) throw new Error(`Série ${n} não está fechada`);
      alvo.props.onPress();
    }),
    /** A sugestão apagada dentro do campo com esse nome. */
    sugestaoDaCarga: (rotulo: string) => com(rotulo).find((x) => typeof x.props.onChangeText === 'function')?.props.placeholder as string | undefined,
  };
  function linhaFechada(n: number) {
    return arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.startsWith(`Série ${n},`) && x.props.accessibilityLabel.endsWith('abrir para registrar') && typeof x.props.onPress === 'function')[0];
  }
}

describe('série com forma de carga que o app não conhece', () => {
  it('sem campo de peso, sem sugestão, o texto uma vez; a série legível ao lado segue normal', async () => {
    const t = await montar(treino(ws('w'), nova('n')));
    expect(t.temCampo('Carga da série 1, em quilos')).toBe(true);
    expect(t.sugestaoDaCarga('Carga da série 1, em quilos')).toBe('40'); // a legível tem a sugestão apagada no campo
    // A ilegível, fechada na sanfona, não sugere carga na prévia.
    expect(t.linhaFechada(2)).toBeDefined();
    expect(t.linhaFechada(2)).not.toMatch(/~|kg/);
    await t.abrir(2);
    expect(t.linhaFechada(1)).toMatch(/cerca de 40 kg/); // a legível, agora fechada, segue com a sugestão
    expect(t.temCampo('Repetições da série 2')).toBe(true);
    expect(t.temCampo('Carga da série 2, em quilos')).toBe(false);
    expect(t.vezesDoTexto()).toBe(1);
  });

  it('o ✓ continua funcionando (com as reps) e grava a série com a carga em branco', async () => {
    const t = await montar(treino(nova('n')));
    expect(t.temCampo('Carga da série 1, em quilos')).toBe(false);
    await t.digitar('Repetições da série 1', '8');
    await t.marcar('Marcar série 1 como feita');
    expect(t.gravacoes).toEqual([{ serieUid: 'n', dados: { carga: null, repeticoes: 8, concluida: true } }]);
  });

  it('marcar e desmarcar nunca leva carga', async () => {
    const t = await montar(treino(nova('n')));
    await t.digitar('Repetições da série 1', '8');
    await t.marcar('Marcar série 1 como feita');
    await t.marcar('Marcar série 1 como feita');
    expect(t.gravacoes).toHaveLength(2);
    expect(t.gravacoes.every((g) => g.dados.carga === null)).toBe(true);
    expect(t.gravacoes.map((g) => g.dados.concluida)).toEqual([true, false]);
  });

  it('a série legível anterior, já registrada, não passa a carga dela para a série ilegível', async () => {
    const t = await montar(treino(ws('w'), nova('n')));
    await t.digitar('Repetições da série 1', '6');
    await t.marcar('Marcar série 1 como feita'); // campo vazio com sugestão: grava a sugestão
    expect(t.gravacoes.at(-1)?.dados.carga).toBe(40);
    expect(t.temCampo('Carga da série 2, em quilos')).toBe(false);
    expect(t.textos().some((x) => x.startsWith('Repetir'))).toBe(false);
    await t.digitar('Repetições da série 2', '6');
    await t.marcar('Marcar série 2 como feita');
    expect(t.gravacoes.at(-1)).toEqual({ serieUid: 'n', dados: { carga: null, repeticoes: 6, concluida: true } });
  });

  it('série com etapas (Cluster): sem peso nas etapas, o texto uma vez, e marcar o bloco não leva carga', async () => {
    const cluster = nova('c', {
      tipo: 'WORKING',
      repsMin: 6,
      repsMax: 6,
      tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15, cargasDosBlocos: [{ modo: 'DA_SERIE', percentual: null }, { modo: 'PERCENTUAL_WS', percentual: 90 }] },
    });
    const t = await montar(treino(ws('w'), cluster));
    await t.abrir(2);
    expect(t.temCampo('Peso, bloco 1 da série 2, em quilos')).toBe(false);
    expect(t.temCampo('Peso, bloco 2 da série 2, em quilos')).toBe(false);
    expect(t.temCampo('Repetições feitas, bloco 1 da série 2')).toBe(true);
    expect(t.vezesDoTexto()).toBe(1);
    await t.marcar('Bloco 1 feito, série 2');
    const gravada = t.gravacoes.at(-1)!;
    expect(gravada.serieUid).toBe('c');
    expect(gravada.dados.carga).toBeNull();
    expect(gravada.dados.referenciaCarga ?? null).toBeNull();
    expect((gravada.dados.etapas ?? []).length).toBeGreaterThan(0);
    expect((gravada.dados.etapas ?? []).every((e) => e.carga === null)).toBe(true);
  });
});
