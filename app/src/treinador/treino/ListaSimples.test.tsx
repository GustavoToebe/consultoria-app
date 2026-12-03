/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, grupo, serie, sessao } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { folhaDaPendencia, larguraDoNomeNaLinha, LARGURA_MAXIMA_DO_NOME, LARGURA_MINIMA_DO_NOME, ListaSimples, type PropsDaListaSimples, type PropsDoExercicioNoSimples } from './ListaSimples';

/**
 * Lista única do Simples: o ⋯ na ordem pedida (linha de grupo sem nada que mova ou desmonte o grupo), o arraste que nunca
 * solta dentro de um grupo e o pedido de folha do editor. As peças viram marcadores com as props.
 */
const marcador = (id: string) => (p: object) => require('react').createElement(require('react-native').View, { testID: id, props: p });
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }) }));
jest.mock('./LinhaDoExercicioSimples', () => ({ LinhaDoExercicioSimples: marcador('linha') }));
jest.mock('./CamposDaLinhaSimples', () => ({ larguraDosCampos: () => 400 }));
jest.mock('./AdicionarProximoNoSimples', () => ({ AdicionarProximoNoSimples: marcador('adicionar') }));
jest.mock('./PreviaDoExercicioSimples', () => ({ PreviaDoExercicioSimples: marcador('previa') }));
jest.mock('./ResumoDaSessao', () => ({ ResumoDaSessao: marcador('resumo') }));
jest.mock('./FolhaNomeEVideo', () => ({ FolhaNomeEVideo: marcador('folha nomeEVideo') }));
jest.mock('./FolhaObservacaoDoExercicio', () => ({ FolhaObservacaoDoExercicio: marcador('folha observacao') }));
jest.mock('./FolhaAlternativasDoExercicio', () => ({ FolhaAlternativasDoExercicio: marcador('folha alternativas') }));
jest.mock('./SimplesCargaOpcional', () => ({ SimplesCargaOpcional: marcador('folha carga') }));
jest.mock('./SimplesRirOpcional', () => ({ SimplesRirOpcional: marcador('folha rir') }));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: marcador('menu') }));
jest.mock('../plano/TelaDoEditor', () => ({ FixoAbaixoDaBarra: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../../ui/Cartao', () => ({ Cartao: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../../ui/Folha', () => ({ Folha: marcador('folha sessao') }));
jest.mock('../../ui/ItemDeLista', () => ({ ItemDeLista: () => null }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/ArrasteDaLista', () => ({
  ListaArrastavel: (p: { children: (a: object) => unknown }) => { (globalThis as { listaArrastavel?: unknown }).listaArrastavel = p; return p.children({}); },
  ItemArrastavel: ({ children }: { children?: unknown }) => children,
  AlcaDeArraste: marcador('alca'),
  LARGURA_DA_ALCA: 24,
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
interface Acao { rotulo: string; perigo?: boolean; aoTocar: () => void }
interface Arrastavel { aoSoltar: (de: number, para: number) => (() => void) | null | void; mensagem: (de: number, para: number) => string }

const a = exercicio('a', { nome: 'Supino', series: [serie('a1', { repsMin: 8, repsMax: 10 })] });
const g1 = exercicio('g1', { nome: 'Rosca', grupoUid: 'G', series: [serie('g11')] });
const g2 = exercicio('g2', { nome: 'Tríceps', grupoUid: 'G', series: [serie('g21')] });
const b = exercicio('b', { nome: 'Remada', series: [serie('b1')] });
const SESSAO = sessao('s', [a, g1, g2, b], [grupo('G', 'SUPERSET')]);

function montar(extra: Partial<PropsDaListaSimples> = {}) {
  const propsDe = (): PropsDoExercicioNoSimples => ({
    aoMudar: jest.fn(), aoMover: jest.fn(), aoRemover: jest.fn(), aoEscolherDaBiblioteca: jest.fn(), aoAdicionarAlternativa: jest.fn(), aoTrocarEmTodas: jest.fn(),
    destinos: [{ rotulo: 'Seg', detalhe: 'Sessão atual', atual: true }, { rotulo: 'Qua', detalhe: '3 exercícios', atual: false }], aoMoverParaSessao: jest.fn(), comProblema: false,
  });
  const aoMudarExercicios = jest.fn((fn: (e: ExercicioPlano[]) => ExercicioPlano[]) => { aoMudarExercicios.ultimo = fn(SESSAO.exercicios); }) as jest.Mock & { ultimo?: ExercicioPlano[] };
  const props: PropsDaListaSimples = {
    sessao: SESSAO, config: CONFIGURACAO_PADRAO, propsDe, selecionadoUid: null, aoSelecionar: jest.fn(), aoMudarExercicios,
    aoEditarNoAvancado: jest.fn(), aoNovoExercicio: jest.fn(), aoNovoCardio: jest.fn(), ...extra,
  };
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<ListaSimples {...props} />); });
  const linhas = () => raiz.root.findAll((n) => n.props.testID === 'linha' && typeof n.type === 'string').map((n) => n.props.props as { exercicio: ExercicioPlano; alca: unknown; aoAbrirMenu: () => void; selecionado: boolean });
  const abrirMenu = (i: number) => { Renderer.act(() => linhas()[i].aoAbrirMenu()); return (raiz.root.find((n) => n.props.testID === 'menu' && typeof n.type === 'string').props.props as { acoes: Acao[] }).acoes; };
  const arrastavel = () => (globalThis as unknown as { listaArrastavel: Arrastavel }).listaArrastavel;
  return { raiz, props, linhas, abrirMenu, arrastavel, aoMudarExercicios, rerender: (p: Partial<PropsDaListaSimples>) => Renderer.act(() => raiz.update(<ListaSimples {...props} {...p} />)) };
}
const temMarcador = (raiz: Raiz, id: string) => raiz.root.findAll((n) => n.props.testID === id && typeof n.type === 'string').length > 0;

describe('ListaSimples', () => {
  it('uma linha por exercício; o primeiro é o escolhido sem escolha; a linha de grupo não tem alça', () => {
    const { linhas, raiz } = montar();
    expect(linhas().map((l) => l.exercicio.uid)).toEqual(['a', 'g1', 'g2', 'b']);
    expect(linhas()[0].selecionado).toBe(true);
    expect(linhas()[1].alca).toBeNull();
    expect(linhas()[0].alca).not.toBeNull();
    expect(temMarcador(raiz, 'adicionar')).toBe(true);
  });

  it('⋯ do primeiro exercício solto: a ordem do desenho, com mover (só para baixo), outra sessão e excluir', () => {
    const { abrirMenu } = montar();
    expect(abrirMenu(0).map((x) => x.rotulo)).toEqual([
      'Observação para o aluno', 'Nome de exibição e vídeo', 'Alternativas de troca', 'Trocar exercício', 'Carga (opcional)', 'RIR (opcional)',
      'Mover para baixo', 'Mover para outra sessão…', 'Excluir exercício',
    ]);
  });

  it('⋯ de uma linha de grupo: sem mover, outra sessão, excluir, carga nem RIR', () => {
    const { abrirMenu } = montar();
    expect(abrirMenu(1).map((x) => x.rotulo)).toEqual(['Observação para o aluno', 'Nome de exibição e vídeo', 'Alternativas de troca', 'Trocar exercício']);
  });

  it('Carga (opcional) some sem carga; RIR (opcional) fica (é esforço); nenhum dos dois no cardio nem no exercício avançado', () => {
    const semCarga = exercicio('n', { nome: 'Prancha', unidade: 'nenhuma', series: [serie('n1')] });
    const bike = exercicio('k', { nome: 'Bike', modalidade: 'CARDIO', series: [serie('k1', { tipo: null, cardio: { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null } })] });
    const aquecimento = exercicio('w', { nome: 'Agachamento', series: [serie('w1', { tipo: 'WARM_UP' }), serie('w2')] });
    const { abrirMenu } = montar({ sessao: sessao('s2', [semCarga, bike, aquecimento]) });
    const rotulos = (i: number) => abrirMenu(i).map((x) => x.rotulo);
    expect(rotulos(0)).not.toContain('Carga (opcional)');
    expect(rotulos(0)).toContain('RIR (opcional)');
    for (const i of [1, 2]) {
      expect(rotulos(i)).not.toContain('Carga (opcional)');
      expect(rotulos(i)).not.toContain('RIR (opcional)');
    }
  });

  it('o ⋯ abre a folha pedida', () => {
    const { abrirMenu, raiz } = montar();
    const acoes = abrirMenu(0);
    Renderer.act(() => acoes.find((x) => x.rotulo === 'Nome de exibição e vídeo')!.aoTocar());
    expect(temMarcador(raiz, 'folha nomeEVideo')).toBe(true);
  });

  it('2.2: tocar na observação da linha abre a folha da observação daquele exercício', () => {
    const { raiz } = montar();
    const linha = raiz.root.findAll((n) => n.props.testID === 'linha' && typeof n.type === 'string')[3].props.props as { aoAbrirObservacao: () => void };
    Renderer.act(() => linha.aoAbrirObservacao());
    const folha = raiz.root.find((n) => n.props.testID === 'folha observacao' && typeof n.type === 'string');
    expect((folha.props.props as { exercicio: ExercicioPlano }).exercicio.uid).toBe('b');
  });

  it('soltar dentro do grupo não muda nada e o aviso diz isso; fora dele, reordena pelo moverNoSimples', () => {
    const { arrastavel, aoMudarExercicios } = montar();
    expect(arrastavel().mensagem(0, 1)).toBe('Exercícios em grupo ficam juntos: a ordem não mudou.');
    // `null` = recusado: a lista não oferece "Desfazer" (contrato 3.1 da `ListaArrastavel`).
    expect(arrastavel().aoSoltar(0, 1)).toBeNull();
    expect(aoMudarExercicios).not.toHaveBeenCalled();
    expect(arrastavel().mensagem(0, 3)).toBe('Ordem alterada.');
    arrastavel().aoSoltar(0, 3);
    expect(aoMudarExercicios.ultimo?.map((e) => e.uid)).toEqual(['g1', 'g2', 'b', 'a']);
  });

  it('soltar contra uma lista atual em que o destino já não vale: a mesma lista (sem alteração vazia no histórico)', () => {
    const { arrastavel, aoMudarExercicios } = montar();
    arrastavel().aoSoltar(0, 3);
    const fn = aoMudarExercicios.mock.calls[0][0] as (e: ExercicioPlano[]) => ExercicioPlano[];
    const atual = [g1, g2, a, b];
    expect(fn(atual)).toBe(atual);
  });

  it('pendência de nome na Quarta, estando na Segunda: a lista remonta com o pedido, abre a folha e avisa o editor', () => {
    const aoConsumirPedido = jest.fn();
    const { raiz, rerender } = montar({ abrirFolha: { uid: 'b', qual: 'nomeEVideo' }, aoConsumirPedido });
    const folha = raiz.root.find((n) => n.props.testID === 'folha nomeEVideo' && typeof n.type === 'string');
    expect((folha.props.props as { exercicio: ExercicioPlano }).exercicio.uid).toBe('b');
    expect(aoConsumirPedido).toHaveBeenCalledTimes(1);
    // O editor zera o pedido: a folha segue aberta até fechar e não é pedida de novo.
    rerender({ abrirFolha: null, aoConsumirPedido });
    expect(temMarcador(raiz, 'folha nomeEVideo')).toBe(true);
    expect(aoConsumirPedido).toHaveBeenCalledTimes(1);
  });

  it('abrirFolha do editor abre a folha do exercício; o mesmo objeto não reabre depois de fechada', () => {
    const pedido = { uid: 'b', qual: 'observacao' as const };
    const { raiz, rerender } = montar();
    rerender({ abrirFolha: pedido });
    const folha = raiz.root.find((n) => n.props.testID === 'folha observacao' && typeof n.type === 'string');
    expect((folha.props.props as { exercicio: ExercicioPlano }).exercicio.uid).toBe('b');
    Renderer.act(() => (folha.props.props as { aoFechar: () => void }).aoFechar());
    rerender({ abrirFolha: pedido });
    expect(temMarcador(raiz, 'folha observacao')).toBe(false);
  });
});

describe('a partir de 1600 px: nome fixo e observação na linha', () => {
  // Fixo da linha com os campos de 400 (o falso): alça 24 + número 28 + 400 + ⋯ 44 + 5 vãos de 8 + recuo e borda 20 = 556.
  it('larguraDoNomeNaLinha: nula abaixo de 1600; até 420 deixando 200 para a observação; nula sem lugar para os dois', () => {
    expect(larguraDoNomeNaLinha(1599, 2000)).toBeNull();
    expect(larguraDoNomeNaLinha(1600, null)).toBe(LARGURA_MINIMA_DO_NOME);
    expect(larguraDoNomeNaLinha(1600, 990)).toBe(990 - 556 - 200);
    expect(larguraDoNomeNaLinha(2560, 2000)).toBe(LARGURA_MAXIMA_DO_NOME);
    expect(larguraDoNomeNaLinha(1600, 556 + 200 + 199)).toBeNull();
    expect(larguraDoNomeNaLinha(1600, 556 + 200 + 200)).toBe(200);
  });

  it('a lista passa a largura do nome às linhas só a partir de 1600 px de janela', () => {
    const janela = (width: number) => jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 1000, scale: 1, fontScale: 1 });
    try {
      janela(1920);
      expect(montar().linhas().map((l) => (l as { larguraDoNome?: number | null }).larguraDoNome)).toEqual([200, 200, 200, 200]);
      janela(1440);
      expect(montar().linhas().every((l) => (l as { larguraDoNome?: number | null }).larguraDoNome === null)).toBe(true);
    } finally {
      jest.restoreAllMocks();
    }
  });
});

