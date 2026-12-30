import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import { LinhaSomenteGuia } from './LinhaSomenteGuia';
import { useEffect, useState } from 'react';
import type { ReactTestInstance } from 'react-test-renderer';

import type { AnteriorDoExercicio, Configuracao, ExercicioPlano, Serie, UltimaCarga } from '../api/tipos';
import { AVISO_SEM_CARGA } from '../dominio/avisoDaSerie';
import { exercicioDoDia } from '../dominio/exercicioDoDia';
import { carga, exercicio as exercicioDeTeste, serie as serieDeTeste } from '../dominio/exemplosDeTreino.apoioTeste';
import { telaParaKg, type UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { ContextoDaUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { ExercicioAluno, type DadosSerie } from './ExercicioAluno';

/**
 * B1 (reunião de 30/10, Análise 4, N15 "Alterar a WS não parece atualizar o Back off"): o fluxo REAL do cartão da série,
 * estado por estado. Monta o `ExercicioAluno` de verdade dentro de um harness que faz o papel do `AlunoProvider`
 * (registros por série, base do dia), sem refatorar a tela. A fórmula da carga é a de `dominio/cargas.ts`, intocada.
 *
 * Plano do teste: WS (carga de trabalho), Back off 1 e Back off 2 (80% da WS), passo 0,5, base do dia 40.
 *
 * Tela redesenhada (25/11): a caixa do peso nunca vem preenchida pela sugestão; a sugestão fica apagada DENTRO do campo
 * (placeholder), lida por `sugestao(n)`. O ✓ só habilita com kg e reps (digitados ou sugeridos) e,
 * sem kg digitado, grava a sugestão (`dominio/marcarSerie`). O digitado antes do ✓ vai para o rascunho (`rascunhos`).
 *
 * Sanfona (15/12): só a série aberta (a primeira não feita, ou a pendente tocada) tem campos; as outras pendentes são uma
 * linha fechada ("Série 2, Back off, cerca de 32 kg · 6 a 8 reps, abrir para registrar"). Os localizadores de campo e do ✓ abrem a
 * série antes (`abrirSerie`, o toque do aluno na linha fechada), então cada leitura vê o campo de verdade.
 */
// Cada ícone vira um elemento com o nome dele (o teste do aviso confere que o alvo saiu).
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, nome) => () => require('react').createElement('Icone', { nome: String(nome) }) }));
// O segmento "kg | Placas" usa uma biblioteca que o Jest não transforma; aqui cada opção é um botão.
jest.mock('../ui/Escolha', () => ({
  Escolha: ({ opcoes, aoMudar }: { opcoes: { valor: string; rotulo: string }[]; aoMudar: (v: string) => void }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    opcoes.map((o) => require('react').createElement(require('react-native').Pressable, { key: o.valor, accessibilityLabel: `Modo ${o.rotulo}`, onPress: () => aoMudar(o.valor) })),
}));
// kg ⇄ placas do exercício (o `AlunoProvider` real lê o aparelho): kg por padrão; os testes de placas trocam `mockPlacas`.
let mockPlacas: { emPlacas: boolean; pesoDaPlacaKg: number | null } = { emPlacas: false, pesoDaPlacaKg: null };
const mockDefinir = jest.fn((m: { emPlacas?: boolean; pesoDaPlacaKg?: number }) => {
  mockPlacas = { emPlacas: m.emPlacas ?? mockPlacas.emPlacas, pesoDaPlacaKg: m.pesoDaPlacaKg ?? mockPlacas.pesoDaPlacaKg };
  return Promise.resolve({ ok: true as const });
});
// Com que `exercicioId` a tela pede o kg ⇄ placas (troca do dia: o do exercício feito, nunca o do plano).
const mockIdsDasPlacas: (string | null)[] = [];
jest.mock('../offline/AlunoProvider', () => ({
  useAparelhosDoAluno: () => ({ aparelhos: [], alterar: () => Promise.resolve(), resolverConflito: () => Promise.resolve() }),
  usePlacasDoExercicio: (id: string | null) => {
    mockIdsDasPlacas.push(id);
    return { ...mockPlacas, definir: mockDefinir };
  },
}));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('../ui/ChipsDeFiltro', () => ({ ChipsDeUmaOpcao: () => null, ChipsMultiplos: () => null }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
// Primitivos da biblioteca de componentes: o Jest não transforma o JSX deles e o teste só precisa que repassem os filhos.
jest.mock('@rn-primitives/label', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
// O `Botao` real vem de uma biblioteca de primitivos que o Jest não transforma; aqui só importa o toque.
jest.mock('../ui/Botao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Botao: ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) => require('react-native').Pressable && require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));
jest.mock('./SeloComExplicacao', () => ({ SeloComExplicacao: () => null }));
// A `Folha` usa gestos nativos; aqui ela só mostra o conteúdo quando aberta.
jest.mock('../ui/Folha', () => ({ Folha: ({ visivel, children }: { visivel: boolean; children: unknown }) => (visivel ? children : null) }));
// O nome do tipo abre uma `Folha` (gestos nativos); aqui só importa o texto do título.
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
const DATA = '2026-10-30';

const ws = (uid: string): Serie => serieDeTeste(uid, { tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: carga('CARGA_TRABALHO') });
const backOff = (uid: string, p = 80): Serie => serieDeTeste(uid, { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: carga('PERCENTUAL_WS', p) });
const emPercentual = (uid: string, p = 100): Serie => serieDeTeste(uid, { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', p) });
const topSet = (uid: string): Serie => serieDeTeste(uid, { tipo: 'TOP_SET', repsMin: null, repsMax: null, carga: carga('PERCENTUAL_WS', 105) });
const nenhuma = (uid: string): Serie => serieDeTeste(uid, { tipo: 'WARM_UP', carga: carga('NENHUMA') });

const treino = (...series: Serie[]): ExercicioPlano => exercicioDeTeste('ex', { exercicioId: 'x', nome: 'Remada', modalidade: 'MAQUINA', series });

interface Controle {
  /** O que o aparelho guardou (o que o `AlunoProvider` entrega a `registroDe`). */
  registros: Map<string, RegistroLocal>;
  /** Todas as gravações, em ordem (o que iria para a fila de envio). */
  gravacoes: { serieUid: string; dados: DadosSerie }[];
  base: () => number | null;
  mudarVisivel: (visivel: boolean) => void;
  /**
   * No app a gravação é assíncrona (`aluno.registrar` espera o repositório e recarrega; `salvarCargaDeTrabalho` idem): o valor
   * novo chega à tela DEPOIS de a digitação ser entregue. Com `adiar`, o harness segura essas atualizações até `liberar()`.
   */
  adiar: boolean;
  fila: (() => void)[];
  /** O rascunho do aparelho (o digitado antes do ✓): sobrevive a desmontar a tela, como no `AlunoProvider`. */
  rascunhos: Map<string, { carga: number | null; repeticoes: number | null; placas?: number | null }>;
}

function Harness({ exercicio, baseInicial, ultima, controle, ponte, metodologia, unidade = 'kg', arredondamentoKg = CONFIG.arredondamentoKg, anotar = false, seriesDaUltimaVez = null }: { anotar?: boolean; seriesDaUltimaVez?: AnteriorDoExercicio | null; metodologia?: Configuracao; unidade?: UnidadeDeCarga; arredondamentoKg?: number; exercicio: ExercicioPlano; baseInicial: number | null; ultima: UltimaCarga | null; controle: Controle; ponte: (p: { base: number | null; mudarVisivel: (visivel: boolean) => void }) => void }) {
  const [base, setBase] = useState<number | null>(baseInicial);
  const [, forcar] = useState(0);
  const [visivel, setVisivel] = useState(true);
  const [anotando, setAnotando] = useState(anotar);
  // A ponte para o teste ler a base e esconder/mostrar a tela (trocar de tela e voltar) só se arma depois da renderização.
  useEffect(() => {
    ponte({ base, mudarVisivel: setVisivel });
  }, [ponte, base]);
  if (!visivel) return null;
  const config = { ...CONFIG, arredondamentoKg };
  return (
    <ContextoDaUnidadeDeCarga.Provider value={unidade}>
    <ExercicioAluno
      exercicio={exercicio}
      data={DATA}
      cargaDoDia={base}
      ultima={ultima}
      ultimaVez={seriesDaUltimaVez}
      anotarAquecimento={anotando}
      aoAnotarAquecimento={setAnotando}
      registroDe={(uid) => controle.registros.get(uid)}
      rascunhoDe={(uid) => controle.rascunhos.get(uid) ?? null}
      salvarRascunho={(uid, m) => {
        const antes = controle.rascunhos.get(uid) ?? { carga: null, repeticoes: null };
        controle.rascunhos.set(uid, { ...antes, ...m });
        forcar((n) => n + 1);
      }}
      config={metodologia ? { ...config, metodologia } : config}
      aoMudarCargaDoDia={(carga) => (controle.adiar ? controle.fila.push(() => setBase(carga)) : setBase(carga))}
      aoRegistrar={(serieUid, dados) => {
        controle.gravacoes.push({ serieUid, dados });
        controle.rascunhos.delete(serieUid); // o ✓ apaga o rascunho (o repositório faz isso no app)
        const gravar = () => controle.registros.set(serieUid, {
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
          etapas: null,
          referenciaCarga: null,
          referenciaOrigem: null,
          placas: dados.placas ?? null,
          pesoDaPlacaKg: dados.pesoDaPlacaKg ?? null,
          alteradoEm: '2026-10-30T12:00:00.000Z',
          situacao: 'LOCAL',
          motivo: null,
        });
        if (controle.adiar) {
          controle.fila.push(() => {
            gravar();
            forcar((n) => n + 1);
          });
        } else {
          gravar();
          forcar((n) => n + 1);
        }
      }}
      chaveDaExecucao={(uid) => `v1|${uid}|${DATA}`}
    />
    </ContextoDaUnidadeDeCarga.Provider>
  );
}

type Arvore = import('react-test-renderer').ReactTestRenderer;
/** A linha fechada da série `n` (pendente fora de foco), ou `undefined` se ela já está aberta ou feita. */
const linhaFechada = (arvore: Arvore, n: number) =>
  arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.startsWith(`Série ${n},`) && x.props.accessibilityLabel.endsWith('abrir para registrar') && typeof x.props.onPress === 'function')[0];
/** Toca a linha fechada da série `n` (passa o foco da sanfona para ela); aberta ou feita, não faz nada. */
const abrirSerie = (arvore: Arvore, n: number) => {
  const linha = linhaFechada(arvore, n);
  if (linha) Renderer.act(() => linha.props.onPress());
};
const montados: Arvore[] = [];
afterEach(async () => {
  await Renderer.act(async () => {
    montados.splice(0).forEach((m) => m.unmount());
  });
});

async function montar(exercicio: ExercicioPlano, baseInicial: number | null = 40, ultima: UltimaCarga | null = null, metodologia?: Configuracao, opcoes: { unidade?: UnidadeDeCarga; arredondamentoKg?: number; minimizada?: boolean; anotar?: boolean; seriesDaUltimaVez?: AnteriorDoExercicio | null } = {}) {
  const controle: Controle = { registros: new Map(), gravacoes: [], base: () => null, mudarVisivel: () => undefined, adiar: false, fila: [], rascunhos: new Map() };
  let arvore!: Arvore;
  await Renderer.act(async () => {
    arvore = Renderer.create(<Harness {...opcoes} metodologia={metodologia} exercicio={exercicio} baseInicial={baseInicial} ultima={ultima} controle={controle} ponte={(p) => { controle.base = () => p.base; controle.mudarVisivel = p.mudarVisivel; }} />);
    montados.push(arvore);
  });
  /** Com registro anterior a carga de trabalho abre minimizada (30/11); os casos da conta a abrem, como o aluno que vai mexer nela. */
  const linhaMinimizada = () => arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.endsWith('expandir para alterar') && typeof x.props.onPress === 'function')[0];
  const expandirBase = async () => {
    const linha = linhaMinimizada();
    if (linha) await Renderer.act(async () => linha.props.onPress());
  };
  if (!opcoes.minimizada) await expandirBase();
  const achar = (rotulo: string, prop: 'onChangeText' | 'onPress') => {
    const n = arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo && typeof x.props[prop] === 'function')[0];
    if (!n) throw new Error(`Sem "${rotulo}" na tela`);
    return n;
  };
  /** O ✓ da série `n` (o nome ganha o motivo quando está desabilitado: "…: digite as repetições"). */
  const marcador = (n: number) => {
    abrirSerie(arvore, n);
    const nome = `Marcar série ${n} como feita`;
    const no = arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && (x.props.accessibilityLabel === nome || x.props.accessibilityLabel.startsWith(`${nome}:`)) && typeof x.props.onPress === 'function')[0];
    if (!no) throw new Error(`Sem o ✓ da série ${n}`);
    return no;
  };
  const campoDoPeso = (n: number, em: 'quilos' | 'libras' = 'quilos') => {
    abrirSerie(arvore, n);
    return achar(`Carga da série ${n}, em ${em}`, 'onChangeText');
  };
  const campoDasReps = (n: number) => {
    abrirSerie(arvore, n);
    return achar(`Repetições da série ${n}`, 'onChangeText');
  };
  const t = {
    controle,
    /** Texto que está na caixa do peso da série `n` (1, 2, ...). */
    peso: (n: number, em: 'quilos' | 'libras' = 'quilos') => campoDoPeso(n, em).props.value as string,
    // O campo é achado (e a série aberta) FORA do act da digitação: dentro dele o toque na linha fechada só se aplicaria no fim.
    digitarPeso: (n: number, texto: string) => {
      const campo = campoDoPeso(n);
      return Renderer.act(async () => campo.props.onChangeText(texto));
    },
    digitarBase: (texto: string) => Renderer.act(async () => achar('Carga de trabalho de hoje, em quilos', 'onChangeText').props.onChangeText(texto)),
    digitarReps: (n: number, texto: string) => {
      const campo = campoDasReps(n);
      return Renderer.act(async () => campo.props.onChangeText(texto));
    },
    campoDasReps,
    abrir: (n: number) => abrirSerie(arvore, n),
    linhaFechada: (n: number) => linhaFechada(arvore, n),
    marcar: (n: number) => {
      const no = marcador(n);
      return Renderer.act(async () => no.props.onPress());
    },
    /** O ✓ da série `n` está habilitado? */
    habilitado: (n: number) => !marcador(n).props.accessibilityState.disabled,
    /** A sugestão de peso apagada dentro do campo da série `n` ('32'); `null` = sem sugestão (ou já com valor). */
    sugestao: (n: number) => {
      const ph = campoDoPeso(n).props.placeholder as string | undefined;
      return ph && ph !== '—' ? ph : null;
    },
    /** A sugestão da série `n` lida na linha fechada ("cerca de 33,5 kg"), sem abri-la: abrir encerraria a edição de outra série. */
    sugestaoDaFechada: (n: number) => (linhaFechada(arvore, n)?.props.accessibilityLabel as string | undefined)?.match(/cerca de ([\d.,]+) kg/)?.[1] ?? null,
    /** O aviso do N6 está na tela? */
    avisoSemCarga: () => JSON.stringify(arvore.toJSON()).includes(AVISO_SEM_CARGA),
    caixaDaBase: () => arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.startsWith('Carga de trabalho de hoje') && typeof x.props.onChangeText === 'function')[0]!.props.value as string,
    /** Toca um botão −/+ da carga de trabalho pelo rótulo acessível ("Aumentar 5 lb em carga de trabalho"); a linha da série não tem −/+ (D17). */
    tocarPasso: (rotulo: string) => Renderer.act(async () => achar(rotulo, 'onPress').props.onPress()),
    tocar: (rotulo: string) => Renderer.act(async () => achar(rotulo, 'onPress').props.onPress()),
    linhaMinimizada,
    expandirBase,
    remontar: async () => {
      await Renderer.act(async () => controle.mudarVisivel(false));
      await Renderer.act(async () => controle.mudarVisivel(true));
      if (!opcoes.minimizada) await expandirBase();
    },
    /** Passa a gravação a assíncrona (como no app). */
    adiar: () => {
      controle.adiar = true;
    },
    /** Entrega à tela o que a gravação assíncrona ainda segurava. */
    liberar: () => Renderer.act(async () => controle.fila.splice(0).forEach((f) => f())),
    /** Entrega só a gravação mais antiga ainda segurada (as gravações chegam uma a uma, na ordem). */
    liberarUm: () => Renderer.act(async () => controle.fila.shift()?.()),
    arvore,
  };
  return {
    ...t,
    /** Faz a série `n`: digita o peso (se vier) e as repetições e marca o ✓ (o ✓ só habilita com reps). */
    fazer: async (n: number, peso?: string, reps = '6') => {
      if (peso !== undefined) await t.digitarPeso(n, peso);
      await t.digitarReps(n, reps);
      await t.marcar(n);
    },
  };
}

describe('B1 · o Back off acompanha a WS? (cartão real, estado por estado)', () => {
  it('(1) WS digitada e NÃO confirmada (sem ✓): as séries seguintes seguem a BASE DO DIA, não o que está digitado na WS', async () => {
    const t = await montar(treino(ws('w'), backOff('b1'), backOff('b2')));
    expect([t.peso(1), t.peso(2), t.peso(3)]).toEqual(['', '', '']); // a sugestão nunca vira valor da caixa
    expect([t.sugestao(1), t.sugestao(2), t.sugestao(3)]).toEqual(['40', '32', '32']); // base 40 → 80% = 32
    await t.digitarPeso(1, '42');
    expect(t.peso(1)).toBe('42');
    expect([t.sugestao(2), t.sugestao(3)]).toEqual(['32', '32']); // continua na base: a WS ainda não foi registrada
    expect(t.controle.gravacoes).toEqual([]); // digitar sem ✓ não grava registro, só o rascunho
    // Digitar em kg tira as placas do rascunho (as de antes de voltar a kg não valem mais).
    expect(t.controle.rascunhos.get('w')).toEqual({ carga: 42, repeticoes: null, placas: null });
  });

  it('(2) primeiro registro (✓ da WS com 42): o Back off passa a sair da WS registrada (80% de 42 = 33,6 → 33,5)', async () => {
    const t = await montar(treino(ws('w'), backOff('b1'), backOff('b2')));
    await t.fazer(1, '42');
    expect(t.controle.gravacoes.at(-1)).toMatchObject({ serieUid: 'w', dados: { carga: 42, repeticoes: 6, concluida: true } });
    expect([t.sugestao(2), t.sugestao(3)]).toEqual(['33,5', '33,5']);
    expect([t.peso(2), t.peso(3)]).toEqual(['', '']);
  });

  it('(2b) ✓ da WS sem digitar o kg: grava a sugestão (40) e o Back off sai dela', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1);
    expect(t.controle.gravacoes).toEqual([{ serieUid: 'w', dados: { carga: 40, repeticoes: 6, concluida: true } }]);
    expect(t.sugestao(2)).toBe('32');
  });

  it('(2c) sem nada digitado e sem repetições o ✓ fica desabilitado e não grava; com o peso digitado, habilita (28/12)', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    expect(t.habilitado(1)).toBe(false);
    await t.marcar(1); // mesmo se o toque chegasse ao onPress
    expect(t.controle.gravacoes).toEqual([]);
    await t.digitarPeso(1, '45');
    expect(t.habilitado(1)).toBe(true);
    await t.digitarReps(1, '5');
    expect(t.habilitado(1)).toBe(true);
    await t.marcar(1);
    expect(t.controle.gravacoes).toEqual([{ serieUid: 'w', dados: { carga: 45, repeticoes: 5, concluida: true } }]);
  });

  it('(2d) sem sugestão nem kg digitado (primeira vez): o ✓ espera o kg', async () => {
    const t = await montar(treino(ws('w')), null, null);
    await t.digitarReps(1, '6');
    expect(t.habilitado(1)).toBe(false);
    await t.digitarPeso(1, '30');
    expect(t.habilitado(1)).toBe(true);
  });

  it('(3) editar a carga da WS depois de registrada atualiza na hora o Back off que ainda não foi tocado', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    expect(t.sugestao(2)).toBe('33,5');
    await t.tocar('Editar série 1');
    await t.digitarPeso(1, '50');
    expect(t.controle.gravacoes.at(-1)).toMatchObject({ serieUid: 'w', dados: { carga: 50, concluida: true } });
    expect(t.peso(1)).toBe('50');
    expect(t.sugestao(2)).toBe('40'); // 80% de 50
  });

  it('um cartão aberto por vez: com a série 1 em "Editando" a 2 fica em linha fechada, e abrir a 2 encerra a edição sem perder o digitado', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    expect(t.linhaFechada(2)).toBeUndefined(); // a 2 é a aberta da vez
    await t.tocar('Editar série 1');
    expect(t.linhaFechada(2)).toBeDefined(); // a edição tomou o lugar de aberta
    await t.digitarPeso(1, '50');
    expect(t.controle.registros.get('w')).toMatchObject({ carga: 50, concluida: true });
    await Renderer.act(async () => t.linhaFechada(2)!.props.onPress());
    expect(t.linhaFechada(2)).toBeUndefined(); // a 2 abriu
    expect(JSON.stringify(t.arvore.toJSON())).not.toContain('Editando a série 1'); // a 1 voltou a linha resumida
    expect(t.controle.registros.get('w')).toMatchObject({ carga: 50, concluida: true });
  });

  it('(3b) desmarcar o ✓ da WS mantém a carga na caixa, mas o Back off volta à base do dia (decisão de 31/10)', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    expect(t.sugestao(2)).toBe('33,5');
    await t.marcar(1); // desmarca: o aluno disse que não fez, a carga dela sai da conta
    expect(t.controle.registros.get('w')).toMatchObject({ carga: 42, concluida: false });
    expect(t.peso(1)).toBe('42');
    expect(t.sugestao(2)).toBe('32');
    await t.marcar(1); // marca de novo (a caixa tem 42 e 6 reps) e volta a valer
    expect(t.sugestao(2)).toBe('33,5');
  });

  it('(3c) esvaziar a carga da WS registrada devolve o Back off à base do dia', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    await t.digitarPeso(1, '');
    expect(t.sugestao(2)).toBe('32');
  });

  it('(4) a sugestão da próxima série acompanha a WS, inclusive quando ela muda de novo, sem gravar nada', async () => {
    const t = await montar(treino(ws('w'), backOff('b1'), backOff('b2')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    await t.digitarPeso(1, '44');
    expect([t.sugestao(2), t.sugestao(3)]).toEqual(['35', '35']);
    expect(t.controle.registros.has('b1')).toBe(false); // acompanhar não grava nada
  });

  it('(5) a série que o aluno JÁ ajustou à mão preserva o valor; as intocadas seguem vazias, com a sugestão acompanhando', async () => {
    const t = await montar(treino(ws('w'), backOff('b1'), backOff('b2')));
    await t.fazer(1, '42');
    await t.digitarPeso(2, '30');
    await t.tocar('Editar série 1');
    await t.digitarPeso(1, '50');
    expect(t.peso(2)).toBe('30'); // manual: preservado
    expect(t.peso(3)).toBe('');
    expect(t.sugestao(3)).toBe('40'); // intocada: 80% de 50
  });

  it('(5b) o aluno que apaga o campo de uma série deixa-a vazia', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.digitarPeso(2, '');
    await t.digitarPeso(1, '50');
    expect(t.peso(2)).toBe('');
  });

  it('(6) série já feita nunca é reescrita nem desmarcada quando a WS ou a base mudam', async () => {
    const t = await montar(treino(ws('w'), backOff('b1'), backOff('b2')));
    await t.fazer(1, '42');
    await t.fazer(2); // back off 1 feito com a sugestão, 33,5
    expect(t.controle.registros.get('b1')).toMatchObject({ carga: 33.5, concluida: true });
    const antes = t.controle.gravacoes.length;
    await t.tocar('Editar série 1');
    await t.digitarPeso(1, '50');
    await t.digitarBase('60');
    expect(t.controle.registros.get('b1')).toMatchObject({ carga: 33.5, concluida: true });
    expect(t.controle.gravacoes.slice(antes).map((g) => g.serieUid)).toEqual(['w']); // só a WS que o aluno editou foi gravada
    expect(t.sugestao(3)).toBe('40'); // a intocada segue a WS (80% de 50)
  });

  it('(7) mudar a base do dia: a WS NÃO registrada e o Back off sobre a base acompanham; com a WS registrada, só a base muda', async () => {
    const a = await montar(treino(ws('w'), backOff('b1')));
    await a.digitarBase('45');
    expect([a.sugestao(1), a.sugestao(2)]).toEqual(['45', '36']);

    const b = await montar(treino(ws('w'), backOff('b1')));
    await b.fazer(1); // WS registrada em 40 (a sugestão)
    await b.digitarBase('45');
    expect(b.controle.base()).toBe(45);
    expect(b.controle.registros.get('w')).toMatchObject({ carga: 40 }); // a WS registrada não se mexe
    expect(b.sugestao(2)).toBe('32'); // e o Back off que sai dela também não
  });

  it('(8) exercício SEM base nem histórico: nada é sugerido; a primeira carga vem do aluno', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), null, null);
    expect([t.peso(1), t.peso(2)]).toEqual(['', '']);
    expect([t.sugestao(1), t.sugestao(2)]).toEqual([null, null]);
    await t.fazer(1, '42');
    expect(t.controle.gravacoes.at(-1)).toMatchObject({ serieUid: 'w', dados: { carga: 42, concluida: true } });
    expect(t.sugestao(2)).toBe('33,5');
  });

  it('(8b) sem a base do dia mas com a última vez: a caixa da base fica vazia (a última carga apagada dentro) e as sugestões saem dela', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), null, { carga: 36, repeticoes: 6, data: '2026-10-23' });
    expect(t.caixaDaBase()).toBe(''); // D1: a última vez nunca vira valor numa caixa
    expect([t.peso(1), t.peso(2)]).toEqual(['', '']);
    expect([t.sugestao(1), t.sugestao(2)]).toEqual(['36,5', '29']); // meta 3 a 6 batida em 6: +0,5 kg; 80% de 36 = 28,8 → 29
    await t.digitarBase('40');
    expect(t.sugestao(2)).toBe('32');
  });

  it('(9) % da WS: a WS digitada sem ✓ não vale; registrada, vale como está (e o campo continua editável)', async () => {
    const t = await montar(treino(ws('w'), emPercentual('m')));
    await t.digitarPeso(1, '42');
    expect(t.sugestao(2)).toBe('40');
    await t.fazer(1);
    expect(t.sugestao(2)).toBe('42');
    await t.digitarPeso(2, '41');
    expect(t.peso(2)).toBe('41');
  });

  it('(9d) NENHUMA: a caixa começa vazia e não segue nada', async () => {
    const t = await montar(treino(nenhuma('a'), ws('w')));
    expect(t.peso(1)).toBe('');
    await t.digitarBase('45');
    expect(t.peso(1)).toBe('');
    expect(t.sugestao(1)).toBeNull();
  });

  it('(10) trocar de tela e voltar: o digitado sem ✓ fica (rascunho do aparelho), o registrado e a base também', async () => {
    const t = await montar(treino(ws('w'), backOff('b1'), backOff('b2')));
    await t.digitarBase('44');
    await t.digitarPeso(1, '42'); // só digitado
    await t.digitarPeso(3, '30'); // só digitado
    await t.fazer(2); // back off 1 registrado com a sugestão (80% de 44 = 35,2 → 35)
    await t.remontar();
    expect(t.peso(1)).toBe('42'); // o digitado sem ✓ voltou do rascunho
    expect(t.controle.registros.get('b1')).toMatchObject({ carga: 35, concluida: true });
    expect(t.peso(3)).toBe('30');
    expect(t.controle.base()).toBe(44);
    expect(t.controle.gravacoes.map((g) => g.serieUid)).toEqual(['b1']); // o rascunho nunca vira registro sem o ✓
  });

  it('o corpo gravado é exatamente o que o aluno digitou ou a sugestão do campo: nada mais é inventado', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42', '5');
    await t.fazer(2, undefined, '8');
    expect(t.controle.gravacoes).toEqual([
      { serieUid: 'w', dados: { carga: 42, repeticoes: 5, concluida: true } },
      { serieUid: 'b1', dados: { carga: 33.5, repeticoes: 8, concluida: true } },
    ]);
  });
});

