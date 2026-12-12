/* eslint-disable @typescript-eslint/no-require-imports */
import { exercicio, rir, rpe, serie, sessao } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import type { ModoDoEditor } from '../../dominio/preferencias';
import { limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { resumoDoAvisoDeVoltar, SegmentoDoModo, textoDoMotivoNoAviso, useModoDoEditor } from './ModoDoEditor';

/**
 * Modo do editor (docs/planos/modo-simples-padrao-e-conta.md): URL > preferência da conta > padrão da consultoria > Avançado;
 * o segmentado troca direto, menos do Avançado para o Simples com exercício avançado, que pergunta antes e lista o porquê.
 */
const mockParams: { modo?: string } = {};
const mockPreferencias: { modoDoEditor: ModoDoEditor | null } = { modoDoEditor: null };
const mockTema = { preferenciasLidas: true };
const mockSetParams = jest.fn();
const mockConsultoria = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, router: { setParams: (p: unknown) => mockSetParams(p) } }));
jest.mock('../../api/rotas', () => ({ consultoria: () => mockConsultoria() }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, preferencias: mockPreferencias, preferenciasLidas: mockTema.preferenciasLidas }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/DicaDeTexto', () => ({ DicaDeTexto: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: (p: object) => require('react').createElement('Escolha', p) }));
// A folha vira um nó "Painel" com as props (título, largura, rodapé); o rodapé é renderizado para achar os botões.
jest.mock('../../ui/Folha', () => ({
  Folha: ({ children, rodape, ...p }: { children?: unknown; rodape?: unknown }) => require('react').createElement('Painel', p, children, rodape),
}));
jest.mock('../../ui/Botao', () => ({ Botao: (p: object) => require('react').createElement('Botao', p) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function ModoLido({ aoLer }: { aoLer: (m: ReturnType<typeof useModoDoEditor>) => void }) {
  aoLer(useModoDoEditor());
  return null;
}

function lerModo() {
  let lido!: ReturnType<typeof useModoDoEditor>;
  Renderer.act(() => { Renderer.create(<ModoLido aoLer={(m) => { lido = m; }} />); });
  return lido;
}

describe('useModoDoEditor', () => {
  // O padrão da consultoria fica no cache da sessão (11/12): cada caso começa sem ele, como uma sessão nova.
  beforeEach(() => { limparCacheDaSessao(); mockConsultoria.mockReset(); mockConsultoria.mockResolvedValue({ modoDoEditor: 'AVANCADO' }); });
  afterEach(() => { delete mockParams.modo; mockPreferencias.modoDoEditor = null; mockSetParams.mockClear(); });

  /** Monta e espera o `GET /consultoria` responder; `lidos` guarda o modo de cada render, na ordem. */
  async function lerAteCarregar() {
    const lidos: ModoDoEditor[] = [];
    await Renderer.act(async () => { Renderer.create(<ModoLido aoLer={(m) => { lidos.push(m.modo); }} />); });
    return lidos;
  }

  it('sem URL nem preferência e a consultoria sem padrão (API antiga) fica no Avançado', async () => {
    mockConsultoria.mockResolvedValue({});
    expect((await lerAteCarregar()).at(-1)).toBe('AVANCADO');
  });
  it('a preferência vale sem a URL, e aí nem busca o padrão da consultoria', () => {
    mockPreferencias.modoDoEditor = 'SIMPLES';
    expect(lerModo().modo).toBe('SIMPLES');
    expect(mockConsultoria).not.toHaveBeenCalled();
  });
  it('a URL vence a preferência', () => { mockPreferencias.modoDoEditor = 'SIMPLES'; mockParams.modo = 'avancado'; expect(lerModo().modo).toBe('AVANCADO'); });
  it('a preferência da conta vence o padrão da consultoria', () => {
    mockPreferencias.modoDoEditor = 'AVANCADO';
    mockConsultoria.mockResolvedValue({ modoDoEditor: 'SIMPLES' });
    expect(lerModo().modo).toBe('AVANCADO');
  });
  it('sem preferência (segue a consultoria): o padrão Simples da consultoria vale', async () => {
    mockConsultoria.mockResolvedValue({ modoDoEditor: 'SIMPLES' });
    expect((await lerAteCarregar()).at(-1)).toBe('SIMPLES');
  });
  // Decisão (02/12): enquanto o padrão da consultoria não chega, o editor abre no Avançado (mostra tudo) e troca uma vez
  // para o Simples quando o padrão chega; nunca mostra o Simples antes de saber, que esconderia recursos à toa.
  it('enquanto a consultoria carrega fica no Avançado e só depois vai ao Simples; com erro, fica no Avançado', async () => {
    mockConsultoria.mockResolvedValue({ modoDoEditor: 'SIMPLES' });
    const lidos = await lerAteCarregar();
    expect(lidos[0]).toBe('AVANCADO');
    expect(lidos.at(-1)).toBe('SIMPLES');
    expect(lidos.indexOf('SIMPLES')).toBe(lidos.lastIndexOf('AVANCADO') + 1);

    // Outra sessão (sem o padrão no cache) em que a consultoria falha.
    limparCacheDaSessao();
    mockConsultoria.mockRejectedValue(new Error('sem conexão'));
    expect(new Set(await lerAteCarregar())).toEqual(new Set(['AVANCADO']));
  });
  it('antes de ler as preferências do aparelho fica no Avançado e nem busca o padrão da consultoria', async () => {
    mockTema.preferenciasLidas = false;
    mockConsultoria.mockResolvedValue({ modoDoEditor: 'SIMPLES' });
    try {
      expect(new Set(await lerAteCarregar())).toEqual(new Set(['AVANCADO']));
      expect(mockConsultoria).not.toHaveBeenCalled();
    } finally {
      mockTema.preferenciasLidas = true;
    }
  });
  it('mudar vai à URL', () => { mockParams.modo = 'avancado'; lerModo().mudar('SIMPLES'); expect(mockSetParams).toHaveBeenCalledWith({ modo: 'simples' }); });
});

describe('SegmentoDoModo', () => {
  const simples = exercicio('a', { nome: 'Supino' });
  const emGrupo = (i: number) => exercicio(`g${i}`, { nome: `Remada ${i}`, grupoUid: 'x' });

  function montar(modo: ModoDoEditor, exercicios = [simples]) {
    const aoMudar = jest.fn();
    let raiz!: Raiz;
    Renderer.act(() => { raiz = Renderer.create(<SegmentoDoModo modo={modo} aoMudar={aoMudar} conteudo={{ sessoes: [sessao('s', exercicios)] }} config={CONFIGURACAO_PADRAO} />); });
    const escolher = (m: ModoDoEditor) => Renderer.act(() => { raiz.root.findByType('Escolha' as never).props.aoMudar(m); });
    return { raiz, aoMudar, escolher, painel: () => raiz.root.findAllByType('Painel' as never)[0] };
  }

  it('sem exercício avançado troca direto para o Simples', () => {
    const { aoMudar, escolher, painel } = montar('AVANCADO');
    escolher('SIMPLES');
    expect(aoMudar).toHaveBeenCalledWith('SIMPLES');
    expect(painel()).toBeUndefined();
  });

  const textos = (raiz: Raiz) => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));
  const botao = (raiz: Raiz, rotulo: string) => raiz.root.findAllByType('Botao' as never).find((b) => b.props.rotulo === rotulo);

  it('com exercício avançado pergunta antes: todos listados, sem "e mais", com os recursos e o resumo no plural', () => {
    const { raiz, aoMudar, escolher, painel } = montar('AVANCADO', [simples, ...Array.from({ length: 8 }, (_, i) => emGrupo(i))]);
    escolher('SIMPLES');
    expect(aoMudar).not.toHaveBeenCalled();
    expect(painel().props.titulo).toBe('Mudar para o modo Simples?');
    expect(painel().props.largura).toBeGreaterThanOrEqual(640);
    expect(painel().props.largura).toBeLessThanOrEqual(720);
    expect(painel().props.telaCheiaNoCelular).toBe(true);
    const lidos = textos(raiz);
    expect(lidos).toContain(resumoDoAvisoDeVoltar(8));
    for (let i = 0; i < 8; i++) expect(lidos).toContain(`Remada ${i}`);
    expect(lidos).not.toContain('Supino');
    expect(lidos.some((t) => t.startsWith('e mais'))).toBe(false);
    expect(raiz.root.findAll((n) => n.props.role === 'listitem' && typeof n.type === 'string')).toHaveLength(8);
    Renderer.act(() => botao(raiz, 'Mudar para o Simples')?.props.aoTocar());
    expect(aoMudar).toHaveBeenCalledWith('SIMPLES');
    expect(painel()).toBeUndefined();
  });

  it('"Continuar no Avançado" e fechar (X, Esc, fora) não trocam', () => {
    const { raiz, aoMudar, escolher, painel } = montar('AVANCADO', [emGrupo(1)]);
    escolher('SIMPLES');
    expect(botao(raiz, 'Continuar no Avançado')?.props.tipo).toBe('secundario');
    Renderer.act(() => botao(raiz, 'Continuar no Avançado')?.props.aoTocar());
    expect(painel()).toBeUndefined();
    escolher('SIMPLES');
    Renderer.act(() => painel().props.aoFechar());
    expect(painel()).toBeUndefined();
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it('agrupa por sessão com o rótulo dela; com uma sessão só, sem rótulo', () => {
    const aoMudar = jest.fn();
    let raiz!: Raiz;
    const sessoes = [
      { ...sessao('s1', [emGrupo(1)]), nome: 'Peito', diaSemana: 1 },
      { ...sessao('s2', [simples]), nome: 'Ombro', diaSemana: 2 },
      { ...sessao('s3', [emGrupo(2), emGrupo(3)]), nome: 'Costas', diaSemana: 3 },
    ];
    Renderer.act(() => { raiz = Renderer.create(<SegmentoDoModo modo="AVANCADO" aoMudar={aoMudar} conteudo={{ sessoes }} config={CONFIGURACAO_PADRAO} />); });
    Renderer.act(() => { raiz.root.findByType('Escolha' as never).props.aoMudar('SIMPLES'); });
    const listas = raiz.root.findAll((n) => n.props.role === 'list' && typeof n.type === 'string').map((n) => n.props['aria-label']);
    expect(listas).toEqual(['Seg · Peito', 'Qua · Costas']);
    expect(textos(raiz)).toContain(resumoDoAvisoDeVoltar(3));

    const uma = montar('AVANCADO', [emGrupo(1)]);
    uma.escolher('SIMPLES');
    const rotulos = uma.raiz.root.findAll((n) => n.props.role === 'list' && typeof n.type === 'string').map((n) => n.props['aria-label']);
    expect(rotulos).toEqual(['Exercícios com recursos do Avançado']);
    expect(textos(uma.raiz)).toContain(resumoDoAvisoDeVoltar(1));
  });

  it('resumo no singular e no plural', () => {
    expect(resumoDoAvisoDeVoltar(1)).toBe('1 exercício usa recursos do Avançado. Ele continua no treino como está, nada se perde; no Simples, ele aparece com “Editar no Avançado”.');
    expect(resumoDoAvisoDeVoltar(17)).toBe('17 exercícios usam recursos do Avançado. Eles continuam no treino como estão, nada se perde; no Simples, eles aparecem com “Editar no Avançado”.');
    // 3.2: a fixa sem valor aparece como recurso a completar, não como dado que some.
    expect(textoDoMotivoNoAviso('Falta a carga')).toBe('Carga fixa ainda sem valor');
    expect(textoDoMotivoNoAviso('RPE')).toBe('RPE');
  });

  it('RIR igual em todas as séries troca direto; RIR diferente e RPE listam o porquê (D19 revista)', () => {
    const igual = exercicio('i', { nome: 'Crucifixo', series: [serie('i1', { esforco: rir(0) }), serie('i2', { esforco: rir(0) })] });
    const direto = montar('AVANCADO', [igual]);
    direto.escolher('SIMPLES');
    expect(direto.aoMudar).toHaveBeenCalledWith('SIMPLES');

    const diferente = exercicio('d', { nome: 'Remada', series: [serie('d1', { esforco: rir(2) }), serie('d2', { esforco: rir(0) })] });
    const comRpe = exercicio('r', { nome: 'Puxada', series: [serie('r1', { esforco: rpe(8) })] });
    const { raiz, aoMudar, escolher } = montar('AVANCADO', [igual, diferente, comRpe]);
    escolher('SIMPLES');
    expect(aoMudar).not.toHaveBeenCalled();
    const lidos = textos(raiz);
    expect(lidos).toContain('RIR diferente por série');
    expect(lidos).toContain('RPE');
    expect(lidos).not.toContain('Crucifixo');
  });

  it('do Simples para o Avançado troca direto', () => {
    const { aoMudar, escolher } = montar('SIMPLES', [emGrupo(1)]);
    escolher('AVANCADO');
    expect(aoMudar).toHaveBeenCalledWith('AVANCADO');
  });
});
