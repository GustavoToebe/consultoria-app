/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';

import type { PastaResumo, TipoPlano } from '../api/tipos';
import { consultoria, criarPlano, listarPlanos, listarReceitas } from '../api/rotas';
import { router } from 'expo-router';
import type { ModoDoEditor } from '../dominio/preferencias';
import { limparCacheDaSessao } from '../ui/cacheDaSessao';
import { GuardaDeSaida } from '../ui/GuardaDeSaida';
import { CartaoPlanos } from './CartaoPlanos';

/**
 * "Novo treino" pergunta o modo do editor (plano modo-simples, D5/D6/D16, e P2 de `modo-simples-padrao-e-conta.md`): pré-marca
 * o modo em que o editor abriria (preferência da conta, senão o padrão da consultoria, senão o Avançado); o selo "Recomendado"
 * do Simples só com o padrão da consultoria Simples; o interruptor ligado grava a preferência; o modo vai na URL do editor.
 * Dieta e mobilidade não têm a pergunta.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn() },
  useNavigation: () => ({ addListener: () => () => undefined }),
  usePathname: () => '/treinador/alunos/aluno-1',
}));
jest.mock('../api/rotas', () => ({
  listarPlanos: jest.fn(),
  listarReceitas: jest.fn(() => Promise.resolve([])),
  criarPlano: jest.fn(),
  consultoria: jest.fn(() => (mockPadrao.falha ? Promise.reject(new Error('fora do ar')) : Promise.resolve({ modoDoEditor: mockPadrao.modo }))),
  replicarPlano: jest.fn(),
  excluirPlano: jest.fn(),
  versaoPlano: jest.fn(),
}));
jest.mock('../sessao/SessaoProvider', () => ({
  useSessao: () => ({ pode: () => true, temFuncionalidade: () => true, usuario: { id: 'u1', papel: 'TREINADOR', nome: 'Treinador' } }),
}));
const mockPadrao: { modo: ModoDoEditor | undefined; falha: boolean } = { modo: 'SIMPLES', falha: false };
const mockTema: { modoDoEditor: ModoDoEditor | null; escolher: jest.Mock } = { modoDoEditor: null, escolher: jest.fn() };
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1,
    preferencias: { animacoes: false, modoDoEditor: mockTema.modoDoEditor }, escolherPreferencia: mockTema.escolher,
  }),
}));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../ui/useAvisoDoPlano', () => ({ useAvisoDoPlano: () => () => false }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar, desabilitado }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; desabilitado?: boolean }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: () => { if (!desabilitado) aoTocar(); } }),
}));
jest.mock('../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../ui/Campo', () => ({ Campo: () => null }));
// Cada opção vira um botão com o rótulo; o grupo leva o rótulo dele e a opção marcada.
jest.mock('../ui/Escolha', () => ({
  Escolha: ({ rotulo, opcoes, valor, aoMudar }: { rotulo?: string; opcoes: { valor: unknown; rotulo: string }[]; valor: unknown; aoMudar: (v: unknown) => void }) => {
    const React = require('react') as typeof import('react');
    const { View, Pressable } = require('react-native') as typeof import('react-native');
    return React.createElement(View, { accessibilityLabel: `escolha:${rotulo ?? ''}` },
      opcoes.map((o) => React.createElement(Pressable, { key: o.rotulo, accessibilityLabel: o.rotulo, accessibilityState: { checked: o.valor === valor }, onPress: () => aoMudar(o.valor) })));
  },
}));
jest.mock('../ui/Campos', () => ({
  CampoData: () => null,
  Interruptor: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: boolean; aoMudar: (v: boolean) => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityState: { checked: valor }, onPress: () => aoMudar(!valor) }),
}));
jest.mock('../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../ui/Estados', () => ({ MensagemErro: () => null, Vazio: () => null }));
jest.mock('../ui/Selo', () => ({
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
jest.mock('../ui/EntradaEmCascata', () => ({ EntradaEmCascata: ({ children }: { children?: unknown }) => children, usePrimeiraLista: () => false }));
jest.mock('../ui/FolhaPdfDieta', () => ({ FolhaPdfDieta: () => null }));
jest.mock('./CopiarParaAluno', () => ({ CopiarParaAluno: () => null }));
jest.mock('./gerarPdf', () => ({ gerarPdfDoPlano: jest.fn() }));
jest.mock('../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('../ui/Folha', () => {
  const React = require('react') as typeof import('react');
  const { View } = require('react-native') as typeof import('react-native');
  const { useFolhaNoHistorico } = require('../ui/historicoDasFolhas') as typeof import('../ui/historicoDasFolhas');
  function Folha({ visivel = true, titulo, aoFechar, children, rodape }: { visivel?: boolean; titulo: string; aoFechar: () => void; children?: ReactNode; rodape?: ReactNode }) {
    const nome = React.useId();
    useFolhaNoHistorico(aoFechar, { nome, elemento: null });
    if (!visivel) return null;
    return React.createElement(View, { accessibilityLabel: `folha:${titulo}` }, children, rodape);
  }
  return { Folha, usePortalDaFolha: () => undefined };
});

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const PASTA: PastaResumo = {
  id: 'pasta-1', alunoId: 'aluno-1', titulo: 'Ciclo 1', inicio: '2026-01-01', fim: '2026-01-31', concluidaEm: null,
};

function achar(raiz: Raiz, rotulo: string) {
  return raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function').at(-1);
}

/** O cartão do modo cujo nome acessível começa com `inicio` ("Simples", "Avançado"). */
function radio(raiz: Raiz, inicio: string) {
  return raiz.root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith(inicio)).at(-1);
}