describe('sem − e + na linha da série (D17, 01/12): o aluno digita; o −/+ fica só na carga de trabalho', () => {
  /** Botões de passo da tela pelo nome ("Aumentar 0,5 kg em carga da série 1", "Aumentar 1 placa na série 1"). */
  const passos = (t: { arvore: Arvore }, nome: RegExp) =>
    t.arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && nome.test(x.props.accessibilityLabel) && typeof x.props.onPress === 'function');

  it('nenhuma série tem −/+ (aquecimento, feeder, WS, back off); a carga de trabalho mantém os dela', async () => {
    const t = await montar(treino(nenhuma('a'), emPercentual('f'), ws('w'), backOff('b1')));
    // Uma série aberta por vez: abre cada uma e confere que o campo está lá e não tem −/+.
    for (const n of [1, 2, 3, 4]) {
      t.abrir(n);
      expect(t.peso(n)).toBe('');
      expect(passos(t, /em carga da série|placa na série/)).toHaveLength(0);
    }
    expect(passos(t, /^(Aumentar|Diminuir) 0,5 kg em carga de trabalho$/)).toHaveLength(2);
  });

  it('carga de trabalho: toque comum soma um passo; segurar 700 ms soma 1 + 4 e só grava no fim', async () => {
    jest.useFakeTimers();
    try {
      const t = await montar(treino(ws('w')), 40);
      const mais = () => t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Aumentar 0,5 kg em carga de trabalho' && typeof x.props.onPressIn === 'function')[0]!;
      await Renderer.act(async () => mais().props.onPressIn());
      await Renderer.act(async () => mais().props.onPressOut());
      await Renderer.act(async () => mais().props.onPress());
      expect(t.caixaDaBase()).toBe('40,5');
      expect(t.controle.base()).toBe(40.5);
      await Renderer.act(async () => mais().props.onPressIn());
      await Renderer.act(async () => { jest.advanceTimersByTime(700); });
      expect(t.caixaDaBase()).toBe('43'); // 40,5 + 0,5 × (1 + 4)
      expect(t.controle.base()).toBe(40.5); // nada gravado durante o segurar
      await Renderer.act(async () => mais().props.onPressOut());
      await Renderer.act(async () => mais().props.onPress());
      expect(t.controle.base()).toBe(43);
      // Teclado e leitor de tela: só o onPress (sem onPressIn) soma um passo.
      await Renderer.act(async () => mais().props.onPress());
      expect(t.caixaDaBase()).toBe('43,5');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('B1 · gravação ASSÍNCRONA (como no app): o que a caixa mostra entre a digitação e o fim da gravação', () => {
  // No app, `useSessaoDoDia.registrar` faz `void aluno.registrar(...)`, que espera o repositório e recarrega os registros,
  // e `salvarCargaDeTrabalho` faz `setCargas(await ...)`: o valor novo chega à tela DEPOIS da digitação. Estes testes
  // seguram essa chegada (`adiar`/`liberar`/`liberarUm`) e leem a caixa e a dica no meio.
  //
  // Corrigido (B1): antes, com valor já gravado, a caixa mostrava o gravado antigo até a gravação terminar e a tecla
  // seguinte era somada a ele. Agora a tela guarda o valor digitado como pendente (`dominio/valorPendente`).
  it('(3-assíncrono) editar a WS já registrada: a caixa mostra o que foi digitado; o Back off só acompanha quando a gravação chega', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    t.adiar();
    await t.digitarPeso(1, '50');
    expect(t.peso(1)).toBe('50');
    expect(t.sugestaoDaFechada(2)).toBe('33,5'); // o Back off ainda não viu a WS nova (a conta usa só o gravado)
    expect(t.controle.gravacoes.at(-1)).toMatchObject({ serieUid: 'w', dados: { carga: 50, concluida: true } });
    await t.liberar();
    expect(t.peso(1)).toBe('50');
    expect(t.sugestaoDaFechada(2)).toBe('40');
  });

  it('(3-assíncrono-b) duas teclas seguidas antes de a gravação terminar: grava 50, nunca 420', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    t.adiar();
    await t.digitarPeso(1, '5'); // 1ª tecla: o aluno apagou o "42" e digitou "5"
    expect(t.peso(1)).toBe('5');
    await t.digitarPeso(1, `${t.peso(1)}0`); // 2ª tecla: o teclado acrescenta ao que está na caixa
    expect(t.peso(1)).toBe('50');
    expect(t.controle.gravacoes.map((g) => g.dados.carga)).toEqual([42, 5, 50]);
    await t.liberar();
    expect(t.peso(1)).toBe('50');
    expect(t.controle.registros.get('w')?.carga).toBe(50);
    expect(t.controle.registros.get('w')?.concluida).toBe(true); // continua feita: digitar não desmarca
  });

  it('(3-assíncrono-c) "5" e "0" com as gravações chegando uma a uma: o eco do "5" não volta para a caixa', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    t.adiar();
    await t.digitarPeso(1, '5');
    await t.digitarPeso(1, `${t.peso(1)}0`);
    await t.liberarUm(); // chega a gravação do "5"
    expect(t.peso(1)).toBe('50');
    expect(t.sugestaoDaFechada(2)).toBe('4'); // o Back off acompanha o gravado (80% de 5 = 4), como antes
    await t.liberarUm(); // chega a do "50"
    expect(t.peso(1)).toBe('50');
    expect(t.sugestaoDaFechada(2)).toBe('40');
    expect(t.controle.registros.get('w')?.carga).toBe(50);
  });

  it('(3-assíncrono-d) repetições digitadas com a carga ainda em voo: a gravação das reps leva a carga nova, não a antiga', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    t.adiar();
    await t.digitarPeso(1, '50');
    await t.digitarReps(1, '6');
    expect(t.controle.gravacoes.at(-1)?.dados).toEqual({ carga: 50, repeticoes: 6, concluida: true });
    await t.liberar();
    expect(t.peso(1)).toBe('50');
    expect(t.controle.registros.get('w')).toMatchObject({ carga: 50, repeticoes: 6 });
  });

  it('(3-assíncrono-e) o registro muda por fora enquanto há um valor pendente: a caixa segue o de fora', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    await t.fazer(1, '42');
    await t.tocar('Editar série 1');
    t.adiar();
    await t.digitarPeso(1, '50');
    expect(t.peso(1)).toBe('50');
    // Outra gravação (sincronização, outra tela) troca o registro para um valor que este campo nunca mandou.
    t.controle.fila.splice(0);
    const atual = t.controle.registros.get('w')!;
    t.controle.registros.set('w', { ...atual, carga: 47 });
    t.controle.adiar = false;
    await t.digitarBase('41'); // qualquer coisa que redesenhe a tela sem desmontar o cartão
    expect(t.peso(1)).toBe('47');
  });

  it('(7-assíncrono) mudar a base do dia: a caixa da base mostra o digitado; as sugestões mudam quando a gravação chega', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    t.adiar();
    await t.digitarBase('45');
    expect(t.caixaDaBase()).toBe('45');
    expect([t.sugestao(1), t.sugestao(2)]).toEqual(['45', '36']); // N29: recalcula imediatamente a partir de baseNaCaixa
    await t.liberar();
    expect(t.controle.base()).toBe(45);
    expect(t.caixaDaBase()).toBe('45');
    expect([t.sugestao(1), t.sugestao(2)]).toEqual(['45', '36']);
  });

  it('(7-assíncrono-b) base "4" e "5" antes de a gravação chegar: a base fica 45, nunca 405', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    t.adiar();
    await t.digitarBase('4');
    expect(t.caixaDaBase()).toBe('4');
    await t.digitarBase(`${t.caixaDaBase()}5`);
    expect(t.caixaDaBase()).toBe('45');
    await t.liberarUm();
    expect(t.caixaDaBase()).toBe('45');
    await t.liberarUm();
    expect(t.controle.base()).toBe(45);
    expect([t.sugestao(1), t.sugestao(2)]).toEqual(['45', '36']);
  });
});

