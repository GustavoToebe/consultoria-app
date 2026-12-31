/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import type { AlunoDetalhe, AlunoRequest, TagDeAluno } from '../api/tipos';
import type { RedeSocialDoAluno, ValoresDasRedes } from '../dominio/redesSociais';
import { GuardaDeSaida, useSaidaGuardada } from '../ui/GuardaDeSaida';
import { ErroDepoisDosDados, FormAluno, type MudancasDoAcompanhamento } from './FormAluno';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ addListener: () => () => undefined }),
  usePathname: () => '/treinador/alunos/novo',
}));
jest.mock('../sessao/SessaoProvider', () => ({
  useSessao: () => ({ pode: () => true, usuario: { id: 'u1', papel: 'TREINADOR', nome: 'Quem cadastra' } }),
}));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, modo: 'CLARO', variante: 'claro' }) }));
jest.mock('../ui/Cartao', () => ({ Cartao: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../ui/useAvisoDoPlano', () => ({ useAvisoDoPlano: () => () => false }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/useCarregar', () => ({
  useCarregar: () => ({
    dados: [{ id: 'u1', nome: 'Quem cadastra' }, { id: 'u2', nome: 'Outra pessoa' }],
    erro: null,
    recarregar: jest.fn(),
  }),
}));
jest.mock('../api/rotas', () => ({ responsaveisEquipe: jest.fn() }));
jest.mock('../ui/Permitido', () => ({
  Permitido: ({ children }: { children?: ReactNode }) => children ?? null,
}));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
// O telefone com país (bandeiras em SVG) não entra neste teste.
jest.mock('../ui/CampoDeTelefone', () => ({ CampoDeTelefone: () => null }));
jest.mock('../ui/Campo', () => ({
  Campo: ({ rotulo, aoMudar }: { rotulo: string; aoMudar?: (valor: string) => void }) =>
    require('react').createElement(require('react-native').Pressable, {
      accessibilityLabel: rotulo,
      onPress: () => aoMudar?.('Ana Amostra'),
    }),
}));
jest.mock('../ui/CamposDeEndereco', () => ({ CamposDeEndereco: () => null }));
// A peça das redes (testada à parte): guarda as props da edição para o teste mudar os valores e ler os erros.
interface PropsDasRedes { valores: ValoresDasRedes<RedeSocialDoAluno>; aoMudar: (v: ValoresDasRedes<RedeSocialDoAluno>) => void; erros?: Partial<Record<RedeSocialDoAluno, string | undefined>>; redesPermitidas: readonly RedeSocialDoAluno[] }
const mockRedes: { props?: PropsDasRedes } = {};
jest.mock('../ui/RedesSociais', () => ({ RedesSociais: (p: PropsDasRedes) => { mockRedes.props = p; return null; } }));
// A profissão com sugestões da API (conferida no e2e): guarda as props para o teste mudar o valor.
const mockProfissao: { props?: { valor: string; aoMudar: (v: string) => void } } = {};
jest.mock('./CampoDaProfissao', () => ({ CampoDaProfissao: (p: NonNullable<typeof mockProfissao.props>) => { mockProfissao.props = p; return null; } }));
// Tocar no campo de data apaga o que estava escrito (o suficiente para conferir o envio).
jest.mock('../ui/Campos', () => ({
  CampoData: ({ rotulo, aoMudar, erro }: { rotulo: string; aoMudar: (valor: string) => void; erro?: string | null }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityHint: erro ?? undefined, onPress: () => aoMudar('') }),
}));
jest.mock('../ui/Estados', () => ({ MensagemErro: () => null }));
// Rótulo com o ⓘ e os selos (lotes E e F): só o texto, como o `Texto` acima.
jest.mock('../ui/RotuloDoCampo', () => ({ RotuloDoCampo: () => null, SeloDePrivacidade: () => null }));
// O questionário e as tags (testados no e2e): guardam as props para o teste escolher.
const mockAcompanhamento: { questionario?: { valor: string | null; aoMudar: (id: string | null) => void }; tags?: { valor: readonly TagDeAluno[]; aoMudar: (t: TagDeAluno[]) => void } } = {};
jest.mock('./questionarios/SeletorDeQuestionario', () => ({ SeletorDeQuestionario: (p: NonNullable<typeof mockAcompanhamento.questionario>) => { mockAcompanhamento.questionario = p; return null; } }));
jest.mock('./tags/CampoDeTags', () => ({ CampoDeTags: (p: NonNullable<typeof mockAcompanhamento.tags>) => { mockAcompanhamento.tags = p; return null; } }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) =>
    require('react').createElement(require('react-native').Pressable, {
      accessibilityLabel: rotulo,
      accessibilityState: { disabled: !!desabilitado },
      onPress: () => { if (!desabilitado) aoTocar(); },
    }),
}));
jest.mock('../ui/Escolha', () => ({
  Escolha: ({ rotulo = 'Escolha', opcoes, valor, aoMudar }: { rotulo?: string; opcoes: { valor: string; rotulo: string }[]; valor: string; aoMudar: (valor: string) => void }) =>
    require('react').createElement(require('react-native').View, { accessibilityLabel: rotulo },
      opcoes.map((opcao) => require('react').createElement(require('react-native').Pressable, {
        key: `${rotulo}-${opcao.valor}`,
        accessibilityLabel: opcao.rotulo,
        accessibilityState: { selected: opcao.valor === valor },
        onPress: () => aoMudar(opcao.valor),
      }))),
}));
// O responsável é uma `EscolhaEmFolha`: as opções ficam à vista no mock, para tocar e conferir a marcada.
jest.mock('../ui/EscolhaEmFolha', () => ({
  EscolhaEmFolha: ({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: { valor: string; rotulo: string }[]; valor: string; aoMudar: (valor: string) => void }) =>
    require('react').createElement(require('react-native').View, { accessibilityLabel: rotulo },
      opcoes.map((opcao) => require('react').createElement(require('react-native').Pressable, {
        key: `${rotulo}-${opcao.valor}`,
        accessibilityLabel: opcao.rotulo,
        accessibilityState: { selected: opcao.valor === valor },
        onPress: () => aoMudar(opcao.valor),
      }))),
}));
jest.mock('../ui/PainelConfirmacao', () => ({
  PainelConfirmacao: (p: { visivel: boolean; titulo: string }) =>
    p.visivel ? require('react').createElement(require('react-native').Text, { accessibilityLabel: p.titulo }, p.titulo) : null,
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

function aluno(parcial: Partial<AlunoDetalhe> = {}): AlunoDetalhe {
  return {
    id: 'aluno-1', nome: 'Ana Amostra', email: null, ativo: true, temAcesso: false, conviteExpiraEm: null,
    versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: null, aguardandoPrimeiroAcesso: false,
    responsavelId: null, ...parcial,
  };
}

let saiu = false;

function Sonda() {
  const { confirmar } = useSaidaGuardada();
  return <Pressable accessibilityLabel="Sair da edição" onPress={() => confirmar(() => { saiu = true; })} />;
}

function alvoDe(raiz: import('react-test-renderer').ReactTestRenderer, rotulo: string) {
  const alvo = raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function').at(-1);
  if (!alvo) throw new Error(`Não achei “${rotulo}”.`);
  return alvo;
}

function tocar(raiz: import('react-test-renderer').ReactTestRenderer, rotulo: string) {
  const alvo = alvoDe(raiz, rotulo);
  Renderer.act(() => { (alvo.props.onPress as () => void)(); });
}

async function tocarEEsperar(raiz: import('react-test-renderer').ReactTestRenderer, rotulo: string) {
  const alvo = alvoDe(raiz, rotulo);
  await Renderer.act(async () => {
    (alvo.props.onPress as () => void)();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function escolhida(raiz: import('react-test-renderer').ReactTestRenderer, rotulo: string) {
  const grupo = raiz.root.findByProps({ accessibilityLabel: 'Treinador responsável' });
  const opcao = grupo.findAll((n) => n.props.accessibilityLabel === rotulo && n.props.accessibilityState).at(-1);
  if (!opcao) throw new Error(`Não achei “${rotulo}”.`);
  return opcao.props.accessibilityState.selected === true;
}

async function montar(inicial?: AlunoDetalhe) {
  saiu = false;
  const aoSalvar = jest.fn((_dados: AlunoRequest) => Promise.resolve());
  const mudancas = jest.fn((_m: MudancasDoAcompanhamento) => undefined);
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    raiz = Renderer.create(
      <GuardaDeSaida>
        <FormAluno inicial={inicial} rotuloSalvar={inicial ? 'Salvar' : 'Cadastrar'} comTags={!!inicial} questionarios={inicial ? ({} as never) : undefined}
          aoSalvar={(dados, m) => { mudancas(m); return aoSalvar(dados); }} />
        <Sonda />
      </GuardaDeSaida>,
    );
  });
  return { raiz, aoSalvar, mudancas };
}

describe('FormAluno responsável', () => {
  it('editar aluno sem responsável não marca alteração (o Salvar fica desabilitado) e mudar outro campo manda null', async () => {
    const { raiz, aoSalvar } = await montar(aluno());

    expect(escolhida(raiz, 'Sem responsável')).toBe(true);
    tocar(raiz, 'Sair da edição');
    expect(saiu).toBe(true);
    expect(raiz.root.findAll((n) => n.props.accessibilityLabel === 'Sair sem salvar?')).toHaveLength(0);
    expect(alvoDe(raiz, 'Salvar').props.accessibilityState).toEqual({ disabled: true });

    tocar(raiz, 'Objetivo (opcional)');
    await tocarEEsperar(raiz, 'Salvar');
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ responsavelId: null }));
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('aluno novo começa com quem está cadastrando', async () => {
    const { raiz, aoSalvar } = await montar();

    expect(escolhida(raiz, 'Quem cadastra')).toBe(true);
    tocar(raiz, 'Nome');
    await tocarEEsperar(raiz, 'Cadastrar');
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ responsavelId: 'u1' }));
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('profissão: só vai quando muda, e em branco apaga', async () => {
    const { raiz, aoSalvar } = await montar(aluno({ profissao: 'Dentista' }));
    tocar(raiz, 'Objetivo (opcional)');
    await tocarEEsperar(raiz, 'Salvar');
    expect(aoSalvar.mock.calls[0][0]).not.toHaveProperty('profissao');
    Renderer.act(() => { mockProfissao.props?.aoMudar(''); });
    await tocarEEsperar(raiz, 'Salvar');
    expect(aoSalvar.mock.calls[1][0].profissao).toBe('');
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('escolher Sem responsável manda null', async () => {
    const { raiz, aoSalvar } = await montar(aluno({ responsavelId: 'u2' }));

    expect(escolhida(raiz, 'Outra pessoa')).toBe(true);
    tocar(raiz, 'Sem responsável');
    await tocarEEsperar(raiz, 'Salvar');
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ responsavelId: null }));
    await Renderer.act(async () => { raiz.unmount(); });
  });
});

describe('FormAluno data de nascimento', () => {
  it('salvar outro campo reenvia a data que já estava, sem apagar', async () => {
    const { raiz, aoSalvar } = await montar(aluno({ dataNascimento: '2001-03-09' }));
    tocar(raiz, 'Objetivo (opcional)');
    await tocarEEsperar(raiz, 'Salvar');
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ dataNascimento: '2001-03-09' }));
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('sem data antes e sem digitar manda null (não mexe); apagar a que havia manda texto vazio', async () => {
    const semData = await montar(aluno());
    tocar(semData.raiz, 'Objetivo (opcional)');
    await tocarEEsperar(semData.raiz, 'Salvar');
    expect(semData.aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ dataNascimento: null }));
    await Renderer.act(async () => { semData.raiz.unmount(); });

    const comData = await montar(aluno({ dataNascimento: '2001-03-09' }));
    tocar(comData.raiz, 'Data de nascimento (opcional)');
    await tocarEEsperar(comData.raiz, 'Salvar');
    expect(comData.aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ dataNascimento: '' }));
    await Renderer.act(async () => { comData.raiz.unmount(); });
  });

  it('422 da API na data aparece no próprio campo', async () => {
    const { ErroApi } = require('@plataforma/web') as typeof import('@plataforma/web');
    const { raiz, aoSalvar } = await montar(aluno({ dataNascimento: '2001-03-09' }));
    aoSalvar.mockImplementationOnce(() => Promise.reject(new ErroApi(422, 'ALUNO_INVALIDO', 'Confira os dados.', [{ field: 'dataNascimento', message: 'Data fora do intervalo permitido.' }])));
    tocar(raiz, 'Objetivo (opcional)');
    await tocarEEsperar(raiz, 'Salvar');
    expect(alvoDe(raiz, 'Data de nascimento (opcional)').props.accessibilityHint).toBe('Data fora do intervalo permitido.');
    await Renderer.act(async () => { raiz.unmount(); });
  });
});

