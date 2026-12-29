/* eslint-disable @typescript-eslint/no-require-imports */
import { useEffect } from 'react';
import { Pressable } from 'react-native';
import type { ReactTestRenderer } from 'react-test-renderer';

import { GuardaDeSaida, textoDaSaida, useGuardaDeSaida, useSaidaGuardada } from './GuardaDeSaida';

/**
 * A janela única de "alterações não salvas" (11/12) com o `PainelConfirmacao` de verdade, variante `saida`. O diálogo de
 * base é trocado por um de mentira que expõe o Esc (`onOpenChange(false)`, o que o Radix chama) e o clique fora (`aoFechar`,
 * o toque no véu); o Esc e o foco de verdade ficam no e2e `sair-sem-salvar-unico.spec.ts`.
 */
type MockFilhos = { children?: import('react').ReactNode };

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({ useNavigation: () => ({ addListener: () => () => undefined }) }));
jest.mock('./Folha', () => ({ usePortalDaFolha: () => undefined }));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('./Campo', () => ({ // o erro do salvar dentro da janela
  MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, { testID: 'erro' }, erro),
}));
jest.mock('./Botao', () => {
  const React = require('react') as typeof import('react');
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return {
    Botao: React.forwardRef(function Botao({ rotulo, rotuloAcessivel, aoTocar, carregando }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; carregando?: boolean }, _ref) {
      return React.createElement(P, { accessibilityLabel: rotuloAcessivel ?? rotulo, accessibilityState: { disabled: !!carregando }, onPress: () => { if (!carregando) aoTocar(); } });
    }),
  };
});
jest.mock('../components/ui/button', () => ({
  Button: ({ accessibilityLabel, onPress }: { accessibilityLabel: string; onPress: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel, onPress }),
}));
jest.mock('../components/ui/alert-dialog', () => {
  const React = require('react') as typeof import('react');
  const { View, Text, Pressable: P } = require('react-native') as typeof import('react-native');
  const Aberto = React.createContext<(mockAberto: boolean) => void>(() => undefined);
  return {
    AlertDialog: ({ open, onOpenChange, children }: MockFilhos & { open: boolean; onOpenChange: (mockAberto: boolean) => void }) =>
      open ? React.createElement(Aberto.Provider, { value: onOpenChange }, children) : null,
    AlertDialogContent: function Conteudo({ children, aoFechar, ...p }: MockFilhos & { aoFechar: () => void; 'aria-label': string }) {
      const mudar = React.useContext(Aberto);
      return React.createElement(View, { accessibilityLabel: p['aria-label'] },
        React.createElement(P, { accessibilityLabel: 'Esc', onPress: () => mudar(false) }),
        React.createElement(P, { accessibilityLabel: 'Fora', onPress: aoFechar }),
        children);
    },
    AlertDialogTitle: ({ children }: MockFilhos) => React.createElement(Text, null, children),
    AlertDialogDescription: ({ children }: MockFilhos) => React.createElement(Text, { testID: 'mensagem' }, children),
    AlertDialogCancel: ({ children }: MockFilhos) => React.createElement(View, null, children),
  };
});

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

function Editor({ salvar, rotuloDoSalvar, descartar }: { salvar?: () => Promise<boolean>; rotuloDoSalvar?: string; descartar?: () => void }) {
  useGuardaDeSaida(true, salvar, { nome: 'Treino de Ana', rotuloDoSalvar }, { descartar });
  const { confirmar } = useSaidaGuardada();
  return <Pressable accessibilityLabel="Ir para Alunos" onPress={() => confirmar(saiu)} />;
}

const saiu = jest.fn();

function achar(r: ReactTestRenderer, rotulo: string) {
  return r.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function').at(-1);
}
const tocar = async (r: ReactTestRenderer, rotulo: string) => {
  const alvo = achar(r, rotulo);
  if (!alvo) throw new Error(`Não achei “${rotulo}”.`);
  await Renderer.act(async () => { (alvo.props.onPress as () => void)(); });
};
const aberta = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityLabel === 'Sair sem salvar?' && typeof n.type === 'string').length > 0;

