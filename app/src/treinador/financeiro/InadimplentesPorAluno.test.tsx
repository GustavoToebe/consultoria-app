/* eslint-disable @typescript-eslint/no-require-imports */
import type { CobrancaResponse, Inadimplente, LembretesDaCobranca, PaginaInadimplentes } from '../../api/financeiroTipos';
import { TEXTO_COBRANCA_MUDOU, TEXTO_SEM_INADIMPLENTES } from '../../dominio/inadimplentesPorAluno';
import { MOTIVO_SEM_TELEFONE } from '../../dominio/lembretesDeCobranca';
import { InadimplentesPorAluno } from './InadimplentesPorAluno';

/**
 * Inadimplentes por aluno: a resposta de um toque antigo (outro aluno) não abre nada por cima do atual, a cobrança mais antiga
 * que mudou recarrega a lista e avisa quem está em volta, a que não se renegocia avisa o motivo em vez de abrir a folha, e
 * sem telefone o aviso traz "Adicionar telefone". Peças de `ui/` trocadas por versões mínimas; só dados fictícios.
 */
jest.mock('../../api/rotas', () => ({ listarInadimplentes: jest.fn(), listarCobrancasDoAluno: jest.fn(), lembretesDaCobranca: jest.fn() }));
const mockAvisar = jest.fn();
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
const mockPode = jest.fn((_c: string) => true);
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (c: string) => mockPode(c) }) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ fatorTexto: 1 }) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (h: string) => mockPush(h) }, useFocusEffect: () => undefined }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
const Toque = ({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel?: string; aoTocar?: () => void }) =>
  h(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }, h(require('react-native').Text, null, rotulo));
const passa = ({ children }: { children?: unknown }) => h(require('react-native').View, null, children);
jest.mock('../../ui/Botao', () => ({ Botao: Toque }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: Toque }));
jest.mock('../../ui/IconeWhatsApp', () => ({ IconeWhatsApp: () => null, iconeWhatsApp: () => () => null }));
jest.mock('../FolhaDeAcoes', () => ({
  FolhaDeAcoes: ({ acoes, aoFechar }: { acoes: (false | { rotulo: string; aoTocar: () => void })[]; aoFechar: () => void }) =>
    h(require('react-native').View, null, ...acoes.filter(Boolean).map((a) => a && h(Toque, { key: a.rotulo, rotulo: a.rotulo, aoTocar: () => { aoFechar(); a.aoTocar(); } }))),
}));
jest.mock('../../ui/Cartao', () => ({ Cartao: passa }));
jest.mock('../../ui/GradeDeIndicadores', () => ({ GradeDeIndicadores: passa }));
jest.mock('../../ui/CartaoDeIndicador', () => ({ CartaoDeIndicador: ({ rotulo, valor }: { rotulo: string; valor: string }) => h(require('react-native').Text, null, `${rotulo}: ${valor}`) }));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: passa }));
jest.mock('../../ui/LinkTexto', () => ({ LinkTexto: ({ texto }: { texto: string }) => h(require('react-native').Text, null, texto) }));
jest.mock('../../ui/ItemDeLista', () => ({ ItemDeLista: ({ titulo }: { titulo: string }) => h(require('react-native').Text, null, titulo) }));
jest.mock('../../ui/Estados', () => ({ MensagemErro: ({ texto }: { texto: string }) => h(require('react-native').Text, null, texto) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => h(require('react-native').Text, null, children) }));
jest.mock('../../ui/Tabela', () => ({
  Tabela: ({ linhas, colunas, chave }: { linhas: unknown[]; colunas: { chave: string; render: (l: unknown) => unknown }[]; chave: (l: unknown) => string }) =>
    h(require('react-native').View, null, ...linhas.map((l) => h(require('react-native').View, { key: chave(l) }, ...colunas.map((c) => h(require('react-native').View, { key: c.chave }, c.render(l)))))),
}));
type PropsDoModal = { cobrancaId: string; idsDaLista: readonly string[]; cobrancas: readonly CobrancaResponse[]; abrirEmBaixa?: boolean };
const mockModalDaCobranca = jest.fn((_p: PropsDoModal) => null);
jest.mock('./ModalDaCobranca', () => ({ ModalDaCobranca: (p: PropsDoModal) => mockModalDaCobranca(p) }));
const mockFolhaRenegociar = jest.fn((_p: unknown) => null);
jest.mock('./FolhaRenegociar', () => ({ FolhaRenegociar: (p: unknown) => mockFolhaRenegociar(p) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
const mockRotas = require('../../api/rotas') as Record<'listarInadimplentes' | 'listarCobrancasDoAluno' | 'lembretesDaCobranca', jest.Mock>;

const aluno = (n: number): Inadimplente => ({
  alunoId: `a-${n}`, alunoNome: `Aluno Teste ${n}`, totalCentavos: 15_000 * n, cobrancasEmAberto: n, maiorAtrasoDias: 10 * n,
  cobrancaMaisAntigaId: `c-${n}`, ultimoLembreteEm: null,
});
const pagina = (itens: Inadimplente[]): PaginaInadimplentes => ({ itens, total: itens.length, cobrancas: itens.length, valorTotalCentavos: 0, pagina: 0 });
const cobranca = (n: number, extra: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  id: `c-${n}`, versao: 1, alunoId: `a-${n}`, alunoNome: `Aluno Teste ${n}`, valorCentavos: 15_000, vencimento: '2026-10-05',
  competencia: '2026-10-05', situacao: 'ABERTA', vencida: true, diasDeAtraso: 10, tipo: 'MENSALIDADE', contratacaoId: 'k', ...extra,
} as CobrancaResponse);
const lembretes = (telefone: string | null): LembretesDaCobranca =>
  ({ itens: [], whatsapp: { telefone, mensagem: 'Olá.' }, motivoSemWhatsapp: null, alunoDesligou: false, paraResponsavel: false });

/** Promessa que o teste resolve na hora que quiser. */
function adiada<T>() {
  let resolver!: (v: T) => void;
  const promessa = new Promise<T>((r) => { resolver = r; });
  return { promessa, resolver };
}

async function montar(elemento: unknown) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => { raiz = Renderer.create(elemento as never); });
  const tocar = (rotulo: string) => Renderer.act(() => {
    (raiz.root.find((x) => x.props.accessibilityLabel === rotulo && typeof x.props.onPress === 'function').props.onPress as () => void)();
  });
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => [t.props.children].flat().join('')).join(' | ');
  return { raiz, tocar, textos };
}