describe('libras · os botões −/+ da carga de trabalho andam em libras sobre o número da tela (decisão do Gustavo, 04/11)', () => {
  it('em kg: o passo é o arredondamentoKg, no rótulo e na conta (nada mudou)', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), 100, null, undefined, { arredondamentoKg: 2.5 });
    await t.tocarPasso('Aumentar 2,5 kg em carga de trabalho');
    expect(t.caixaDaBase()).toBe('102,5');
    await t.tocarPasso('Diminuir 2,5 kg em carga de trabalho');
    await t.tocarPasso('Diminuir 2,5 kg em carga de trabalho');
    expect(t.caixaDaBase()).toBe('97,5');
    expect(t.sugestao(1)).toBe('97,5'); // a WS sugere a base
  });

  it('em lb com passo de 2,5 kg: o rótulo diz 5 lb e 100 lb + 5 lb = 105 lb na tela, sem 105,5', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), telaParaKg(100, 'lb'), null, undefined, { unidade: 'lb', arredondamentoKg: 2.5 });
    expect(t.caixaDaBase()).toBe('100');
    await t.tocarPasso('Aumentar 5 lb em carga de trabalho');
    expect(t.caixaDaBase()).toBe('105');
    expect(t.controle.base()).toBe(telaParaKg(105, 'lb')); // o guardado continua em kg
    await t.tocarPasso('Diminuir 5 lb em carga de trabalho');
    await t.tocarPasso('Diminuir 5 lb em carga de trabalho');
    expect(t.caixaDaBase()).toBe('95');
  });

  it('em lb, a série recebe o número digitado em libras e grava kg só ao marcar', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), telaParaKg(100, 'lb'), null, undefined, { unidade: 'lb', arredondamentoKg: 2.5 });
    expect(t.peso(1, 'libras')).toBe('');
    await Renderer.act(async () => t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga da série 1, em libras' && typeof x.props.onChangeText === 'function')[0]!.props.onChangeText('110'));
    expect(t.peso(1, 'libras')).toBe('110');
    expect(t.controle.gravacoes).toEqual([]);
    await t.digitarReps(1, '5');
    await t.marcar(1);
    expect(t.controle.gravacoes.at(-1)).toMatchObject({ serieUid: 'w', dados: { carga: telaParaKg(110, 'lb'), concluida: true } });
  });

  it('em lb, passo de 0,5 kg vira 2,5 lb (o mínimo)', async () => {
    const t = await montar(treino(ws('w')), telaParaKg(100, 'lb'), null, undefined, { unidade: 'lb', arredondamentoKg: 0.5 });
    await t.tocarPasso('Aumentar 2,5 lb em carga de trabalho');
    expect(t.caixaDaBase()).toBe('102,5');
  });
});

