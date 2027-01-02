/* eslint-disable @typescript-eslint/no-require-imports */
import type { Compromisso } from '../../api/agendaTipos';
import { itemDeCompromisso } from '../../dominio/agendaCalendario';
import { EditorDaAgenda } from './EditorDaAgenda';

/**
 * O editor unificado (30/11) sobre os hooks e as regras de verdade, com a API, a sessão, o tema e as peças de `ui/` trocadas
 * por versões mínimas que expõem rótulo, valor e toque: segmento só ao criar, linhas que abrem e guardam, "Mais opções" levando
 * tudo, escopo de série com a data travada, Salvar sem envio duplo, 422 na linha certa, rascunho que sobrevive ao erro e sem
 * permissão. A largura do Jest (750) é a do celular; `noPc` troca a casca. Só dados fictícios.
 */
jest.mock('../../api/rotas', () => ({
  criarCompromisso: jest.fn(), alterarCompromisso: jest.fn(), listarAlunosOcupados: jest.fn(() => Promise.resolve([])),
  listarAlunos: jest.fn(() => Promise.resolve({ itens: [], total: 0 })), listarCompromissos: jest.fn(() => Promise.resolve([])),
  responsaveisEquipe: jest.fn(() => Promise.resolve([{ id: 'u1', nome: 'Treinador Fictício' }])), listarAgendasPessoais: jest.fn(() => Promise.resolve([])),
  detalheDoEvento: jest.fn(), criarEvento: jest.fn(), alterarEvento: jest.fn(), criarAgendaPessoal: jest.fn(), cruzamentosDoEvento: jest.fn(() => Promise.resolve(null)),
}));
let mockPode = true;
jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({ pode: () => mockPode, usuario: { id: 'u1', papel: 'TREINADOR' }, offline: true }),
}));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: new Proxy({}, { get: () => '#000000' }), fatorTexto: 1, bordas: { bloco: 1 }, preferencias: { horarioDeTrabalho: { inicio: 6, fim: 22 } } }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../comunidade/useFecharComAviso', () => ({ useFecharComAviso: (_v: boolean, _a: boolean, fechar: () => void) => ({ fechar, aviso: null }) }));

const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
const RN = () => require('react-native') as typeof import('react-native');
const Toque = ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar?: () => void; desabilitado?: boolean; motivo?: string }) =>
  h(RN().Pressable, { accessibilityLabel: rotulo, onPress: desabilitado ? undefined : aoTocar }, h(RN().Text, null, desabilitado && motivo ? `${rotulo} (${motivo})` : rotulo));
const passa = ({ children }: { children?: unknown }) => h(RN().View, null, children);
const Rotulado = (tipo: string) => (p: { rotulo?: string; descricao?: string; erro?: string | null; children?: unknown }) =>
  h(RN().View, { testID: `${tipo}:${p.rotulo ?? p.descricao ?? ''}`, ...p }, p.erro ? h(RN().Text, null, `erro: ${p.erro}`) : null, p.children as never);