async function abrir(salvar?: () => Promise<boolean>, resto: { rotuloDoSalvar?: string; descartar?: () => void } = {}) {
  let r!: ReactTestRenderer;
  await Renderer.act(async () => { r = Renderer.create(<GuardaDeSaida><Editor salvar={salvar} {...resto} /></GuardaDeSaida>); });
  await tocar(r, 'Ir para Alunos');
  expect(aberta(r)).toBe(true);
  return r;
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'android');
});
beforeEach(() => saiu.mockClear());

describe('janela "Sair sem salvar?"', () => {
  it('Esc e clique fora continuam editando: a janela fecha e ninguém sai', async () => {
    const r = await abrir(() => Promise.resolve(true));
    expect(r.root.findByProps({ testID: 'mensagem' }).props.children).toBe('Você tem alterações não salvas em Treino de Ana.');
    await tocar(r, 'Esc');
    expect(aberta(r)).toBe(false);
    await tocar(r, 'Ir para Alunos');
    await tocar(r, 'Fora');
    expect(aberta(r)).toBe(false);
    expect(saiu).not.toHaveBeenCalled();
  });

  it('"Salvar e sair" com sucesso: "Salvando…" enquanto salva (Esc não fecha) e depois sai', async () => {
    let terminar!: (ok: boolean) => void;
    const r = await abrir(() => new Promise<boolean>((ok) => { terminar = ok; }));
    await tocar(r, 'Salvar e sair');
    expect(achar(r, 'Salvando…')?.props.accessibilityState).toEqual({ disabled: true });
    await tocar(r, 'Esc');
    await tocar(r, 'Sair sem salvar');
    expect(aberta(r)).toBe(true);
    expect(saiu).not.toHaveBeenCalled();
    await Renderer.act(async () => { terminar(true); });
    expect(saiu).toHaveBeenCalledTimes(1);
    expect(aberta(r)).toBe(false);
  });

  it('"Salvar e sair" com erro: a janela fica aberta, com a mensagem dentro, e ninguém sai', async () => {
    const r = await abrir(() => Promise.resolve(false));
    await tocar(r, 'Salvar e sair');
    expect(aberta(r)).toBe(true);
    expect(r.root.findByProps({ testID: 'erro' }).props.children).toMatch(/^Não deu para salvar\./);
    expect(achar(r, 'Salvar e sair')).toBeTruthy();
    expect(saiu).not.toHaveBeenCalled();
    // Rejeitar também é falha (nada de sair com a promessa quebrada).
    const r2 = await abrir(() => Promise.reject(new Error('rede')));
    await tocar(r2, 'Salvar e sair');
    expect(aberta(r2)).toBe(true);
    expect(saiu).not.toHaveBeenCalled();
  });

  it('"Sair sem salvar" sai na hora, sem segunda pergunta e sem salvar', async () => {
    const salvar = jest.fn(() => Promise.resolve(true));
    const r = await abrir(salvar);
    await tocar(r, 'Sair sem salvar');
    expect(saiu).toHaveBeenCalledTimes(1);
    expect(salvar).not.toHaveBeenCalled();
    expect(aberta(r)).toBe(false);
  });

  it('a tela dá o nome do salvar e o que desfazer: só o "Sair sem salvar" descarta, e antes de sair', async () => {
    const descartar = jest.fn(() => expect(saiu).not.toHaveBeenCalled());
    const r = await abrir(() => Promise.resolve(true), { rotuloDoSalvar: 'Salvar rascunho', descartar });
    await tocar(r, 'Salvar rascunho');
    expect(saiu).toHaveBeenCalledTimes(1);
    expect(descartar).not.toHaveBeenCalled();
    saiu.mockClear();
    const r2 = await abrir(() => Promise.resolve(true), { rotuloDoSalvar: 'Salvar rascunho', descartar });
    await tocar(r2, 'Sair sem salvar');
    expect(descartar).toHaveBeenCalledTimes(1);
    expect(saiu).toHaveBeenCalledTimes(1);
  });
});