describe('A8/A9 · o cartão da série diz o que é meta, o que é hoje e de onde sai o peso (a conta não muda)', () => {
  /** Todo texto visível da tela, em ordem, para conferir as frases (os `Text` aninhados viram uma frase só). */
  const textos = (t: Awaited<ReturnType<typeof montar>>): string[] =>
    t.arvore.root.findAll((x) => (x.type as unknown) === 'Text' && (x.parent?.type as unknown) !== 'Text').map((n) => {
      const juntar = (filhos: unknown): string => (Array.isArray(filhos) ? filhos.map(juntar).join('') : typeof filhos === 'string' || typeof filhos === 'number' ? String(filhos) : filhos && typeof filhos === 'object' && 'props' in filhos ? juntar((filhos as { props: { children?: unknown } }).props.children) : '');
      return juntar(n.props.children);
    });

  it('a sugestão fica apagada dentro do campo (sem legenda "sugerido") e na prévia da linha fechada; some quando a série é feita', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    // A série 2 fechada antecipa a sugestão na prévia, com a mesma conta do campo.
    expect(t.linhaFechada(2)!.props.accessibilityLabel).toBe('Série 2, BACK_OFF, cerca de 32 kg · 6 a 8 reps, abrir para registrar');
    expect([t.sugestao(1), t.sugestao(2)]).toEqual(['40', '32']);
    expect(textos(t)).not.toContain('sugerido');
    await t.fazer(1, '42');
    expect(t.sugestao(2)).toBe('33,5');
    expect(textos(t)).not.toContain('sugerido');
    // A série feita é uma linha com "42 kg × 6", sem campo de peso.
    expect(textos(t)).toContain('42 kg × 6');
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga da série 1, em quilos')).toHaveLength(0);
  });

  it('com peso digitado e sem ✓ a WS avisa que as seguintes só acompanham depois de salvar; o Back off não avisa', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    const aviso = 'As séries seguintes usam este peso depois que esta série for salva.';
    expect(textos(t)).not.toContain(aviso);
    await t.digitarPeso(1, '41');
    expect(textos(t).filter((x) => x === aviso)).toHaveLength(1);
    await t.fazer(1);
    expect(textos(t)).not.toContain(aviso);
  });

  it('nenhuma série tem selo "Feita" (a feita é a linha com resumo e ✓ marcado); cada série tem a meta e o ✓ desabilitado diz o que falta só ao leitor de tela (14/12)', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    expect(textos(t)).not.toContain('Feita');
    // A aberta traz a meta no cabeçalho; a fechada, na prévia ("~32 kg · 6 a 8 reps").
    expect(textos(t).filter((x) => x === '3 a 6 reps')).toHaveLength(1);
    expect(textos(t).filter((x) => x === '~32 kg · 6 a 8 reps')).toHaveLength(1);
    expect(textos(t).some((x) => x.startsWith('Digite'))).toBe(false); // a frase visível saiu
    await t.fazer(1, '40');
    expect(textos(t)).not.toContain('Feita');
    expect(textos(t)).toContain('40 kg × 6');
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Editar série 1' && typeof x.props.onPress === 'function').length).toBeGreaterThan(0);
    const check = t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Marcar série 1 como feita' && typeof x.props.onPress === 'function')[0]!;
    expect(check.props.accessibilityState).toMatchObject({ checked: true });
  });

  describe('cartão da série: cinco ajustes do vídeo de uso real (14/12)', () => {
    const porRotulo = (t: { arvore: Arvore }, rotulo: string) => t.arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo && typeof x.props.onPress === 'function');
    const fixa = (uid: string, n: number): Serie => serieDeTeste(uid, { tipo: 'WORKING', repsMin: n, repsMax: n, carga: carga('CARGA_TRABALHO') });
    const soFalha = (uid: string): Serie => serieDeTeste(uid, { tipo: 'WORKING', repsMin: null, repsMax: null, esforco: { rir: 0 }, carga: carga('CARGA_TRABALHO') });

    it('aviso "Meta … atingida!" sem o ícone de alvo', async () => {
      const t = await montar(treino(ws('w')), 40, null, { tipos: [{ codigo: 'WORKING', nome: 'WS', papel: 'TRABALHO' }] } as unknown as Configuracao);
      await t.digitarPeso(1, '40');
      await t.digitarReps(1, '6');
      expect(textos(t).some((x) => x.startsWith('Meta de 6 repetições atingida!'))).toBe(true);
      expect(t.arvore.root.findAll((x) => (x.type as unknown) === 'Icone' && x.props.nome === 'Target')).toHaveLength(0);
    });

    it('a meta fica no cabeçalho, à direita do título e na mesma linha, antes dos campos de peso e reps', async () => {
      const t = await montar(treino(ws('w')));
      const meta = t.arvore.root.findAll((x) => x.props.children === '3 a 6 reps' && x.props.style != null)[0]!;
      const achatar = (estilo: unknown) => Object.assign({}, ...[estilo].flat(Infinity).filter(Boolean)) as { textAlign?: string; flexDirection?: string };
      expect(achatar(meta.props.style).textAlign).toBe('right');
      // O primeiro ancestral em linha é o cabeçalho, e ele tem o título "Série 1": um eixo só.
      let linha = meta.parent;
      while (linha && achatar(linha.props.style).flexDirection !== 'row') linha = linha.parent;
      expect(linha!.findAll((x) => x.props.children === 'Série 1').length).toBeGreaterThan(0);
      // A meta vem antes do campo de peso na ordem da tela.
      const ordem = JSON.stringify(t.arvore.toJSON());
      expect(ordem.indexOf('3 a 6 reps')).toBeLessThan(ordem.indexOf('Carga da série 1, em quilos'));
    });

    it('botões rápidos: faixa = mínimo e máximo, número fixo = um, só "até a falha" = nenhum', async () => {
      const t = await montar(treino(ws('w'), fixa('f', 8), soFalha('x')));
      const chipsDa = (n: number) => t.arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.startsWith('Preencher') && x.props.accessibilityLabel.endsWith(`na série ${n}`) && typeof x.props.onPress === 'function').map((x) => x.props.accessibilityLabel);
      expect(porRotulo(t, 'Preencher 3 repetições na série 1')).toHaveLength(1);
      expect(porRotulo(t, 'Preencher 6 repetições na série 1')).toHaveLength(1);
      // Cada série mostra os chips só aberta: abre a 2 e depois a 3 antes de contar (fechada, a ausência não provaria nada).
      t.abrir(2);
      expect(t.campoDasReps(2)).toBeDefined();
      expect(chipsDa(2)).toEqual(['Preencher 8 repetições na série 2']);
      t.abrir(3);
      expect(t.campoDasReps(3)).toBeDefined();
      expect(chipsDa(3)).toHaveLength(0);
    });

    it('o toque preenche as reps, sem marcar; os chips ficam, com o escolhido (ou o digitado) marcado', async () => {
      const t = await montar(treino(ws('w')), null);
      const ligado = (n: number) => porRotulo(t, `Preencher ${n} repetições na série 1`)[0]!.props['aria-pressed'];
      await t.digitarPeso(1, '40');
      expect(t.habilitado(1)).toBe(true); // só o peso já pode ser marcado (28/12)
      expect([ligado(3), ligado(6)]).toEqual([false, false]);
      await Renderer.act(async () => porRotulo(t, 'Preencher 6 repetições na série 1')[0]!.props.onPress());
      expect(t.controle.rascunhos.get('w')).toMatchObject({ repeticoes: 6 });
      expect(t.controle.gravacoes).toEqual([]); // não marcou
      expect(t.habilitado(1)).toBe(true);
      expect([ligado(3), ligado(6)]).toEqual([false, true]);
      expect(porRotulo(t, 'Preencher 6 repetições na série 1')[0]!.props['aria-pressed']).toBe(true);
      await t.digitarReps(1, '3'); // digitar o número de um chip também o marca
      expect([ligado(3), ligado(6)]).toEqual([true, false]);
      await t.digitarReps(1, '6');
      await t.marcar(1);
      expect(t.controle.registros.get('w')).toMatchObject({ carga: 40, repeticoes: 6, concluida: true });
    });

    it('chips no rodapé da série aberta ("3 reps"/"6 reps"), sempre à mostra; o campo de reps tem o sufixo "reps" e o placeholder nunca é a palavra', async () => {
      const t = await montar(treino(ws('w'), fixa('f', 8), soFalha('x')), null);
      const rodape = (n: number) => t.arvore.root.findAll((x) => x.props.testID === `rodape-da-serie-${n}`)[0];
      // As frases visíveis dentro do nó (o número vai num `Text` aninhado, em mono: "3" + " reps" = "3 reps").
      const juntar = (filhos: unknown): string => (Array.isArray(filhos) ? filhos.map(juntar).join('') : typeof filhos === 'string' || typeof filhos === 'number' ? String(filhos) : filhos && typeof filhos === 'object' && 'props' in filhos ? juntar((filhos as { props: { children?: unknown } }).props.children) : '');
      const dentroDeTexto = (x: ReactTestInstance): boolean => !!x.parent && ((x.parent.type as unknown) === 'Text' || dentroDeTexto(x.parent));
      const textosNo = (no: ReactTestInstance) => no.findAll((x) => (x.type as unknown) === 'Text' && !dentroDeTexto(x)).map((x) => juntar(x.props.children));
      const campoDeReps = (n: number) => t.arvore.root.findAll((x) => x.props.rotuloAcessivel === `Repetições da série ${n}` && x.props.sufixo !== undefined)[0]!;
      expect(textosNo(rodape(1)!)).toEqual(['3 reps', '6 reps']);
      expect(rodape(1)!.findAll((x) => x.props.accessibilityLabel === 'Preencher 3 repetições na série 1')).not.toHaveLength(0);
      expect(campoDeReps(1).props.sufixo).toBe('reps');
      expect(t.campoDasReps(1).props.placeholder).toBe('—'); // sem sugestão de reps: o traço
      expect(textosNo(t.arvore.root).filter((x) => x === 'sugerido')).toHaveLength(0);
      t.abrir(2);
      expect(textosNo(rodape(2)!)).toEqual(['8 reps']);
      t.abrir(3);
      expect(t.campoDasReps(3).props.placeholder).toBe('—');
      // Só "até a falha" e sem registro anterior: nada para o rodapé.
      expect(rodape(3)).toBeUndefined();
      t.abrir(1);
      await t.digitarReps(1, '5');
      expect(textosNo(rodape(1)!)).toEqual(['3 reps', '6 reps']); // preencher não tira os chips
      expect(t.campoDasReps(1).props.value).toBe('5');
    });

    it('o campo de reps não vem preenchido sozinho', async () => {
      const t = await montar(treino(ws('w')));
      expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Repetições da série 1' && typeof x.props.onChangeText === 'function')[0]!.props.value).toBe('');
    });

    it('Editar e Salvar: a série continua feita, com os valores novos (e o ✓ some durante a edição)', async () => {
      const t = await montar(treino(ws('w')));
      await t.fazer(1, '42', '6');
      await t.tocar('Editar série 1');
      expect(t.arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.startsWith('Marcar série 1 como feita'))).toHaveLength(0);
      await t.digitarPeso(1, '50');
      await t.digitarReps(1, '5');
      await t.tocar('Salvar série 1');
      expect(t.controle.registros.get('w')).toMatchObject({ carga: 50, repeticoes: 5, concluida: true });
      expect(t.controle.gravacoes.every((g) => g.dados.concluida)).toBe(true); // nada desmarcou
      expect(textos(t)).toContain('50 kg × 5');
      // Desmarcar continua com o cartão fechado, pelo ✓ verde.
      await t.marcar(1);
      expect(t.controle.registros.get('w')).toMatchObject({ carga: 50, repeticoes: 5, concluida: false });
    });

    it('Editar e Cancelar: a série continua feita, com os valores de antes', async () => {
      const t = await montar(treino(ws('w')));
      await t.fazer(1, '42', '6');
      await t.tocar('Editar série 1');
      await t.digitarPeso(1, '50');
      await t.digitarReps(1, '5');
      await t.tocar('Cancelar edição da série 1');
      expect(t.controle.registros.get('w')).toMatchObject({ carga: 42, repeticoes: 6, concluida: true });
      expect(t.controle.gravacoes.every((g) => g.dados.concluida)).toBe(true);
      expect(textos(t)).toContain('42 kg × 6');
    });

    it('Cancelar sem mudar nada não grava', async () => {
      const t = await montar(treino(ws('w')));
      await t.fazer(1, '42', '6');
      const antes = t.controle.gravacoes.length;
      await t.tocar('Editar série 1');
      await t.tocar('Cancelar edição da série 1');
      expect(t.controle.gravacoes).toHaveLength(antes);
    });

    it('Salvar aceita só o peso (28/12); com os dois vazios fica desabilitado, com o motivo no nome', async () => {
      const t = await montar(treino(ws('w')));
      await t.fazer(1, '42', '6');
      await t.tocar('Editar série 1');
      await t.digitarReps(1, '');
      expect(porRotulo(t, 'Salvar série 1')[0]!.props.accessibilityState.disabled).toBe(false);
      await t.digitarPeso(1, '');
      const salvar = t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Salvar série 1: digite o peso ou as repetições' && typeof x.props.onPress === 'function')[0]!;
      expect(salvar.props.accessibilityState.disabled).toBe(true);
    });

    it('✓ desabilitado: o motivo vai no nome acessível, não na tela', async () => {
      const t = await montar(treino(ws('w')), null);
      const check = t.arvore.root.findAll((x) => x.props.accessibilityLabel?.startsWith?.('Marcar série 1 como feita: digite') && typeof x.props.onPress === 'function')[0]!;
      expect(check.props.accessibilityState).toMatchObject({ disabled: true, checked: false });
      expect(textos(t).some((x) => x.startsWith('Digite'))).toBe(false);
    });
  });

  it('observação da série aparece no recado "Do seu treinador", nunca como "Alvo extra"', async () => {
    const comObservacao = serieDeTeste('o', { tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: carga('CARGA_TRABALHO'), alvoExtra: 'Segure 2 s embaixo' });
    const t = await montar(treino(comObservacao));
    expect(textos(t)).toContain('Do seu treinador');
    expect(textos(t)).toContain('Segure 2 s embaixo');
    expect(textos(t).some((x) => x.includes('Alvo extra'))).toBe(false);
    // Feita, a série fecha numa linha, mas o começo do recado continua à vista (30/12).
    await t.digitarPeso(1, '40');
    await t.digitarReps(1, '5');
    await t.marcar(1);
    expect(textos(t)).not.toContain('Do seu treinador');
    expect(textos(t)).toContain('Segure 2 s embaixo');
  });

  it('a carga de trabalho de hoje explica no "?" que é o ponto de partida e que a WS registrada passa a valer', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')));
    expect(textos(t)).toContain('Sem registro anterior');
    await t.tocar('O que é a carga de trabalho de hoje');
    expect(textos(t)).toContain('É o ponto de partida do dia.');
    expect(textos(t)).toContain('Depois que você registrar a WS nesta sessão (marcando a série como feita), as séries em "% da WS" passam a sair dela.');
  });
});

