/* eslint-disable @typescript-eslint/no-require-imports */
import type { OpcaoSuspensa } from '../dominio/escolhaSuspensa';
import { EscolhaSuspensa } from './EscolhaSuspensa';

jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Campo', () => ({
  Campo: () => null, useAnunciarErro: () => undefined,
  MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, null, erro),
}));
jest.mock('./Folha', () => ({ Folha: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');

const AZUL = '#2563eb';
const OPCOES: OpcaoSuspensa<string>[] = [{ valor: 'WS', rotulo: 'WS', cor: AZUL }, { valor: 'AQ', rotulo: 'Aquecimento' }];

function montar(props: Partial<Parameters<typeof EscolhaSuspensa<string | null>>[0]> = {}) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<EscolhaSuspensa<string | null> rotulo="Tipo" valor="WS" opcoes={OPCOES} aoMudar={() => undefined} semBusca {...props} />);
  });
  const botao = () => raiz.root.find((x) => x.props.accessibilityRole === 'button' && typeof x.props.onPress === 'function');
  const bolinhas = () => raiz.root.findAll((x) => x.props.testID === 'bolinha-da-opcao' && typeof x.type === 'string');
  return { raiz, botao, bolinhas };
}

describe('EscolhaSuspensa', () => {
  it('sem rotuloAcessivel o nome do botão é o rótulo visível com o valor (como antes)', () => {
    expect(montar().botao().props.accessibilityLabel).toBe('Tipo: WS. Escolher.');
  });

  it('rotuloAcessivel troca só o nome acessível; o rótulo visível continua curto', () => {
    const { raiz, botao } = montar({ rotulo: 'RIR', rotuloAcessivel: 'Série 1 · RIR', valor: '2', opcoes: [{ valor: '2', rotulo: '2' }] });
    expect(botao().props.accessibilityLabel).toBe('Série 1 · RIR: 2. Escolher.');
    expect(raiz.root.findAllByType(RN.Text).some((t) => t.props.children === 'RIR')).toBe(true);
  });

  it('a bolinha da cor aparece no botão fechado quando a escolhida tem cor, e em cada opção com cor na lista', () => {
    const { botao, bolinhas } = montar();
    expect(bolinhas()).toHaveLength(1);
    expect(RN.StyleSheet.flatten(bolinhas()[0].props.style).backgroundColor).toBe(AZUL);
    Renderer.act(() => botao().props.onPress());
    // Botão + a opção WS; "Aquecimento" não tem cor.
    expect(bolinhas()).toHaveLength(2);
  });

  it('sem busca e sem nada escolhido, nenhuma opção abre com cara de escolhida', () => {
    const { ESCURO } = require('../tema/tokens') as typeof import('../tema/tokens');
    const abrir = (valor: string | null) => {
      const { raiz, botao } = montar({ valor, semEscolha: 'Escolher' });
      Renderer.act(() => botao().props.onPress());
      return raiz.root.findAll((x) => x.props.role === 'option' && typeof x.props.onPress === 'function')
        .map((x) => [x.props['aria-selected'], RN.StyleSheet.flatten(x.props.style).backgroundColor]);
    };
    expect(abrir(null)).toEqual([[false, 'transparent'], [false, 'transparent']]);
    expect(abrir('WS')).toEqual([[true, ESCURO.sobre], [false, 'transparent']]);
  });

  it('aoSair: avisa quando a lista fecha sem escolha; escolher não é sair', () => {
    const aoSair = jest.fn();
    const { raiz, botao } = montar({ aoSair });
    const fechar = () => raiz.root.find((x) => x.props.accessibilityLabel === 'Fechar Tipo' || typeof x.props.aoFechar === 'function' && x.props.visivel === true);
    Renderer.act(() => botao().props.onPress());
    const alvo = fechar();
    Renderer.act(() => (alvo.props.aoFechar ?? alvo.props.onPress)());
    expect(aoSair).toHaveBeenCalledTimes(1);
    Renderer.act(() => botao().props.onPress());
    Renderer.act(() => raiz.root.find((x) => x.props.role === 'option' && x.props.accessibilityLabel === 'Aquecimento' && typeof x.props.onPress === 'function').props.onPress());
    expect(aoSair).toHaveBeenCalledTimes(1);
  });

  it('sem cor nenhuma não desenha bolinha', () => {
    const { botao, bolinhas } = montar({ valor: 'AQ', opcoes: [{ valor: 'AQ', rotulo: 'Aquecimento' }] });
    expect(bolinhas()).toHaveLength(0);
    Renderer.act(() => botao().props.onPress());
    expect(bolinhas()).toHaveLength(0);
  });

  it('o minHeight de quem chama vale sobre a altura padrão do botão', () => {
    const { botao } = montar({ style: { minHeight: 46 } });
    const estilo = RN.StyleSheet.flatten(botao().props.style({ pressed: false, hovered: false }));
    expect(estilo.minHeight).toBe(46);
  });

  it('desabilitado: não abre, diz o motivo e fica no cinza único (superficie3 + borda)', () => {
    const cores = require('../tema/tokens').ESCURO;
    const { botao, bolinhas } = montar({ desabilitado: true, motivo: 'Ligue os lembretes.' });
    expect(botao().props.disabled).toBe(true);
    expect(botao().props.accessibilityState).toMatchObject({ disabled: true });
    expect(botao().props.accessibilityHint).toBe('Ligue os lembretes.');
    const estilo = RN.StyleSheet.flatten(botao().props.style({ pressed: false, hovered: false }));
    expect(estilo).toMatchObject({ backgroundColor: cores.superficie3, borderColor: cores.borda });
    expect(bolinhas()).toHaveLength(1);
  });

  it('sem escolha mostra o convite de quem chama ("Escolher") uma vez só; sem o convite, o "—" de sempre', () => {
    const { raiz, botao } = montar({ rotulo: 'Posição', rotuloAcessivel: 'Posição da foto 2', valor: null, semEscolha: 'Escolher' });
    expect(botao().props.accessibilityLabel).toBe('Posição da foto 2: Escolher.');
    expect(raiz.root.findAllByType(RN.Text).some((t) => t.props.children === 'Escolher')).toBe(true);
    expect(montar({ valor: null }).botao().props.accessibilityLabel).toBe('Tipo: —. Escolher.');
  });

  it('erro: borda de perigo, inválido, mensagem embaixo e na dica; sem erro não há marca nenhuma', () => {
    const cores = require('../tema/tokens').ESCURO;
    const { raiz, botao } = montar({ erro: 'Escolha a posição.' });
    expect(RN.StyleSheet.flatten(botao().props.style({ pressed: false, hovered: false }))).toMatchObject({ borderColor: cores.perigo, borderWidth: 2 });
    expect(botao().props['aria-invalid']).toBe(true);
    expect(botao().props.accessibilityHint).toBe('Escolha a posição.');
    expect(raiz.root.findAllByType(RN.Text).some((t) => t.props.children === 'Escolha a posição.')).toBe(true);
    expect(montar().botao().props['aria-invalid']).toBeUndefined();
  });

  it('sem desabilitado, nada muda (sem dica e com o fundo do campo)', () => {
    const cores = require('../tema/tokens').ESCURO;
    const { botao } = montar();
    expect(botao().props.accessibilityHint).toBeUndefined();
    expect(RN.StyleSheet.flatten(botao().props.style({ pressed: false, hovered: false })).backgroundColor).toBe(cores.campo);
  });
});
