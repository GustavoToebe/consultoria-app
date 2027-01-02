import { ErroApi } from '@plataforma/web';

import type { ExercicioPlano } from '../api/tipos';
import { exercicio, serie } from '../dominio/exemplosDeTreino.apoioTeste';
import { TEXTO_BUSCA_SEM_CONEXAO, TEXTO_BUSCA_VAZIA, TEXTO_TROCA_LIVRE_DESLIGADA } from '../dominio/trocaLivre';
import { FolhaDeBuscaDeExercicio } from './FolhaDeBuscaDeExercicio';
import { TrocarSoHoje } from './TrocarSoHoje';

/**
 * "Trocar só hoje" com a troca livre (D9 a D13, `docs/planos/placas-no-aluno.md`): quando a ação aparece (alternativas ×
 * opção da consultoria), a trava da série marcada, e a busca (resultado, vazio, sem conexão e 403 da opção desligada).
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../ui/Folha', () => ({ Folha: ({ visivel, children }: { visivel: boolean; children: unknown }) => (visivel ? children : null) }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityHint: desabilitado ? motivo : undefined, accessibilityState: { disabled: !!desabilitado }, onPress: () => { if (!desabilitado) aoTocar(); } }),
}));
jest.mock('../ui/Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar, autoFocus }: { rotulo: string; valor: string; aoMudar: (t: string) => void; autoFocus?: boolean }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar, autoFocus }),
}));
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 1, item: 1 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
const mockAvisar = jest.fn();
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
let mockSessao = { alunoTrocaLivre: true, recarregarPerfil: jest.fn(() => Promise.resolve()) };
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => mockSessao }));
let mockOnline = true;
let mockBloqueados: string[] | undefined;
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ online: mockOnline, pacote: { pacote: { exerciciosBloqueados: mockBloqueados } } }) }));
const mockGuardar = jest.fn();
jest.mock('./nomesDaTrocaLivre', () => ({ useNomesDaTrocaLivre: () => ({ nomes: {}, guardar: mockGuardar }) }));
const mockBuscar = jest.fn();
jest.mock('../api/rotas', () => ({ buscarExerciciosParaTroca: (...a: unknown[]) => mockBuscar(...a) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const COM_ALTERNATIVA: ExercicioPlano = exercicio('e1', {
  exercicioId: 'agacha', nome: 'Agachamento', series: [serie('s1')],
  alternativas: [{ exercicioId: 'leg', nome: 'Leg press', videoUrl: null }],
});
const SEM_ALTERNATIVA: ExercicioPlano = exercicio('e1', { exercicioId: 'agacha', nome: 'Agachamento', series: [serie('s1')] });

let arvores: import('react-test-renderer').ReactTestRenderer[] = [];
beforeEach(() => {
  mockSessao = { alunoTrocaLivre: true, recarregarPerfil: jest.fn(() => Promise.resolve()) };
  mockOnline = true;
  mockBloqueados = undefined;
  mockBuscar.mockReset();
  mockGuardar.mockReset();
  mockAvisar.mockReset();
  jest.useFakeTimers();
});
afterEach(() => {
  Renderer.act(() => arvores.forEach((a) => a.unmount()));
  arvores = [];
  jest.useRealTimers();
});

async function montar(principal: ExercicioPlano, extra: { doDia?: ExercicioPlano; podeTrocar?: boolean } = {}) {
  const aoEscolher = jest.fn();
  let arvore!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    arvore = Renderer.create(<TrocarSoHoje principal={principal} doDia={extra.doDia ?? principal} podeTrocar={extra.podeTrocar ?? true} aoEscolher={aoEscolher} />);
  });
  arvores.push(arvore);
  const comRotulo = (rotulo: string) => arvore.root.findAll((n) => n.props.accessibilityLabel === rotulo && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function'));
  const tocar = (rotulo: string) => Renderer.act(async () => comRotulo(rotulo)[0]!.props.onPress());
  const texto = () => JSON.stringify(arvore.toJSON());
  /** Deixa passar a espera da busca (300 ms) e a resposta. */
  const esperarBusca = () => Renderer.act(async () => { jest.advanceTimersByTime(350); await Promise.resolve(); });
  return { arvore, aoEscolher, comRotulo, tocar, texto, esperarBusca };
}

