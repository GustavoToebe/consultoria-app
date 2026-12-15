/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { FolhaDeEscolhaDaBiblioteca } from './FolhaDeEscolhaDaBiblioteca';

/**
 * A casca de escolher da biblioteca (14/12): busca, filtros do painel ao lado (com a janela de 1440 ou mais), "Limpar filtros",
 * chips que se tiram e a marca "Atual" (escolher o atual só fecha). A folha, a barra e o painel viram nós mínimos; dados fictícios.
 */
const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => ReactNode)(...a);
jest.mock('../ui/Folha', () => ({
  Folha: ({ children, aoLado, rodape }: { children?: ReactNode; aoLado?: ReactNode; rodape?: ReactNode }) => h(require('react-native').View, null, aoLado, children, rodape),
}));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => h(require('react-native').Text, null, children) }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => h(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../ui/Estados', () => ({ MensagemErro: () => null }));
jest.mock('../ui/MostrarMais', () => ({ MostrarMais: () => null, useMostrarMais: () => ({ limite: 50, mostrarMais: jest.fn() }) }));
jest.mock('../ui/LinhaDaLista', () => ({ ListaDeLinhas: ({ children }: { children?: ReactNode }) => h(require('react-native').View, null, children) }));
jest.mock('./treino/PainelDeFiltrosDaEscolha', () => ({
  PainelAoLado: ({ children, aoLimpar }: { children?: ReactNode; aoLimpar?: () => void }) =>
    h(require('react-native').View, null, aoLimpar ? h(require('react-native').Pressable, { accessibilityLabel: 'Limpar filtros', onPress: aoLimpar }) : null, children),
  CabecalhoPorCima: () => null,
  CorpoPorCima: ({ children }: { children?: ReactNode }) => h(require('react-native').View, null, children),
}));
jest.mock('../ui/BarraDeFiltros', () => ({
  useContagemDoRascunho: () => null,
  BarraDeFiltros: ({ busca, chips, aoTirar }: { busca: { valor: string; aoMudar: (t: string) => void }; chips: { chave: string; texto: string }[]; aoTirar: (c: string) => void }) =>
    h(require('react-native').View, null,
      h(require('react-native').TextInput, { accessibilityLabel: 'Buscar', value: busca.valor, onChangeText: busca.aoMudar }),
      ...chips.map((c) => h(require('react-native').Pressable, { key: c.chave, accessibilityLabel: `Tirar ${c.texto}`, onPress: () => aoTirar(c.chave) }))),
}));

interface Item { id: string; nome: string; grupo: string }
type Filtros = ReadonlySet<string>;
const ITENS: Item[] = [{ id: 'a', nome: 'Arroz', grupo: 'Cereais' }, { id: 'b', nome: 'Banana', grupo: 'Frutas' }, { id: 'f', nome: 'Farinha', grupo: 'Cereais' }];
const GRUPOS = ['Cereais', 'Frutas'];

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 1600, height: 900, scale: 1, fontScale: 1 });
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

function montar(extra: { idAtual?: string; filtrosAoAbrir?: Filtros } = {}) {
  const aoAcionar = jest.fn();
  const aoFechar = jest.fn();
  let raiz!: ReactTestRenderer;
  act(() => {
    raiz = create(
      <FolhaDeEscolhaDaBiblioteca<Item, Filtros>
        visivel titulo="Escolher" assunto="itens" itens={ITENS} idDe={(t) => t.id}
        filtrosAoAbrir={extra.filtrosAoAbrir ?? new Set()} limpo={new Set()}
        chaveDosFiltros={(f) => [...f].sort().join(',')}
        chips={(f) => [...f].map((g) => ({ chave: 'grupos', texto: `Grupo: ${g}` }))}
        semOFiltro={() => new Set()}
        passa={(t, f, busca) => (f.size === 0 || f.has(t.grupo)) && t.nome.toLowerCase().includes(busca.toLowerCase())}
        // Os seletores mostram a contagem de cada grupo sobre a lista inteira.
        seletores={(f, mudar) => h(require('react-native').View, null, ...GRUPOS.map((g) => h(require('react-native').Pressable, {
          key: g, accessibilityLabel: `${g} ${ITENS.filter((t) => t.grupo === g).length}`, accessibilityState: { checked: f.has(g) }, onPress: () => mudar(new Set([g])),
        })))}
        rotuloDoMostrar={(n) => `Mostrar ${n}`}
        busca={{ rotulo: 'Buscar', placeholder: '' }}
        idAtual={extra.idAtual}
        rotuloDaLista="Itens"
        rotuloDaOpcao={(t, atual) => [t.nome, atual ? 'atual' : ''].filter(Boolean).join(', ')}
        linha={(t, { atual }) => h(require('react-native').Text, null, `${t.nome}${atual ? ' · Atual' : ''}`)}
        aoAcionar={aoAcionar}
        vazio={({ busca }) => `Nada com “${busca}”.`}
        aoFechar={aoFechar} />,
    );
  });
  return { raiz, aoAcionar, aoFechar };
}
const opcoes = (raiz: ReactTestRenderer) => raiz.root.findAll((n) => n.props.role === 'option' && typeof n.props.onPress === 'function').map((n) => n.props.accessibilityLabel as string);
const porRotulo = (raiz: ReactTestRenderer, r: string) => raiz.root.find((n) => n.props.accessibilityLabel === r && typeof n.props.onPress === 'function');
const textos = (raiz: ReactTestRenderer) => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));

