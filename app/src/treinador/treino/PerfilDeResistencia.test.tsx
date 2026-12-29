/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano, PerfilPrescrito } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { LinhaDoPerfilDaSerie, PerfilDoExercicio } from './PerfilDeResistencia';

/** Perfil de resistência no editor: nada preenchido, os dois recursos independentes, "Vale para" e o pedido próprio da série. */
const marcador = (tipo: string) => (p: object) => require('react').createElement(require('react-native').View, { testID: tipo, props: p });
const passa = (p: { children?: unknown }) => require('react').createElement(require('react-native').View, null, p.children);
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }) }));
jest.mock('../../ui/AjusteDeCarga', () => ({ BotaoDePasso: marcador('passo') }));
jest.mock('../../ui/Botao', () => ({ Botao: marcador('botao') }));
jest.mock('../../ui/Campo', () => ({ Campo: marcador('campo') }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: marcador('campo') }));
jest.mock('../../ui/ChipsDeFiltro', () => ({ ChipsMultiplos: marcador('chips') }));
jest.mock('../../ui/Escolha', () => ({ Escolha: marcador('escolha') }));
jest.mock('../../ui/InterruptorComMotivo', () => ({ InterruptorComMotivo: marcador('interruptor') }));
jest.mock('../../ui/TresPontos', () => ({ CURVA_DA_RESISTENCIA: {}, CurvaDaResistencia: () => null, TresPontos: marcador('desenho') }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('./BotaoDeAbrir', () => ({ BotaoDeInfo: () => null, Explicacao: () => null }));
jest.mock('./CamposBasicos', () => ({ ErroDoCampo: marcador('erro') }));
jest.mock('./LinhaDoFormulario', () => ({ LinhaDoFormulario: passa }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Props = { rotulo: string; valor: unknown; aoMudar: (v: unknown) => void; aoTocar: () => void; aoAjustar: () => void; marcados: string[]; opcoes: { rotulo: string; motivo?: string }[] };

const MAQUINA = 'Máquina com três pontos de anilha';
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
const doExercicio = (e: ExercicioPlano, noSimples = false) => montar(e, (x, mudar) => <PerfilDoExercicio exercicio={x} config={CONFIGURACAO_PADRAO} noSimples={noSimples} aoMudar={mudar} />);

describe('PerfilDoExercicio', () => {
  it('nasce desligado, nada vem preenchido e um recurso não mexe no outro', () => {
    const t = doExercicio(supino());
    expect(t.todos('interruptor').map((x) => [x.rotulo, x.valor])).toEqual([[MAQUINA, false]]);
    expect(t.todos('escolha').map((x) => [x.rotulo, x.valor])).toEqual([['Posição da alavanca', 'NAO']]);
    expect(t.todos('campo')).toEqual([]);
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(true));
    expect(t.atual().perfilDeResistencia).toEqual({ divisao: ['Em cima', 'No meio', 'Embaixo'].map((nome) => ({ nome, percentual: null })) });
    t.fazer('escolha', 'Posição da alavanca', (x) => x.aoMudar('SIM'));
    t.fazer('campo', 'Posição', (x) => x.aoMudar('3'));
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(false));
    expect(t.atual().perfilDeResistencia).toEqual({ alavanca: '3' });
    t.fazer('escolha', 'Posição da alavanca', (x) => x.aoMudar('NAO'));
    expect(t.atual()).not.toHaveProperty('perfilDeResistencia');
  });

  it('o atalho põe 100% num ponto, o passo muda só o dele e a soma errada aparece', () => {
    const t = doExercicio(supino());
    t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(true));
    t.fazer('botao', 'U invertido', (x) => x.aoTocar());
    expect(t.atual().perfilDeResistencia?.divisao?.map((p) => p.percentual)).toEqual([0, 100, 0]);
    expect(t.textos()).toEqual(expect.arrayContaining(['Pesa mais no começo', 'Pesa mais no meio', 'Pesa mais no final', 'Soma dos três pontos', '100%']));
    t.fazer('passo', 'No meio', (x) => x.aoAjustar());
    expect(t.atual().perfilDeResistencia?.divisao?.map((p) => p.percentual)).toEqual([0, 95, 0]);
    expect(t.todos('erro').map((x) => (x as unknown as { mensagem?: string }).mensagem)).toContain('A divisão do peso precisa somar 100% (está em 95%).');
    expect(t.todos('desenho')).toHaveLength(1);
    // Pontos com outro nome: sem legenda nem desenho, o resto igual.
    const outro = doExercicio(supino({ perfilDeResistencia: { divisao: [{ nome: 'A', percentual: 50 }, { nome: 'B', percentual: 50 }] } }));
    expect([outro.todos('desenho'), outro.textos().filter((x) => x.startsWith('Pesa'))]).toEqual([[], []]);
  });

  it('"Só algumas" leva o mesmo pedido às séries, a última não desmarca e "Todas" o devolve ao exercício', () => {
    const t = doExercicio(supino({ perfilDeResistencia: P }));
    t.fazer('escolha', 'Vale para', (x) => x.aoMudar('ALGUMAS'));
    expect(t.todos('chips')[0].marcados).toEqual(['s1', 's2', 's3']);
    t.fazer('chips', 'Séries com o pedido', (x) => x.aoMudar(['s2']));
    expect(t.atual()).not.toHaveProperty('perfilDeResistencia');
    expect(t.atual().series.map((s) => s.perfilDeResistencia)).toEqual([undefined, P, undefined]);
    t.fazer('chips', 'Séries com o pedido', (x) => x.aoMudar([]));
    expect(t.atual().series[1].perfilDeResistencia).toEqual(P);
    t.fazer('campo', 'Recado sobre o ajuste (opcional)', (x) => x.aoMudar('suporte de cima'));
    expect(t.atual().series[1].perfilDeResistencia).toEqual({ ...P, recado: 'suporte de cima' });
    t.fazer('escolha', 'Vale para', (x) => x.aoMudar('TODAS'));
    expect(t.atual().perfilDeResistencia).toEqual({ ...P, recado: 'suporte de cima' });
    expect(JSON.stringify(t.atual().series)).not.toContain('perfilDeResistencia');
  });

  it('com pedidos diferentes, manda à série; no Simples não há escolha de séries', () => {
    const [a, b, c] = supino().series;
    const t = doExercicio(supino({ series: [{ ...a, perfilDeResistencia: P }, { ...b, perfilDeResistencia: { alavanca: '2' } }, c] }));
    expect(t.rotulos('escolha')).toEqual([]);
    expect(t.textos()).toContain('As séries têm pedidos diferentes. Abra cada série para mudar o dela.');
    t.fazer('botao', 'Tirar o perfil de todas as séries', (x) => x.aoTocar());
    expect(JSON.stringify(t.atual())).not.toContain('perfilDeResistencia');
    expect(doExercicio(supino({ perfilDeResistencia: P }), true).rotulos('escolha')).not.toContain('Vale para');
  });
});

it('LinhaDoPerfilDaSerie: vale o do exercício até pedir outro; desligar os dois não fecha a linha', () => {
  const t = montar(supino({ perfilDeResistencia: P }), (e, mudar) => (
    <LinhaDoPerfilDaSerie series={[e.series[0]]} doExercicio={e.perfilDeResistencia}
      aoMudar={(p) => mudar({ ...e, series: [{ ...e.series[0], perfilDeResistencia: p?.divisao || p?.alavanca != null ? p : undefined }, ...e.series.slice(1)] })} />));
  expect(t.textos()).toContain('Vale o do exercício: 70% em cima · 30% embaixo');
  t.fazer('botao', 'Usar outro nesta série', (x) => x.aoTocar());
  expect(t.atual().series[0].perfilDeResistencia).toEqual(P);
  t.fazer('interruptor', MAQUINA, (x) => x.aoMudar(false));
  expect(t.rotulos('escolha')).toEqual(['Posição da alavanca']);
  t.fazer('botao', 'Voltar ao do exercício', (x) => x.aoTocar());
  expect(t.rotulos('escolha')).toEqual([]);
});