describe('cuidado de saúde', () => {
  it('a alternativa bloqueada fica à vista, desabilitada, sem dizer o motivo', async () => {
    mockBloqueados = ['leg'];
    const t = await montar(COM_ALTERNATIVA);
    await t.tocar('Trocar exercício');
    expect(t.comRotulo('Leg press. Fale com seu treinador')[0]!.props.accessibilityState.disabled).toBe(true);
  });
});

describe('quando a ação aparece', () => {
  it('sem alternativas e com a opção desligada: nada (como antes)', async () => {
    mockSessao.alunoTrocaLivre = false;
    const t = await montar(SEM_ALTERNATIVA);
    expect(t.arvore.toJSON()).toBeNull();
  });

  it('sem alternativas e com a opção ligada: o ícone e, na folha, só o do plano e "Trocar por outro exercício"', async () => {
    const t = await montar(SEM_ALTERNATIVA);
    await t.tocar('Trocar exercício');
    expect(t.texto()).toContain('Do plano');
    expect(t.texto()).not.toContain('Alternativa');
    expect(t.comRotulo('Trocar por outro exercício').length).toBeGreaterThan(0);
  });

  it('com alternativas: elas e, com a opção ligada, também "Trocar por outro exercício"; desligada, só elas', async () => {
    const ligada = await montar(COM_ALTERNATIVA);
    await ligada.tocar('Trocar exercício');
    expect(ligada.texto()).toContain('Leg press');
    expect(ligada.comRotulo('Trocar por outro exercício').length).toBeGreaterThan(0);
    mockSessao.alunoTrocaLivre = false;
    const desligada = await montar(COM_ALTERNATIVA);
    await desligada.tocar('Trocar exercício');
    expect(desligada.texto()).toContain('Leg press');
    expect(desligada.comRotulo('Trocar por outro exercício')).toHaveLength(0);
  });

  it('exercício livre do plano (sem exercicioId) não tem troca livre', async () => {
    const t = await montar(exercicio('e1', { exercicioId: null, nome: 'Livre', series: [serie('s1')] }));
    expect(t.arvore.toJSON()).toBeNull();
  });

  it('série marcada trava: a folha diz como destravar, sem opções nem busca', async () => {
    const t = await montar(SEM_ALTERNATIVA, { podeTrocar: false });
    await t.tocar('Trocar exercício');
    expect(t.texto()).toContain('desmarque as séries feitas');
    expect(t.comRotulo('Trocar por outro exercício')).toHaveLength(0);
  });

  it('sem internet: "Trocar por outro exercício" fica desabilitado com o motivo; as alternativas seguem valendo', async () => {
    mockOnline = false;
    const t = await montar(COM_ALTERNATIVA);
    await t.tocar('Trocar exercício');
    const botao = t.comRotulo('Trocar por outro exercício')[0]!;
    expect(botao.props.accessibilityState.disabled).toBe(true);
    expect(botao.props.accessibilityHint).toBe(TEXTO_BUSCA_SEM_CONEXAO);
    await t.tocar('Leg press. Alternativa');
    expect(t.aoEscolher).toHaveBeenCalledWith('leg');
  });

  it('dia já trocado pela busca: o escolhido aparece marcado e dá para voltar ao do plano, mesmo com a opção desligada', async () => {
    mockSessao.alunoTrocaLivre = false;
    const doDia = { ...SEM_ALTERNATIVA, exercicioId: 'remada', nome: 'Remada fictícia', videoUrl: null };
    const t = await montar(SEM_ALTERNATIVA, { doDia });
    await t.tocar('Trocar exercício');
    expect(t.texto()).toContain('Remada fictícia');
    await t.tocar('Agachamento. Do plano');
    expect(t.aoEscolher).toHaveBeenCalledWith(null);
    expect(mockAvisar).toHaveBeenCalledWith('De volta a Agachamento, do plano.');
  });
});

