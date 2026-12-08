/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { ConsultoriaResponse } from '../../api/tipos';
import { alterarMarca, consultoria } from '../../api/rotas';
import { TrocaLivreDoAluno } from './TrocaLivreDoAluno';

/**
 * Opção da consultoria "Aluno pode trocar por qualquer exercício do catálogo" (D9): ausente = ligada, desligar grava na hora só
 * `alunoTrocaLivre` por cima do gravado (com a versão lida) e, sem administrador com `MARCA_ALTERAR`, o interruptor fica
 * desabilitado com o motivo. Dados fictícios; as peças de tela viram nós mínimos.
 */
jest.mock('../../api/cliente', () => ({ ErroApi: require('@plataforma/web').ErroApi }));
jest.mock('../../api/rotas', () => ({ alterarMarca: jest.fn(), consultoria: jest.fn() }));
const mockSessao = { pode: jest.fn(() => true), perfilEquipe: { acessoTotal: true } as { acessoTotal: boolean } | null, atualizarMarca: jest.fn() };
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => mockSessao }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
jest.mock('../../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../../ui/Estados', () => ({ MensagemErro: ({ texto }: { texto: string }) => h(require('react-native').Text, null, texto) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => h(require('react-native').Text, null, children) }));
jest.mock('../../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => h(require('react-native').Text, null, texto) }));
jest.mock('../../ui/LinhaDeConfiguracao', () => ({
  LinhaDeConfiguracao: ({ descricao, children }: { descricao: string; children?: ReactNode }) =>
    h(require('react-native').View, null, h(require('react-native').Text, null, descricao), children),
}));
jest.mock('../../components/ui/switch', () => ({
  Switch: (p: { checked: boolean; disabled?: boolean; onCheckedChange: (v: boolean) => void; accessibilityLabel: string }) =>
    h(require('react-native').Pressable, { testID: 'switch', accessibilityLabel: p.accessibilityLabel, accessibilityState: { checked: p.checked, disabled: !!p.disabled }, onPress: () => p.onCheckedChange(!p.checked) }),
}));

const CONSULTORIA = {
  marca: { id: 'c1', nome: 'Consultoria Fictícia', corPrimaria: '#1F6FEB', fonteTitulo: 'PADRAO', temaPadrao: 'ESCURO', logoUrl: null },
  versao: 7,
} as unknown as ConsultoriaResponse;

async function montar(c: ConsultoriaResponse = CONSULTORIA): Promise<ReactTestRenderer> {
  (consultoria as jest.Mock).mockResolvedValue(c);
  let raiz!: ReactTestRenderer;
  await act(async () => { raiz = create(<TrocaLivreDoAluno />); });
  return raiz;
}
const chave = (raiz: ReactTestRenderer) => raiz.root.findByProps({ testID: 'switch' });
const textos = (raiz: ReactTestRenderer) => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));

beforeEach(() => {
  (alterarMarca as jest.Mock).mockReset();
  mockSessao.pode.mockReturnValue(true);
  mockSessao.perfilEquipe = { acessoTotal: true };
});

it('sem a opção na resposta, nasce ligada e habilitada para o administrador', async () => {
  const raiz = await montar();
  expect(chave(raiz).props.accessibilityState).toEqual({ checked: true, disabled: false });
  expect(chave(raiz).props.accessibilityLabel).toBe('Aluno pode trocar por qualquer exercício do catálogo');
  // Fora do "Salvar modelo": o selo diz, no lugar da frase longa de antes.
  expect(textos(raiz)).toContain('Salva na hora');
});

it('desligar grava na hora só a opção, com a versão lida e o resto como está gravado', async () => {
  (alterarMarca as jest.Mock).mockResolvedValueOnce({ ...CONSULTORIA, versao: 8, alunoTrocaLivre: false });
  const raiz = await montar();
  await act(async () => { (chave(raiz).props.onPress as () => void)(); });
  expect((alterarMarca as jest.Mock).mock.calls[0]![0]).toMatchObject({ alunoTrocaLivre: false, versao: 7, nome: 'Consultoria Fictícia' });
  expect(chave(raiz).props.accessibilityState.checked).toBe(false);
});

it('sem administrador (ou sem MARCA_ALTERAR) fica desabilitado, com o motivo', async () => {
  mockSessao.perfilEquipe = { acessoTotal: false };
  const raiz = await montar({ ...CONSULTORIA, alunoTrocaLivre: false } as ConsultoriaResponse);
  expect(chave(raiz).props.accessibilityState).toEqual({ checked: false, disabled: true });
  expect(textos(raiz).some((t) => t.endsWith('Só um administrador da consultoria muda esta opção.'))).toBe(true);
});