it('a busca filtra a lista e, sem resultado, diz o que buscou', () => {
  const { raiz } = montar();
  expect(opcoes(raiz)).toEqual(['Arroz', 'Banana', 'Farinha']);
  act(() => { raiz.root.findByType(require('react-native').TextInput).props.onChangeText('ban'); });
  expect(opcoes(raiz)).toEqual(['Banana']);
  act(() => { raiz.root.findByType(require('react-native').TextInput).props.onChangeText('zzz'); });
  expect(opcoes(raiz)).toEqual([]);
  expect(textos(raiz)).toContain('Nada com “zzz”.');
});

it('o filtro do painel ao lado vale depois da pausa, com a contagem no seletor; o chip e o "Limpar filtros" tiram', () => {
  const { raiz } = montar();
  expect(porRotulo(raiz, 'Cereais 2')).toBeTruthy();
  act(() => { porRotulo(raiz, 'Cereais 2').props.onPress(); });
  // Ainda pendente: a lista só muda depois da pausa da aplicação ao vivo.
  expect(opcoes(raiz)).toEqual(['Arroz', 'Banana', 'Farinha']);
  act(() => { jest.advanceTimersByTime(200); });
  expect(opcoes(raiz)).toEqual(['Arroz', 'Farinha']);
  act(() => { porRotulo(raiz, 'Tirar Grupo: Cereais').props.onPress(); });
  expect(opcoes(raiz)).toEqual(['Arroz', 'Banana', 'Farinha']);
  act(() => { porRotulo(raiz, 'Frutas 1').props.onPress(); });
  act(() => { jest.advanceTimersByTime(200); });
  expect(opcoes(raiz)).toEqual(['Banana']);
  act(() => { porRotulo(raiz, 'Limpar filtros').props.onPress(); });
  expect(opcoes(raiz)).toEqual(['Arroz', 'Banana', 'Farinha']);
});

it('abre com o pré-filtro (um chip que se tira)', () => {
  const { raiz } = montar({ filtrosAoAbrir: new Set(['Frutas']) });
  expect(opcoes(raiz)).toEqual(['Banana']);
  act(() => { porRotulo(raiz, 'Tirar Grupo: Frutas').props.onPress(); });
  expect(opcoes(raiz)).toEqual(['Arroz', 'Banana', 'Farinha']);
});

it('o atual tem a marca "Atual"; escolhê-lo só fecha, os outros são escolhidos', () => {
  const { raiz, aoAcionar, aoFechar } = montar({ idAtual: 'b' });
  expect(opcoes(raiz)).toEqual(['Arroz', 'Banana, atual', 'Farinha']);
  expect(textos(raiz)).toContain('Banana · Atual');
  act(() => { porRotulo(raiz, 'Banana, atual').props.onPress(); });
  expect(aoFechar).toHaveBeenCalledTimes(1);
  expect(aoAcionar).not.toHaveBeenCalled();
  act(() => { porRotulo(raiz, 'Farinha').props.onPress(); });
  expect(aoAcionar).toHaveBeenCalledWith(ITENS[2]);
});