describe('N6 · série marcada sem kg avisa que não entra no progresso (D3 e D6 da auditoria do aluno)', () => {
  const comTopSetDeTrabalho = { tipos: [{ codigo: 'TOP_SET', nome: 'Top set', papel: 'TRABALHO' }] } as unknown as Configuracao;
  /** Série feita sem kg só existe no registro antigo (o ✓ de hoje exige o kg): o registro entra direto no aparelho. */
  const feitaSemKg = async (t: Awaited<ReturnType<typeof montar>>, uid: string) => {
    t.controle.registros.set(uid, { id: `r-${uid}`, planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'ex', serieUid: uid, exercicioId: 'x', trabalho: false, data: DATA, carga: null, repeticoes: 5, concluida: true, observacao: null, etapas: null, referenciaCarga: null, referenciaOrigem: null, alteradoEm: '2026-10-30T12:00:00.000Z', situacao: 'LOCAL', motivo: null });
    await t.digitarBase('1'); // redesenha
  };

  it('kg vazio numa série feita de exercício com carga: o aviso aparece junto da série', async () => {
    const t = await montar(treino(ws('w')), null);
    expect(t.avisoSemCarga()).toBe(false);
    await feitaSemKg(t, 'w');
    expect(t.avisoSemCarga()).toBe(true);
  });

  it('Top set que a metodologia marca como TRABALHO também avisa; sem essa marca da metodologia, não', async () => {
    const a = await montar(treino(ws('w'), topSet('t')), null, null, comTopSetDeTrabalho);
    await feitaSemKg(a, 't');
    expect(a.avisoSemCarga()).toBe(true);
    const b = await montar(treino(ws('w'), topSet('t')), null);
    await feitaSemKg(b, 't');
    expect(b.avisoSemCarga()).toBe(false);
  });

  it('kg sem reps: o ✓ marca sem inventar repetição (28/12)', async () => {
    const t = await montar(treino(ws('w')), null);
    await t.digitarPeso(1, '40');
    await t.marcar(1);
    expect(t.controle.gravacoes).toEqual([{ serieUid: 'w', dados: { carga: 40, repeticoes: null, concluida: true } }]);
    expect(t.avisoSemCarga()).toBe(false);
  });

  it('exercício sem carga (peso do corpo): só as reps habilitam o ✓, sem aviso', async () => {
    const t = await montar({ ...treino(ws('w')), unidade: 'nenhuma' }, null);
    await t.digitarReps(1, '12');
    await t.marcar(1);
    expect(t.controle.gravacoes.at(-1)).toMatchObject({ dados: { carga: null, repeticoes: 12, concluida: true } });
    expect(t.avisoSemCarga()).toBe(false);
  });

  it('N29: ao digitar 50 na base do dia, recalcula imediatamente todas as séries (50%, 75%, 100%, 80%)', async () => {
    const ex = treino(
      serieDeTeste('s1', { tipo: 'WARM_UP', carga: carga('PERCENTUAL_WS', 50) }),
      serieDeTeste('s2', { tipo: 'FEEDER', carga: carga('PERCENTUAL_WS', 75) }),
      ws('s3'),
      backOff('s4', 80),
    );
    const t = await montar(ex, null);
    t.adiar();
    await t.digitarBase('50');
    expect(t.caixaDaBase()).toBe('50');
    expect([t.sugestao(1), t.sugestao(2), t.sugestao(3), t.sugestao(4)]).toEqual(['25', '37,5', '50', '40']);
  });

  it('N29: funciona na prévia chamando aoMudarCargaDoDia', async () => {
    const ex = treino(ws('s1'), backOff('s2', 80));
    let baseCapturada: number | null = null;
    let arvore!: Arvore;
    await Renderer.act(async () => {
      arvore = Renderer.create(
        <ExercicioAluno
          previa
          exercicio={ex}
          data={DATA}
          cargaDoDia={null}
          ultima={null}
          registroDe={() => undefined}
          config={CONFIG}
          aoMudarCargaDoDia={(kg) => { baseCapturada = kg; }}
          aoRegistrar={() => undefined}
          chaveDaExecucao={(uid) => `v1|${uid}|${DATA}`}
        />,
      );
    });
    const achar = arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em quilos' && typeof x.props.onChangeText === 'function')[0];
    await Renderer.act(async () => {
      achar.props.onChangeText('50');
    });
    expect(baseCapturada).toBe(50);
  });
});

