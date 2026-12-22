/* eslint-disable @typescript-eslint/no-require-imports */
import type { Sessao } from '../../api/tipos';
import { exercicio, sessao } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CartaoSessao } from './CartaoSessao';

/**
 * Cabeçalho da sessão (SERIE-ABERTA 0.4): nome e "Segunda · Treino" com os selos [7 exercícios] [23 séries] [16 de trabalho] (11/12); as ações
 * juntas ("Editar sessão", ⋯, "Excluir sessão"; mover a sessão fica no ⋯, R1128-C11); "Editar sessão" abre e fecha os dados logo abaixo da faixa.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, identificacao: require('../../tema/tokens').coresDeIdentificacao(require('../../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, marca: '#E11D48', fatorTexto: 1 }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
const toque = ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) =>
  require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar });
jest.mock('../../ui/Botao', () => ({ Botao: toque }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: toque }));
const campoFalso = ({ rotulo }: { rotulo: string }) => require('react').createElement(require('react-native').View, { accessibilityLabel: `campo ${rotulo}` });
jest.mock('../../ui/Campo', () => ({ Campo: campoFalso }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: campoFalso }));
jest.mock('../../ui/EscolhaEmFolha', () => ({ EscolhaEmFolha: campoFalso }));
let mockAcoes: ({ rotulo: string; aoTocar: () => void } | null)[] = [];
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: ({ acoes }: { acoes: typeof mockAcoes }) => { mockAcoes = acoes; return null; } }));
jest.mock('../plano/BlocoAdicionar', () => ({ BlocoAdicionar: () => null, BotaoDoBloco: () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

// PC: as ações ficam ao lado do título.
jest.spyOn(RN, 'useWindowDimensions').mockImplementation(() => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }));

const textos = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type === 'string' && typeof x.props.children === 'string').map((x) => x.props.children as string);
const tocaveis = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type !== 'string' && typeof x.props.onPress === 'function' && x.parent?.props.onPress !== x.props.onPress);
const rotulos = (raiz: Raiz) => tocaveis(raiz).map((x) => x.props.accessibilityLabel as string);
const camposAbertos = (raiz: Raiz) => raiz.root.findAll((x) => x.props.accessibilityLabel === 'campo Nome da sessão' && typeof x.type === 'string').length > 0;
const editar = (raiz: Raiz) => tocaveis(raiz).filter((x) => /^Editar sessão/.test(x.props.accessibilityLabel ?? ''))[0];

const FULL_BODY = sessao('a', [exercicio('e1')], [], { nome: 'Full Body 1', diaSemana: 1 });

function montar(s: Sessao = FULL_BODY, props: Partial<Parameters<typeof CartaoSessao>[0]> = {}) {
  let raiz!: Raiz;
  Renderer.act(() => {
    raiz = Renderer.create(
      <CartaoSessao sessao={s} posicao={0} total={3} comProblema={false} aoMudar={() => undefined} aoMover={() => undefined} aoMoverPara={() => undefined} nomes={['Full Body 1', 'Costas', 'Pernas']}
        aoRemover={() => undefined} aoSalvarModelo={() => undefined} aoNovoExercicio={() => undefined} aoNovoCardio={() => undefined} {...props}>
        <RN.Text>exercícios</RN.Text>
      </CartaoSessao>,
    );
  });
  return raiz;
}

describe('CartaoSessao', () => {
  it('cabeçalho: o nome e, embaixo, dia · tipo em texto e os totais da sessão em selos (11/12)', () => {
    const t = textos(montar(FULL_BODY, { totais: { exercicios: 7, series: 23, seriesDeTrabalho: 16 } }));
    expect(t).toContain('Full Body 1');
    expect(t).toEqual(expect.arrayContaining(['Segunda · Treino', '7 exercícios', '23 séries', '16 de trabalho']));
    // O "de trabalho" explica a si mesmo para o leitor de tela (e no `title`, na web).
    expect(t).toContain('16 de trabalho, Séries de trabalho (Working set)');
  });

  it('semTrabalho (Simples, sessão toda simples): os totais sem o "de trabalho"', () => {
    const t = textos(montar(FULL_BODY, { totais: { exercicios: 7, series: 7, seriesDeTrabalho: 7 }, semTrabalho: true }));
    expect(t).toEqual(expect.arrayContaining(['Segunda · Treino', '7 exercícios', '7 séries']));
    expect(t.some((x) => x.includes('de trabalho'))).toBe(false);
  });

  it('sem os totais, só dia e tipo ("Sem dia fixo" sem dia)', () => {
    expect(textos(montar())).toContain('Segunda · Treino');
    expect(textos(montar(sessao('b', [], [], { nome: 'Extra' })))).toContain('Sem dia fixo · Treino');
  });

  it('ações juntas na ordem: Editar sessão, ⋯ e Excluir sessão; sem as setas ← → (R1128-C11)', () => {
    expect(rotulos(montar())).toEqual(['Editar sessão', 'Mais ações da sessão Full Body 1', 'Excluir sessão: Full Body 1']);
  });

  it('o ⋯ move a sessão (só para onde cabe) e salva o dia de treino', () => {
    const movidas: number[] = [];
    const menu = (posicao: number) => {
      const raiz = montar(FULL_BODY, { posicao, aoMover: (d) => movidas.push(d) });
      Renderer.act(() => tocaveis(raiz).find((x) => x.props.accessibilityLabel === 'Mais ações da sessão Full Body 1')!.props.onPress());
      return mockAcoes.filter((a) => a !== null);
    };
    expect(menu(0).map((a) => a.rotulo)).toEqual(['Mover sessão para depois', 'Mover para…', 'Salvar como dia de treino']);
    expect(menu(2).map((a) => a.rotulo)).toEqual(['Mover sessão para antes', 'Mover para…', 'Salvar como dia de treino']);
    const meio = menu(1);
    expect(meio.map((a) => a.rotulo)).toEqual(['Mover sessão para antes', 'Mover sessão para depois', 'Mover para…', 'Salvar como dia de treino']);
    meio[0].aoTocar();
    meio[1].aoTocar();
    expect(movidas).toEqual([-1, 1]);
  });

  it('modelo de sessão única: sem mover nem Excluir, mas com Editar sessão', () => {
    expect(rotulos(montar(FULL_BODY, { total: 1, removivel: false, aoSalvarModelo: undefined }))).toEqual(['Editar sessão']);
  });

  it('"Editar sessão" abre e fecha os dados, com o estado de aberto para o leitor de tela', () => {
    const raiz = montar();
    expect(camposAbertos(raiz)).toBe(false);
    expect(editar(raiz).props['aria-expanded']).toBe(false);
    Renderer.act(() => editar(raiz).props.onPress());
    expect(camposAbertos(raiz)).toBe(true);
    expect(editar(raiz).props['aria-expanded']).toBe(true);
    Renderer.act(() => editar(raiz).props.onPress());
    expect(camposAbertos(raiz)).toBe(false);
  });

  it('sessão sem nome nasce com os dados abertos; com observação, o nome acessível avisa', () => {
    expect(camposAbertos(montar(sessao('c', [], [], { nome: '' })))).toBe(true);
    const comObs = montar(sessao('d', [], [], { nome: 'Costas', observacao: 'Foco na postura' }));
    expect(editar(comObs).props.accessibilityLabel).toBe('Editar sessão (com observação)');
    expect(textos(comObs)).toContain('Editar sessão');
  });
});
