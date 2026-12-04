/* eslint-disable @typescript-eslint/no-require-imports */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ErroApi } from '@plataforma/web';

import { chaveDasPreferencias, type ModoDoEditor } from '../dominio/preferencias';
import { chaveDoModoDoEditorDaConta } from '../offline/modoDoEditorDaConta';

/**
 * Montagem da sincronização do modo do editor na conta (`docs/planos/modo-simples-padrao-e-conta.md`, 3.2) no
 * `TemaProvider`: só treinador, só com as preferências lidas e a sessão confirmada no servidor. Dados fictícios.
 */
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: () => () => undefined } }));
jest.mock('uniwind', () => ({ Uniwind: { setTheme: jest.fn(), updateCSSVariables: jest.fn() } }));
jest.mock('../ui/vibrar', () => ({ definirIntensidadeDaVibracao: () => undefined }));
const mockEnviar = jest.fn<Promise<unknown>, [ModoDoEditor | null]>();
jest.mock('../api/rotas', () => ({ alterarModoDoEditorDaConta: (m: ModoDoEditor | null) => mockEnviar(m) }));
const mockSessao: { usuario: { id: string; papel: string } | null; marca: null; offline: boolean; modoDoEditorDaConta: ModoDoEditor | null } = {
  usuario: null, marca: null, offline: false, modoDoEditorDaConta: null,
};
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => mockSessao }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');
const { TemaProvider, useTema } = require('./TemaProvider') as typeof import('./TemaProvider');

const U = 'u-ficticio-1';
const lido: { tema?: ReturnType<typeof useTema> } = {};
function Espiao() {
  const tema = useTema();
  React.useEffect(() => {
    lido.tema = tema;
  }, [tema]);
  return null;
}

/** Monta e espera a leitura do aparelho, a sincronização e as gravações em fila. */
async function montar() {
  await Renderer.act(async () => {
    Renderer.create(<TemaProvider><Espiao /></TemaProvider>);
  });
  for (let i = 0; i < 5; i += 1) await Renderer.act(async () => undefined);
}
const guardarLocal = (modoDoEditor: ModoDoEditor | null) => AsyncStorage.setItem(chaveDasPreferencias(U), JSON.stringify({ modoDoEditor }));
const estadoGuardado = async () => JSON.parse((await AsyncStorage.getItem(chaveDoModoDoEditorDaConta(U))) ?? 'null');

beforeEach(async () => {
  await AsyncStorage.clear();
  mockEnviar.mockReset();
  mockEnviar.mockImplementation(async (m) => ({ modoDoEditor: m }));
  Object.assign(mockSessao, { usuario: { id: U, papel: 'TREINADOR' }, offline: false, modoDoEditorDaConta: null });
  lido.tema = undefined;
});

it('escolha local grava na hora e manda o PUT da conta; "Restaurar padrão" manda nulo', async () => {
  await montar();
  expect(mockEnviar).not.toHaveBeenCalled();
  await Renderer.act(async () => lido.tema!.escolherPreferencia({ modoDoEditor: 'SIMPLES' }));
  expect(lido.tema!.preferencias.modoDoEditor).toBe('SIMPLES');
  expect(mockEnviar).toHaveBeenLastCalledWith('SIMPLES');
  // Outra preferência não toca na conta.
  await Renderer.act(async () => lido.tema!.escolherPreferencia({ graficos: false }));
  expect(mockEnviar).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => lido.tema!.restaurarPadrao());
  expect(lido.tema!.preferencias.modoDoEditor).toBeNull();
  expect(mockEnviar).toHaveBeenLastCalledWith(null);
  expect(mockEnviar).toHaveBeenCalledTimes(2);
});

it('no login, a pendência sai ANTES e o valor do servidor (lido antes do PUT) não é aplicado', async () => {
  await guardarLocal('SIMPLES');
  await AsyncStorage.setItem(chaveDoModoDoEditorDaConta(U), JSON.stringify({ pendente: { valor: 'SIMPLES' }, sincronizado: true }));
  mockSessao.modoDoEditorDaConta = 'AVANCADO';
  const ordem: string[] = [];
  mockEnviar.mockImplementation(async (m) => {
    ordem.push(`PUT ${m}`);
    return { modoDoEditor: m };
  });
  await montar();
  ordem.push(`local ${lido.tema!.preferencias.modoDoEditor}`);
  expect(ordem).toEqual(['PUT SIMPLES', 'local SIMPLES']);
  expect((await estadoGuardado()).pendente).toBeNull();
});

it('PUT que falha mantém a pendência e o local, e ignora o servidor', async () => {
  await guardarLocal('SIMPLES');
  await AsyncStorage.setItem(chaveDoModoDoEditorDaConta(U), JSON.stringify({ pendente: { valor: 'SIMPLES' }, sincronizado: true }));
  mockSessao.modoDoEditorDaConta = 'AVANCADO';
  mockEnviar.mockRejectedValue(new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.'));
  await montar();
  expect(mockEnviar).toHaveBeenCalledWith('SIMPLES');
  expect(lido.tema!.preferencias.modoDoEditor).toBe('SIMPLES');
  expect((await estadoGuardado()).pendente).toEqual({ valor: 'SIMPLES' });
});

it('sem pendência e já sincronizado, o valor do servidor entra na cópia local sem PUT', async () => {
  await guardarLocal('SIMPLES');
  await AsyncStorage.setItem(chaveDoModoDoEditorDaConta(U), JSON.stringify({ pendente: null, sincronizado: true }));
  mockSessao.modoDoEditorDaConta = 'AVANCADO';
  await montar();
  expect(lido.tema!.preferencias.modoDoEditor).toBe('AVANCADO');
  expect(mockEnviar).not.toHaveBeenCalled();
});

it('aberta offline (perfil salvo, velho) não aplica o servidor nem envia', async () => {
  await guardarLocal('SIMPLES');
  await AsyncStorage.setItem(chaveDoModoDoEditorDaConta(U), JSON.stringify({ pendente: null, sincronizado: true }));
  Object.assign(mockSessao, { offline: true, modoDoEditorDaConta: 'AVANCADO' });
  await montar();
  expect(lido.tema!.preferencias.modoDoEditor).toBe('SIMPLES');
  expect(mockEnviar).not.toHaveBeenCalled();
});

it('aluno não monta a sincronização: nada vai à conta nem fica guardado', async () => {
  mockSessao.usuario = { id: U, papel: 'ALUNO' };
  mockSessao.modoDoEditorDaConta = 'AVANCADO';
  await montar();
  await Renderer.act(async () => lido.tema!.escolherPreferencia({ modoDoEditor: 'SIMPLES' }));
  expect(mockEnviar).not.toHaveBeenCalled();
  expect(lido.tema!.preferencias.modoDoEditor).toBe('SIMPLES');
  expect(await AsyncStorage.getItem(chaveDoModoDoEditorDaConta(U))).toBeNull();
});
