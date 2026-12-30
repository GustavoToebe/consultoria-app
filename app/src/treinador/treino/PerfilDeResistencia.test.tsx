/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano, PerfilPrescrito } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { LinhaDoPerfilDaSerie, PerfilDoExercicio } from './PerfilDeResistencia';

/** Perfil de resistência no editor: nada preenchido, os dois recursos independentes, o pedido do exercício em todas as séries e o "Mudar só nesta". */
const marcador = (tipo: string) => (p: object) => require('react').createElement(require('react-native').View, { testID: tipo, props: p });
const passa = (p: { children?: unknown }) => require('react').createElement(require('react-native').View, null, p.children);
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }) }));
jest.mock('../../ui/AjusteDeCarga', () => ({ BotaoDePasso: marcador('passo') }));
jest.mock('../../ui/Botao', () => ({ Botao: marcador('botao') }));
jest.mock('../../ui/Campo', () => ({ Campo: marcador('campo') }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: marcador('campo') }));
jest.mock('../../ui/InterruptorComMotivo', () => ({ InterruptorComMotivo: marcador('interruptor') }));
jest.mock('../../ui/TresPontos', () => ({ CURVA_DA_RESISTENCIA: {}, CurvaDaResistencia: () => null, TresPontos: marcador('desenho') }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('./BotaoDeAbrir', () => ({ BotaoDeInfo: () => null, Explicacao: () => null }));
jest.mock('./CamposBasicos', () => ({ ErroDoCampo: marcador('erro') }));
jest.mock('./LinhaDoFormulario', () => ({ LinhaDoFormulario: passa }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Props = { rotulo: string; valor: unknown; aoMudar: (v: unknown) => void; aoTocar: () => void; aoAjustar: () => void };

const MAQUINA = 'Máquina com três pontos de anilha';
const ALAVANCA = 'Esta máquina tem alavanca';
const P: PerfilPrescrito = { divisao: [{ nome: 'Em cima', percentual: 70 }, { nome: 'Embaixo', percentual: 30 }] };
const supino = (extra: Partial<ExercicioPlano> = {}) => exercicio('e', { series: [serie('s1'), serie('s2'), serie('s3')], ...extra });

/** Monta com o estado de fora de verdade: cada mudança volta como prop, como no editor. */
function montar(inicial: ExercicioPlano, desenhar: (e: ExercicioPlano, mudar: (e: ExercicioPlano) => void) => React.JSX.Element) {
  let atual = inicial;
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  const mudar = (e: ExercicioPlano) => { atual = e; raiz.update(desenhar(atual, mudar)); };
  Renderer.act(() => { raiz = Renderer.create(desenhar(atual, mudar)); });
  const todos = (tipo: string) => raiz.root.findAll((n) => typeof n.type === 'string' && n.props.testID === tipo).map((n) => n.props.props as Props);
  return {
    atual: () => atual, todos, rotulos: (tipo: string) => todos(tipo).map((x) => x.rotulo),
    fazer: (tipo: string, rotulo: string, acao: (p: Props) => void) => Renderer.act(() => acao(todos(tipo).find((x) => x.rotulo === rotulo)!)),
    textos: () => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children)),
  };
}
const doExercicio = (e: ExercicioPlano, noSimples = false) => montar(e, (x, mudar) => <PerfilDoExercicio exercicio={x} noSimples={noSimples} aoMudar={mudar} />);

describe('PerfilDoExercicio', () => {
  it('nasce desligado, nada vem preenchido e um recurso não mexe no outro', () => {
    const t = doExercicio(supino());
    expect(t.todos('interruptor').map((x) => [x.rotulo, x.valor])).toEqual([[MAQUINA, false], [ALAVANCA, false]]);
    expect(t.todos('campo')).toEqual([]);
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(true));
    expect(t.atual().perfilDeResistencia).toEqual({ divisao: ['Em cima', 'No meio', 'Embaixo'].map((nome) => ({ nome, percentual: null })) });
    t.fazer('interruptor', ALAVANCA, (x) => x.aoMudar(true));
    t.fazer('campo', 'Posição', (x) => x.aoMudar('3'));
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(false));
    expect(t.atual().perfilDeResistencia).toEqual({ alavanca: '3' });
    t.fazer('interruptor', ALAVANCA, (x) => x.aoMudar(false));
    expect(t.atual()).not.toHaveProperty('perfilDeResistencia');
  });

  it('o atalho põe 100% num ponto, o passo muda só o dele e a soma errada aparece', () => {
    const t = doExercicio(supino());
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(true));
    t.fazer('botao', 'U invertido', (x) => x.aoTocar());
    expect(t.atual().perfilDeResistencia?.divisao?.map((p) => p.percentual)).toEqual([0, 100, 0]);
    expect(t.textos()).toEqual(expect.arrayContaining(['Pesa mais no começo', 'Pesa mais no meio', 'Pesa mais no final', 'Soma dos três pontos', '100%']));
    expect(t.textos().filter((x) => /^(Falta|Passou)/.test(x))).toEqual([]);
    t.fazer('passo', 'No meio', (x) => x.aoAjustar());
    expect(t.atual().perfilDeResistencia?.divisao?.map((p) => p.percentual)).toEqual([0, 95, 0]);
    expect(t.todos('erro').map((x) => (x as unknown as { mensagem?: string }).mensagem)).toContain('A divisão do peso precisa somar 100% (está em 95%).');
    expect(t.textos()).toContain('Faltam 5%');
    expect(t.todos('desenho')).toHaveLength(1);
    // Pontos com outro nome: sem legenda nem desenho, o resto igual.
    const outro = doExercicio(supino({ perfilDeResistencia: { divisao: [{ nome: 'A', percentual: 50 }, { nome: 'B', percentual: 50 }] } }));
    expect([outro.todos('desenho'), outro.textos().filter((x) => x.startsWith('Pesa'))]).toEqual([[], []]);
  });

  it('o do exercício vale para todas as séries; a que tem o seu não muda, e o painel avisa', () => {
    const [a, b, c] = supino().series;
    const t = doExercicio(supino({ series: [a, { ...b, perfilDeResistencia: { alavanca: '2' } }, c] }));
    expect(t.textos()).toContain('1 série tem pedido próprio: o daqui não vale nela. Para mudar, abra a série.');
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(true));
    expect(t.atual().perfilDeResistencia?.divisao).toHaveLength(3);
    expect(t.atual().series.map((s) => s.perfilDeResistencia)).toEqual([undefined, { alavanca: '2' }, undefined]);
    expect(doExercicio(supino({ perfilDeResistencia: P })).textos()).toContain('Vale para todas as séries. Para mudar só numa, abra a série.');
    expect(doExercicio(supino({ perfilDeResistencia: P }), true).textos()).toContain('Vale para todas as séries. Para mudar só numa, abra o exercício no Avançado.');
  });
});

