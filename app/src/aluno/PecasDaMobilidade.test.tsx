/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { StyleSheet } from 'react-native';

import { ESCURO } from '../tema/tokens';
import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade } from './PecasDaMobilidade';

/** As peças da mobilidade (28/12): o que a prévia do treinador vê, sem nada para marcar, e o verde do dia no aluno. */
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../ui/Texto', () => ({ Texto: (props: object) => require('react').createElement(require('react-native').Text, props) }));
jest.mock('../ui/Cartao', () => ({ Cartao: ({ cabecalho, children }: { cabecalho?: unknown; children?: unknown }) => require('react').createElement(require('react-native').View, null, cabecalho, children) }));
jest.mock('../tema/TemaProvider', () => {
  const t = require('../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, variante: 'escuro', fatorTexto: 1 }) };
});

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const TEXTO = 'Faça antes do treino, sem pressa.';
const secao = { uid: 's', titulo: 'Quadril', itens: [
  { uid: 'antes', nome: 'Feito de antes', prescricao: '2 x 10', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', observacao: 'Sem dor.' },
  { uid: 'nao', nome: 'Não feito', prescricao: null, videoUrl: null },
] };

const montar = (elemento: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => { r = create(elemento); });
  return r;
};
const botoes = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
const temTexto = (r: ReactTestRenderer, texto: string) => r.root.findAll((n) => n.props.children === texto).length > 0;
/** Só o começo do texto (duas linhas), como na linha fechada. */
const cortado = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.children === TEXTO && n.props.numberOfLines === 2).length > 0;
const fundo = (r: ReactTestRenderer, uid: string) => StyleSheet.flatten(r.root.findByProps({ testID: `mobilidade-item-${uid}` }).props.style).backgroundColor;

describe('orientações', () => {
  it('sem texto (nulo ou em branco), nada aparece', () => {
    expect(montar(<CartaoDasOrientacoesDaMobilidade texto={null} />).toJSON()).toBeNull();
    expect(montar(<CartaoDasOrientacoesDaMobilidade texto="   " />).toJSON()).toBeNull();
  });

  it('na prévia do treinador ficam sempre à vista, sem botão', () => {
    const r = montar(<CartaoDasOrientacoesDaMobilidade texto={TEXTO} />);
    expect(temTexto(r, TEXTO)).toBe(true);
    expect(botoes(r)).toHaveLength(0);
  });

  it('no aluno são uma linha que abre no toque, com o estado anunciado; fechada, o começo do texto continua à vista (30/12)', () => {
    const alternar = jest.fn();
    const r = montar(<CartaoDasOrientacoesDaMobilidade texto={TEXTO} aberta={false} aoAlternar={alternar} />);
    expect(cortado(r)).toBe(true);
    expect(botoes(r)[0].props.accessibilityState).toEqual({ expanded: false });
    act(() => botoes(r)[0].props.onPress());
    expect(alternar).toHaveBeenCalledTimes(1);
    act(() => r.update(<CartaoDasOrientacoesDaMobilidade texto={TEXTO} aberta aoAlternar={alternar} />));
    expect(temTexto(r, TEXTO)).toBe(true);
    expect(cortado(r)).toBe(false);
  });
});

describe('bloco', () => {
  it('na prévia do treinador só o vídeo é botão (item sem link não tem), e nada fica verde', () => {
    const verVideo = jest.fn();
    const r = montar(<CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={verVideo} />);
    expect(botoes(r).map((b) => b.props.accessibilityLabel)).toEqual(['Ver vídeo de Feito de antes']);
    act(() => botoes(r)[0].props.onPress());
    expect(verVideo).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ', 'Feito de antes');
    expect(temTexto(r, '2 itens')).toBe(true);
    expect([fundo(r, 'antes'), fundo(r, 'nao')]).toEqual(['transparent', 'transparent']);
    expect(temTexto(r, 'Do seu treinador')).toBe(true); // é o que o aluno vê
  });

  it('na leitura do próprio treinador o título é "Observação", nunca "Do seu treinador"', () => {
    const r = montar(<CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={() => {}} tituloDaObservacao="Observação" />);
    expect(temTexto(r, 'Observação')).toBe(true);
    expect(temTexto(r, 'Sem dor.')).toBe(true);
    expect(temTexto(r, 'Do seu treinador')).toBe(false);
  });

  it('no aluno, o feito do dia é verde, também o que já estava feito ao abrir (28/12)', () => {
    const r = montar(<CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={() => {}} feitos={new Set(['antes'])} aoAlternar={() => {}} />);
    expect(fundo(r, 'antes')).toBe(ESCURO.sucessoSuave);
    expect(fundo(r, 'nao')).toBe('transparent');
    expect(temTexto(r, '1 de 2 feitos')).toBe(true);
  });

  it('completo e recolhido, é uma linha com a contagem no nome; aberto, mostra os itens', () => {
    const todos = new Set(['antes', 'nao']);
    const bloco = (aberto: boolean) => <CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={() => {}} feitos={todos} aberto={aberto} aoAlternar={() => {}} />;
    const r = montar(bloco(false));
    expect(botoes(r).map((b) => b.props.accessibilityLabel)).toEqual(['Quadril, 2 de 2 feitos']);
    expect(r.root.findAllByProps({ testID: 'mobilidade-item-antes' })).toHaveLength(0);
    act(() => r.update(bloco(true)));
    expect(r.root.findAllByProps({ testID: 'mobilidade-item-antes' }).length).toBeGreaterThan(0);
  });
});
