/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';

import type { ContratoResumo } from '../../api/contratos';
import { CLARO, ESCURO } from '../../tema/tokens';
import { CartaoContratos } from './CartaoContratos';

/**
 * Aba Contratos da ficha: o mestre-detalhe decide pela área medida do cartão (na ficha, mais estreita que a janela) e o
 * contrato aberto na lista tem a borda na cor de ação (pedido de 14/12), o fundo da seleção, o ✓ e `aria-current`.
 */
let mockCores = ESCURO;
jest.mock('lucide-react-native', () => new Proxy({}, {
  get: (_alvo, nome) => (props: object) => require('react').createElement(require('react-native').View, { ...props, testID: `icone:${String(nome)}` }),
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: () => true }) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: mockCores, bordas: { bloco: 2, item: 2 }, fatorTexto: 1 }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/useCarregar', () => ({ useCarregar: () => ({ dados: mockContratos, erro: null, recarregar: jest.fn() }) }));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../../ui/Cartao', () => ({
  Cartao: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../../ui/Estados', () => ({ MensagemErro: () => null, Vazio: () => null }));
jest.mock('../../ui/LinhaDaLista', () => ({
  ListaDeLinhas: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, { testID: 'lista-simples' }, children),
  LinhaDaLista: () => null,
}));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
// O vazio tem as próprias consultas e regras (`dominio/contratos.test.ts` e o e2e `contratos-vazio.spec.ts`).
jest.mock('./SemContratos', () => ({ RegraDeQuemAssina: () => null, SemContratos: () => null }));
jest.mock('./FolhaGerarContrato', () => ({ FolhaGerarContrato: () => null }));
jest.mock('./PaineisDoContrato', () => ({ FolhaLinkDoResponsavel: () => null, PainelCancelarContrato: () => null, PainelProrrogarContrato: () => null }));
jest.mock('./FolhaDoContrato', () => ({
  ConteudoDoContrato: ({ contratoId }: { contratoId: string }) => require('react').createElement(require('react-native').View, { testID: `detalhe:${contratoId}` }),
  FolhaDoContrato: () => null,
  useComprovanteDaEquipe: () => ({ baixar: jest.fn() }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const contrato = (id: string, titulo: string, geradoEm: string): ContratoResumo => ({
  id, alunoId: 'a1', titulo, origem: 'MANUAL', signatario: 'ALUNO', situacao: 'PENDENTE', prazoAte: null, vencido: false,
  contratacaoId: null, geradoEm, assinadoEm: null, canceladoEm: null, versao: 1, grupoId: null, linkExpiraEm: null,
} as unknown as ContratoResumo);
let mockContratos: ContratoResumo[] = [
  contrato('c1', 'Contrato recente', '2026-12-05T12:00:00Z'),
  contrato('c2', 'Contrato antigo', '2026-11-01T12:00:00Z'),
];

async function montar(largura: number) {
  let raiz!: Raiz;
  await Renderer.act(async () => {
    raiz = Renderer.create(<CartaoContratos alunoId="a1" alunoNome="Aluno Exemplo" ativo anonimizado={false} />);
  });
  const caixa = raiz.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
  await Renderer.act(async () => {
    (caixa.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: largura, height: 600, x: 0, y: 0 } } });
  });
  return raiz;
}

// O Pressable em si: o elemento que recebe o estilo como função (os de baixo já recebem o estilo resolvido).
const itens = (raiz: Raiz) => raiz.root.findAll((n) => typeof n.props['aria-label'] === 'string' && typeof n.props.style === 'function');
const estilo = (n: import('react-test-renderer').ReactTestInstance) =>
  RN.StyleSheet.flatten((n.props.style as (e: { pressed: boolean; hovered: boolean }) => import('react-native').StyleProp<import('react-native').ViewStyle>)({ pressed: false, hovered: false }));

afterEach(() => { mockCores = ESCURO; });

describe('CartaoContratos: mestre-detalhe pela área do cartão', () => {
  it('área estreita (celular, ou a ficha com o menu aberto): lista simples, sem detalhe ao lado', async () => {
    const raiz = await montar(358);
    expect(raiz.root.findAll((n) => n.props.testID === 'lista-simples').length).toBeGreaterThan(0);
    expect(raiz.root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('detalhe:'))).toHaveLength(0);
  });

  it('área de 900 (abaixo do mínimo do detalhe) ainda é lista simples', async () => {
    const raiz = await montar(900);
    expect(raiz.root.findAll((n) => n.props.testID === 'lista-simples').length).toBeGreaterThan(0);
  });

  it('área larga: lista à esquerda e o detalhe do mais recente, aberto com a borda na cor de ação', async () => {
    for (const cores of [ESCURO, CLARO]) {
      mockCores = cores;
      const raiz = await montar(1232);
      expect(raiz.root.findAll((n) => n.props.testID === 'detalhe:c1').length).toBeGreaterThan(0);
      const [aberto, outro] = itens(raiz);
      expect(aberto.props['aria-current']).toBe('true');
      expect(aberto.props['aria-label']).toMatch(/^Contrato recente, .*, aberto$/);
      expect(outro.props['aria-current']).toBeUndefined();
      expect(estilo(aberto)).toMatchObject({ backgroundColor: cores.sobre, borderColor: cores.acao, borderWidth: 2 });
      expect(estilo(outro)).toMatchObject({ backgroundColor: cores.superficie, borderColor: cores.divisor });
      expect(aberto.findAll((n) => n.props.testID === 'icone:Check').length).toBeGreaterThan(0);
      expect(outro.findAll((n) => n.props.testID === 'icone:Check')).toHaveLength(0);
    }
  });

  it('tocar outro contrato troca o aberto e o detalhe', async () => {
    const raiz = await montar(1232);
    await Renderer.act(async () => { (itens(raiz)[1].props.onPress as () => void)(); });
    expect(raiz.root.findAll((n) => n.props.testID === 'detalhe:c2').length).toBeGreaterThan(0);
    expect(itens(raiz)[1].props['aria-current']).toBe('true');
    expect(itens(raiz)[0].props['aria-current']).toBeUndefined();
  });
});

it('o contrato pedido pelo endereço (`?contrato=`) abre no detalhe, não o mais novo', async () => {
  let raiz!: Raiz;
  await Renderer.act(async () => {
    raiz = Renderer.create(<CartaoContratos alunoId="a1" alunoNome="Aluno Exemplo" ativo anonimizado={false} contratoInicialId="c2" />);
  });
  const caixa = raiz.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
  await Renderer.act(async () => {
    (caixa.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: 1232, height: 600, x: 0, y: 0 } } });
  });
  expect(raiz.root.findAll((n) => n.props.testID === 'detalhe:c2').length).toBeGreaterThan(0);
  expect(itens(raiz)[1].props['aria-current']).toBe('true');
});

it('sem contratos o cartão continua medido (o vazio não quebra)', async () => {
  mockContratos = [];
  const raiz = await montar(1232);
  expect(raiz.root.findAll((n) => n.props.testID === 'lista-simples')).toHaveLength(0);
});