describe('busca', () => {
  async function abrirBusca(principal = SEM_ALTERNATIVA) {
    const t = await montar(principal);
    await t.tocar('Trocar exercício');
    await t.tocar('Trocar por outro exercício');
    return t;
  }

  it('busca pelo exercício do plano, mostra nome e grupo e, ao tocar, guarda o nome, escolhe e avisa', async () => {
    mockBuscar.mockResolvedValue([{ id: 'remada', nome: 'Remada fictícia', grupoMuscular: 'Costas', modalidade: 'MAQUINA' }]);
    const t = await abrirBusca();
    const campo = t.comRotulo('Buscar exercício')[0]!;
    expect(campo.props.autoFocus).toBe(true);
    await t.esperarBusca();
    expect(mockBuscar).toHaveBeenLastCalledWith('', 'agacha');
    await Renderer.act(async () => campo.props.onChangeText('rem'));
    await t.esperarBusca();
    expect(mockBuscar).toHaveBeenLastCalledWith('rem', 'agacha');
    await t.tocar('Remada fictícia, Costas');
    expect(mockGuardar).toHaveBeenCalledWith({ exercicioId: 'remada', nome: 'Remada fictícia', videoUrl: null });
    expect(t.aoEscolher).toHaveBeenCalledWith('remada');
    expect(mockAvisar).toHaveBeenCalledWith('Hoje: Remada fictícia no lugar de Agachamento.');
  });

  it('nenhum resultado: "Nenhum exercício encontrado"', async () => {
    mockBuscar.mockResolvedValue([]);
    const t = await abrirBusca();
    await t.esperarBusca();
    expect(t.texto()).toContain(TEXTO_BUSCA_VAZIA);
  });

  it('erro da API: mensagem com "Tentar de novo", que busca outra vez', async () => {
    mockBuscar.mockRejectedValueOnce(new ErroApi(500, null, 'O servidor teve um problema.')).mockResolvedValue([]);
    const t = await abrirBusca();
    await t.esperarBusca();
    await t.tocar('Tentar de novo');
    await t.esperarBusca();
    expect(mockBuscar).toHaveBeenCalledTimes(2);
    expect(t.texto()).toContain(TEXTO_BUSCA_VAZIA);
  });

  it('a rede caiu no meio: diz para conectar, sem "Tentar de novo" de erro', async () => {
    mockBuscar.mockRejectedValue(new ErroApi(0, null, 'Sem conexão'));
    const t = await abrirBusca();
    await t.esperarBusca();
    expect(t.texto()).toContain(TEXTO_BUSCA_SEM_CONEXAO);
  });

  it('403 TROCA_LIVRE_DESLIGADA: avisa que o treinador desligou, recarrega o perfil e a ação some', async () => {
    mockBuscar.mockRejectedValue(new ErroApi(403, 'TROCA_LIVRE_DESLIGADA', 'Desligada'));
    const t = await abrirBusca(COM_ALTERNATIVA);
    await t.esperarBusca();
    expect(t.texto()).toContain(TEXTO_TROCA_LIVRE_DESLIGADA);
    expect(t.comRotulo('Buscar exercício')).toHaveLength(0);
    expect(mockSessao.recarregarPerfil).toHaveBeenCalled();
    // Fechada e aberta de novo: as alternativas continuam, a troca livre não.
    await Renderer.act(async () => t.arvore.root.findByType(FolhaDeBuscaDeExercicio).props.aoFechar());
    await t.tocar('Trocar exercício');
    expect(t.texto()).toContain('Leg press');
    expect(t.comRotulo('Trocar por outro exercício')).toHaveLength(0);
  });
});