type Item = { rotulo: string; salvar: () => Promise<boolean>; descartar: () => void };
const item = (rotulo: string, salvar = () => Promise.resolve(true)): Item => ({ rotulo, salvar: jest.fn(salvar), descartar: jest.fn() });

function Pasta({ itens }: { itens: Item[] }) {
  const { registrar, confirmar } = useSaidaGuardada();
  useEffect(() => {
    const soltar = itens.map((i) => registrar(i.rotulo, i.salvar, () => ({ item: i.rotulo, nome: 'Plano 16', alteracoes: 2 }), i.descartar));
    return () => { for (const f of soltar) f(); };
  }, [registrar, itens]);
  return <Pressable accessibilityLabel="Ir para Alunos" onPress={() => confirmar(saiu)} />;
}

async function abrirPasta(itens: Item[]) {
  let r!: ReactTestRenderer;
  await Renderer.act(async () => { r = Renderer.create(<GuardaDeSaida><Pasta itens={itens} /></GuardaDeSaida>); });
  await tocar(r, 'Ir para Alunos');
  return r;
}
const tela = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());

describe('janela dos editores da pasta', () => {
  it('um pendente: cartão sem ações próprias e "Salvar e sair"; a falha fica no cartão e ninguém sai', async () => {
    const treino = item('Treino', () => Promise.reject(new Error('Falha fictícia.')));
    const r = await abrirPasta([treino]);
    for (const texto of ['Treino · 2 alterações', 'Plano 16', 'O aluno só vê depois que você publicar.']) expect(tela(r)).toContain(texto);
    expect(achar(r, 'Descartar: Treino')).toBeUndefined();
    expect(achar(r, 'Salvar: Treino')).toBeUndefined();
    await tocar(r, 'Salvar e sair');
    expect(tela(r)).toContain('Falha fictícia.');
    expect(aberta(r)).toBe(true);
    expect(saiu).not.toHaveBeenCalled();
    await tocar(r, 'Sair sem salvar');
    expect(treino.descartar).toHaveBeenCalledTimes(1);
    expect(saiu).toHaveBeenCalledTimes(1);
  });

  it('dois pendentes: descartar um só não toca no outro; o principal salva o que sobrou e sai', async () => {
    const treino = item('Treino');
    const dieta = item('Dieta');
    const r = await abrirPasta([treino, dieta]);
    await tocar(r, 'Descartar: Treino');
    expect(treino.descartar).toHaveBeenCalledTimes(1);
    expect(dieta.descartar).not.toHaveBeenCalled();
    expect(tela(r)).toContain('Descartado');
    expect(saiu).not.toHaveBeenCalled();
    await tocar(r, 'Salvar tudo e sair');
    expect(dieta.salvar).toHaveBeenCalledTimes(1);
    expect(treino.salvar).not.toHaveBeenCalled();
    expect(saiu).toHaveBeenCalledTimes(1);
  });
});

describe('textoDaSaida', () => {
  it('diz o nome e, só quando sabe, quantas alterações', () => {
    expect(textoDaSaida({})).toBe('Você tem alterações não salvas.');
    expect(textoDaSaida({ nome: '  ' })).toBe('Você tem alterações não salvas.');
    expect(textoDaSaida({ nome: 'Treino de Ana' })).toBe('Você tem alterações não salvas em Treino de Ana.');
    expect(textoDaSaida({ nome: 'Início', alteracoes: 1 })).toBe('Você tem 1 alteração não salva em Início.');
    expect(textoDaSaida({ alteracoes: 3 })).toBe('Você tem 3 alterações não salvas.');
    expect(textoDaSaida({ alteracoes: 0 })).toBe('Você tem alterações não salvas.');
  });
});