describe('FormAluno redes sociais', () => {
  const redes = () => {
    if (!mockRedes.props) throw new Error('A peça das redes não apareceu.');
    return mockRedes.props;
  };
  const mudarRedes = (valores: ValoresDasRedes<RedeSocialDoAluno>) => Renderer.act(() => { redes().aoMudar(valores); });

  it('abre só com as redes preenchidas (o @ no Instagram), as seis permitidas, e salvar sem mexer nelas não manda rede nem marca alteração', async () => {
    const { raiz, aoSalvar } = await montar(aluno({ instagram: 'ana.amostra', tiktok: null, youtube: 'https://www.youtube.com/@ana' }));
    expect(redes().redesPermitidas).toEqual(['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'telegram']);
    expect(redes().valores).toEqual({ instagram: '@ana.amostra', youtube: 'https://www.youtube.com/@ana' });
    // Adicionar uma rede sem escrever nada não é alteração.
    mudarRedes({ ...redes().valores, telegram: '' });
    tocar(raiz, 'Sair da edição');
    expect(saiu).toBe(true);
    tocar(raiz, 'Objetivo (opcional)');
    await tocarEEsperar(raiz, 'Salvar');
    const enviado = aoSalvar.mock.calls[0][0];
    for (const rede of ['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'telegram'] as const) expect(enviado).not.toHaveProperty(rede);
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('remover uma rede manda em branco (apaga) e mudar outra manda só ela; com alteração, a saída pergunta', async () => {
    const { raiz, aoSalvar } = await montar(aluno({ instagram: 'ana.amostra', youtube: 'https://www.youtube.com/@ana' }));
    mudarRedes({ youtube: 'https://www.youtube.com/@ana.nova' });
    tocar(raiz, 'Sair da edição');
    expect(saiu).toBe(false);
    await tocarEEsperar(raiz, 'Salvar');
    const enviado = aoSalvar.mock.calls[0][0];
    expect(enviado).toEqual(expect.objectContaining({ instagram: '', youtube: 'https://www.youtube.com/@ana.nova' }));
    expect(enviado).not.toHaveProperty('tiktok');
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('cadastro novo: começa sem rede e manda só a preenchida', async () => {
    const { raiz, aoSalvar } = await montar();
    expect(redes().valores).toEqual({});
    tocar(raiz, 'Nome');
    mudarRedes({ tiktok: '@ana.tt', linkedin: '  ' });
    await tocarEEsperar(raiz, 'Cadastrar');
    const enviado = aoSalvar.mock.calls[0][0];
    expect(enviado).toEqual(expect.objectContaining({ tiktok: '@ana.tt' }));
    expect(enviado).not.toHaveProperty('linkedin');
    expect(enviado).not.toHaveProperty('instagram');
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('erro local na rede vai ao campo dela e trava o Salvar', async () => {
    const { raiz, aoSalvar } = await montar(aluno());
    mudarRedes({ instagram: 'nome com espaço', facebook: 'facebook.com/ana amostra' });
    expect(redes().erros?.instagram).toBe('Use @usuario ou o link do perfil no Instagram.');
    expect(redes().erros?.facebook).toBe('Use @usuario ou o link do perfil no Facebook.');
    expect(alvoDe(raiz, 'Salvar').props.accessibilityState).toEqual({ disabled: true });
    await tocarEEsperar(raiz, 'Salvar');
    expect(aoSalvar).not.toHaveBeenCalled();
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('422 da API numa rede aparece no campo dela', async () => {
    const { ErroApi } = require('@plataforma/web') as typeof import('@plataforma/web');
    const { raiz, aoSalvar } = await montar(aluno({ youtube: 'https://www.youtube.com/@ana' }));
    aoSalvar.mockImplementationOnce(() => Promise.reject(new ErroApi(422, 'ALUNO_INVALIDO', 'Confira os dados.', [{ field: 'youtube', message: 'Use um link do YouTube.' }])));
    mudarRedes({ youtube: 'https://exemplo.com/ana' });
    await tocarEEsperar(raiz, 'Salvar');
    expect(redes().erros?.youtube).toBe('Use um link do YouTube.');
    await Renderer.act(async () => { raiz.unmount(); });
  });
});

describe('FormAluno questionário e tags (21/12: entram no Salvar)', () => {
  const tag = (id: string): TagDeAluno => ({ id, nome: `Tag ${id}`, cor: '#2B6CD0' });
  const escolherQuestionario = (id: string | null) => Renderer.act(() => { mockAcompanhamento.questionario?.aoMudar(id); });
  const mudarTags = (tags: TagDeAluno[]) => Renderer.act(() => { mockAcompanhamento.tags?.aoMudar(tags); });

  it('mudar os dois marca alteração e o Salvar manda só o que mudou; sair antes pergunta e nada é gravado', async () => {
    const { raiz, aoSalvar, mudancas } = await montar(aluno({ questionarioId: 'q1', tags: [tag('a'), tag('b')] }));
    escolherQuestionario(null);
    mudarTags([tag('b')]);
    tocar(raiz, 'Sair da edição');
    expect(saiu).toBe(false);
    expect(aoSalvar).not.toHaveBeenCalled();
    await tocarEEsperar(raiz, 'Salvar');
    expect(mudancas).toHaveBeenCalledWith({ questionarioId: null, tags: [tag('b')] });
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('tirar uma tag e pôr de volta não é alteração; mudar só um dado não manda nenhum dos dois', async () => {
    const { raiz, mudancas } = await montar(aluno({ questionarioId: 'q1', tags: [tag('a'), tag('b')] }));
    mudarTags([tag('b'), tag('a')]);
    expect(alvoDe(raiz, 'Salvar').props.accessibilityState).toEqual({ disabled: true });
    tocar(raiz, 'Objetivo (opcional)');
    await tocarEEsperar(raiz, 'Salvar');
    expect(mudancas).toHaveBeenCalledWith({});
    await Renderer.act(async () => { raiz.unmount(); });
  });

  it('gravou os dados e a tag falhou: mesmo com a tag de volta, ainda há o que salvar', async () => {
    const { raiz, aoSalvar } = await montar(aluno({ tags: [tag('a')] }));
    aoSalvar.mockImplementationOnce(() => Promise.reject(new ErroDepoisDosDados('Os dados foram salvos, mas as tags não.')));
    mudarTags([]);
    await tocarEEsperar(raiz, 'Salvar');
    mudarTags([tag('a')]);
    expect(alvoDe(raiz, 'Salvar').props.accessibilityState).toEqual({ disabled: false });
    await Renderer.act(async () => { raiz.unmount(); });
  });
});
