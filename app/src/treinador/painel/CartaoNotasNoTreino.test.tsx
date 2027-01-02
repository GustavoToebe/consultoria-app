/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import type { Fonte } from '../../dominio/painelDoInicio';
import { CartaoNotasNoTreino } from './CartaoNotasNoTreino';

const mockAvisar = jest.fn();
const mockSessoes = jest.fn<Promise<{ sessoes: Partial<SessaoConcluidaDoServidor>[] }>, [string, string, string]>();
let mockPodeReagir = true;
const mockMarcar = jest.fn<Promise<void>, [string]>();
const mockDesfazer = jest.fn<Promise<void>, [string]>();
const mockNotas = jest.fn<Promise<{ notas: { sessaoUid: string; exercicioUid: string; data: string; texto: string | null }[] }>, [string, string, string]>();
const mockMarcarTodas = jest.fn<Promise<{ marcadas: number; mantidasPorDor: string[] }>, [string[]]>();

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
    return h(Pressable, { testID: `botao-${rotulo}`, accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('./RodapeVerTodos', () => ({
  RodapeVerTodos: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return h(Pressable, { testID: 'ver-todas', accessibilityLabel: rotulo, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('../../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto) }));
jest.mock('../../ui/Alvenaria', () => ({
  Alvenaria: ({ pecas }: { pecas: { chave: string; conteudo: ReactNode }[] }) => {
    const { createElement: h, Fragment } = require('react');
    return h(require('react-native').View, null, pecas.map((p) => h(Fragment, { key: p.chave }, p.conteudo)));
  },
}));
jest.mock('../../ui/Escolha', () => ({
  Escolha: ({ opcoes, aoMudar }: { opcoes: { valor: string; rotulo: string }[]; aoMudar: (v: string) => void }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return opcoes.map((o) => h(Pressable, { key: o.valor, testID: `filtro-${o.valor}`, onPress: () => aoMudar(o.valor) }, h(Text, null, o.rotulo)));
  },
}));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ aoMudar }: { aoMudar: (t: string) => void }) => require('react').createElement(require('react-native').TextInput, { testID: 'busca', onChangeText: aoMudar }),
}));
jest.mock('../../ui/DicaDoBotao', () => ({ DicaDoBotao: ({ children }: { children: (m: undefined) => ReactNode }) => children(undefined) }));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { testID: `icone-${rotulo}`, onPress: aoTocar }),
}));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
// Largura do computador: o topo do modal numa linha, com o "Marcar todas" à vista.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 1440, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/PainelConfirmacao', () => ({
  PainelConfirmacao: ({ visivel, mensagem, aoConfirmar }: { visivel: boolean; mensagem: string; aoConfirmar: () => void }) =>
    visivel ? require('react').createElement(require('react-native').Pressable, { testID: 'confirmar-todas', accessibilityLabel: mensagem, onPress: aoConfirmar }) : null,
}));
jest.mock('../../api/avisosDeNota', () => ({
  marcarNotaVista: (id: string) => mockMarcar(id),
  desfazerNotaVista: (id: string) => mockDesfazer(id),
  marcarNotasVistas: (ids: string[]) => mockMarcarTodas(ids),
}));
jest.mock('../../ui/Estados', () => ({
  Vazio: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
  MensagemErro: ({ texto, tentarDeNovo }: { texto: string; tentarDeNovo?: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { testID: 'erro', accessibilityLabel: texto, onPress: tentarDeNovo }),
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (p: string) => p !== 'REGISTRO_REAGIR' || mockPodeReagir }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ visivel, titulo, faixa, children }: { visivel: boolean; titulo: string; faixa?: ReactNode; children?: ReactNode }) =>
    visivel ? require('react').createElement(require('react-native').View, { testID: 'folha', accessibilityLabel: titulo }, faixa, children) : null,
}));
jest.mock('../treinoConcluido/FolhaTreinoConcluido', () => ({
  FolhaTreinoConcluido: ({ alunoId, sessao, aoFechar, exercicioUid }: { alunoId: string; sessao: { id: string } | null; aoFechar: () => void; exercicioUid?: string }) =>
    sessao ? require('react').createElement(require('react-native').Pressable, { testID: 'ver-treino', accessibilityLabel: `${alunoId}:${sessao.id}`, exercicioUid, onPress: aoFechar }) : null,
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
    data: criadoEm.slice(0, 10), criadoEm, vistoEm: null, trecho: 'Senti o joelho.', dor: false, vistoPorNome: null, ...extra,
  };
}
const pronta = (avisos: AvisoDeNotaNoTreino[], totalParaVer = avisos.filter((a) => !a.vistoEm).length): Fonte<AvisosDeNotaNoTreino> =>
  ({ situacao: 'pronta', dados: { avisos, totalParaVer } });

function montar(fonte: Fonte<AvisosDeNotaNoTreino>, extra: { dias?: number; aoAtualizar?: () => void } = {}) {
  let r!: ReactTestRenderer;
  Renderer.act(() => {
    r = Renderer.create(<CartaoNotasNoTreino fonte={fonte} dias={extra.dias} hoje={HOJE} aoAtualizar={extra.aoAtualizar ?? (() => undefined)} />);
  });
  return r;
}

const textos = (r: ReactTestRenderer) => r.root.findAllByType(require('react-native').Text).map((t) => [t.props.children].flat().join(''));
/** As linhas (o renderer acha o Pressable e o nó nativo com as mesmas props: uma por rótulo). */
function linhas(r: { root: ReactTestInstance }) {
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

  test('o período escolhido vale nos textos do cartão e do modal', () => {
    expect(textos(montar(pronta([]), { dias: 7 }))).toContain('Nenhuma nota para ver nos últimos 7 dias.');
    expect(textos(montar(pronta([]), { dias: 1 }))).toContain('Nenhuma nota para ver nas últimas 24 horas.');
  });

  test('não carregou: erro com "Tentar de novo"', () => {
    const tentar = jest.fn();
    const erro = montar({ situacao: 'falhou' }, { aoAtualizar: tentar }).root.findByProps({ testID: 'erro' });
    expect(erro.props.accessibilityLabel).toBe('As notas para ver não carregaram.');
    Renderer.act(() => erro.props.onPress());
    expect(tentar).toHaveBeenCalled();
  });

  test('até 2 notas por aluno; "+1 nota" abre o modal já no aluno, com todas; "Marcar as 3" leva também a escondida', async () => {
    const tres = ['12', '11', '10'].map((h, i) => aviso(`a${i + 1}`, 'Ana', `2026-11-30T${h}:00:00Z`, { exercicioNome: ['Agachamento', 'Supino', 'Remada'][i] }));
    const r = montar(pronta([...tres, aviso('b1', 'Bruno', '2026-11-29T12:00:00Z')]));
    expect(linhas(r).map((l) => l.props.accessibilityLabel.split(',')[1].trim())).toEqual(['Agachamento', 'Supino', 'Agachamento livre']);
    // Há nota atrás do "+1": o "Ver todas" aparece mesmo com todos os alunos à vista.
    expect(textos(r)).toEqual(expect.arrayContaining(['3 notas', '+1 nota', 'Ver todas as notas (4)']));
    const mais = porId(r, 'botao-+1 nota')[0];
    expect(mais.props.accessibilityLabel).toBe('+1 nota: ver todas de Ana');
    await tocar(mais);
    expect(linhas(noModal(r))).toHaveLength(3);
    expect(textos(r)).toContain('3 de 4 notas · últimos 14 dias');
    await tocar(porId(r, 'botao-Marcar as 3 como vistas')[0]);
    expect(mockMarcar.mock.calls.map((c) => c[0])).toEqual(['a1', 'a2', 'a3']);
  });

  test('com 3 notas de dor, as 3 aparecem no cartão e só a outra vai para o "+1 nota"', () => {
    const r = montar(pronta([aviso('a0', 'Ana', '2026-11-30T15:00:00Z', { exercicioNome: 'Prancha' }),
      ...['Agachamento', 'Supino', 'Remada'].map((exercicioNome, i) => aviso(`d${i}`, 'Ana', `2026-11-30T1${i}:00:00Z`, { exercicioNome, dor: true }))]));
    expect(linhas(r).map((l) => l.props.accessibilityLabel.split(',')[1].trim())).toEqual(['Remada', 'Supino', 'Agachamento']);
    expect(textos(r)).toContain('+1 nota');
  });

  test('uma coluna mostra 3 alunos; "Ver todas as notas (N)" abre a folha com todas; com a lista cortada em 50, o N é o total da API', () => {
    const muitas = Array.from({ length: 4 }, (_, i) => aviso(`x${i}`, `Aluno${i}`, `2026-11-30T0${i}:00:00Z`));
    const r = montar(pronta(muitas));
    expect(linhas(r)).toHaveLength(3);
    const ver = r.root.findByProps({ testID: 'ver-todas' });
    expect(ver.props.accessibilityLabel).toBe('Ver todas as notas (4)');
    Renderer.act(() => ver.props.onPress());
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Notas para ver');
    expect(textos(r)).toContain('4 notas · últimos 14 dias');
    expect(linhas(r)).toHaveLength(4);

    const teto = Array.from({ length: 50 }, (_, i) => aviso(`t${i}`, `Al${i}`, `2026-11-${String(10 + (i % 20)).padStart(2, '0')}T10:00:${String(i).padStart(2, '0')}Z`, { vistoEm: i < 48 ? '2026-11-30T10:00:00Z' : null }));
    // 48 vistas e 2 para ver na resposta, 12 no total: o rodapé aparece mesmo com as 2 à vista.
    const r2 = montar(pronta(teto, 12));
    expect(textos(r2)).toContain('Ver todas as notas (12)');
    Renderer.act(() => r2.root.findByProps({ testID: 'ver-todas' }).props.onPress());
    expect(textos(r2)).toEqual(expect.arrayContaining(['2 de 12 notas · últimos 14 dias', 'Para ver 12']));
  });

  test('tocar busca o treino do dia, abre o "Ver treino" da sessão da nota e, ao fechar, recarrega', async () => {
    const atualizar = jest.fn();
    mockSessoes.mockResolvedValue({ sessoes: [{ id: 's-outra', sessaoUid: 'sessao-b', data: '2026-11-30' }, { id: 's1', sessaoUid: 'sessao-a', data: '2026-11-30' }] });
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z')]), { aoAtualizar: atualizar });
    await tocar(linhas(r)[0]);
    expect(mockSessoes).toHaveBeenCalledWith('al-Ana', '2026-11-30', '2026-11-30');
    const folha = r.root.findByProps({ testID: 'ver-treino' });
    expect(folha.props.accessibilityLabel).toBe('al-Ana:s1');
    // A folha sabe de qual exercício é a nota, para rolar até ele.
    expect(folha.props.exercicioUid).toBe('ex-a1');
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
      aviso('a2', 'Ana', '2026-11-30T11:00:00Z', { exercicioNome: 'Remada', trecho: 'Senti DOR no ombro', dor: true }),
    ]));
    // Ana (com dor) antes de Caio, mesmo sendo mais antiga; as duas notas dela no mesmo cartão.
    expect(linhas(r).map((l) => l.props.accessibilityLabel)).toEqual([
      'Ana, Remada, hoje: Senti DOR no ombro. Ver treino',
      'Ana, Supino, hoje: Subi a carga. Ver treino',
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
    const r = montar(pronta([cortada, curta, ...enchimento]));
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
    const r2 = montar(pronta([cortada, curta, ...enchimento]));
    Renderer.act(() => r2.root.findByProps({ testID: 'ver-todas' }).props.onPress());
    mockNotas.mockResolvedValueOnce({ notas: [{ sessaoUid: 'sessao-a', exercicioUid: 'ex-a1', data: '2026-11-30', texto: null }] });
    await tocar(r2.root.findAllByProps({ testID: 'botao-Ver nota inteira' }).filter((n) => typeof n.props.onPress === 'function')[0]);
    expect(textos(r2)).toEqual(expect.arrayContaining(['“Senti o joelho na descida e não consegui subir a carga…”', 'Sem permissão para ver a nota inteira.']));

    // 403 da ficha: o mesmo (trecho e razão curta), sem alerta vermelho.
    const r3 = montar(pronta([cortada, curta, ...enchimento]));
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
    const marcar = r.root.findAllByProps({ testID: 'botao-Marcar as 2 como vistas' }).filter((n) => typeof n.props.onPress === 'function');
    expect(marcar[0].props.accessibilityLabel).toBe('Marcar as 2 como vistas: Ana');
    // Com uma nota só, o rótulo de sempre e nenhum ✓ repetido.
    expect(r.root.findAllByProps({ testID: 'botao-Marcar como vista' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'icone-Marcar como vista: Bruno, Agachamento livre' })).toHaveLength(0);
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
    mockMarcarTodas.mockResolvedValue({ marcadas: 4, mantidasPorDor: [] });
    const r = montar(pronta([
      aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('b1', 'Bruno', '2026-11-29T12:00:00Z'), aviso('c1', 'Caio', '2026-11-28T12:00:00Z'),
      aviso('d1', 'Davi', '2026-11-27T12:00:00Z'),
    ]));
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

  const abrirModal = (r: ReactTestRenderer) => Renderer.act(() => r.root.findByProps({ testID: 'ver-todas' }).props.onPress());
  /** Só o que está dentro do modal (o cartão do Início continua montado atrás). */
  const noModal = (r: ReactTestRenderer) => ({ root: r.root.findAllByProps({ testID: 'folha' })[0] });
  const porId = (r: ReactTestRenderer, testID: string) => r.root.findAllByProps({ testID }).filter((n) => typeof n.props.onPress === 'function');

  test('o ✓ de uma nota marca só ela', async () => {
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('a2', 'Ana', '2026-11-30T11:00:00Z', { exercicioNome: 'Supino' })]));
    await tocar(porId(r, 'icone-Marcar como vista: Ana, Supino')[0]);
    expect(mockMarcar.mock.calls.map((c) => c[0])).toEqual(['a2']);
    expect(linhas(r)).toHaveLength(1);
  });

  test('"Marcar todas" deixa as de dor na lista, com filtro e busca vale só para o que está na tela', async () => {
    mockMarcarTodas.mockImplementation((ids) => Promise.resolve({ marcadas: ids.length, mantidasPorDor: [] }));
    const r = montar(pronta([
      aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('a2', 'Ana', '2026-11-30T11:00:00Z', { exercicioNome: 'Supino', dor: true }),
      aviso('b1', 'Bruno', '2026-11-29T12:00:00Z'), aviso('c1', 'Caio', '2026-11-28T12:00:00Z'), aviso('d1', 'Davi', '2026-11-27T12:00:00Z'),
    ]));
    abrirModal(r);
    // Só dor: nada para marcar.
    Renderer.act(() => porId(r, 'filtro-dor')[0].props.onPress());
    expect(linhas(noModal(r)).map((l) => l.props.accessibilityLabel)).toEqual(['Ana, Supino, hoje: Senti o joelho.. Ver treino']);
    Renderer.act(() => porId(r, 'filtro-ver')[0].props.onPress());
    Renderer.act(() => r.root.findAllByProps({ testID: 'busca' })[0].props.onChangeText('ana'));
    await tocar(porId(r, 'botao-Marcar todas como vistas')[0]);
    expect(porId(r, 'confirmar-todas')[0].props.accessibilityLabel).toBe('Marcar 1 como vista (a de dor continua na lista). Só as desta busca. Vale para a equipe toda.');
    await tocar(porId(r, 'confirmar-todas')[0]);
    expect(mockMarcarTodas).toHaveBeenCalledWith(['a1']);
    expect(textos(r)).toContain('Para ver 4');
  });

  test('a que o servidor manteve por falar em dor volta para a lista e fica fora do "Desfazer"', async () => {
    mockMarcarTodas.mockResolvedValue({ marcadas: 3, mantidasPorDor: ['b1'] });
    const r = montar(pronta(['Ana', 'Bruno', 'Caio', 'Davi'].map((n, i) => aviso(`${n[0].toLowerCase()}1`, n, `2026-11-30T1${i}:00:00Z`))));
    abrirModal(r);
    await tocar(porId(r, 'botao-Marcar todas como vistas')[0]);
    await tocar(porId(r, 'confirmar-todas')[0]);
    expect(linhas(r).map((l) => l.props.accessibilityLabel)).toEqual(['Bruno, Agachamento livre, hoje: Senti o joelho.. Ver treino']);
    expect(mockAvisar).toHaveBeenLastCalledWith('3 notas marcadas como vistas. 1 de dor continua na lista.', 'neutro', expect.objectContaining({ rotulo: 'Desfazer' }));
    await Renderer.act(async () => { mockAvisar.mock.lastCall![2].aoTocar(); await Promise.resolve(); });
    expect(mockDesfazer.mock.calls.map((c) => c[0])).toEqual(['a1', 'c1', 'd1']);
  });

  test('já vistas: quem viu e quando, e "Voltar para a lista" devolve a nota e a contagem na hora', async () => {
    const vista = aviso('v1', 'Vera', '2026-11-30T12:00:00Z', { vistoEm: '2026-11-30T18:02:00Z', vistoPorNome: 'Saraiva' });
    const paraVer = ['Ana', 'Bruno', 'Caio', 'Davi'].map((n) => aviso(n, n, '2026-11-30T10:00:00Z'));
    const r = montar(pronta([vista, ...paraVer]));
    expect(textos(r)).toContain('Ver todas as notas (4)');
    abrirModal(r);
    Renderer.act(() => porId(r, 'filtro-vistas')[0].props.onPress());
    expect(textos(r)).toEqual(expect.arrayContaining(['Vera', 'Vista por Saraiva · hoje 15:02', '1 nota vista · últimos 14 dias']));
    await tocar(porId(r, 'botao-Voltar para a lista')[0]);
    expect(mockDesfazer).toHaveBeenCalledWith('v1');
    expect(textos(r)).toEqual(expect.arrayContaining(['Ver todas as notas (5)', 'Nenhuma nota vista nos últimos 14 dias.']));
  });

  test('sem REGISTRO_REAGIR não há "Marcar como vista" nem "Marcar todas" (a nota continua abrindo o treino)', () => {
    mockPodeReagir = false;
    const r = montar(pronta([aviso('a1', 'Ana', '2026-11-30T12:00:00Z'), aviso('b1', 'Bruno', '2026-11-29T12:00:00Z')]));
    expect(r.root.findAllByProps({ testID: 'botao-Marcar como vista' })).toHaveLength(0);
    expect(linhas(r)).toHaveLength(2);
  });
});