const textos = (raiz: Raiz) => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));

async function tocar(raiz: Raiz, rotulo: string) {
  const alvo = achar(raiz, rotulo);
  if (!alvo) throw new Error(`Não achei “${rotulo}”.`);
  await Renderer.act(async () => { (alvo.props.onPress as () => void)(); await Promise.resolve(); });
}

async function abrirNovo(tipo: TipoPlano) {
  (listarPlanos as jest.Mock).mockResolvedValue([]);
  (listarReceitas as jest.Mock).mockResolvedValue([]);
  let raiz!: Raiz;
  await Renderer.act(async () => {
    raiz = Renderer.create(
      <GuardaDeSaida>
        <CartaoPlanos tipo={tipo} alunoId="aluno-1" pasta={PASTA} novo={{ aberto: true, aoMudar: () => undefined }} />
      </GuardaDeSaida>,
    );
  });
  await Renderer.act(async () => { await Promise.resolve(); });
  return raiz;
}

beforeAll(() => {
  jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'android');
});

beforeEach(() => {
  // O padrão da consultoria fica no cache da sessão (11/12): cada caso começa sem ele, como uma sessão nova.
  limparCacheDaSessao();
  mockTema.modoDoEditor = null;
  mockTema.escolher.mockClear();
  mockPadrao.modo = 'SIMPLES';
  mockPadrao.falha = false;
  (router.push as jest.Mock).mockClear();
  (consultoria as jest.Mock).mockClear();
  (criarPlano as jest.Mock).mockResolvedValue({ plano: { id: 'plano-novo' } });
});

