/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import type { Fonte } from '../../dominio/painelDoInicio';
import { CartaoNotasNoTreino } from './CartaoNotasNoTreino';

const mockAvisar = jest.fn();
const mockSessoes = jest.fn<Promise<{ sessoes: Partial<SessaoConcluidaDoServidor>[] }>, [string, string, string]>();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/FotoDePerfil', () => ({ IniciaisDePerfil: () => null }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return h(Pressable, { testID: 'ver-todas', accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('../../ui/Estados', () => ({
  MensagemErro: ({ texto, tentarDeNovo }: { texto: string; tentarDeNovo?: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { testID: 'erro', accessibilityLabel: texto, onPress: tentarDeNovo }),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ visivel, titulo, children }: { visivel: boolean; titulo: string; children?: ReactNode }) =>
    visivel ? require('react').createElement(require('react-native').View, { testID: 'folha', accessibilityLabel: titulo }, children) : null,
}));
jest.mock('../treinoConcluido/FolhaTreinoConcluido', () => ({
  FolhaTreinoConcluido: ({ alunoId, sessao, aoFechar }: { alunoId: string; sessao: { id: string } | null; aoFechar: () => void }) =>
    sessao ? require('react').createElement(require('react-native').Pressable, { testID: 'ver-treino', accessibilityLabel: `${alunoId}:${sessao.id}`, onPress: aoFechar }) : null,
}));
jest.mock('../../api/rotas', () => ({ sessoesConcluidasDoAlunoParaTreinador: (...a: [string, string, string]) => mockSessoes(...a) }));
jest.mock('../../ui/erros', () => ({ textoDoErro: () => 'Sem conexão.' }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const HOJE = '2026-11-30';

function aviso(id: string, alunoNome: string, criadoEm: string, extra: Partial<AvisoDeNotaNoTreino> = {}): AvisoDeNotaNoTreino {
  return {
    id, alunoId: `al-${alunoNome}`, alunoNome, exercicioNome: 'Agachamento livre', exercicioUid: `ex-${id}`, sessaoUid: 'sessao-a',
    data: criadoEm.slice(0, 10), criadoEm, vistoEm: null, trecho: 'Senti o joelho.', ...extra,
  };
}
const pronta = (avisos: AvisoDeNotaNoTreino[]): Fonte<AvisosDeNotaNoTreino> => ({ situacao: 'pronta', dados: { avisos } });

function montar(fonte: Fonte<AvisosDeNotaNoTreino>, extra: { tamanho?: TamanhoDoBloco; aoAtualizar?: () => void } = {}) {
  let r!: ReactTestRenderer;
  Renderer.act(() => {
    r = Renderer.create(<CartaoNotasNoTreino fonte={fonte} tamanho={extra.tamanho ?? 2} hoje={HOJE} aoAtualizar={extra.aoAtualizar ?? (() => undefined)} />);
  });
  return r;
}

const textos = (r: ReactTestRenderer) => r.root.findAllByType(require('react-native').Text).map((t) => [t.props.children].flat().join(''));
/** As linhas (o renderer acha o Pressable e o nó nativo com as mesmas props: uma por rótulo). */
function linhas(r: ReactTestRenderer) {
  const vistos = new Set<string>();
  return r.root.findAll((n) => n.props.accessibilityHint === 'Abre o treino com a nota' && typeof n.props.onPress === 'function')
    .filter((n) => !vistos.has(n.props.accessibilityLabel) && !!vistos.add(n.props.accessibilityLabel));
}
const tocar = async (no: ReactTestInstance) => {
  await Renderer.act(async () => {
    no.props.onPress();
    await Promise.resolve();
  });
};

beforeEach(() => {
  mockAvisar.mockReset();
  mockSessoes.mockReset();
});

describe('CartaoNotasNoTreino (bloco Notas para ver)', () => {
  test('uma linha por nota sem "Visto", da mais nova à mais antiga, com aluno, exercício, dia e trecho', () => {
    const r = montar(pronta([
      aviso('b1', 'Bruno', '2026-11-29T12:00:00Z', { exercicioNome: 'Supino reto', trecho: null }),
      aviso('a1', 'Ana', '2026-11-30T12:00:00Z'),
      aviso('a2', 'Ana', '2026-11-28T12:00:00Z', { vistoEm: '2026-11-28T13:00:00Z' }),
    ]));
    expect(linhas(r).map((l) => l.props.accessibilityLabel)).toEqual([
      'Ana, Agachamento livre, hoje: Senti o joelho.. Ver treino',
      'Bruno, Supino reto, ontem. Ver treino',
    ]);
    expect(textos(r)).toEqual(expect.arrayContaining(['Ana', 'Hoje', 'Agachamento livre', '“Senti o joelho.”', 'Bruno', 'Ontem', 'Supino reto']));
    expect(r.root.findAllByProps({ testID: 'ver-todas' })).toHaveLength(0);
  });

  test('vazio: todas vistas ou nenhuma nota', () => {
    expect(textos(montar(pronta([])))).toContain('Nenhuma nota para ver nos últimos 14 dias.');
    expect(textos(montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z', { vistoEm: '2026-11-30T13:00:00Z' })])))).toContain('Nenhuma nota para ver nos últimos 14 dias.');
  });

  test('não carregou: erro com "Tentar de novo"', () => {
    const tentar = jest.fn();
    const erro = montar({ situacao: 'falhou' }, { aoAtualizar: tentar }).root.findByProps({ testID: 'erro' });
    expect(erro.props.accessibilityLabel).toBe('As notas para ver não carregaram.');
    Renderer.act(() => erro.props.onPress());
    expect(tentar).toHaveBeenCalled();
  });

  test('Pequeno mostra 3; "Ver todas (N)" abre a folha com todas; no teto da API o N ganha "+"', () => {
    const muitas = Array.from({ length: 4 }, (_, i) => aviso(`x${i}`, `Aluno${i}`, `2026-11-30T0${i}:00:00Z`));
    const r = montar(pronta(muitas), { tamanho: 1 });
    expect(linhas(r)).toHaveLength(3);
    const ver = r.root.findByProps({ testID: 'ver-todas' });
    expect(ver.props.accessibilityLabel).toBe('Ver todas as 4 notas para ver');
    Renderer.act(() => ver.props.onPress());
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Notas para ver');
    expect(textos(r)).toContain('4 notas para ver · Últimos 14 dias');
    expect(linhas(r)).toHaveLength(4);

    const teto = Array.from({ length: 50 }, (_, i) => aviso(`t${i}`, `Al${i}`, `2026-11-${String(10 + (i % 20)).padStart(2, '0')}T10:00:${String(i).padStart(2, '0')}Z`, { vistoEm: i < 48 ? '2026-11-30T10:00:00Z' : null }));
    expect(textos(montar(pronta(teto)))).toContain('Ver todas (2+)');
  });

  test('tocar busca o treino do dia, abre o "Ver treino" da sessão da nota e, ao fechar, recarrega', async () => {
    const atualizar = jest.fn();
    mockSessoes.mockResolvedValue({ sessoes: [{ id: 's-outra', sessaoUid: 'sessao-b', data: '2026-11-30' }, { id: 's1', sessaoUid: 'sessao-a', data: '2026-11-30' }] });
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z')]), { aoAtualizar: atualizar });
    await tocar(linhas(r)[0]);
    expect(mockSessoes).toHaveBeenCalledWith('al-Ana', '2026-11-30', '2026-11-30');
    const folha = r.root.findByProps({ testID: 'ver-treino' });
    expect(folha.props.accessibilityLabel).toBe('al-Ana:s1');
    Renderer.act(() => folha.props.onPress());
    expect(r.root.findAllByProps({ testID: 'ver-treino' })).toHaveLength(0);
    expect(atualizar).toHaveBeenCalledTimes(1);
  });

  test('treino ainda não salvo: aviso visível e nada abre; erro da API: aviso de perigo', async () => {
    mockSessoes.mockResolvedValueOnce({ sessoes: [] });
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z')]));
    await tocar(linhas(r)[0]);
    expect(mockAvisar).toHaveBeenCalledWith('Esse treino ainda não foi salvo pelo aluno. A nota aparece aqui até ele salvar.', 'atencao');
    expect(r.root.findAllByProps({ testID: 'ver-treino' })).toHaveLength(0);

    mockSessoes.mockRejectedValueOnce(new Error('rede'));
    await tocar(linhas(r)[0]);
    expect(mockAvisar).toHaveBeenLastCalledWith('Sem conexão.', 'perigo');
  });

  test('só o último toque vale: a resposta do toque anterior é descartada', async () => {
    let soltarPrimeiro!: (v: { sessoes: Partial<SessaoConcluidaDoServidor>[] }) => void;
    mockSessoes
      .mockImplementationOnce(() => new Promise((ok) => { soltarPrimeiro = ok; }))
      .mockResolvedValueOnce({ sessoes: [{ id: 's-bruno', sessaoUid: 'sessao-a', data: '2026-11-29' }] });
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('b1', 'Bruno', '2026-11-29T12:00:00Z')]));
    const [ana, bruno] = linhas(r);
    await tocar(ana);
    await tocar(bruno);
    await Renderer.act(async () => {
      soltarPrimeiro({ sessoes: [{ id: 's-ana', sessaoUid: 'sessao-a', data: '2026-11-30' }] });
      await Promise.resolve();
    });
    expect(r.root.findByProps({ testID: 'ver-treino' }).props.accessibilityLabel).toBe('al-Bruno:s-bruno');
  });
});
