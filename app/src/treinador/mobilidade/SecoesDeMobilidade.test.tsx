/* eslint-disable @typescript-eslint/no-require-imports */
import type { ConteudoMobilidade } from '../../dominio/mobilidade';
import { SecoesDeMobilidade } from './SecoesDeMobilidade';

/**
 * Seções da mobilidade (receita do treino, 30/11), empilhadas (sem a `TelaDoEditor` as colunas ficam desligadas): o Resumo
 * compacto com os totais e as pendências, o cartão da seção com "Seção N de M · K itens", e uma pendência que abre o item.
 * "Sobre o modelo" (modelo) nasce aberto sem nome. Dados fictícios.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, identificacao: { CIANO: { cor: '#0ff', fundo: '#000' } }, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { previaNoEditor: 'SEMPRE_MINIMIZADA' }, escolherPreferencia: () => undefined }),
}));
const mockTexto = ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children);
jest.mock('../../ui/Texto', () => ({ Texto: (p: { children?: unknown }) => mockTexto(p) }));
jest.mock('../../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => mockTexto({ children: texto }) }));
const mockToque = ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) =>
  require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar });
jest.mock('../../ui/Botao', () => ({ Botao: (p: Parameters<typeof mockToque>[0]) => mockToque(p) }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: (p: Parameters<typeof mockToque>[0]) => mockToque(p) }));
const mockCampo = ({ rotuloAcessivel, rotulo }: { rotuloAcessivel?: string; rotulo: string }) => require('react').createElement(require('react-native').View, { accessibilityLabel: `campo ${rotuloAcessivel ?? rotulo}` });
jest.mock('../../ui/Campo', () => ({ Campo: (p: Parameters<typeof mockCampo>[0]) => mockCampo(p) }));
jest.mock('../../ui/CampoQueCresce', () => ({ CampoQueCresce: (p: Parameters<typeof mockCampo>[0]) => mockCampo(p) }));
const mockCaixa = ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children);
jest.mock('../../ui/Cartao', () => ({ Cartao: ({ children, cabecalho }: { children?: unknown; cabecalho?: unknown }) => require('react').createElement(require('react-native').View, null, cabecalho, children) }));
jest.mock('../../ui/Estados', () => ({ Alerta: ({ titulo, children }: { titulo?: string; children?: unknown }) => require('react').createElement(require('react-native').View, null, mockTexto({ children: titulo }), children) }));
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('../../ui/ArrasteDaLista', () => ({
  LARGURA_DA_ALCA: 24, useArrasteDaLista: () => ({}), AlcaDeArraste: () => null, ItemArrastavel: (p: { children?: unknown }) => mockCaixa(p),
}));
jest.mock('../../ui/AlvoDeRolagem', () => ({ AlvoDeRolagem: (p: { children?: unknown }) => mockCaixa(p) }));
jest.mock('../../ui/RolagemComTopo', () => ({ useRolagem: () => ({ rolarAte: () => undefined, registrar: () => undefined }) }));
jest.mock('../plano/TelaDoEditor', () => ({ mostrarAbaixoDaBarra: () => undefined, useTopoAbaixoDaBarra: () => undefined, FixoAbaixoDaBarra: (p: { children?: unknown }) => mockCaixa(p) }));
jest.mock('../plano/BarraDesfazer', () => ({ BarraDesfazer: () => null }));
jest.mock('../plano/BlocoAdicionar', () => ({ BlocoAdicionar: (p: { children?: unknown }) => mockCaixa(p), BotaoDoBloco: (p: Parameters<typeof mockToque>[0]) => mockToque(p) }));
jest.mock('../treino/ContadoresDoTreino', () => ({ ESPERA_DA_SELECAO: 0 }));
jest.mock('./ItemDeMobilidade', () => ({
  ItensDaSecao: ({ secao, abertoUid }: { secao: { itens: { uid: string }[] }; abertoUid: string | null }) =>
    require('react').createElement(require('react-native').View, { accessibilityLabel: `itens ${secao.itens.length}, aberto ${abertoUid}` }),
}));
jest.mock('./PreviaDaMobilidade', () => ({ PreviaDaMobilidade: () => require('react').createElement(require('react-native').View, { accessibilityLabel: 'folha da prévia' }) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const CONTEUDO: ConteudoMobilidade = {
  orientacoes: '',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [{ uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: '', observacao: '' }, { uid: 'i2', nome: 'Lunge', prescricao: '', videoUrl: '', observacao: '' }] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: 'Posterior', prescricao: '30s', videoUrl: '', observacao: '' }] },
  ],
};

const textos = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type === 'string' && typeof x.props.children === 'string').map((x) => x.props.children as string);
const rotulos = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type === 'string' && typeof x.props.accessibilityLabel === 'string').map((x) => x.props.accessibilityLabel as string);
const tocar = (raiz: Raiz, rotulo: string) => {
  const alvo = raiz.root.findAll((x) => typeof x.type !== 'string' && typeof x.props.onPress === 'function' && x.props.accessibilityLabel === rotulo)[0];
  Renderer.act(() => alvo.props.onPress());
};

describe('SecoesDeMobilidade (empilhado)', () => {
  it('Resumo compacto com totais e pendência; cartões com "Seção N de M · K itens"; a pendência abre o item', () => {
    let raiz!: Raiz;
    Renderer.act(() => { raiz = Renderer.create(<SecoesDeMobilidade conteudo={CONTEUDO} aoMudar={() => undefined} situacao="Ainda não publicado" />); });
    const t = textos(raiz);
    expect(t).toEqual(expect.arrayContaining(['Ainda não publicado', '1 pendência', 'Seção 1 de 2 · 2 itens', 'Seção 2 de 2 · 1 item']));
    // 11/12: os totais do Resumo em selos, os mesmos números de antes ("2 seções · 3 itens").
    const totais = raiz.root.find((x) => typeof x.type === 'string' && x.props['aria-label'] === 'Totais da mobilidade');
    expect(totais.findAll((x) => typeof x.type === 'string' && typeof x.props.children === 'string').map((x) => x.props.children)).toEqual(['2 seções', '3 itens']);
    expect(rotulos(raiz)).toContain('itens 2, aberto null');
    tocar(raiz, 'Abrir: Aquecimento · Lunge sem prescrição');
    expect(rotulos(raiz)).toContain('itens 2, aberto i2');
    tocar(raiz, 'Ver como o aluno vê');
    expect(rotulos(raiz)).toContain('folha da prévia');
  });

  it('mais de 5 pendências: as 5 primeiras à vista e "Mostrar mais N" abre o resto (e fecha de novo)', () => {
    let raiz!: Raiz;
    const itens = Array.from({ length: 7 }, (_, i) => ({ uid: `p${i}`, nome: `Item ${i + 1}`, prescricao: '', videoUrl: '', observacao: '' }));
    Renderer.act(() => { raiz = Renderer.create(<SecoesDeMobilidade conteudo={{ orientacoes: '', secoes: [{ uid: 's1', titulo: 'Aquecimento', itens }] }} aoMudar={() => undefined} />); });
    const abrir = () => rotulos(raiz).filter((r) => r.startsWith('Abrir: '));
    expect(abrir()).toHaveLength(5);
    expect(textos(raiz)).toContain('Mostrar mais 2');
    const alternar = () => Renderer.act(() => raiz.root.findAll((x) => typeof x.type !== 'string' && typeof x.props.onPress === 'function' && x.props['aria-expanded'] !== undefined)[0].props.onPress());
    alternar();
    expect(abrir()).toHaveLength(7);
    expect(textos(raiz)).toContain('Mostrar menos');
    alternar();
    expect(abrir()).toHaveLength(5);
  });

  it('modelo sem nome: "Sobre o modelo" nasce aberto, com os campos', () => {
    let raiz!: Raiz;
    const campos = { nome: '', descricao: '', maximoDaDescricao: 300, erroDoNome: 'Informe o nome do modelo.', aoMudarNome: () => undefined, aoMudarDescricao: () => undefined,
      orientacoes: { valor: '', aoMudar: () => undefined } };
    Renderer.act(() => { raiz = Renderer.create(<SecoesDeMobilidade conteudo={CONTEUDO} aoMudar={() => undefined} sobre={{ campos, pedidoDoNome: 0 }} />); });
    expect(rotulos(raiz)).toEqual(expect.arrayContaining(['campo Nome do modelo', 'campo Descrição (opcional)', 'campo Orientações (opcional)']));
  });
});