let abrirUrl: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPode.mockImplementation(() => true);
  jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 1280, height: 900, scale: 1, fontScale: 1 });
  abrirUrl = jest.spyOn(RN.Linking, 'openURL').mockResolvedValue(true);
});

it('sem ninguém devendo: o vazio, sem totais', async () => {
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([]));
  const { textos } = await montar(<InadimplentesPorAluno meus={false} />);
  expect(textos()).toContain(TEXTO_SEM_INADIMPLENTES);
  expect(textos()).not.toContain('Alunos:');
  expect(mockRotas.listarInadimplentes).toHaveBeenCalledWith({ meus: false, pagina: 0, ordem: 'DIAS' });
});

it('a resposta do WhatsApp de um aluno tocado antes não abre nada por cima do toque seguinte', async () => {
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([aluno(1), aluno(2)]));
  const primeiro = adiada<LembretesDaCobranca>();
  const segundo = adiada<LembretesDaCobranca>();
  mockRotas.lembretesDaCobranca.mockImplementation((id: string) => (id === 'c-1' ? primeiro.promessa : segundo.promessa));
  const { tocar } = await montar(<InadimplentesPorAluno meus />);
  tocar('Cobrar Aluno Teste 1 pelo WhatsApp: abrir WhatsApp com a mensagem');
  tocar('Cobrar Aluno Teste 2 pelo WhatsApp: abrir WhatsApp com a mensagem');
  await Renderer.act(async () => { primeiro.resolver(lembretes('(45) 99999-0001')); });
  expect(abrirUrl).not.toHaveBeenCalled();
  await Renderer.act(async () => { segundo.resolver(lembretes('(45) 99999-0002')); });
  expect(abrirUrl).toHaveBeenCalledTimes(1);
  expect(abrirUrl.mock.calls[0][0]).toMatch(/^https:\/\/wa\.me\/5545999990002\?text=/);
});