describe('folhaDaPendencia', () => {
  const pendencia = (campo: string, e: ExercicioPlano = a) => folhaDaPendencia(campo, e, CONFIGURACAO_PADRAO);
  it('leva cada campo do exercício à folha que o mostra', () => {
    expect(pendencia('nome')).toBe('nomeEVideo');
    expect(pendencia('videoUrl')).toBe('nomeEVideo');
    expect(pendencia('cadencia')).toBe('observacao');
    expect(pendencia('isometriaSegundos')).toBe('observacao');
    expect(pendencia('alternativas[1].nome')).toBe('alternativas');
    expect(pendencia('series')).toBeNull();
    expect(pendencia('series[0].repsMin')).toBeNull();
  });

  it('carga fixa com valor fora da faixa, no exercício simples com carga, vai à folha da carga; sem carga, cardio, grupo ou Avançado, não', () => {
    const foraDaFaixa = exercicio('f', { nome: 'Leg press', series: [serie('f1', { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 9999 } })] });
    expect(pendencia('series[0].carga.valorKg', foraDaFaixa)).toBe('carga');
    expect(pendencia('series[0].carga.valorKg', { ...foraDaFaixa, unidade: 'nenhuma' })).toBeNull();
    expect(pendencia('series[0].carga.valorKg', { ...foraDaFaixa, grupoUid: 'G' })).toBeNull();
    expect(pendencia('series[0].carga.valorKg', { ...foraDaFaixa, modalidade: 'CARDIO' })).toBeNull();
    const avancado = exercicio('w', { nome: 'Agachamento', series: [serie('w1', { tipo: 'WARM_UP' }), ...foraDaFaixa.series] });
    expect(pendencia('series[1].carga.valorKg', avancado)).toBeNull();
  });

  it('"Falta a carga" (fixa sem valor, 3.2) é Avançado: sem folha, o foco vai ao "Editar no Avançado" da linha', () => {
    const semValor = exercicio('f', { nome: 'Leg press', series: [serie('f1', { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: null } })] });
    expect(pendencia('series[0].carga.valorKg', semValor)).toBeNull();
  });
});
