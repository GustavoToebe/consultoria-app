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
let mockPodeReagir = true;
const mockMarcar = jest.fn<Promise<void>, [string]>();
const mockDesfazer = jest.fn<Promise<void>, [string]>();
const mockNotas = jest.fn<Promise<{ notas: { sessaoUid: string; exercicioUid: string; data: string; texto: string | null }[] }>, [string, string, string]>();
const mockMarcarTodas = jest.fn<Promise<{ marcadas: number }>, [string[]]>();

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
    return h(Pressable, { testID: rotulo.startsWith('Ver todas') ? 'ver-todas' : `botao-${rotulo}`, accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('../../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto) }));
jest.mock('../../ui/Grade', () => ({ Grade: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../../ui/ChipsDeFiltro', () => ({ ChipsMultiplos: () => null }));
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/PainelConfirmacao', () => ({
  PainelConfirmacao: ({ visivel, aoConfirmar }: { visivel: boolean; aoConfirmar: () => void }) =>
    visivel ? require('react').createElement(require('react-native').Pressable, { testID: 'confirmar-todas', onPress: aoConfirmar }) : null,
}));
jest.mock('../../api/avisosDeNota', () => ({
  marcarNotaVista: (id: string) => mockMarcar(id),
  desfazerNotaVista: (id: string) => mockDesfazer(id),
  marcarNotasVistas: (ids: string[]) => mockMarcarTodas(ids),
}));
jest.mock('../../ui/Estados', () => ({
  MensagemErro: ({ texto, tentarDeNovo }: { texto: string; tentarDeNovo?: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { testID: 'erro', accessibilityLabel: texto, onPress: tentarDeNovo }),
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (p: string) => p !== 'REGISTRO_REAGIR' || mockPodeReagir }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ visivel, titulo, children }: { visivel: boolean; titulo: string; children?: ReactNode }) =>
    visivel ? require('react').createElement(require('react-native').View, { testID: 'folha', accessibilityLabel: titulo }, children) : null,
}));
jest.mock('../treinoConcluido/FolhaTreinoConcluido', () => ({
  FolhaTreinoConcluido: ({ alunoId, sessao, aoFechar }: { alunoId: string; sessao: { id: string } | null; aoFechar: () => void }) =>
    sessao ? require('react').createElement(require('react-native').Pressable, { testID: 'ver-treino', accessibilityLabel: `${alunoId}:${sessao.id}`, onPress: aoFechar }) : null,
}));
jest.mock('../../api/rotas', () => ({
  sessoesConcluidasDoAlunoParaTreinador: (...a: [string, string, string]) => mockSessoes(...a),
  notasDeExercicioDoAlunoParaTreinador: (...a: [string, string, string]) => mockNotas(...a),
}));
jest.mock('../../ui/erros', () => ({ textoDoErro: () => 'Sem conexão.' }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const HOJE = '2026-11-30';

function aviso(id: string, alunoNome: string, criadoEm: string, extra: Partial<AvisoDeNotaNoTreino> = {}): AvisoDeNotaNoTreino {
  return {
    id, alunoId: `al-${alunoNome}`, alunoNome, exercicioNome: 'Agachamento livre', exercicioUid: `ex-${id}`, sessaoUid: 'sessao-a',
    data: criadoEm.slice(0, 10), criadoEm, vistoEm: null, trecho: 'Senti o joelho.', vistoPorNome: null, ...extra,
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
  mockPodeReagir = true;
  mockSessoes.mockReset();
  mockMarcar.mockReset().mockResolvedValue(undefined);
  mockDesfazer.mockReset().mockResolvedValue(undefined);
  mockMarcarTodas.mockReset();
  mockNotas.mockReset();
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
    expect(textos(r)).toEqual(expect.arrayContaining(['Ana', 'Hoje · 09:00', 'Agachamento livre', '“Senti o joelho.”', 'Bruno', 'Ontem · 09:00', 'Supino reto']));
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

  test('dor vai para a frente, com o selo "Dor"; notas do mesmo aluno no mesmo dia viram um cartão só', () => {
    const r = montar(pronta([
      aviso('c1', 'Caio', '2026-11-30T15:00:00Z', { trecho: 'Treino tranquilo' }),
      aviso('a1', 'Ana', '2026-11-30T12:00:00Z', { exercicioNome: 'Supino', trecho: 'Subi a carga' }),
      aviso('a2', 'Ana', '2026-11-30T11:00:00Z', { exercicioNome: 'Remada', trecho: 'Senti DOR no ombro' }),
    ]));
    // Ana (com dor) antes de Caio, mesmo sendo mais antiga; as duas notas dela no mesmo cartão.
    expect(linhas(r).map((l) => l.props.accessibilityLabel)).toEqual([
      'Ana, Supino, hoje: Subi a carga. Ver treino',
      'Ana, Remada, hoje: Senti DOR no ombro. Ver treino',
      'Caio, Agachamento livre, hoje: Treino tranquilo. Ver treino',
    ]);
    expect(textos(r)).toEqual(expect.arrayContaining(['Dor', '2 notas']));
    expect(textos(r).filter((t) => t === 'Ana')).toHaveLength(1);
  });

  test('"Ver nota inteira" (só nota cortada, só no modal) busca a nota na ficha ao pedir; erro com "Tentar de novo"; sem permissão fica o trecho', async () => {
    const inteira = `${'Senti o joelho na descida e não consegui subir a carga. '.repeat(3)}Fim.`;
    const cortada = aviso('a1', 'Ana', '2026-11-30T12:00:00Z', { trecho: 'Senti o joelho na descida e não consegui subir a carga…' });
    const curta = aviso('b1', 'Bruno', '2026-11-30T11:00:00Z');
    const enchimento = [aviso('c1', 'Caio', '2026-11-30T10:00:00Z'), aviso('d1', 'Davi', '2026-11-30T09:00:00Z')];
    const r = montar(pronta([cortada, curta, ...enchimento]), { tamanho: 1 });
    // No cartão do painel: só o trecho, sem o botão.
    expect(r.root.findAllByProps({ testID: 'botao-Ver nota inteira' })).toHaveLength(0);
    Renderer.act(() => r.root.findByProps({ testID: 'ver-todas' }).props.onPress());
    const botoes = () => r.root.findAllByProps({ testID: 'botao-Ver nota inteira' }).filter((n) => typeof n.props.onPress === 'function');
    // A nota curta já é inteira (sem botão); nada foi buscado ainda.
    expect(botoes()).toHaveLength(1);
    expect(mockNotas).not.toHaveBeenCalled();

    mockNotas.mockRejectedValueOnce(new Error('falhou'));
    await tocar(botoes()[0]);
    expect(mockNotas).toHaveBeenCalledWith('al-Ana', '2026-11-30', '2026-11-30');
    expect(r.root.findAllByProps({ testID: 'erro' }).filter((n) => typeof n.props.onPress === 'function')).toHaveLength(1);

    mockNotas.mockResolvedValueOnce({ notas: [{ sessaoUid: 'sessao-a', exercicioUid: 'ex-a1', data: '2026-11-30', texto: inteira }] });
    await tocar(r.root.findAllByProps({ testID: 'erro' }).filter((n) => typeof n.props.onPress === 'function')[0]);
    expect(textos(r)).toContain(`“${inteira}”`);

    // Sem permissão: a ficha devolve o texto nulo; fica o trecho e a razão curta.
    const r2 = montar(pronta([cortada, curta, ...enchimento]), { tamanho: 1 });
    Renderer.act(() => r2.root.findByProps({ testID: 'ver-todas' }).props.onPress());
    mockNotas.mockResolvedValueOnce({ notas: [{ sessaoUid: 'sessao-a', exercicioUid: 'ex-a1', data: '2026-11-30', texto: null }] });
    await tocar(r2.root.findAllByProps({ testID: 'botao-Ver nota inteira' }).filter((n) => typeof n.props.onPress === 'function')[0]);
    expect(textos(r2)).toEqual(expect.arrayContaining(['“Senti o joelho na descida e não consegui subir a carga…”', 'Sem permissão para ver a nota inteira.']));

    // 403 da ficha: o mesmo (trecho e razão curta), sem alerta vermelho.
    const r3 = montar(pronta([cortada, curta, ...enchimento]), { tamanho: 1 });
    Renderer.act(() => r3.root.findByProps({ testID: 'ver-todas' }).props.onPress());
    mockNotas.mockRejectedValueOnce(Object.assign(new Error('Proibido'), { status: 403 }));
    await tocar(r3.root.findAllByProps({ testID: 'botao-Ver nota inteira' }).filter((n) => typeof n.props.onPress === 'function')[0]);
    expect(textos(r3)).toContain('Sem permissão para ver a nota inteira.');
    expect(r3.root.findAllByProps({ testID: 'erro' })).toHaveLength(0);
  });

  test('"Marcar como vista" tira a nota da lista, avisa com "Desfazer" e recarrega; o desfazer chama a API e recarrega', async () => {
    const atualizar = jest.fn();
    const r = montar(pronta([
      aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('a2', 'Ana', '2026-11-30T11:00:00Z', { exercicioNome: 'Supino' }), aviso('b1', 'Bruno', '2026-11-29T12:00:00Z'),
    ]), { aoAtualizar: atualizar });
    const marcar = r.root.findAllByProps({ testID: 'botao-Marcar como vista' }).filter((n) => typeof n.props.onPress === 'function');
    expect(marcar[0].props.accessibilityLabel).toBe('Marcar como vista: Ana, 2 notas');
    await Renderer.act(async () => {
      marcar[0].props.onPress();
      await Promise.resolve();
    });
    // As duas notas da Ana (o grupo) são marcadas; só a do Bruno fica.
    expect(mockMarcar.mock.calls.map((c) => c[0])).toEqual(['a1', 'a2']);
    expect(linhas(r).map((l) => l.props.accessibilityLabel)).toEqual(['Bruno, Agachamento livre, ontem: Senti o joelho.. Ver treino']);
    expect(mockAvisar).toHaveBeenCalledWith('2 notas marcadas como vistas.', 'neutro', expect.objectContaining({ rotulo: 'Desfazer' }));
    expect(atualizar).toHaveBeenCalledTimes(1);

    await Renderer.act(async () => {
      mockAvisar.mock.calls[0][2].aoTocar();
      await new Promise((ok) => setTimeout(ok, 0));
    });
    expect(mockDesfazer.mock.calls.map((c) => c[0])).toEqual(['a1', 'a2']);
    expect(linhas(r)).toHaveLength(3);
    expect(atualizar).toHaveBeenCalledTimes(2);
  });

  test('falha ao marcar: a nota volta e o erro vai ao aviso', async () => {
    mockMarcar.mockRejectedValueOnce(new Error('rede'));
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z')]));
    await Renderer.act(async () => {
      r.root.findByProps({ testID: 'botao-Marcar como vista' }).props.onPress();
      await Promise.resolve();
    });
    expect(mockAvisar).toHaveBeenCalledWith('Sem conexão.', 'perigo');
    expect(linhas(r)).toHaveLength(1);
  });

  test('"Marcar todas como vistas" pede confirmação e manda os ids da lista numa chamada só', async () => {
    mockMarcarTodas.mockResolvedValue({ marcadas: 4 });
    const r = montar(pronta([
      aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('b1', 'Bruno', '2026-11-29T12:00:00Z'), aviso('c1', 'Caio', '2026-11-28T12:00:00Z'),
      aviso('d1', 'Davi', '2026-11-27T12:00:00Z'),
    ]), { tamanho: 1 });
    Renderer.act(() => r.root.findByProps({ testID: 'ver-todas' }).props.onPress());
    expect(r.root.findAllByProps({ testID: 'confirmar-todas' })).toHaveLength(0);
    Renderer.act(() => r.root.findByProps({ testID: 'botao-Marcar todas como vistas' }).props.onPress());
    await Renderer.act(async () => {
      r.root.findByProps({ testID: 'confirmar-todas' }).props.onPress();
      await Promise.resolve();
    });
    expect(mockMarcarTodas).toHaveBeenCalledWith(['a1', 'b1', 'c1', 'd1']);
    expect(mockAvisar).toHaveBeenCalledWith('4 notas marcadas como vistas.', 'neutro', expect.objectContaining({ rotulo: 'Desfazer' }));
  });

  test('sem REGISTRO_REAGIR não há "Marcar como vista" nem "Marcar todas" (a nota continua abrindo o treino)', () => {
    mockPodeReagir = false;
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('b1', 'Bruno', '2026-11-29T12:00:00Z')]), { tamanho: 1 });
    expect(r.root.findAllByProps({ testID: 'botao-Marcar como vista' })).toHaveLength(0);
    expect(linhas(r)).toHaveLength(2);
  });
});