describe('modo do editor no "Novo treino"', () => {
  it('nunca escolheu e padrão da consultoria Simples: cartão Simples marcado com o selo "Recomendado", interruptor desligado, não grava e abre no simples', async () => {
    const raiz = await abrirNovo('treino');
    const grupo = raiz.root.findAll((n) => n.props.role === 'radiogroup' && n.props['aria-label'] === 'Como você quer montar');
    expect(grupo.length).toBeGreaterThan(0);
    expect(radio(raiz, 'Simples, recomendado. Uma linha por exercício')?.props.accessibilityState).toEqual({ checked: true });
    expect(radio(raiz, 'Avançado. Tabela completa')?.props.accessibilityState).toEqual({ checked: false });
    expect(textos(raiz)).toContain('Recomendado');
    expect(textos(raiz)).toContain('Dá para abrir um treino simples no avançado depois, sem perder nada.');
    expect(achar(raiz, 'Usar este modo nos próximos treinos')?.props.accessibilityState).toEqual({ checked: false });
    await tocar(raiz, 'Criar e abrir');
    expect(mockTema.escolher).not.toHaveBeenCalled();
    // Plano criado ou replicado abre no editor, agora em `…/editar` (Frente 4).
    expect(router.push).toHaveBeenCalledWith('/treinador/treinos/plano-novo/editar?modo=simples');
  });

  it('interruptor ligado grava o modo escolhido (cartão tocado) e abre nele', async () => {
    const raiz = await abrirNovo('treino');
    await Renderer.act(async () => { (radio(raiz, 'Avançado')?.props.onPress as () => void)(); });
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    await tocar(raiz, 'Usar este modo nos próximos treinos');
    await tocar(raiz, 'Criar e abrir');
    expect(mockTema.escolher).toHaveBeenCalledWith({ modoDoEditor: 'AVANCADO' });
    // Plano criado ou replicado abre no editor, agora em `…/editar` (Frente 4).
    expect(router.push).toHaveBeenCalledWith('/treinador/treinos/plano-novo/editar?modo=avancado');
  });

  it('teclado: setas trocam o cartão marcado, só o marcado fica no Tab, Espaço não desmarca', async () => {
    const raiz = await abrirNovo('treino');
    const teclar = async (inicio: string, key: string) => {
      const preventDefault = jest.fn();
      await Renderer.act(async () => { (radio(raiz, inicio)?.props.onKeyDown as (e: object) => void)({ key, preventDefault }); });
      return preventDefault;
    };
    expect(radio(raiz, 'Simples')?.props.tabIndex).toBe(0);
    expect(radio(raiz, 'Avançado')?.props.tabIndex).toBe(-1);
    expect(await teclar('Simples', 'ArrowRight')).toHaveBeenCalled();
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    expect(radio(raiz, 'Avançado')?.props.tabIndex).toBe(0);
    await teclar('Avançado', 'ArrowDown');
    expect(radio(raiz, 'Simples')?.props.accessibilityState).toEqual({ checked: true });
    await teclar('Simples', 'ArrowLeft');
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    await teclar('Avançado', ' ');
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    expect(await teclar('Avançado', 'Tab')).not.toHaveBeenCalled();
  });

  it('com preferência guardada: abre nela, sem o selo "Recomendado" (padrão Avançado), e o interruptor já vem ligado', async () => {
    mockTema.modoDoEditor = 'AVANCADO';
    mockPadrao.modo = 'AVANCADO';
    const raiz = await abrirNovo('treino');
    expect(textos(raiz)).not.toContain('Recomendado');
    expect(radio(raiz, 'Simples, recomendado')).toBeUndefined();
    expect(radio(raiz, 'Simples. Uma linha por exercício')?.props.accessibilityState).toEqual({ checked: false });
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    expect(achar(raiz, 'Usar este modo nos próximos treinos')?.props.accessibilityState).toEqual({ checked: true });
    await Renderer.act(async () => { (radio(raiz, 'Simples')?.props.onPress as () => void)(); });
    await tocar(raiz, 'Usar este modo nos próximos treinos');
    await tocar(raiz, 'Criar e abrir');
    expect(mockTema.escolher).not.toHaveBeenCalled();
    // Plano criado ou replicado abre no editor, agora em `…/editar` (Frente 4).
    expect(router.push).toHaveBeenCalledWith('/treinador/treinos/plano-novo/editar?modo=simples');
  });

  it.each<[string, Partial<typeof mockPadrao>]>([
    ['padrão Avançado', { modo: 'AVANCADO' }],
    ['API sem o padrão', { modo: undefined }],
    ['padrão que falhou ao carregar', { falha: true }],
  ])('nunca escolheu e %s: Avançado marcado, sem o selo', async (_nome, padrao) => {
    Object.assign(mockPadrao, padrao);
    const raiz = await abrirNovo('treino');
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    expect(radio(raiz, 'Simples. Uma linha por exercício')?.props.accessibilityState).toEqual({ checked: false });
    expect(textos(raiz)).not.toContain('Recomendado');
    await tocar(raiz, 'Criar e abrir');
    // Plano criado ou replicado abre no editor, agora em `…/editar` (Frente 4).
    expect(router.push).toHaveBeenCalledWith('/treinador/treinos/plano-novo/editar?modo=avancado');
  });

  it('a preferência da conta vence o padrão, e o selo segue só o padrão da consultoria', async () => {
    mockTema.modoDoEditor = 'AVANCADO';
    const raiz = await abrirNovo('treino');
    expect(radio(raiz, 'Avançado')?.props.accessibilityState).toEqual({ checked: true });
    expect(radio(raiz, 'Simples, recomendado')?.props.accessibilityState).toEqual({ checked: false });
    expect(textos(raiz)).toContain('Recomendado');
  });

  it.each<TipoPlano>(['dieta', 'mobilidade'])('%s: sem a pergunta e abre na rota de sempre', async (tipo) => {
    const raiz = await abrirNovo(tipo);
    expect(raiz.root.findAll((n) => n.props['aria-label'] === 'Como você quer montar')).toHaveLength(0);
    expect(radio(raiz, 'Simples')).toBeUndefined();
    expect(achar(raiz, 'Usar este modo nos próximos treinos')).toBeUndefined();
    await tocar(raiz, 'Criar e abrir');
    expect(mockTema.escolher).not.toHaveBeenCalled();
    // Plano criado abre no editor, agora em `…/editar` (Frente 4), sem o `?modo=` do treino.
    expect(router.push).toHaveBeenCalledWith(`/treinador/${tipo === 'dieta' ? 'dietas' : 'mobilidades'}/plano-novo/editar`);
    expect(consultoria).not.toHaveBeenCalled();
  });
});