describe('carga de trabalho de hoje minimizada com registro anterior (pedido de 30/11)', () => {
  const ULTIMA: UltimaCarga = { carga: 70, repeticoes: 6, data: '2026-10-23' };
  /** Todo o texto da tela numa string (os números vão num `Text` aninhado, em mono). */
  const textosDe = (t: Awaited<ReturnType<typeof montar>>) => {
    const juntar = (n: unknown): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(juntar).join('') : n && typeof n === 'object' && 'children' in n ? juntar((n as { children: unknown }).children) : '');
    return juntar(t.arvore.toJSON());
  };

  it('a linha minimizada tem o botão visível "Alterar" e tocar nela abre o stepper direto', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), null, ULTIMA, undefined, { minimizada: true });
    expect(textosDe(t)).toContain('Alterar');
    await Renderer.act(async () => t.linhaMinimizada()!.props.onPress());
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em quilos' && typeof x.props.onChangeText === 'function').length).toBeGreaterThan(0);
  });

  it('com registro anterior abre numa linha só, com o valor da última vez, e o botão diz o valor e expande', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), null, ULTIMA, undefined, { minimizada: true });
    const linha = t.linhaMinimizada()!;
    expect(linha.props.accessibilityLabel).toBe('Carga de trabalho de hoje, 70 quilos, igual a 23 de outubro, expandir para alterar');
    expect(linha.props['aria-expanded']).toBe(false);
    expect(textosDe(t)).toContain('igual a 23/10');
    // O valor que vale é o da última vez: o Back off (80%) sai dele.
    expect(t.sugestao(2)).toBe('56');
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em quilos')).toHaveLength(0);
    await t.expandirBase();
    expect(t.linhaMinimizada()).toBeUndefined();
    expect(t.caixaDaBase()).toBe('');
  });

  it('sem registro anterior abre aberta e também minimiza; minimizada diz "Sem registro anterior"', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), null, null, undefined, { minimizada: true });
    expect(t.linhaMinimizada()).toBeUndefined();
    expect(t.caixaDaBase()).toBe('');
    await t.tocar('Minimizar a carga de trabalho de hoje');
    expect(t.linhaMinimizada()!.props.accessibilityLabel).toBe('Carga de trabalho de hoje, sem valor, sem registro anterior, expandir para alterar');
    expect(textosDe(t)).toContain('Sem registro anterior');
    await t.expandirBase();
    expect(t.caixaDaBase()).toBe('');
  });

  it('mudou a carga: fica aberta até minimizar, e a linha mostra o valor novo e "alterado hoje" (em libras também)', async () => {
    const t = await montar(treino(ws('w'), backOff('b1')), null, ULTIMA, undefined, { minimizada: true });
    await t.expandirBase();
    await t.digitarBase('75');
    expect(t.linhaMinimizada()).toBeUndefined();
    await t.tocar('Minimizar a carga de trabalho de hoje');
    expect(t.linhaMinimizada()!.props.accessibilityLabel).toBe('Carga de trabalho de hoje, 75 quilos, alterado hoje, expandir para alterar');
    expect(textosDe(t)).toContain('alterado hoje');

    const lb = await montar(treino(ws('w'), backOff('b1')), null, ULTIMA, undefined, { minimizada: true, unidade: 'lb' });
    expect(lb.linhaMinimizada()!.props.accessibilityLabel).toBe('Carga de trabalho de hoje, 154,3 libras, igual a 23 de outubro, expandir para alterar');
  });
});

describe('Placas (máquina sem o peso escrito): o ✓ grava placas × peso em kg com as placas e o peso da placa', () => {
  beforeEach(() => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: 5 };
    mockDefinir.mockClear();
  });
  afterEach(() => {
    mockPlacas = { emPlacas: false, pesoDaPlacaKg: null };
  });
  const texto = (t: { arvore: Arvore }) => JSON.stringify(t.arvore.toJSON());
  const campoDasPlacas = (t: { arvore: Arvore }, n: number) => {
    abrirSerie(t.arvore, n);
    return t.arvore.root.findAll((x) => x.props.accessibilityLabel === `Placas da série ${n}` && typeof x.props.onChangeText === 'function')[0]!;
  };

  it('a sugestão em kg vira placas apagadas no campo; o ✓ grava a carga em kg, as placas e o peso da placa', async () => {
    const t = await montar(treino(ws('w')));
    expect(campoDasPlacas(t, 1).props.placeholder).toBe('8'); // base 40 kg ÷ placa de 5 kg
    await t.digitarReps(1, '6');
    await t.marcar(1);
    expect(t.controle.gravacoes.at(-1)?.dados).toMatchObject({ carga: 40, placas: 8, pesoDaPlacaKg: 5, repeticoes: 6, concluida: true });
    expect(texto(t)).toContain('8 placas × 6');
  });

  it('placas digitadas vão para o rascunho com a conta em kg; fora da faixa, o erro aparece e o ✓ trava', async () => {
    const t = await montar(treino(ws('w')));
    await Renderer.act(async () => campoDasPlacas(t, 1).props.onChangeText('7'));
    expect(t.controle.rascunhos.get('w')).toMatchObject({ placas: 7, carga: 35 });
    await Renderer.act(async () => campoDasPlacas(t, 1).props.onChangeText('60'));
    await t.digitarReps(1, '6');
    expect(texto(t)).toContain('Use de 1 a 50 placas.');
    expect(t.habilitado(1)).toBe(false);
  });

  it('desmarcar mantém as placas digitadas', async () => {
    const t = await montar(treino(ws('w')));
    await Renderer.act(async () => campoDasPlacas(t, 1).props.onChangeText('9'));
    expect(t.controle.rascunhos.get('w')).toMatchObject({ placas: 9, carga: 45 });
    await t.digitarReps(1, '5');
    await t.marcar(1);
    await t.marcar(1);
    expect(t.controle.gravacoes.at(-1)?.dados).toMatchObject({ carga: 45, placas: 9, pesoDaPlacaKg: 5, concluida: false });
  });

  it('editar a série feita em placas: apagar e digitar de novo continua em placas, com o peso do registro', async () => {
    const t = await montar(treino(ws('w')));
    await t.digitarReps(1, '6');
    await t.marcar(1);
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: 10 }; // o peso mudou depois do registro: a edição mantém o dele (5 kg)
    await t.tocar('Editar série 1');
    await Renderer.act(async () => campoDasPlacas(t, 1).props.onChangeText(''));
    expect(campoDasPlacas(t, 1)).toBeDefined();
    await Renderer.act(async () => campoDasPlacas(t, 1).props.onChangeText('7'));
    expect(t.controle.gravacoes.at(-1)?.dados).toMatchObject({ carga: 35, placas: 7, pesoDaPlacaKg: 5, concluida: true });
  });

  /** Só os textos da tela numa string (o número vai num Text aninhado, em mono). */
  const plano = (t: { arvore: { toJSON: () => unknown } }): string => {
    const folhas: string[] = [];
    const visita = (n: unknown): void => { if (typeof n === 'string') folhas.push(n); else if (n && typeof n === 'object') ((n as { children?: unknown[] }).children ?? []).forEach(visita); };
    visita(t.arvore.toJSON());
    return folhas.join('');
  };

  it('sem peso informado: aviso da primeira vez com "Informar peso da placa"; a conta usa 5 kg', async () => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: null };
    const t = await montar(treino(ws('w')));
    // Hotfix de 18/12: o aviso mora no cartão da carga de trabalho (linha neutra + botão), não mais na lista de séries.
    expect(plano(t)).toContain('placa sem peso informado: conta como 5 kg');
    expect(plano(t)).not.toContain('O progresso compara a mesma máquina.');
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Informar o peso da placa de Remada').length).toBeGreaterThan(0);
    await t.digitarReps(1, '6');
    await t.marcar(1);
    expect(t.controle.gravacoes.at(-1)?.dados).toMatchObject({ carga: 40, placas: 8, pesoDaPlacaKg: 5 });
  });

  it('sem cartão da carga de trabalho (carga fixa), o aviso do peso segue na lista de séries', async () => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: null };
    const fixa = serieDeTeste('f', { tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: { modo: 'CARGA_FIXA', valorKg: 40 } });
    const t = await montar(treino(fixa));
    expect(plano(t)).toContain('O progresso compara a mesma máquina.');
    expect(plano(t)).not.toContain('placa sem peso informado: conta como 5 kg');
  });

  it('"Ver como o aluno": com a escolha do aluno em placas a prévia mostra placas, sem o seletor kg | Placas', async () => {
    const ex = treino(ws('s1'), backOff('s2', 80));
    let arvore!: Arvore;
    await Renderer.act(async () => {
      arvore = Renderer.create(
        <ExercicioAluno previa placasDaPrevia={{ emPlacas: true, pesoDaPlacaKg: 5 }} exercicio={ex} data={DATA} cargaDoDia={50} ultima={null}
          registroDe={() => undefined} config={CONFIG} aoMudarCargaDoDia={() => undefined} aoRegistrar={() => undefined}
          chaveDaExecucao={(uid) => `v1|${uid}|${DATA}`} />,
      );
    });
    const folhas: string[] = [];
    const visita = (n: unknown): void => { if (typeof n === 'string') folhas.push(n); else if (n && typeof n === 'object') ((n as { children?: unknown[] }).children ?? []).forEach(visita); };
    visita(arvore.toJSON());
    expect(folhas.join('')).toContain('10');
    expect(arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em placas').length).toBeGreaterThan(0);
    expect(arvore.root.findAll((x) => x.props.accessibilityLabel === 'Modo Placas').length).toBe(0);
  });

  it('trocar para kg pede a mudança; a série já feita em placas continua mostrando as placas', async () => {
    const t = await montar(treino(ws('w'), ws('w2')));
    await t.digitarReps(1, '6');
    await t.marcar(1);
    await t.tocar('Modo kg');
    expect(mockDefinir).toHaveBeenCalledWith({ emPlacas: false });
    mockPlacas = { emPlacas: false, pesoDaPlacaKg: 5 };
    await t.remontar();
    expect(texto(t)).toContain('8 placas × 6');
    expect(t.peso(2)).toBe(''); // a série 2, ainda não feita, volta ao campo em kg
  });
});

