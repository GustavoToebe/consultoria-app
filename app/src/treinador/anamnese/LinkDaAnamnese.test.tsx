/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { LayoutDeEnvio } from '../../api/layouts';
import { layoutPadraoDaFabrica } from '../../dominio/layoutsPadrao.exemplo';
import { tagsDesconhecidas } from '../../dominio/tagsDeLayout';
import { PainelDoLink } from './LinkDaAnamnese';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, disabled: desabilitado, motivo: desabilitado ? motivo : undefined,
      onPress: desabilitado ? undefined : aoTocar }),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/IconeWhatsApp', () => ({ iconeWhatsApp: () => () => null }));
jest.mock('../layouts/useLayoutsAtivos', () => ({ useLayoutsAtivos: () => ({ layouts: [], padrao: mockPadrao, carregando: mockCarregando }) }));

let mockPadrao: LayoutDeEnvio | null = null;
let mockCarregando = false;
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
// Link fictício no formato real: o fragmento `#codigo=` não pode ser confundido com tag.
const LINK = 'https://overtraining.app/anamnese#codigo=abcDEF123_-xyz';

function textoNoWhatsApp(): string {
  const abrir = jest.spyOn(require('react-native').Linking, 'openURL').mockResolvedValue(true);
  try {
    let r!: ReactTestRenderer;
    Renderer.act(() => { r = Renderer.create(<PainelDoLink link={LINK} contato={{ nome: 'Ana Fictícia', telefone: '(11) 91234-5678' }} consultoria="Consultoria Exemplo" />); });
    Renderer.act(() => r.root.findByProps({ accessibilityLabel: 'Enviar no WhatsApp' }).props.onPress());
    return decodeURIComponent(String(abrir.mock.calls[0][0]).split('?text=')[1]);
  } finally {
    abrir.mockRestore();
  }
}

describe('PainelDoLink: WhatsApp da anamnese', () => {
  afterEach(() => { mockPadrao = null; mockCarregando = false; });

  it('enquanto o layout carrega, o WhatsApp fica desabilitado e não abre; depois de carregar, usa o layout', () => {
    const abrir = jest.spyOn(require('react-native').Linking, 'openURL').mockResolvedValue(true);
    try {
      mockCarregando = true;
      let r!: ReactTestRenderer;
      const painel = () => <PainelDoLink link={LINK} contato={{ nome: 'Ana Fictícia', telefone: '(11) 91234-5678' }} consultoria="Consultoria Exemplo" />;
      Renderer.act(() => { r = Renderer.create(painel()); });
      const botao = () => r.root.findByProps({ accessibilityLabel: 'Enviar no WhatsApp' });
      expect(botao().props.disabled).toBe(true);
      expect(botao().props.motivo).toBe('Carregando a mensagem…');
      Renderer.act(() => botao().props.onPress?.());
      expect(abrir).not.toHaveBeenCalled();
      mockCarregando = false;
      mockPadrao = { ...layoutPadraoDaFabrica('ANAMNESE'), conteudo: 'Layout da casa, #PESSOA.PRIMEIRO_NOME#: #LINK.ANAMNESE#' };
      Renderer.act(() => r.update(painel()));
      Renderer.act(() => botao().props.onPress());
      expect(decodeURIComponent(String(abrir.mock.calls[0][0]).split('?text=')[1])).toBe(`Layout da casa, Ana: ${LINK}`);
    } finally {
      abrir.mockRestore();
    }
  });

  it('com o layout padrão de fábrica, troca todas as tags e leva o link', () => {
    mockPadrao = layoutPadraoDaFabrica('ANAMNESE');
    const texto = textoNoWhatsApp();
    expect(tagsDesconhecidas(texto, [])).toEqual([]);
    expect(texto).toBe(`Oi, Ana! Para montar o seu acompanhamento na Consultoria Exemplo, responda a anamnese por este link: ${LINK}`);
  });

  it('layout sem a tag do link: o link vai no fim', () => {
    mockPadrao = { ...layoutPadraoDaFabrica('ANAMNESE'), conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Responda a anamnese.' };
    expect(textoNoWhatsApp()).toBe(`Oi, Ana! Responda a anamnese.\n\n${LINK}`);
  });
});
