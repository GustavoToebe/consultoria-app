/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { RespostaDaLista } from '../../api/satisfacao';
import { layoutPadraoDaFabrica } from '../../dominio/layoutsPadrao.exemplo';
import { montarLinkWaMe, tagsDesconhecidas } from '../../dominio/tagsDeLayout';
import { LinhaDaResposta, mensagemDaResposta } from './ListaDeRespostas';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ marca: { nome: 'Consultoria Exemplo' } }) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/abrirLinkExterno', () => ({ abrirLinkExterno: (link: string) => mockAbrir(link) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/LinkTexto', () => ({ LinkTexto: () => null }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, disabled: desabilitado, motivo: desabilitado ? motivo : undefined,
      onPress: desabilitado ? undefined : aoTocar }),
}));
jest.mock('uniwind', () => ({ withUniwind: (c: unknown) => c, Uniwind: {} }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());

// Só a mensagem (função pura usada pela linha da resposta), não a lista montada. Dados fictícios.
describe('mensagemDaResposta', () => {
  it('layout padrão de fábrica: nenhuma tag sobra, com o nome da consultoria', () => {
    const texto = mensagemDaResposta(layoutPadraoDaFabrica('SATISFACAO'), 'Carla Fictícia', 'Consultoria Exemplo');
    expect(tagsDesconhecidas(texto, [])).toEqual([]);
    expect(texto).toBe('Oi, Carla! Vi a sua avaliação na Consultoria Exemplo e queria conversar com você.');
  });

  it('sem nome, o WhatsApp não sai com ", !"', () => {
    const link = montarLinkWaMe('11912345678', mensagemDaResposta(layoutPadraoDaFabrica('SATISFACAO'), null, 'Consultoria Exemplo'));
    expect(decodeURIComponent(link!.split('?text=')[1])).toBe('Oi! Vi a sua avaliação na Consultoria Exemplo e queria conversar com você.');
  });
});

const mockAbrir = jest.fn((_link: unknown) => Promise.resolve(true));
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

describe('LinhaDaResposta: WhatsApp', () => {
  const RESPOSTA: RespostaDaLista = {
    id: 'r1', alunoId: 'aluno-1', alunoNome: 'Carla Fictícia', alunoAtivo: true, alunoAnonimizado: false, telefoneContato: '(11) 91234-5678',
    notaGeral: 9, motivo: null, autorizaContato: true, teveProblema: false, relatoProblema: null, atencao: false, criadoEm: '2026-12-08T12:00:00Z', areas: [],
  };

  it('enquanto o layout carrega, o botão fica desabilitado com o motivo e não abre; depois de carregar, usa o layout', () => {
    let r!: ReactTestRenderer;
    Renderer.act(() => { r = Renderer.create(<LinhaDaResposta resposta={RESPOSTA} ultima layoutPadrao={null} carregandoLayout />); });
    const botao = () => r.root.findByProps({ accessibilityLabel: 'Conversar no WhatsApp' });
    expect(botao().props.disabled).toBe(true);
    expect(botao().props.motivo).toBe('Carregando a mensagem…');
    Renderer.act(() => botao().props.onPress?.());
    expect(mockAbrir).not.toHaveBeenCalled();
    Renderer.act(() => r.update(<LinhaDaResposta resposta={RESPOSTA} ultima layoutPadrao={layoutPadraoDaFabrica('SATISFACAO')} carregandoLayout={false} />));
    Renderer.act(() => botao().props.onPress());
    expect(decodeURIComponent(String(mockAbrir.mock.calls[0][0]).split('?text=')[1]))
      .toBe('Oi, Carla! Vi a sua avaliação na Consultoria Exemplo e queria conversar com você.');
  });
});
