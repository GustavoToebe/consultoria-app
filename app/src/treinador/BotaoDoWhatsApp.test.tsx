import * as Renderer from 'react-test-renderer';

import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { IconeBotao } from '../ui/IconeBotao';
import { BotaoDoWhatsApp } from './BotaoDoWhatsApp';
import { tomarPedido } from './mensagens/abrirPeloCadastro';

const mockPode = jest.fn((_codigo: string) => false);
const mockPush = jest.fn();
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: mockPode }) }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../ui/IconeWhatsApp', () => ({ IconeWhatsApp: () => null }));
jest.mock('../ui/abrirLinkExterno', () => ({ abrirLinkExterno: jest.fn(async () => true) }));
jest.mock('../ui/historicoDasFolhas', () => ({ depoisDeFecharAsFolhas: (fazer: () => void) => fazer() }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

async function tocar() {
  let tela!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tela = Renderer.create(<BotaoDoWhatsApp telefone="45900000001" alunoId="a1" rotulo="Abrir WhatsApp" />); });
  await Renderer.act(async () => { tela.root.findByType(IconeBotao).props.aoTocar(); });
}

beforeEach(() => jest.clearAllMocks());

test('sem as Mensagens (chave desligada ou sem permissão) abre o wa.me, como antes', async () => {
  await tocar();
  expect(abrirLinkExterno).toHaveBeenCalledWith('https://wa.me/5545900000001');
  expect(mockPush).not.toHaveBeenCalled();
});

test('com as Mensagens leva o pedido para a tela delas, sem nada no endereço', async () => {
  mockPode.mockReturnValue(true);
  await tocar();
  expect(mockPush).toHaveBeenCalledWith('/treinador/mensagens');
  expect(abrirLinkExterno).not.toHaveBeenCalled();
  expect(tomarPedido()?.cadastro).toEqual({ alunoId: 'a1' });
});