describe('Placas só em máquina (D20) e carga de trabalho em placas (D21)', () => {
  beforeEach(() => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: 5 };
  });
  afterEach(() => {
    mockPlacas = { emPlacas: false, pesoDaPlacaKg: null };
  });
  const ROTULO_DA_BASE = 'Carga de trabalho de hoje, em placas';
  const campoDaBase = (t: { arvore: Arvore }) =>
    t.arvore.root.findAll((x) => x.props.accessibilityLabel === ROTULO_DA_BASE && typeof x.props.onChangeText === 'function')[0]!;
  const campoDasPlacas = (t: { arvore: Arvore }, n: number) => {
    abrirSerie(t.arvore, n);
    return t.arvore.root.findAll((x) => x.props.accessibilityLabel === `Placas da série ${n}` && typeof x.props.onChangeText === 'function')[0]!;
  };
  const ULTIMA_62: UltimaCarga = { carga: 62.5, repeticoes: 6, data: '2026-10-23' };
  const texto = (t: { arvore: Arvore }) => JSON.stringify(t.arvore.toJSON());

  it('fora da máquina a escolha guardada em placas não vale: sem seletor, tudo em kg', async () => {
    const t = await montar(exercicioDeTeste('ex', { exercicioId: 'x', nome: 'Supino', modalidade: 'LIVRE', series: [ws('w'), backOff('b')] }), 40);
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Modo Placas').length).toBe(0);
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em quilos' && typeof x.props.onChangeText === 'function').length).toBeGreaterThan(0);
    expect(t.arvore.root.findAll((x) => x.props.accessibilityLabel === ROTULO_DA_BASE).length).toBe(0);
    expect(t.sugestao(1)).toBe('40');
    await t.digitarReps(1, '6');
    await t.marcar(1);
    const dados = t.controle.gravacoes.at(-1)?.dados;
    expect(dados?.carga).toBe(40);
    expect(dados?.placas ?? null).toBeNull();
  });

  it('base gravada em 62,5 kg aparece como 13 placas e nada grava sem o aluno mexer (foco, blur, remontar)', async () => {
    const t = await montar(treino(ws('w'), backOff('b')), 62.5);
    expect(campoDaBase(t).props.value).toBe('13');
    await Renderer.act(async () => {
      campoDaBase(t).props.onFocus?.();
      campoDaBase(t).props.onBlur?.();
    });
    await t.remontar();
    expect(campoDaBase(t).props.value).toBe('13');
    expect(t.controle.base()).toBe(62.5);
    // As séries em % saem dos 62,5 kg: back off de 80% = 50 kg = 10 placas.
    expect(campoDasPlacas(t, 2).props.placeholder).toBe('10');
    expect(t.controle.gravacoes).toHaveLength(0);
    expect(t.controle.rascunhos.size).toBe(0);
  });

  it('base só do último registro (62,5 kg): minimizada diz "13 placas", o campo mostra 13 apagado e nada grava', async () => {
    const t = await montar(treino(ws('w'), backOff('b')), null, ULTIMA_62, undefined, { minimizada: true });
    expect(t.linhaMinimizada()?.props.accessibilityLabel).toBe('Carga de trabalho de hoje, 13 placas, igual a 23 de outubro, expandir para alterar');
    await t.expandirBase();
    expect(campoDaBase(t).props.value).toBe('');
    expect(campoDaBase(t).props.placeholder).toBe('13');
    await Renderer.act(async () => {
      campoDaBase(t).props.onFocus?.();
      campoDaBase(t).props.onBlur?.();
    });
    await t.remontar();
    expect(t.controle.base()).toBeNull();
    expect(campoDasPlacas(t, 2).props.placeholder).toBe('10');
    expect(t.controle.gravacoes).toHaveLength(0);
  });

  it('− e + partem das placas mostradas (13 → 14 = 70 kg; 13 → 12 = 60 kg) e falam em placa', async () => {
    const mais = await montar(treino(ws('w')), 62.5);
    await mais.tocarPasso('Aumentar 1 placa em carga de trabalho');
    expect(mais.controle.base()).toBe(70);
    expect(campoDaBase(mais).props.value).toBe('14');
    const menos = await montar(treino(ws('w')), 62.5);
    await menos.tocarPasso('Diminuir 1 placa em carga de trabalho');
    expect(menos.controle.base()).toBe(60);
  });

  it('digitar 13 grava 65 kg (entrada do aluno); fora de 1 a 50 fica só na caixa com o erro', async () => {
    const t = await montar(treino(ws('w')), 62.5);
    await Renderer.act(async () => campoDaBase(t).props.onChangeText('13'));
    expect(t.controle.base()).toBe(65);
    await Renderer.act(async () => campoDaBase(t).props.onChangeText('51'));
    expect(texto(t)).toContain('Use de 1 a 50 placas.');
    expect(t.controle.base()).toBe(65);
    await Renderer.act(async () => campoDaBase(t).props.onChangeText('12'));
    expect(t.controle.base()).toBe(60);
    expect(texto(t)).not.toContain('Use de 1 a 50 placas.');
  });

  it('com o peso da placa em 7,5 kg: 60 kg são 8 placas e + vai a 67,5 kg', async () => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: 7.5 };
    const t = await montar(treino(ws('w')), 60);
    expect(campoDaBase(t).props.value).toBe('8');
    await t.tocarPasso('Aumentar 1 placa em carga de trabalho');
    expect(t.controle.base()).toBe(67.5);
  });
});

describe('troca do dia (D9): o exercício feito manda', () => {
  it('trocado pela busca, o kg ⇄ placas segue o exercício escolhido, não o do plano', async () => {
    const plano = treino(ws('w'));
    const doDia = exercicioDoDia(plano, { versaoId: 'v1', data: DATA, registros: [], escolhida: 'hack', nomesDaTrocaLivre: { hack: 'Hack fictício' } });
    mockIdsDasPlacas.length = 0;
    await montar(doDia, null);
    expect(mockIdsDasPlacas.at(-1)).toBe('hack');
    expect(mockIdsDasPlacas).not.toContain('x');
  });
});


describe('Carga sugerida nos cartões somente guia', () => {
  const plano = () => treino(emPercentual('f', 70), serieDeTeste('a', { tipo: 'WARM_UP', carga: carga('PERCENTUAL_WS', 50) }), ws('w'));
  it('recalcula imediatamente feeder e aquecimento ao alterar a referência de 100 para 110', async () => {
    const t = await montar(plano(), 100, null, CONFIGURACAO_PADRAO);
    const guias = () => t.arvore.root.findAllByType(LinhaSomenteGuia);
    expect(guias().map((g) => g.props.peso)).toEqual(['70 kg', '50 kg']);
    expect(guias()[0].props.origem).toContain('70%');
    await t.digitarBase('110');
    expect(guias().map((g) => g.props.peso)).toEqual(['77 kg', '55 kg']);
    expect(t.controle.gravacoes).toHaveLength(0);
  });
  // 23/12: cada linha dizia "—" e "Informe a carga de trabalho"; agora a pergunta aparece uma vez, com o campo ali.
  it('sem carga anterior pergunta uma vez só, antes da primeira guia; preencher calcula todas e não marca série', async () => {
    const t = await montar(plano(), null, null, CONFIGURACAO_PADRAO);
    const guias = () => t.arvore.root.findAllByType(LinhaSomenteGuia);
    expect(guias().map((g) => g.props.peso)).toEqual([null, null]);
    const textos = textosDaTela(t.arvore);
    expect(textos.filter((x) => x === PERGUNTA)).toHaveLength(1);
    expect(textos.indexOf(PERGUNTA)).toBeLessThan(textos.indexOf('Série 1'));
    expect(textos).not.toContain('Carga de trabalho de hoje');
    expect(textos).not.toContain('Informe a carga de trabalho');
    expect(guias().flatMap((g) => g.findAll((n) => n.props.children === '—'))).toEqual([]);
    await t.digitarBase('100');
    expect(guias().map((g) => g.props.peso)).toEqual(['70 kg', '50 kg']);
    expect(t.sugestao(3)).toBe('100');
    expect(t.controle.base()).toBe(100);
    expect(t.controle.gravacoes).toHaveLength(0);
    // A pergunta não sai do lugar enquanto o aluno digita.
    expect(textosDaTela(t.arvore).filter((x) => x === PERGUNTA)).toHaveLength(1);
  });
  it('com carga anterior não há pergunta: o bloco fica onde sempre esteve', async () => {
    const t = await montar(plano(), 100, { carga: 100, repeticoes: 5, data: '2026-10-28' }, CONFIGURACAO_PADRAO);
    expect(textosDaTela(t.arvore)).not.toContain(PERGUNTA);
    expect(t.arvore.root.findAllByType(LinhaSomenteGuia).map((g) => g.props.peso)).toEqual(['70 kg', '50 kg']);
  });
  it('guia sem percentual e sem carga fixa: só as repetições, sem traço e sem pergunta', async () => {
    const t = await montar(treino(nenhuma('a'), ws('w')), null, null, CONFIGURACAO_PADRAO);
    const textos = textosDaTela(t.arvore);
    expect(textos).not.toContain(PERGUNTA);
    const [guia] = t.arvore.root.findAllByType(LinhaSomenteGuia);
    expect(guia!.props.peso).toBeNull();
    expect(guia!.findAll((n) => n.props.children === '—')).toEqual([]);
  });
});

