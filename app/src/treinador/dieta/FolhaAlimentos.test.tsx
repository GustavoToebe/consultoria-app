import type { ReactTestInstance } from 'react-test-renderer';

import type { Alimento, CatalogoAlimento, PaginaCatalogo } from '../../api/tipos';
import { alimentoDaTaco } from '../../dominio/taco';
import { novoItem, recalcularItem } from '../../dominio/dieta';
import { SEM_FILTROS_DE_ALIMENTOS, type FiltrosDeAlimentos } from '../../dominio/escolhaDoAlimento';
import { lerDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { FolhaAlimentos, SecaoDaTaco } from './FolhaAlimentos';

/**
 * A seção "TACO" do "Escolher alimento" (17/12): busca a partir de 2 letras, só com `BIBLIOTECA_LER`, só o que a consultoria
 * não tem (`naBiblioteca=false` na API), "Tr" e "—" nos valores e o item da dieta com o id do catálogo. Dados fictícios.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 1, item: 1 }, fatorTexto: 1 }),
}));
const mockPermissoes = new Set<string>();
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (p: string) => mockPermissoes.has(p) }) }));
const mockBuscarNaTaco = jest.fn<Promise<PaginaCatalogo<CatalogoAlimento>>, [string]>();
jest.mock('../../api/rotas', () => ({ buscarNaTaco: (t: string) => mockBuscarNaTaco(t) }));
const mockFolha = jest.fn<null, [unknown]>(() => null);
jest.mock('../FolhaDeEscolhaDaBiblioteca', () => ({ FolhaDeEscolhaDaBiblioteca: (p: unknown) => mockFolha(p) }));
jest.mock('./FolhaCriarAlimento', () => ({ FolhaCriarAlimento: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('../../ui/Folha', () => ({ Folha: () => null }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: () => null }));
jest.mock('../../ui/BarraDeFiltros', () => ({ BarraDeFiltros: () => null }));
jest.mock('../../ui/Campo', () => ({ Campo: () => null, MensagemDeErro: () => null }));
jest.mock('../../ui/LinhaDaLista', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const h = require('react').createElement;
  const { Text, View } = require('react-native');
  return {
    ListaDeLinhas: ({ children }: { children?: unknown }) => h(View, null, children),
    LinhaDaLista: ({ titulo, valores, selos = [] }: { titulo: string; valores?: unknown; selos?: { texto: string }[] }) =>
      h(View, null, h(Text, null, titulo), valores, ...selos.map((x) => h(Text, { key: x.texto }, x.texto))),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
});
jest.mock('../biblioteca/ModalidadeDoExercicio', () => ({ ChipsComContagem: () => null, FiltroDeGrupos: () => null, LADO_DA_MINIATURA: 56 }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const FONTE = 'TACO 4ª ed. (2011), NEPA/UNICAMP';
const cat = (id: string, nome: string, extra: Partial<CatalogoAlimento> = {}): CatalogoAlimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2, fibra: 1.6, sodio: 1, fonte: FONTE,
  grupo: 'Cereais e derivados', codigoFonte: '3', tracos: [], fatorCorrecao: null, fatorCoccao: null, naBiblioteca: false, ...extra,
});
const ARROZ = cat('c1', 'Arroz fictício, cozido');
const ACUCAR = cat('c2', 'Açúcar fictício', { kcal: null, proteina: 0, gordura: 0, fibra: null, sodio: 0, carboidrato: 99.5, tracos: ['proteina', 'gordura', 'sodio'] });
const FRANGO = cat('c3', 'Frango fictício', { kcal: 159, proteina: 32, carboidrato: 0, gordura: 2.5, grupo: 'Carnes e derivados' });
const BATEL = cat('c4', 'Prato fictício do Batel', { fonte: 'Batel Grill. Tabela.' });

async function montar(busca: string, { filtros = SEM_FILTROS_DE_ALIMENTOS, aoEscolher = jest.fn(), idAtual }: { filtros?: FiltrosDeAlimentos; aoEscolher?: (a: Alimento) => void; idAtual?: string } = {}) {
  let a: Arvore | undefined;
  await Renderer.act(async () => { a = Renderer.create(<SecaoDaTaco busca={busca} filtros={filtros} aoEscolher={aoEscolher} idAtual={idAtual} />); });
  // A pausa da digitação (300 ms) e a resposta.
  await Renderer.act(async () => { jest.advanceTimersByTime(350); });
  await Renderer.act(async () => { await Promise.resolve(); });
  return a as Arvore;
}
const textos = (a: Arvore) => a.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => n.props.children as string);
const botoes = (a: Arvore) => {
  const nos = a.root.findAll((n: ReactTestInstance) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
  return nos.filter((n, i) => nos.findIndex((m) => m.props.accessibilityLabel === n.props.accessibilityLabel) === i);
};

beforeEach(() => {
  jest.useFakeTimers();
  mockPermissoes.clear();
  mockPermissoes.add('BIBLIOTECA_LER');
  mockBuscarNaTaco.mockReset();
  mockBuscarNaTaco.mockResolvedValue({ itens: [ARROZ, ACUCAR, FRANGO, BATEL], total: 4 });
  limparCacheDaSessao();
});
afterEach(() => jest.useRealTimers());

describe('SecaoDaTaco', () => {
  it('busca curta não consulta a TACO', async () => {
    const a = await montar('a');
    expect(mockBuscarNaTaco).not.toHaveBeenCalled();
    expect(a.toJSON()).toBeNull();
  });

  it('sem BIBLIOTECA_LER a seção não aparece nem consulta', async () => {
    mockPermissoes.clear();
    const a = await montar('arroz');
    expect(mockBuscarNaTaco).not.toHaveBeenCalled();
    expect(a.toJSON()).toBeNull();
  });

  it('lista os da TACO (sem o Batel) com o selo, "Tr", "—", o sódio e a fonte no rodapé', async () => {
    const a = await montar('  ar ');
    expect(mockBuscarNaTaco).toHaveBeenCalledWith('ar');
    expect(botoes(a).map((b) => b.props.accessibilityLabel)).toEqual(['Arroz fictício, cozido, TACO', 'Açúcar fictício, TACO', 'Frango fictício, TACO']);
    const t = textos(a);
    expect(t).toContain('TACO');
    expect(t).toContain('— kcal');
    expect(t).toContain('P Tr');
    expect(t).toContain('G Tr');
    expect(t).toContain('Fibra —');
    expect(t).toContain('Sódio Tr');
    expect(t).toContain('Sódio 1 mg');
    expect(t.some((x) => x.startsWith('TACO 4ª ed., NEPA/UNICAMP, 2011 · Alimentos da TACO: carboidrato e calorias como na tabela oficial'))).toBe(true);
    expect(t.some((x) => x.includes('Batel'))).toBe(false);
  });

  it('escolher entrega o alimento da TACO (id do catálogo) e o guarda na sessão; o item da dieta recalcula por ele', async () => {
    const aoEscolher = jest.fn();
    const a = await montar('arroz', { aoEscolher });
    await Renderer.act(async () => { botoes(a)[0].props.onPress(); });
    const escolhido = aoEscolher.mock.calls[0][0] as Alimento;
    expect(escolhido).toMatchObject({ id: 'c1', origem: 'TACO', kcal: 128 });
    expect(lerDaSessao(`taco:item:c1`)).toEqual(escolhido);
    const item = recalcularItem({ ...novoItem(escolhido), quantidade: 50 }, escolhido);
    expect(item).toMatchObject({ alimentoId: 'c1', manual: false, kcal: 64, proteina: 1.25, carboidrato: 14.05, gordura: 0.1, fibra: 0.8 });
    // Sem kcal na TACO, o item fica sem kcal ("—"), nunca 0.
    await Renderer.act(async () => { botoes(a)[1].props.onPress(); });
    const semKcal = aoEscolher.mock.calls[1][0] as Alimento;
    expect(recalcularItem({ ...novoItem(semKcal), quantidade: 10 }, semKcal).kcal).toBeNull();
  });

  it('na troca, o filtro de macro predominante da lista; o próprio alimento do item não aparece (19/12)', async () => {
    const a = await montar('fic', { filtros: { ...SEM_FILTROS_DE_ALIMENTOS, macros: new Set(['proteina']) } });
    expect(botoes(a).map((b) => b.props.accessibilityLabel)).toEqual(['Frango fictício, TACO']);
    const semOAtual = await montar('fic', { idAtual: 'c1' });
    expect(botoes(semOAtual).map((b) => b.props.accessibilityLabel)).toEqual(['Açúcar fictício, TACO', 'Frango fictício, TACO']);
  });

  it('"Mostrando X de Y" quando a busca casa mais do que mostra', async () => {
    mockBuscarNaTaco.mockResolvedValue({ itens: Array.from({ length: 35 }, (_, i) => cat(`t${i}`, `Fictício ${i}`)), total: 35 });
    const a = await montar('fic');
    expect(botoes(a)).toHaveLength(30);
    expect(textos(a)).toContain('Mostrando 30 de 35. Refine a busca ou escolha um grupo para ver mais.');
  });
});


describe('adicionar vários de uma vez', () => {
  interface PropsDaCasca {
    multiplo: boolean; marcado: (a: Alimento) => boolean; aoAcionar: (a: Alimento) => void;
    statusDoRodape: { props: { children: string } }; rodape: { props: { quantos: number; rotulo: string; aoAdicionar: () => void } };
  }
  const casca = () => mockFolha.mock.calls.at(-1)![0] as PropsDaCasca;
  const acionar = (a: Alimento) => Renderer.act(async () => { casca().aoAcionar(a); });

  it('marca, desmarca e entrega a lista na ordem da escolha, só no botão do rodapé', async () => {
    const [arroz, frango, acucar] = [ARROZ, FRANGO, ACUCAR].map(alimentoDaTaco);
    const adicionar = jest.fn();
    await Renderer.act(async () => { Renderer.create(<FolhaAlimentos alimentos={[arroz, frango, acucar]} aoAdicionar={adicionar} aoFechar={jest.fn()} />); });
    expect(casca().multiplo).toBe(true);
    expect(casca().rodape.props).toMatchObject({ quantos: 0, rotulo: 'Adicionar alimento' });
    await acionar(frango);
    await acionar(acucar);
    await acionar(arroz);
    await acionar(acucar);
    expect([arroz, frango, acucar].map(casca().marcado)).toEqual([true, true, false]);
    expect(casca().statusDoRodape.props.children).toBe(`2 marcados: ${frango.nome}, ${arroz.nome}`);
    expect(casca().rodape.props.rotulo).toBe('Adicionar 2 alimentos');
    expect(adicionar).not.toHaveBeenCalled();
    casca().rodape.props.aoAdicionar();
    expect(adicionar.mock.calls[0][0].map((a: Alimento) => a.id)).toEqual([frango.id, arroz.id]);
  });

  it('com escolha única (ligar um termo) nada muda: um toque entrega', async () => {
    const arroz = alimentoDaTaco(ARROZ);
    const escolher = jest.fn();
    await Renderer.act(async () => { Renderer.create(<FolhaAlimentos alimentos={[arroz]} aoEscolher={escolher} aoFechar={jest.fn()} />); });
    expect(casca()).toMatchObject({ multiplo: false, rodape: undefined });
    await acionar(arroz);
    expect(escolher).toHaveBeenCalledWith(arroz, undefined);
  });
});

describe('troca com equivalência na folha', () => {
  it('entrega o modo padrão e bloqueia candidato sem o nutriente, inclusive ao acionar pelo teclado', async () => {
    const arroz = alimentoDaTaco(ARROZ);
    const semCalorias = alimentoDaTaco(ACUCAR);
    const atual = recalcularItem({ ...novoItem(arroz), quantidade: 150 }, arroz);
    const escolher = jest.fn();
    const fechar = jest.fn();
    await Renderer.act(async () => { Renderer.create(<FolhaAlimentos alimentos={[arroz, semCalorias]} atual={atual} aoEscolher={escolher} aoFechar={fechar} />); });
    const props = mockFolha.mock.calls.at(-1)![0] as { aoAcionar: (a: Alimento) => void; itens: Alimento[] };
    // O próprio alimento do item não é oferecido (19/12).
    expect(props.itens.map((a) => a.id)).toEqual([semCalorias.id]);
    props.aoAcionar(semCalorias);
    expect(escolher).not.toHaveBeenCalled();
    props.aoAcionar(alimentoDaTaco(FRANGO));
    expect(escolher).toHaveBeenCalledWith(expect.objectContaining({ id: FRANGO.id }), 'kcal');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('na troca: topo fixo, busca e chips numa linha, contagem no fim e "Limpar filtros" só na barra; fora dela, a folha de sempre', async () => {
    const arroz = alimentoDaTaco(ARROZ);
    const atual = recalcularItem({ ...novoItem(arroz), quantidade: 150 }, arroz);
    await Renderer.act(async () => { Renderer.create(<FolhaAlimentos alimentos={[arroz]} atual={atual} aoEscolher={jest.fn()} aoFechar={jest.fn()} />); });
    const troca = mockFolha.mock.calls.at(-1)![0] as { faixaFixa?: unknown; barraEmUmaLinha?: boolean; limparNoPainel?: boolean; fimDaBarra?: unknown; aviso?: unknown };
    expect(troca).toMatchObject({ barraEmUmaLinha: true, limparNoPainel: false });
    expect(troca.faixaFixa).toBeTruthy();
    expect(troca.fimDaBarra).toBeInstanceOf(Function);
    expect(troca.aviso).toBeUndefined();
    await Renderer.act(async () => { Renderer.create(<FolhaAlimentos alimentos={[arroz]} aoEscolher={jest.fn()} aoFechar={jest.fn()} />); });
    const comum = mockFolha.mock.calls.at(-1)![0] as { faixaFixa?: unknown; barraEmUmaLinha?: boolean; limparNoPainel?: boolean; fimDaBarra?: unknown };
    expect(comum).toMatchObject({ barraEmUmaLinha: false, limparNoPainel: true, faixaFixa: undefined, fimDaBarra: undefined });
  });
});