it('LinhaDoPerfilDaSerie: vale o do exercício até pedir outro; desligar os dois não fecha a linha', () => {
  const t = montar(supino({ perfilDeResistencia: P }), (e, mudar) => (
    <LinhaDoPerfilDaSerie series={[e.series[0]]} doExercicio={e.perfilDeResistencia} aoSoNuma={jest.fn()}
      aoMudar={(p) => mudar({ ...e, series: [{ ...e.series[0], perfilDeResistencia: p?.divisao || p?.alavanca != null ? p : undefined }, ...e.series.slice(1)] })} />));
  expect(t.textos()).toContain('Vale o do exercício: 70% em cima · 30% embaixo');
  t.fazer('botao', 'Mudar só nesta', (x) => x.aoTocar());
  expect(t.atual().series[0].perfilDeResistencia).toEqual(P);
  t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(false));
  expect(t.rotulos('interruptor')).toEqual([MAQUINA, ALAVANCA]);
  t.fazer('botao', 'Voltar ao do exercício', (x) => x.aoTocar());
  expect(t.rotulos('interruptor')).toEqual([]);
});

it('LinhaDoPerfilDaSerie num bloco de séries iguais: pergunta qual, e só ela sai do bloco', () => {
  const soNuma = jest.fn();
  const t = montar(supino({ perfilDeResistencia: P }), (e) => <LinhaDoPerfilDaSerie series={e.series} doExercicio={e.perfilDeResistencia} aoMudar={jest.fn()} aoSoNuma={soNuma} />);
  t.fazer('botao', 'Mudar só numa delas', (x) => x.aoTocar());
  expect(t.rotulos('botao')).toEqual(['1ª', '2ª', '3ª']);
  t.fazer('botao', '2ª', (x) => x.aoTocar());
  expect(soNuma).toHaveBeenCalledWith('s2');
});
