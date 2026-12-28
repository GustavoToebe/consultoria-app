/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PREFERENCIAS_PADRAO, type Preferencias } from '../dominio/preferencias';
import { NOTIFICACOES_DESLIGADAS, PreferenciasDoTreino } from './PreferenciasDoTreino';

/**
 * "Treino em andamento" do aluno (04/12): as linhas das notificações só no Android, a Vibração em todo celular, a barra em
 * qualquer plataforma; cada controle grava o valor certo; dependências desabilitadas com o motivo; o aviso da permissão
 * negada e o pedido. As peças de tela viram nós mínimos (o visual é conferido no e2e e nas capturas).
 */
const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
const mockTema = { preferencias: { ...PREFERENCIAS_PADRAO } as Preferencias, escolherPreferencia: jest.fn() };
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ ...mockTema, cores: require('../tema/tokens').ESCURO, variante: 'escuro' }) }));
const mockSessao = { alunosAnotamAquecimento: false };
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => mockSessao }));
const mockPermissao = { estado: 'concedida' as string | null, atualizar: jest.fn(), pedir: jest.fn(() => Promise.resolve('concedida')), abrirConfiguracoes: jest.fn() };
jest.mock('../aluno/treinoForaDoApp/permissao', () => ({ useEstadoDaPermissao: () => mockPermissao }));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => h(require('react-native').Text, null, children) }));
jest.mock('./Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => h(require('react-native').Pressable, { testID: `botao:${rotulo}`, onPress: aoTocar }),
}));
jest.mock('./LinhaDeConfiguracao', () => ({
  SecaoDeConfiguracao: ({ titulo, linhas }: { titulo: string; linhas: ReactNode[] }) =>
    h(require('react-native').View, { testID: `secao:${titulo}` }, ...linhas.filter(Boolean)),
  LinhaDeConfiguracao: ({ nome, descricao, children }: { nome: string; descricao: string; children?: ReactNode }) =>
    h(require('react-native').View, { testID: `linha:${nome}` }, h(require('react-native').Text, null, descricao), children),
}));
jest.mock('../components/ui/switch', () => ({
  Switch: (p: { checked: boolean; disabled?: boolean; onCheckedChange: (v: boolean) => void; accessibilityLabel: string; accessibilityHint?: string }) =>
    h(require('react-native').Pressable, { testID: `switch:${p.accessibilityLabel}`, accessibilityHint: p.accessibilityHint, accessibilityState: { checked: p.checked, disabled: !!p.disabled }, onPress: () => p.onCheckedChange(!p.checked) }),
}));
jest.mock('./Escolha', () => ({
  Escolha: ({ descricao, opcoes, valor, aoMudar }: { descricao: string; opcoes: { valor: string; rotulo: string }[]; valor: string; aoMudar: (v: string) => void }) =>
    h(require('react-native').View, { testID: `escolha:${descricao}`, accessibilityValue: { text: valor } },
      ...opcoes.map((o) => h(require('react-native').Pressable, { key: o.valor, testID: `opcao:${descricao}:${o.rotulo}`, onPress: () => aoMudar(o.valor) }))),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(() => {
  jest.restoreAllMocks();
  mockTema.escolherPreferencia.mockClear();
  mockPermissao.abrirConfiguracoes.mockClear();
  mockPermissao.pedir.mockClear();
  mockTema.preferencias = { ...PREFERENCIAS_PADRAO };
  mockPermissao.estado = 'concedida';
  mockSessao.alunosAnotamAquecimento = false;
});

function montar(plataforma: 'android' | 'ios' | 'web', preferencias: Partial<Preferencias> = {}) {
  jest.replaceProperty(Platform, 'OS', plataforma);
  mockTema.preferencias = { ...PREFERENCIAS_PADRAO, ...preferencias };
  let r!: ReactTestRenderer;
  act(() => { r = create(<PreferenciasDoTreino />); });
  const ids = () => r.root.findAll((n) => typeof n.props.testID === 'string' && typeof n.type !== 'string').map((n) => n.props.testID as string);
  const linhas = () => [...new Set(ids().filter((id) => id.startsWith('linha:')).map((id) => id.slice(6)))];
  const no = (testID: string) => r.root.find((n) => n.props.testID === testID && typeof n.props.onPress === 'function');
  const tocar = (testID: string) => act(() => { no(testID).props.onPress(); });
  const textos = () => r.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));
  return { r, linhas, no, tocar, textos, ids };
}

const LINHAS_DO_ANDROID = [
  'Notificação do treino em andamento', 'Mostrar carga e repetições na tela de bloqueio', 'Botão Concluir série na notificação',
  'Aviso de fim do descanso', 'Som do aviso', 'Vibração', 'Barra do treino dentro do app', 'Anotar aquecimento e feeder',
];

it('Android: as oito linhas, nesta ordem, e uma Vibração só', () => {
  const { linhas } = montar('android');
  expect(linhas()).toEqual(LINHAS_DO_ANDROID);
});

it('web: só a barra dentro do app e o aquecimento (nada de notificação nem vibração)', () => {
  const { linhas, ids } = montar('web');
  expect(linhas()).toEqual(['Barra do treino dentro do app', 'Anotar aquecimento e feeder']);
  expect(ids()).toContain('secao:Treino em andamento');
});

it('iOS: a vibração (vale dentro do app), a barra e o aquecimento, sem as linhas das notificações', () => {
  const { linhas, textos } = montar('ios');
  expect(linhas()).toEqual(['Vibração', 'Barra do treino dentro do app', 'Anotar aquecimento e feeder']);
  expect(textos()).not.toContain('Ao marcar série, no fim do descanso e no aviso fora do app.');
});

it('cada controle grava o seu valor na hora', () => {
  const { tocar } = montar('android');
  tocar('switch:Notificação do treino em andamento');
  tocar('switch:Mostrar carga e repetições na tela de bloqueio');
  tocar('switch:Botão Concluir série na notificação');
  tocar('opcao:Aviso de fim do descanso:Só na barra');
  tocar('switch:Som do aviso');
  tocar('opcao:Vibração:Forte');
  tocar('opcao:Vibração:Sem vibração');
  tocar('switch:Barra do treino dentro do app');
  expect(mockTema.escolherPreferencia.mock.calls.map((c) => c[0])).toEqual([
    { notificacaoDoTreino: false }, { cargaNoBloqueio: false }, { botaoConcluirSerie: false }, { avisoDoDescanso: 'SO_BARRA' },
    { somDoAviso: false }, { vibracao: 'FORTE' }, { vibracao: 'SEM' }, { barraNoApp: false },
  ]);
});

it('"Anotar aquecimento e feeder" segue a consultoria até o aluno mexer; depois vale a escolha dele', () => {
  const NOME = 'switch:Anotar aquecimento e feeder';
  const marcado = (t: ReturnType<typeof montar>) => t.no(NOME).props.accessibilityState.checked;
  for (const daConsultoria of [false, true]) {
    mockSessao.alunosAnotamAquecimento = daConsultoria;
    const semMexer = montar('web');
    expect(marcado(semMexer)).toBe(daConsultoria);
    semMexer.tocar(NOME);
    expect(mockTema.escolherPreferencia).toHaveBeenLastCalledWith({ anotarAquecimento: !daConsultoria });
    expect(marcado(montar('web', { anotarAquecimento: true }))).toBe(true);
    expect(marcado(montar('web', { anotarAquecimento: false }))).toBe(false);
  }
});

it('notificação desligada: Concluir série desabilitado com o motivo; a carga continua (vale no aviso do descanso)', () => {
  const { no, textos } = montar('android', { notificacaoDoTreino: false });
  expect(no('switch:Botão Concluir série na notificação').props.accessibilityState.disabled).toBe(true);
  expect(no('switch:Botão Concluir série na notificação').props.accessibilityHint).toBe('Ligue a notificação do treino para usar.');
  expect(textos()).toContain('Abre o treino no exercício da vez para marcar a série. No descanso, traz também +15 s e Pular descanso. Ligue a notificação do treino para usar.');
  expect(no('switch:Mostrar carga e repetições na tela de bloqueio').props.accessibilityState.disabled).toBe(false);
  // O valor gravado fica à vista e não muda sozinho.
  expect(no('switch:Botão Concluir série na notificação').props.accessibilityState.checked).toBe(true);
  expect(mockTema.escolherPreferencia).not.toHaveBeenCalled();
});

it('aviso desligado: Som desabilitado; com a notificação também desligada, a carga também', () => {
  const soAviso = montar('android', { avisoDoDescanso: 'DESLIGADO' });
  expect(soAviso.no('switch:Som do aviso').props.accessibilityState.disabled).toBe(true);
  expect(soAviso.no('switch:Mostrar carga e repetições na tela de bloqueio').props.accessibilityState.disabled).toBe(false);
  act(() => soAviso.r.unmount());
  const nenhum = montar('android', { avisoDoDescanso: 'DESLIGADO', notificacaoDoTreino: false });
  expect(nenhum.no('switch:Mostrar carga e repetições na tela de bloqueio').props.accessibilityHint)
    .toBe('Ligue a notificação do treino ou o aviso de fim do descanso para usar.');
});

it('permissão negada: o aviso e o atalho para as configurações do Android', () => {
  mockPermissao.estado = 'negada';
  const { tocar, textos, ids } = montar('android');
  expect(textos()).toContain(NOTIFICACOES_DESLIGADAS);
  expect(ids()).not.toContain('botao:Permitir notificações');
  tocar('botao:Abrir configurações do Android');
  expect(mockPermissao.abrirConfiguracoes).toHaveBeenCalledTimes(1);
  expect(mockPermissao.pedir).not.toHaveBeenCalled();
});

it('ainda não perguntada: "Permitir notificações" pede a permissão', async () => {
  mockPermissao.estado = 'pergunta';
  const { no, textos } = montar('android');
  expect(textos()).not.toContain(NOTIFICACOES_DESLIGADAS);
  await act(async () => { no('botao:Permitir notificações').props.onPress(); });
  expect(mockPermissao.pedir).toHaveBeenCalledTimes(1);
});

it('concedida, indisponível, lendo ou fora do Android: nenhum aviso de permissão', () => {
  for (const estado of ['concedida', 'indisponivel', null]) {
    mockPermissao.estado = estado;
    const { ids, r } = montar('android');
    expect(ids().filter((id) => id.startsWith('botao:'))).toEqual([]);
    act(() => r.unmount());
  }
  mockPermissao.estado = 'negada';
  expect(montar('web').ids().filter((id) => id.startsWith('botao:'))).toEqual([]);
});
