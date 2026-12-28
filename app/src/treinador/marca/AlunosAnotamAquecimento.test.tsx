/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { alterarAlunosAnotamAquecimento, consultoria } from '../../api/rotas';
import { AlunosAnotamAquecimento } from './AlunosAnotamAquecimento';

/**
 * "Alunos anotam aquecimento e feeder" (23/12): nasce desligada, grava na hora só ela, volta ao que era se a gravação falhar e,
 * sem a permissão de editar metodologias, fica desabilitada com o motivo. Dados fictícios.
 */
jest.mock('../../api/cliente', () => ({ ErroApi: require('@plataforma/web').ErroApi }));
jest.mock('../../api/rotas', () => ({ alterarAlunosAnotamAquecimento: jest.fn(), consultoria: jest.fn() }));
const mockSessao = { pode: jest.fn((_codigo: string) => true) };
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => mockSessao }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
jest.mock('../../ui/Cartao', () => ({ Cartao: ({ children }: { children?: ReactNode }) => children }));
jest.mock('../../ui/Estados', () => ({ MensagemErro: () => h(require('react-native').Text, null, 'ERRO') }));
jest.mock('../../ui/LinhaDeConfiguracao', () => ({
  LinhaDeConfiguracao: ({ descricao, children }: { descricao: string; children?: ReactNode }) =>
    h(require('react-native').View, null, h(require('react-native').Text, null, descricao), children),
}));
jest.mock('../../components/ui/switch', () => ({
  Switch: (p: { checked: boolean; disabled?: boolean; onCheckedChange: (v: boolean) => void; accessibilityLabel: string }) =>
    h(require('react-native').Pressable, { testID: 'switch', accessibilityLabel: p.accessibilityLabel, accessibilityState: { checked: p.checked, disabled: !!p.disabled }, onPress: () => p.onCheckedChange(!p.checked) }),
}));

async function montar(gravada: object = {}): Promise<ReactTestRenderer> {
  (consultoria as jest.Mock).mockResolvedValue({ versao: 7, ...gravada });
  let raiz!: ReactTestRenderer;
  await act(async () => { raiz = create(<AlunosAnotamAquecimento />); });
  return raiz;
}
const chave = (raiz: ReactTestRenderer) => raiz.root.findByProps({ testID: 'switch' });
const textos = (raiz: ReactTestRenderer) => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));

beforeEach(() => {
  (alterarAlunosAnotamAquecimento as jest.Mock).mockReset().mockResolvedValue(undefined);
  mockSessao.pode.mockImplementation(() => true);
});

it('começa desligada; ligar grava na hora só a opção', async () => {
  const raiz = await montar();
  expect(chave(raiz).props.accessibilityLabel).toBe('Alunos anotam aquecimento e feeder');
  expect(chave(raiz).props.accessibilityState).toEqual({ checked: false, disabled: false });
  expect(textos(raiz)).toEqual(['É o padrão. Cada aluno pode mudar no próprio app.']);
  await act(async () => { (chave(raiz).props.onPress as () => void)(); });
  expect(alterarAlunosAnotamAquecimento).toHaveBeenCalledWith(true);
  expect(chave(raiz).props.accessibilityState).toEqual({ checked: true, disabled: false });
});

it('gravação que falha mostra o erro e mantém o que está gravado', async () => {
  (alterarAlunosAnotamAquecimento as jest.Mock).mockRejectedValue(new Error('sem rede'));
  const raiz = await montar({ alunosAnotamAquecimento: true });
  await act(async () => { (chave(raiz).props.onPress as () => void)(); });
  expect(chave(raiz).props.accessibilityState).toEqual({ checked: true, disabled: false });
  expect(textos(raiz)).toContain('ERRO');
});

it('quem não edita metodologias só vê, com o motivo', async () => {
  mockSessao.pode.mockImplementation((codigo) => codigo !== 'MODELO_ALTERAR');
  const raiz = await montar({ alunosAnotamAquecimento: true });
  expect(chave(raiz).props.accessibilityState).toEqual({ checked: true, disabled: true });
  expect(textos(raiz)[0]).toContain('Só quem edita metodologias muda esta opção.');
});