jest.mock('../../ui/Botao', () => ({ Botao: Toque }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: Toque }));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ titulo, faixa, children, rodape, statusDoRodape }: { titulo: string; faixa?: unknown; children?: unknown; rodape?: unknown; statusDoRodape?: unknown }) =>
    h(RN().View, { testID: `folha:${titulo}` }, faixa, children, statusDoRodape, rodape),
}));
jest.mock('./BalaoDoItem', () => ({
  CartaoAncorado: ({ titulo, children, rodape }: { titulo: string; children?: unknown; rodape?: unknown }) => h(RN().View, { testID: `cartao:${titulo}` }, children, rodape),
}));
jest.mock('./CampoDeHora', () => ({ CampoDeHora: Rotulado('hora') }));
jest.mock('../../ui/CaixaSelecao', () => ({ CaixaSelecao: Rotulado('caixa') }));
jest.mock('../../ui/FotoDePerfil', () => ({ IniciaisDePerfil: () => null }));
jest.mock('./itemDaAgenda', () => ({ MarcadorDaAgenda: () => null }));
jest.mock('../../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: passa, RodapeDeAcoes: passa }));
jest.mock('../../ui/Esqueleto', () => ({ Esqueleto: ({ texto }: { texto: string }) => h(RN().Text, null, texto) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => h(RN().Text, null, children) }));
jest.mock('../../ui/Estados', () => ({
  Alerta: ({ texto }: { texto: string }) => h(RN().Text, null, texto),
  MensagemErro: ({ texto }: { texto: string }) => h(RN().Text, null, `rodapé: ${texto}`),
}));
jest.mock('../../ui/Campo', () => ({ Campo: Rotulado('campo'), MensagemDeErro: ({ erro }: { erro: string }) => h(RN().Text, null, `erro: ${erro}`) }));
jest.mock('../../ui/Campos', () => ({ CampoData: Rotulado('data'), Interruptor: Rotulado('interruptor') }));
jest.mock('../../ui/Escolha', () => ({ Escolha: Rotulado('escolha') }));
jest.mock('../../ui/EscolhaEmFolha', () => ({ EscolhaEmFolha: Rotulado('lista') }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const rotas = require('../../api/rotas') as Record<string, jest.Mock>;

const compromisso = (extra: Partial<Compromisso> = {}): Compromisso => ({
  id: 'c1', responsavelId: 'u1', responsavelNome: 'Treinador Fictício', inicio: '2030-11-05T12:00:00Z', fim: '2030-11-05T13:00:00Z', data: '2030-11-05',
  hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: null, observacao: null, cancelado: false, versao: 3, serieId: null,
  tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [30], participantes: [{ id: 'a1', nome: 'Aluno Fictício', situacao: 'AGENDADO' }],
  ...extra,
});

const montados: import('react-test-renderer').ReactTestRenderer[] = [];
afterEach(async () => { await Renderer.act(async () => { montados.splice(0).forEach((m) => m.unmount()); }); });

async function montar(elemento: unknown) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => { raiz = Renderer.create(elemento as never); montados.push(raiz); });
  const achar = (id: string) => raiz.root.find((x) => x.props.testID === id);
  const existe = (id: string) => raiz.root.findAll((x) => x.props.testID === id).length > 0;
  const tocar = async (rotulo: string) => {
    const alvo = raiz.root.find((x) => x.props.accessibilityLabel === rotulo && x.props.onPress !== undefined);
    await Renderer.act(async () => { (alvo.props.onPress as () => void)(); });
  };
  const textos = () => raiz.root.findAllByType(RN().Text).map((t) => [t.props.children].flat().join('')).join(' | ');
  return { raiz, achar, existe, tocar, textos };
}

const janela = RN().Dimensions.get('window');
const noPc = () => RN().Dimensions.set({ window: { ...janela, width: 1280, height: 900 } });
afterEach(() => RN().Dimensions.set({ window: janela }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockPode = true;
});

describe('EditorDaAgenda', () => {
  it('ao criar mostra o segmento de tipo; o evento tem título e as notificações sugerem 30 min', async () => {
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} inicial={{ tipo: 'EVENTO', data: '2030-11-05', hora: '09:00' }} />);
    expect(t.existe('folha:Criar')).toBe(true);
    const segmento = t.achar('escolha:O que criar');
    expect(segmento.props.valor).toBe('evento');
    expect(t.existe('campo:Título')).toBe(true);
    expect(t.textos()).toContain('30 minutos antes');
    expect(t.textos()).toContain('Só para você');
    // Troca para o compromisso: sem título, com o "Adicionar aluno".
    await Renderer.act(async () => { (segmento.props.aoMudar as (v: string) => void)('compromisso'); });
    expect(t.existe('campo:Título')).toBe(false);
    expect(t.textos()).toContain('Para o aluno e para você');
    expect(t.existe('lista:Aluno')).toBe(true);
  });

  it('com o aluno já escolhido (ficha), abre pequeno com ele no compromisso e salva sem procurar de novo', async () => {
    rotas.criarCompromisso.mockResolvedValue(compromisso());
    const aoSalvar = jest.fn();
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={aoSalvar} inicial={{ aluno: { id: 'a7', nome: 'Aluna da Ficha' }, data: '2030-11-05', hora: '09:00' }} />);
    expect(t.achar('escolha:O que criar').props.valor).toBe('compromisso');
    expect(t.textos()).toContain('Aluna da Ficha');
    await t.tocar('Salvar');
    expect(rotas.criarCompromisso.mock.calls[0][0]).toMatchObject({ alunoIds: ['a7'] });
    expect(aoSalvar).toHaveBeenCalledTimes(1);
  });

  it('a linha abre os campos no lugar, fechar guarda o que foi digitado e "Mais opções" leva tudo para a janela grande', async () => {
    noPc();
    const aoMarcar = jest.fn();
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} aoMarcar={aoMarcar} ancora={{ x: 0, y: 0, w: 10, h: 10 }}
      inicial={{ data: '2030-11-05', hora: '09:00', duracao: '45' }} />);
    expect(t.existe('cartao:Novo compromisso')).toBe(true);
    expect(aoMarcar).toHaveBeenLastCalledWith({ faixa: { data: '2030-11-05', inicio: 540, fim: 585 }, nome: 'Novo compromisso · Consulta' });
    expect(t.existe('campo:Local (opcional)')).toBe(false);
    await t.tocar('Local: Adicionar local ou link da chamada');
    await Renderer.act(async () => { (t.achar('campo:Local (opcional)').props.aoMudar as (v: string) => void)('Sala 2'); });
    await t.tocar('Fechar local');
    expect(t.existe('campo:Local (opcional)')).toBe(false);
    expect(t.textos()).toContain('Sala 2');
    await t.tocar('Mais opções');
    expect(t.existe('folha:Compromisso com aluno')).toBe(true);
    expect(t.achar('campo:Local (opcional)').props.valor).toBe('Sala 2');
    expect(t.achar('hora:Fim').props.texto).toBe('09:45');
    expect(aoMarcar).toHaveBeenLastCalledWith(null);
    expect(t.textos()).not.toContain('Mais opções');
  });

  it('PC, sem âncora: no centro, marca o horário na grade e o título acompanha o tipo; com o tipo escolhido no menu, sem seletor', async () => {
    noPc();
    const aoMarcar = jest.fn();
    const inicial = { tipo: 'EVENTO' as const, data: '2030-11-05', hora: '09:00' };
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} aoMarcar={aoMarcar} inicial={inicial} />);
    expect(t.existe('folha:Novo evento pessoal')).toBe(true);
    expect(aoMarcar).toHaveBeenLastCalledWith({ faixa: { data: '2030-11-05', inicio: 540, fim: 600 }, nome: 'Novo evento' });
    await Renderer.act(async () => { (t.achar('escolha:O que criar').props.aoMudar as (v: string) => void)('compromisso'); });
    expect(t.existe('folha:Novo compromisso')).toBe(true);

    const doMenu = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} inicial={{ ...inicial, tipoEscolhido: true }} />);
    expect(doMenu.existe('folha:Novo evento pessoal')).toBe(true);
    expect(doMenu.existe('escolha:O que criar')).toBe(false);
    await doMenu.tocar('Mais opções');
    expect(doMenu.existe('escolha:O que criar')).toBe(false);
  });

  it('celular: "Criar" e o seletor continuam, mesmo com o tipo escolhido no menu', async () => {
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} inicial={{ tipo: 'EVENTO', data: '2030-11-05', hora: '09:00', tipoEscolhido: true }} />);
    expect(t.existe('folha:Criar')).toBe(true);
    expect(t.achar('escolha:O que criar').props.valor).toBe('evento');
  });

  it('editar um compromisso de série: sem segmento, "Só este" de partida e a data travada fora dele, com o motivo', async () => {
    const c = compromisso({ serieId: 's1', ocorrenciaDaSerie: 2, totalDaSerie: 8 });
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} editar={itemDeCompromisso(c)} />);
    expect(t.existe('folha:Editar compromisso')).toBe(true);
    expect(t.existe('escolha:O que criar')).toBe(false);
    const escopo = t.achar('escolha:Salvar em');
    expect(escopo.props.valor).toBe('ESTA');
    await t.tocar('Horário: Ter., 5 de nov. de 2030 · 09:00 – 10:00');
    expect(t.achar('data:Data').props.desabilitado).toBe(false);
    await Renderer.act(async () => { (escopo.props.aoMudar as (v: string) => void)('TODAS'); });
    expect(t.achar('data:Data').props.desabilitado).toBe(true);
    expect(t.textos()).toContain('A data só muda em "Só este".');
    // A repetição não aparece ao editar o compromisso (a API recusa).
    expect(t.existe('lista:Repetição')).toBe(false);
  });

  it('Salvar não envia duas vezes; salvo, avisa e fecha; o escopo escolhido vai ao pedido', async () => {
    let resolver!: (c: Compromisso) => void;
    rotas.alterarCompromisso.mockImplementation(() => new Promise((r) => { resolver = r; }));
    const aoSalvar = jest.fn();
    const aoFechar = jest.fn();
    const c = compromisso({ serieId: 's1', ocorrenciaDaSerie: 2, totalDaSerie: 8 });
    const t = await montar(<EditorDaAgenda visivel aoFechar={aoFechar} aoSalvar={aoSalvar} editar={itemDeCompromisso(c)} />);
    await Renderer.act(async () => { (t.achar('escolha:Salvar em').props.aoMudar as (v: string) => void)('SEGUINTES'); });
    await t.tocar('Salvar');
    await t.tocar('Salvar').catch(() => undefined);
    expect(rotas.alterarCompromisso).toHaveBeenCalledTimes(1);
    expect(rotas.alterarCompromisso.mock.calls[0][2]).toBe('SEGUINTES');
    await Renderer.act(async () => { resolver(c); });
    expect(aoSalvar).toHaveBeenCalledTimes(1);
    expect(aoFechar).toHaveBeenCalled();
  });

  it('sem aluno o "Salvar" fica desabilitado e diz o que falta; 422 da API vai ao campo e o rascunho continua; 409 vai ao rodapé', async () => {
    const { ErroApi } = require('@plataforma/web') as typeof import('@plataforma/web');
    rotas.listarAlunos.mockResolvedValue({ itens: [{ id: 'a1', nome: 'Aluno Fictício' }], total: 1 });
    rotas.criarCompromisso
      .mockRejectedValueOnce(new ErroApi(422, 'COMPROMISSO_INVALIDO', 'Inválido.', [{ field: 'local', message: 'Local recusado.' }]))
      .mockRejectedValueOnce(new ErroApi(409, 'CONFLITO_EDICAO', 'Conflito.'));
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} inicial={{ data: '2030-11-05', hora: '09:00' }} />);
    expect(t.textos()).toContain('Salvar (Falta escolher o aluno)');
    await expect(t.tocar('Salvar')).rejects.toThrow();
    expect(rotas.criarCompromisso).not.toHaveBeenCalled();
    await Renderer.act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    await Renderer.act(async () => { (t.achar('lista:Aluno').props.aoMudar as (id: string) => void)('a1'); });
    await t.tocar('Salvar');
    expect(rotas.criarCompromisso).toHaveBeenCalledTimes(1);
    // A linha do local estava fechada: o erro a abre.
    expect(t.achar('campo:Local (opcional)').props.erro).toBe('Local recusado.');
    expect(t.textos()).toContain('Aluno Fictício');
    await t.tocar('Salvar');
    expect(t.textos()).toContain('rodapé: Outra pessoa alterou este compromisso.');
    expect(t.textos()).toContain('Aluno Fictício');
  });

  it('sem AGENDA_ALTERAR mostra o motivo e só "Fechar"', async () => {
    mockPode = false;
    const t = await montar(<EditorDaAgenda visivel aoFechar={jest.fn()} aoSalvar={jest.fn()} />);
    expect(t.textos()).toContain('Você não tem permissão para alterar a agenda.');
    expect(t.textos()).not.toContain('Salvar');
  });

  it('fechado não desenha nada', async () => {
    const t = await montar(<EditorDaAgenda visivel={false} aoFechar={jest.fn()} aoSalvar={jest.fn()} />);
    expect(t.raiz.toJSON()).toBeNull();
  });
});