const PERGUNTA = 'Qual carga vai usar hoje na série de trabalho?';
const INTERRUPTOR = 'Anotar aquecimento e feeder';
/** Os textos da tela, na ordem em que o aluno os lê. */
function textosDaTela(arvore: Arvore): string[] {
  const saida: string[] = [];
  const visita = (n: unknown): void => {
    if (typeof n === 'string') saida.push(n.replace(/\u00a0/g, ' '));
    else if (Array.isArray(n)) n.forEach(visita);
    else if (n && typeof n === 'object') ((n as { children?: unknown[] }).children ?? []).forEach(visita);
  };
  visita(arvore.toJSON());
  return saida;
}

describe('"Anotar aquecimento e feeder" (23/12)', () => {
  const plano = () => treino(emPercentual('f1', 50), emPercentual('f2', 70), ws('w'));
  const guias = (t: { arvore: Arvore }) => t.arvore.root.findAllByType(LinhaSomenteGuia).map((g) => g.props.serie.uid);
  const interruptores = (t: { arvore: Arvore }) => t.arvore.root.findAll((x) => x.props.accessibilityLabel === INTERRUPTOR && typeof x.props.onCheckedChange === 'function');
  const alternar = (t: { arvore: Arvore }, ligado: boolean) => Renderer.act(async () => interruptores(t)[0]!.props.onCheckedChange(ligado));
  afterEach(() => { mockPlacas = { emPlacas: false, pesoDaPlacaKg: null }; });

  it('desligado: linhas só guia, o interruptor antes da primeira e a série de trabalho aberta', async () => {
    const t = await montar(plano(), 100, null, CONFIGURACAO_PADRAO);
    expect(guias(t)).toEqual(['f1', 'f2']);
    expect(t.linhaFechada(3)).toBeUndefined();
    const textos = textosDaTela(t.arvore);
    expect(textos.filter((x) => x === INTERRUPTOR)).toHaveLength(1);
    expect(textos.indexOf(INTERRUPTOR)).toBeLessThan(textos.indexOf('Série 1'));
    expect(textos.join('')).toContain('0 de 1 série de trabalho feita');
  });

  it('exercício sem aquecimento nem feeder não mostra o interruptor', async () => {
    const t = await montar(treino(ws('w'), backOff('b')), 100, null, CONFIGURACAO_PADRAO);
    expect(interruptores(t)).toEqual([]);
  });

  it('ligar vale na hora: campos com a sugestão apagada, sem nada preenchido, e a série aberta continua a de trabalho', async () => {
    const t = await montar(plano(), 100, null, CONFIGURACAO_PADRAO);
    await alternar(t, true);
    expect(guias(t)).toEqual([]);
    expect(t.linhaFechada(1)).toBeDefined();
    expect(t.linhaFechada(3)).toBeUndefined();
    expect([t.peso(1), t.sugestao(1)]).toEqual(['', '50']);
    expect([t.peso(2), t.sugestao(2)]).toEqual(['', '70']);
    expect(t.controle.gravacoes).toEqual([]);
  });

  it('anota valor diferente da sugestão; a contagem não conta e mudar a carga de trabalho não altera o marcado', async () => {
    const t = await montar(plano(), 100, null, CONFIGURACAO_PADRAO, { anotar: true });
    await t.fazer(1, '40', '3');
    expect(t.controle.gravacoes).toEqual([{ serieUid: 'f1', dados: expect.objectContaining({ carga: 40, repeticoes: 3, concluida: true }) }]);
    expect(textosDaTela(t.arvore).join('')).toContain('0 de 1 série de trabalho feita');
    await t.digitarBase('120');
    expect(t.controle.registros.get('f1')).toMatchObject({ carga: 40, repeticoes: 3 });
    expect(t.sugestao(2)).toBe('84');
    // A carga anotada no feeder nunca vira a referência da série de trabalho.
    expect(t.sugestao(3)).toBe('120');
  });

  it('desligar não apaga: a série marcada segue com o valor feito e só a em branco volta a ser guia', async () => {
    const t = await montar(plano(), 100, null, CONFIGURACAO_PADRAO, { anotar: true });
    await t.fazer(1, '40', '3');
    await alternar(t, false);
    expect(guias(t)).toEqual(['f2']);
    expect(t.arvore.root.findAll((x) => String(x.props.accessibilityLabel).startsWith('Série 1 feita: 40')).length).toBeGreaterThan(0);
    expect(t.controle.registros.get('f1')).toMatchObject({ carga: 40, repeticoes: 3, concluida: true });
  });

  it('em placas: ligado, a sugestão vem apagada em placas e o ✓ grava placas e kg', async () => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: 10 };
    const t = await montar(plano(), 100, null, CONFIGURACAO_PADRAO, { anotar: true });
    t.abrir(1);
    const campo = () => t.arvore.root.findAll((x) => /^(Placas|Carga) da série 1/.test(String(x.props.accessibilityLabel)) && typeof x.props.onChangeText === 'function')[0]!;
    expect([campo().props.value, campo().props.placeholder]).toEqual(['', '5']);
    await Renderer.act(async () => campo().props.onChangeText('4'));
    await t.digitarReps(1, '3');
    await t.marcar(1);
    expect(t.controle.gravacoes.at(-1)).toEqual({ serieUid: 'f1', dados: expect.objectContaining({ placas: 4, carga: 40, pesoDaPlacaKg: 10, repeticoes: 3, concluida: true }) });
  });

  it('"Última vez" com "Repetir" só preenche; sem nada anotado antes não diz "Sem registro anterior"', async () => {
    const seriesDaUltimaVez: AnteriorDoExercicio = { data: '2026-10-23', series: [{ tipo: 'FEEDER', ordem: 1, carga: 60, repeticoes: 3, etapas: null }] };
    const t = await montar(plano(), 100, { carga: 100, repeticoes: 5, data: '2026-10-23' }, CONFIGURACAO_PADRAO, { anotar: true, seriesDaUltimaVez });
    t.abrir(1);
    expect(textosDaTela(t.arvore).join('')).toContain('Última vez: 60 kg × 3');
    await t.tocar('Repetir a última vez na série 1, sem marcar');
    expect(t.peso(1)).toBe('60');
    expect(t.controle.gravacoes).toEqual([]);
    expect(t.controle.rascunhos.get('f1')).toMatchObject({ carga: 60, repeticoes: 3, repetido: true }); // não se salva sozinha
    t.abrir(2);
    expect(textosDaTela(t.arvore).join('')).not.toMatch(/Última vez|Sem registro anterior/);
  });
});

describe('Placas: carga de trabalho e feeders ajustáveis (hotfix de 17/12)', () => {
  beforeEach(() => { mockPlacas = { emPlacas: true, pesoDaPlacaKg: 5 }; });
  afterEach(() => { mockPlacas = { emPlacas: false, pesoDaPlacaKg: null }; });
  const plano = () => treino(emPercentual('f1', 70), emPercentual('f2', 85), ws('w'));
  const guias = (t: { arvore: Arvore }) => t.arvore.root.findAllByType(LinhaSomenteGuia);
  // Só os textos da tela, em ordem (o número fica num Text próprio e o app usa espaço não separável antes da unidade).
  const texto = (t: { arvore: Arvore }) => {
    const folhas: string[] = [];
    const visita = (n: unknown): void => { if (typeof n === 'string') folhas.push(n); else if (n && typeof n === 'object') ((n as { children?: unknown[] }).children ?? []).forEach(visita); };
    visita(t.arvore.toJSON());
    return folhas.join('').replace(/\u00a0/g, ' ');
  };

  it('10 placas (50 kg): os feeders de 70% e 85% dão 7 e 9 placas; a linha diz quanto pesa', async () => {
    const t = await montar(plano(), 50, null, CONFIGURACAO_PADRAO);
    expect(guias(t).map((g) => g.props.peso)).toEqual(['7 placas', '9 placas']);
    expect(texto(t)).toContain('≈ 50 kg (placa de 5 kg)');
  });

  it('sem o peso da placa informado a linha avisa que conta 5 kg', async () => {
    mockPlacas = { emPlacas: true, pesoDaPlacaKg: null };
    const t = await montar(plano(), 50, null, CONFIGURACAO_PADRAO);
    expect(texto(t)).toContain('placa sem peso informado: conta como 5 kg');
  });

  it('sem carga de trabalho o feeder não inventa placa: a pergunta aparece uma vez e calcula os dois', async () => {
    const t = await montar(plano(), null, null, CONFIGURACAO_PADRAO);
    expect(guias(t).map((g) => g.props.peso)).toEqual([null, null]);
    expect(texto(t).split('Qual carga vai usar hoje na série de trabalho?')).toHaveLength(2);
    await Renderer.act(async () => t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em placas' && typeof x.props.onChangeText === 'function')[0]!.props.onChangeText('10'));
    expect(guias(t).map((g) => g.props.peso)).toEqual(['7 placas', '9 placas']);
    expect(t.controle.gravacoes).toHaveLength(0);
  });

  it('ajustar um feeder guarda o valor no rascunho, mostra Ajustado e a carga de trabalho não o sobrescreve', async () => {
    const t = await montar(plano(), 50, null, CONFIGURACAO_PADRAO);
    await Renderer.act(async () => t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Ajustar as placas da série 1' && typeof x.props.onPress === 'function')[0]!.props.onPress());
    await Renderer.act(async () => t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Aumentar 1 placa em placas da série 1' && typeof x.props.onPress === 'function')[0]!.props.onPress());
    expect(t.controle.rascunhos.get('f1')).toMatchObject({ placas: 8, carga: 40 });
    expect(guias(t)[0]!.props).toMatchObject({ peso: '8 placas', ajustado: true });
    await Renderer.act(async () => t.arvore.root.findAll((x) => x.props.accessibilityLabel === 'Carga de trabalho de hoje, em placas' && typeof x.props.onChangeText === 'function')[0]!.props.onChangeText('20'));
    expect(guias(t).map((g) => g.props.peso)).toEqual(['8 placas', '17 placas']);
    expect(t.controle.gravacoes).toHaveLength(0);
  });
});