it('sem telefone: o aviso traz o motivo e "Adicionar telefone", que leva à edição do aluno', async () => {
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([aluno(1)]));
  mockRotas.lembretesDaCobranca.mockResolvedValue(lembretes(null));
  const { tocar } = await montar(<InadimplentesPorAluno meus={false} />);
  tocar('Cobrar Aluno Teste 1 pelo WhatsApp: abrir WhatsApp com a mensagem');
  await Renderer.act(async () => undefined);
  expect(mockAvisar).toHaveBeenCalledWith(MOTIVO_SEM_TELEFONE, 'neutro', expect.objectContaining({ rotulo: 'Adicionar telefone' }));
  (mockAvisar.mock.calls[0][2] as { aoTocar: () => void }).aoTocar();
  expect(mockPush).toHaveBeenCalledWith('/treinador/alunos/a-1?editar=1');
  expect(abrirUrl).not.toHaveBeenCalled();
});

it('"Registrar pagamento" com a mais antiga já fora de "em aberto": avisa, recarrega a lista e chama o aoMudar; sem folha', async () => {
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([aluno(1)]));
  mockRotas.listarCobrancasDoAluno.mockResolvedValue([cobranca(1, { situacao: 'PAGA', vencida: false })]);
  const aoMudar = jest.fn();
  const { tocar } = await montar(<InadimplentesPorAluno meus={false} aoMudar={aoMudar} />);
  const antes = mockRotas.listarInadimplentes.mock.calls.length;
  tocar('Mais ações de cobrança de Aluno Teste 1');
  tocar('Registrar pagamento');
  await Renderer.act(async () => undefined);
  expect(mockAvisar).toHaveBeenCalledWith(TEXTO_COBRANCA_MUDOU, 'neutro');
  expect(aoMudar).toHaveBeenCalledTimes(1);
  expect(mockRotas.listarInadimplentes.mock.calls.length).toBeGreaterThan(antes);
  expect(mockModalDaCobranca).not.toHaveBeenCalled();
});

it('"Registrar pagamento" abre a folha da cobrança mais antiga, já em baixa e com a versão buscada', async () => {
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([aluno(1)]));
  mockRotas.listarCobrancasDoAluno.mockResolvedValue([cobranca(9), cobranca(1, { versao: 7 })]);
  const { tocar } = await montar(<InadimplentesPorAluno meus={false} />);
  tocar('Mais ações de cobrança de Aluno Teste 1');
  tocar('Registrar pagamento');
  await Renderer.act(async () => undefined);
  const ultima = mockModalDaCobranca.mock.calls.at(-1)?.[0] as PropsDoModal;
  expect(ultima.cobrancaId).toBe('c-1');
  expect(ultima.idsDaLista).toEqual(['c-1']);
  expect(ultima.cobrancas.map((c) => [c.id, c.versao])).toEqual([['c-1', 7]]);
  expect(ultima.abrirEmBaixa).toBe(true);
});

it('"Renegociar" com a mais antiga de saída: avisa o motivo e não abre a folha', async () => {
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([aluno(1)]));
  mockRotas.listarCobrancasDoAluno.mockResolvedValue([cobranca(1, { tipo: 'SAIDA' })]);
  const { tocar } = await montar(<InadimplentesPorAluno meus={false} />);
  tocar('Mais ações de cobrança de Aluno Teste 1');
  tocar('Renegociar');
  await Renderer.act(async () => undefined);
  expect(mockAvisar).toHaveBeenCalledWith(expect.stringMatching(/^A cobrança mais antiga não pode ser renegociada: Cobrança de saída/), 'neutro');
  expect(mockFolhaRenegociar).not.toHaveBeenCalled();
});

it('sem FINANCEIRO_ALTERAR: só o WhatsApp na linha, sem "Mais ações"', async () => {
  mockPode.mockImplementation((c) => c !== 'FINANCEIRO_ALTERAR');
  mockRotas.listarInadimplentes.mockResolvedValue(pagina([aluno(1)]));
  const { raiz } = await montar(<InadimplentesPorAluno meus={false} />);
  expect(raiz.root.findAll((x) => x.props.accessibilityLabel === 'Mais ações de cobrança de Aluno Teste 1')).toHaveLength(0);
  expect(raiz.root.findAll((x) => x.props.accessibilityLabel === 'Cobrar Aluno Teste 1 pelo WhatsApp: abrir WhatsApp com a mensagem').length).toBeGreaterThan(0);
});
