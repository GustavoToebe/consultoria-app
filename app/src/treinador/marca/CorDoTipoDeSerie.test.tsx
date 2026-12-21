/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CorDoTipoDeSerie } from './CorDoTipoDeSerie';

/**
 * Cor do tipo de série: a pronta entra normalizada, a "Personalizada" recusada pela trava de contraste mostra o motivo e não
 * entra, e "Voltar à cor padrão" limpa a cor. Dados fictícios; as peças de tela viram nós mínimos.
 */
const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../aluno/PartesDaSerie', () => ({ barraDoTipo: () => null }));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ marca: { temaPadrao: 'CLARO' } }) }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ identificacao: {}, preferencias: { modoDaltonico: false } }),
}));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => h(require('react-native').Text, null, children) }));
jest.mock('../../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => h(require('react-native').Text, null, texto) }));
jest.mock('../../ui/Campo', () => ({ MensagemDeErro: ({ erro }: { erro: string }) => h(require('react-native').Text, { testID: 'erro' }, erro) }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => h(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/BotaoCorPersonalizada', () => ({
  BotaoCorPersonalizada: ({ aoEscolher }: { aoEscolher: (hex: string) => void }) =>
    h(require('react-native').View, null,
      h(require('react-native').Pressable, { accessibilityLabel: 'clara', onPress: () => aoEscolher('#FDE68A') }),
      h(require('react-native').Pressable, { accessibilityLabel: 'escura', onPress: () => aoEscolher('#5b21b6') })),
}));
jest.mock('./GradeDeAmostras', () => ({
  GradeDeAmostras: ({ children, depois }: { children?: ReactNode; depois?: ReactNode }) => h(require('react-native').View, null, children, depois),
  OpcaoDeAmostra: ({ nome, aoEscolher }: { nome: string; aoEscolher: () => void }) => h(require('react-native').Pressable, { accessibilityLabel: nome, onPress: aoEscolher }),
}));

function montar(cor: string | null) {
  const aoMudar = jest.fn();
  let raiz!: ReactTestRenderer;
  act(() => { raiz = create(<CorDoTipoDeSerie codigo="WORKING" papel="TRABALHO" nome="WS" cor={cor} aoMudar={aoMudar} />); });
  const tocar = (rotulo: string) => act(() => { raiz.root.findAllByProps({ accessibilityLabel: rotulo })[0].props.onPress(); });
  const erros = () => [...new Set(raiz.root.findAllByProps({ testID: 'erro' }).map((e) => e.props.children as string))];
  return { aoMudar, tocar, erros, raiz };
}

describe('CorDoTipoDeSerie', () => {
  it('a pronta entra no tipo', () => {
    const { aoMudar, tocar } = montar(null);
    tocar('Verde');
    expect(aoMudar).toHaveBeenCalledWith('#15803D');
  });

  it('a personalizada recusada mostra o motivo e não entra; a aceita entra em maiúsculas e tira o motivo', () => {
    const { aoMudar, tocar, erros } = montar(null);
    tocar('clara');
    expect(aoMudar).not.toHaveBeenCalled();
    expect(erros()).toEqual(['#FDE68A não foi usada: Cor muito clara: escolha um tom mais escuro.']);
    tocar('escura');
    expect(aoMudar).toHaveBeenCalledWith('#5B21B6');
    expect(erros()).toEqual([]);
  });

  it('"Voltar à cor padrão" só aparece com cor e a limpa', () => {
    expect(montar(null).raiz.root.findAllByProps({ accessibilityLabel: 'Voltar à cor padrão' })).toHaveLength(0);
    const { aoMudar, tocar } = montar('#15803D');
    tocar('Voltar à cor padrão');
    expect(aoMudar).toHaveBeenCalledWith(null);
  });

  it('escolher a cor que já está não grava de novo', () => {
    const { aoMudar, tocar } = montar('#15803D');
    tocar('Verde');
    expect(aoMudar).not.toHaveBeenCalled();
  });
});
