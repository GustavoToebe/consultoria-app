/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';

import { UsuariosEquipe } from './UsuariosEquipe';

/** "Copiar link do convite" (#295): só diz "Copiado." quando o navegador copiou de verdade. */
const mockCopiar = jest.fn();
const mockAvisar = jest.fn();

jest.mock('expo-clipboard', () => ({ setStringAsync: (t: string) => mockCopiar(t) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../api/rotas', () => ({
  convidarMembro: () => Promise.resolve({ link: 'https://exemplo/convite', emailEnviado: true, expiraEm: '2026-12-31T12:00:00Z' }), listarAlunos: jest.fn(),
}));
jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({ perfilEquipe: { id: 'p-adm', acessoTotal: true }, usuario: { id: 'u' }, pode: () => true, temFuncionalidade: () => true }),
}));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/useAvisoDoPlano', () => ({ useAvisoDoPlano: () => () => false }));
jest.mock('../../comunidade/useFecharComAviso', () => ({ useFecharComAviso: () => ({ fechar: jest.fn(), aviso: null }) }));
jest.mock('../../ui/Tela', () => ({ useFaixaDaTela: () => 'estreita' }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (t: string) => void }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar }),
  MensagemDeErro: () => null,
}));
const mockCaixa = (...filhos: ReactNode[]) => require('react').createElement(require('react-native').View, null, ...filhos);
jest.mock('../../ui/Cartao', () => ({ Cartao: ({ children, acoes }: { children?: ReactNode; acoes?: ReactNode }) => mockCaixa(acoes, children) }));
jest.mock('../../ui/Folha', () => ({ Folha: ({ children, rodape }: { children?: ReactNode; rodape?: ReactNode }) => mockCaixa(children, rodape) }));
jest.mock('../../ui/NoPlano', () => ({ NoPlano: ({ children }: { children?: ReactNode }) => mockCaixa(children) }));
jest.mock('../../ui/Permitido', () => ({ Permitido: ({ children }: { children?: ReactNode }) => mockCaixa(children) }));
jest.mock('../../ui/Texto', () => ({ Texto: () => null }));
jest.mock('../../ui/BarraDeFiltros', () => ({ BarraDeFiltros: () => null, GrupoDoPainel: () => null }));
jest.mock('../../ui/Estados', () => ({ Alerta: () => null, MensagemErro: () => null, Vazio: () => null }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: () => null, comIcones: () => [] }));
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('./EscolhaDoPerfil', () => ({ EscolhaDoPerfil: () => null }));
jest.mock('../../components/ui/switch', () => ({ Switch: () => null }));
// Peças que a tela importa e este caminho não usa (puxam os `@rn-primitives`, que o jest não transforma).
jest.mock('../../ui/LinhaDaLista', () => ({ LinhaDaLista: () => null, ListaDeLinhas: () => null }));
jest.mock('../../ui/Tabela', () => ({ Tabela: () => null }));
jest.mock('../../ui/SelecaoMultiplaSuspensa', () => ({ SelecaoMultiplaSuspensa: () => null }));
jest.mock('../../ui/ChipsDeFiltro', () => ({ ChipsMultiplos: () => null }));
jest.mock('../../ui/Divisor', () => ({ Divisor: () => null }));
jest.mock('../../ui/FotoDePerfil', () => ({ IniciaisDePerfil: () => null }));
jest.mock('../../ui/CampoLeitura', () => ({ CampoLeitura: () => null }));
jest.mock('../plano/IndicadorDeSalvamento', () => ({ IndicadorDeSalvamento: () => null }));
jest.mock('./LateralDosMembros', () => ({ LateralDosMembros: () => null, VAO_DA_LATERAL: 0 }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const alvo = (raiz: Raiz, rotulo: string, acao: string) => raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props[acao] === 'function')[0];
async function tocar(raiz: Raiz, rotulo: string) {
  await Renderer.act(async () => { (alvo(raiz, rotulo, 'onPress').props.onPress as () => void)(); });
}
async function digitar(raiz: Raiz, rotulo: string, texto: string) {
  await Renderer.act(async () => { (alvo(raiz, rotulo, 'onChangeText').props.onChangeText as (t: string) => void)(texto); });
}

beforeEach(() => jest.clearAllMocks());

test.each([
  ['copiou', () => Promise.resolve(true), 'Copiado.', 'sucesso'],
  ['recusa na web', () => Promise.resolve(false), 'Selecione o texto e copie à mão.', 'neutro'],
  ['erro no celular', () => Promise.reject(new Error('x')), 'Selecione o texto e copie à mão.', 'neutro'],
])('link do convite: %s', async (_, resposta, texto, tom) => {
  mockCopiar.mockImplementation(resposta);
  const perfis = [{ id: 'p-tre', nome: 'Treinador', acessoTotal: false, sistema: true, ativo: true, permissoes: [], usuarios: 0, versao: 1, descricao: null }];
  let raiz!: Raiz;
  await Renderer.act(async () => { raiz = Renderer.create(<UsuariosEquipe membros={[]} perfis={perfis} recarregar={jest.fn()} />); });
  await tocar(raiz, 'Convidar membro');
  await digitar(raiz, 'Nome do membro', 'Ana Fictícia');
  await digitar(raiz, 'E-mail do membro', 'ana@exemplo.com');
  await tocar(raiz, 'Enviar convite');
  await tocar(raiz, 'Copiar link do convite');
  expect(mockAvisar.mock.calls).toEqual([[texto, tom]]);
});
