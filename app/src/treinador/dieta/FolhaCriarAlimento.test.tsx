import { Text } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import type { Alimento, AlimentoRequest, CatalogoAlimento } from '../../api/tipos';
import { FolhaCriarAlimento } from './FolhaCriarAlimento';

/**
 * "Criar alimento" reorganizado (18/12, `docs/planos/criar-alimento-18-12.md`): base por porção e por unidade, "Calcular
 * pelos macros", aviso de kcal × macros, parecido com "Usar este", grupo novo e o "Falta: …" do Salvar. As peças de `ui/`
 * viram elementos com as props, para o teste ler e acionar. Dados fictícios.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
// Declaração de função (içada junto com os `jest.mock`), não `const`.
function mockPeca(nome: string) {
  return (p: { children?: unknown; rodape?: unknown; statusDoRodape?: unknown }) =>
    require('react').createElement(nome, p, p.children, p.rodape, p.statusDoRodape);
}
jest.mock('../../ui/Folha', () => ({ Folha: mockPeca('Folha') }));
jest.mock('../../ui/Campo', () => ({ Campo: mockPeca('Campo') }));
jest.mock('../../ui/Botao', () => ({ Botao: mockPeca('Botao') }));
jest.mock('../../ui/Escolha', () => ({ Escolha: mockPeca('Escolha') }));
jest.mock('../../ui/EscolhaSuspensa', () => ({ EscolhaSuspensa: mockPeca('EscolhaSuspensa') }));
jest.mock('../../ui/Estados', () => ({ Alerta: mockPeca('Alerta'), MensagemErro: mockPeca('MensagemErro') }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: mockPeca('ListaComIcones') }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
/* eslint-enable @typescript-eslint/no-require-imports */
const mockPermissoes = new Set<string>(['BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR']);
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (p: string) => mockPermissoes.has(p) }) }));
const mockSimilares = jest.fn<Promise<Alimento[]>, [string, string]>(async () => []);
const mockDaTaco = jest.fn<Promise<CatalogoAlimento[]>, [string]>(async () => []);
const mockCriar = jest.fn<Promise<Alimento>, [AlimentoRequest, unknown]>(async (dados) => ({ ...dados, id: 'novo', origem: 'MANUAL' }));
jest.mock('../../api/rotas', () => ({
  similaresDeAlimento: (n: string, g: string) => mockSimilares(n, g),
  similaresDaTaco: (n: string) => mockDaTaco(n),
  gruposDoCatalogo: async () => ['Frutas e derivados'],
  criarAlimentoNaMontagem: (d: AlimentoRequest, e: unknown) => mockCriar(d, e),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const ARROZ: Alimento = {
  id: 'a1', nome: 'Arroz fictício cozido', baseQuantidade: 100, baseUnidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2,
  gramasPorUnidade: null, fonte: 'TACO 4ª ed. (2011), NEPA/UNICAMP', origem: 'CATALOGO', fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais e derivados',
};

let arvore: Arvore;
let aoUsar: jest.Mock;
async function abrir(nome = 'Granola fictícia') {
  aoUsar = jest.fn();
  await Renderer.act(async () => {
    arvore = Renderer.create(<FolhaCriarAlimento inicial={nome} aoUsar={aoUsar} aoFechar={() => undefined} gruposDaConsultoria={['Cereais e derivados', null]} />);
  });
}
const peca = (tipo: string, rotulo: string) => arvore.root.find((n) => n.type === tipo && n.props.rotulo === rotulo);
const pecas = (tipo: string, rotulo: string) => arvore.root.findAll((n) => n.type === tipo && n.props.rotulo === rotulo);
const porTipo = (tipo: string) => arvore.root.findAll((n) => n.type === tipo);
const avisos = () => porTipo('Alerta');
const textos = () => arvore.root.findAllByType(Text).map((n: ReactTestInstance) => ([] as unknown[]).concat(n.props.children).join(''));
const digitar = (rotulo: string, valor: string) => Renderer.act(() => { peca('Campo', rotulo).props.aoMudar(valor); });
const escolherBase = (valor: string) => Renderer.act(() => { peca('Escolha', 'Base dos valores').props.aoMudar(valor); });
const salvar = () => peca('Botao', 'Salvar na biblioteca');
const tocarSalvar = () => Renderer.act(async () => { salvar().props.aoTocar(); });

beforeEach(() => { mockSimilares.mockClear(); mockCriar.mockClear(); });
// Desmonta antes do fim: a pausa da busca (`useAtrasado`) não dispara depois do teste.
afterEach(() => Renderer.act(() => { arvore.unmount(); }));

describe('FolhaCriarAlimento', () => {
  it('diz o que falta no Salvar: sem calorias nem os três macros, fica apagado', async () => {
    await abrir();
    expect(salvar().props).toMatchObject({ desabilitado: true, motivo: 'Falta: calorias' });
    await digitar('Proteína', '10');
    await digitar('Carboidrato', '20');
    expect(salvar().props.motivo).toBe('Falta: calorias');
    await digitar('Gordura', '5');
    expect(salvar().props).toMatchObject({ desabilitado: false, motivo: undefined });
    expect(pecas('Botao', 'Cancelar')).toHaveLength(1);
  });

  it('por porção da embalagem: mostra e grava por 100 g', async () => {
    await abrir();
    await escolherBase('porcao');
    await digitar('Calorias', '235,2');
    expect(salvar().props.motivo).toBe('Falta: peso da porção');
    await digitar('Porção', '40');
    expect(textos()).toContain('= 588 kcal por 100 g');
    await digitar('Proteína', '3');
    await tocarSalvar();
    expect(mockCriar).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Granola fictícia', baseQuantidade: 100, baseUnidade: 'g', kcal: 588, proteina: 7.5 }), null);
    expect(aoUsar).toHaveBeenCalledWith(expect.objectContaining({ id: 'novo' }));
  });

  it('por unidade exige o peso e grava por 1 un, sem a medida caseira', async () => {
    await abrir();
    await escolherBase('unidade');
    await digitar('Calorias', '70');
    expect(salvar().props.motivo).toBe('Falta: peso da unidade');
    expect(pecas('Campo', 'Medida caseira (opcional)')).toHaveLength(0);
    await digitar('Peso da unidade', '50');
    await tocarSalvar();
    expect(mockCriar).toHaveBeenCalledWith(expect.objectContaining({ baseQuantidade: 1, baseUnidade: 'un', gramasPorUnidade: 50, kcal: 70 }), null);
  });

  it('"Calcular pelos macros" só com as calorias vazias e os três macros; preenche 4/4/9', async () => {
    await abrir();
    expect(pecas('Botao', 'Calcular pelos macros')).toHaveLength(0);
    await digitar('Proteína', '10');
    await digitar('Carboidrato', '20');
    await digitar('Gordura', '5');
    await Renderer.act(() => { peca('Botao', 'Calcular pelos macros').props.aoTocar(); });
    expect(peca('Campo', 'Calorias').props.valor).toBe('165');
    expect(pecas('Botao', 'Calcular pelos macros')).toHaveLength(0);
  });

  it('avisa quando as calorias e os macros diferem muito', async () => {
    await abrir();
    const aviso = () => avisos().filter((n) => n.props.texto === 'As calorias não batem com os macros. Confira.');
    await digitar('Calorias', '170');
    await digitar('Proteína', '10');
    await digitar('Carboidrato', '20');
    await digitar('Gordura', '5');
    expect(aviso()).toHaveLength(0);
    await digitar('Calorias', '85');
    expect(aviso()).toHaveLength(1);
    expect(aviso()[0]!.props.tom).toBe('atencao');
  });

  it('parecido da TACO sem cópia na biblioteca: "Usar este" entrega o item da TACO', async () => {
    mockDaTaco.mockResolvedValueOnce([{ id: 't1', nome: 'Granola fictícia da tabela', baseQuantidade: 100, baseUnidade: 'g', kcal: 400, proteina: 10, carboidrato: 60, gordura: 12 } as CatalogoAlimento]);
    jest.useFakeTimers();
    await abrir();
    await Renderer.act(async () => { jest.advanceTimersByTime(1000); });
    jest.useRealTimers();
    expect(textos()).toContain('Já existe parecido: Granola fictícia da tabela (TACO)');
    await Renderer.act(async () => { peca('Botao', 'Usar este').props.aoTocar(); });
    expect(aoUsar).toHaveBeenCalledWith(expect.objectContaining({ id: 't1', origem: 'TACO' }));
  });

  it('a marca digitada vai no alimento criado', async () => {
    await abrir();
    await digitar('Calorias', '400');
    await digitar('Marca (opcional)', ' Marca Fictícia ');
    await tocarSalvar();
    expect(mockCriar).toHaveBeenCalledWith(expect.objectContaining({ marca: 'Marca Fictícia' }), null);
  });

  it('parecido da biblioteca: "Já existe parecido: … (TACO)" e "Usar este"', async () => {
    jest.useFakeTimers();
    mockSimilares.mockResolvedValue([ARROZ]);
    try {
      await abrir('Arroz fictício');
      await Renderer.act(async () => { jest.advanceTimersByTime(400); });
      await Renderer.act(async () => { await Promise.resolve(); });
    } finally { jest.useRealTimers(); }
    expect(mockSimilares).toHaveBeenCalledWith('Arroz fictício', '');
    expect(textos()).toContain('Já existe parecido: Arroz fictício cozido (TACO)');
    const usar = peca('Botao', 'Usar este');
    expect(usar.props.rotuloAcessivel).toBe('Usar este: Arroz fictício cozido');
    usar.props.aoTocar();
    expect(aoUsar).toHaveBeenCalledWith(ARROZ);
  });

  it('grupo: os da consultoria e do catálogo, "Novo grupo" pelo texto digitado', async () => {
    await abrir();
    const grupo = () => peca('EscolhaSuspensa', 'Grupo na lista de compras');
    expect(grupo().props.opcoes.map((o: { rotulo: string }) => o.rotulo)).toEqual(['Não informado', 'Cereais e derivados', 'Frutas e derivados']);
    expect(grupo().props.digitado.opcao('cereais E derivados')).toMatchObject({ valor: 'Cereais e derivados' });
    const novo = grupo().props.digitado.opcao('Marmitas');
    expect(novo).toEqual({ valor: 'Marmitas', rotulo: 'Usar “Marmitas”', detalhe: 'Novo grupo' });
    await Renderer.act(() => { grupo().props.aoMudar(novo.valor); });
    await digitar('Calorias', '120');
    await digitar('Medida caseira (opcional)', 'colher de sopa');
    expect(salvar().props.motivo).toBe('Falta: peso da medida');
    await digitar('Peso da medida', '15');
    await tocarSalvar();
    expect(mockCriar).toHaveBeenCalledWith(expect.objectContaining({ grupo: 'Marmitas', medidasCaseiras: [{ nome: 'colher de sopa', quantidade: 15 }] }), null);
  });
});
