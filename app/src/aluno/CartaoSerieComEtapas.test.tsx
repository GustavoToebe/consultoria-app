import { useEffect, useState } from 'react';

import { tecnicaVazia } from '../dominio/editorTreino';
import { carga, serie as serieDeTeste } from '../dominio/exemplosDeTreino.apoioTeste';
import type { SerieCalculada } from '../dominio/cargas';
import { situacaoDaPreenchida } from '../dominio/preenchidas';
import { aplicarRascunho, type RascunhoDaSerie, type RascunhosDeSerie } from '../dominio/rascunhoDaSerie';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { CartaoSerieComEtapas } from './CartaoSerieComEtapas';
import type { DadosSerie } from './ExercicioAluno';

/**
 * Cluster de três blocos com o digitado que se salva sozinho (28/12): o registro gravado por fora do cartão não pode ser
 * apagado pela próxima etapa, e um número corrigido volta a valer. O rascunho junta as mudanças como no `AlunoProvider`.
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

const calculada = {
  serie: serieDeTeste('c1', { carga: carga('CARGA_TRABALHO'), tecnica: { ...tecnicaVazia('CLUSTER'), blocos: [4, 3, 2], pausaSegundos: 15 } }),
  sugestao: 40, sugestaoReps: null, incrementoKg: null, progressao: null, referencia: null, meta: '',
} as SerieCalculada;

/** Fora do React, como o aparelho: `atrasar` segura a chegada do registro à tela até a próxima gravação. */
const aparelho = { registro: undefined as RegistroLocal | undefined, rascunhos: {} as RascunhosDeSerie, atrasar: false, redesenhar: () => undefined as void };
const gravar = (d: DadosSerie) => {
  aparelho.registro = { ...d, id: 'r', situacao: 'LOCAL', motivo: null } as unknown as RegistroLocal;
  aparelho.rascunhos = {};
};
/** O que `salvarPreenchidas` faz: só a completa vira registro. */
const salvarSozinho = () => {
  const r = aparelho.rascunhos.k;
  if (r && situacaoDaPreenchida(r) === 'COMPLETA') gravar(r.gravacao as DadosSerie);
  aparelho.redesenhar();
};

function Cartao() {
  const [registro, setRegistro] = useState<RegistroLocal | undefined>(undefined);
  const [rascunho, setRascunho] = useState<RascunhoDaSerie | null>(null);
  useEffect(() => { Object.assign(aparelho, { redesenhar: () => { setRegistro(aparelho.registro); setRascunho(aparelho.rascunhos.k ?? null); } }); }, []);
  return (
    <CartaoSerieComEtapas calculada={calculada} numero={1} data="2026-12-28" semCarga={false} arredondamentoKg={0.5} descansoNaSerie={false}
      registro={registro} rascunho={rascunho} execucao="v1|c1|2026-12-28" modalidade="MUSCULACAO" ativa
      salvarRascunho={(m) => { aparelho.rascunhos = aplicarRascunho(aparelho.rascunhos, 'k', m, 'em'); setRascunho(aparelho.rascunhos.k ?? null); }}
      aoRegistrar={(d) => { gravar(d); setRascunho(null); if (!aparelho.atrasar) setRegistro(aparelho.registro); }} />
  );
}

let arvore: import('react-test-renderer').ReactTestRenderer;
const achar = (rotulo: string, prop: 'onChangeText' | 'onPress') =>
  arvore.root.findAll((x) => typeof x.props.accessibilityLabel === 'string' && x.props.accessibilityLabel.startsWith(rotulo) && typeof x.props[prop] === 'function')[0]!;
const digitar = (rotulo: string, texto: string) => Renderer.act(async () => achar(rotulo, 'onChangeText').props.onChangeText(texto));
const reps = (n: number, texto: string) => digitar(`Repetições feitas, bloco ${n} da série 1`, texto);
const peso = (n: number, texto: string) => digitar(`Peso, bloco ${n} da série 1`, texto);
const marcar = (n: number) => Renderer.act(async () => achar(`Bloco ${n} feito, série 1`, 'onPress').props.onPress());
const sozinho = () => Renderer.act(async () => salvarSozinho());
const gravadas = () => aparelho.registro?.etapas?.map((e) => [e.posicao, e.repeticoes, e.carga]);

beforeEach(async () => {
  Object.assign(aparelho, { registro: undefined, rascunhos: {}, atrasar: false });
  await Renderer.act(async () => { arvore = Renderer.create(<Cartao />); });
});
afterEach(() => Renderer.act(async () => arvore.unmount()));

it.each([['a tela já tinha o bloco 1 gravado', false], ['o bloco 1 e o salvamento chegaram à tela juntos', true]])('✓ no 1, digitar o 2, salvar sozinho, ✓ no 3: os três ficam (%s)', async (_nome, atrasar) => {
  aparelho.atrasar = atrasar;
  await peso(1, '40');
  await reps(1, '4');
  await marcar(1);
  await reps(2, '3');
  await sozinho();
  aparelho.atrasar = false;
  await reps(3, '2');
  await marcar(3);
  expect(gravadas()).toEqual([[1, 4, 40], [2, 3, 40], [3, 2, 40]]);
});

it('repetições 8,5 corrigidas para 8, e peso corrigido: a etapa volta a se salvar sozinha', async () => {
  await peso(1, '40');
  await reps(1, '8,5');
  await sozinho();
  expect(aparelho.registro).toBeUndefined();
  await reps(1, '8');
  await peso(1, '4x');
  await sozinho();
  expect(aparelho.registro).toBeUndefined();
  await peso(1, '42');
  await sozinho();
  expect(gravadas()).toEqual([[1, 8, 42]]);
});
