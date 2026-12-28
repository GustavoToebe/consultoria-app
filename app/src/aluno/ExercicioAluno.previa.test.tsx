import type { ExercicioPlano, Serie } from '../api/tipos';
import { tecnicaVazia } from '../dominio/editorTreino';
import { carga, exercicio as exercicioDeTeste, serie as serieDeTeste } from '../dominio/exemplosDeTreino.apoioTeste';
import { padraoDoProtocolo } from '../dominio/cardio';
import { ExercicioAluno } from './ExercicioAluno';

/**
 * "Ver como o aluno" (C34, D4): na prévia do treinador os botões de marcar e registrar ficam desabilitados e não fazem
 * nada, mesmo se o toque chegar ao `onPress`. Monta o `ExercicioAluno` de verdade (série simples, Cluster e cardio) e conta
 * as chamadas que sairiam para a gravação, a carga do dia e o cronômetro. Mesmo harness de mocks do `ExercicioAluno.cargas.test.tsx`.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Escolha', () => ({ Escolha: () => null }));
// O `AlunoProvider` real lê o aparelho; aqui o exercício fica em kg.
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ pacote: null, cardios: [], cardioEmAndamento: null }), useAparelhosDoAluno: () => ({ aparelhos: [], alterar: () => Promise.resolve(), resolverConflito: () => Promise.resolve() }), usePlacasDoExercicio: () => ({ emPlacas: false, pesoDaPlacaKg: null, definir: () => Promise.resolve({ ok: true }) }) }));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('../ui/ChipsDeFiltro', () => ({ ChipsDeUmaOpcao: () => null, ChipsMultiplos: () => null }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
jest.mock('@rn-primitives/label', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
// O `Botao` real vem de uma biblioteca de primitivos que o Jest não transforma: aqui só importa o estado e o toque.
jest.mock('../ui/Botao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Botao: ({ rotuloAcessivel, rotulo, aoTocar, desabilitado }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void; desabilitado?: boolean }) => require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, accessibilityRole: 'button', accessibilityState: { disabled: !!desabilitado }, disabled: !!desabilitado, onPress: aoTocar }),
}));
jest.mock('./SeloComExplicacao', () => ({ SeloComExplicacao: () => null }));
jest.mock('../ui/Folha', () => ({ Folha: ({ visivel, children }: { visivel: boolean; children: unknown }) => (visivel ? children : null) }));
jest.mock('./TipoDaSerieComExplicacao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  TipoDaSerieComExplicacao: ({ nome }: { nome: string }) => require('react').createElement(require('react-native').Text, null, nome),
}));
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../tema/tokens').coresDeIdentificacao(require('../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const simples = exercicioDeTeste('ex', { exercicioId: 'x', nome: 'Remada', modalidade: 'MAQUINA', series: [serieDeTeste('s1'), serieDeTeste('s2')] });
const comCluster = exercicioDeTeste('cl', {
  exercicioId: 'y',
  nome: 'Supino',
  modalidade: 'BARRA',
  series: [serieDeTeste('c1', { tecnica: { ...tecnicaVazia('CLUSTER'), blocos: [3, 3], pausaSegundos: 20 }, carga: carga('CARGA_TRABALHO') })],
});
const cardio = exercicioDeTeste('cd', { nome: 'Esteira', modalidade: 'CARDIO', unidade: 'nenhuma', series: [serieDeTeste('d1', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 20 } })] });

const montados: Arvore[] = [];
afterEach(async () => {
  await Renderer.act(async () => {
    montados.splice(0).forEach((m) => m.unmount());
  });
});

async function montar(exercicio: ExercicioPlano, previa: boolean) {
  const chamadas = { registrar: jest.fn(), cargaDoDia: jest.fn(), pausa: jest.fn(), cancelarPausa: jest.fn() };
  let arvore!: Arvore;
  await Renderer.act(async () => {
    arvore = Renderer.create(
      <ExercicioAluno
        exercicio={exercicio}
        data="2026-11-03"
        cargaDoDia={40}
        ultima={null}
        // Um registro "feito" no aparelho não pode aparecer na prévia.
        registroDe={(uid) => ({ id: 'r', planoVersaoId: 'v', sessaoUid: 's', exercicioUid: exercicio.uid, serieUid: uid, exercicioId: null, trabalho: true, data: '2026-11-03', carga: 50, repeticoes: 5, concluida: true, observacao: null, etapas: null, referenciaCarga: null, referenciaOrigem: null, alteradoEm: '2026-11-03T10:00:00.000Z', situacao: 'LOCAL', motivo: null })}
        config={{ arredondamentoKg: 0.5, tipoTrabalho: 'WS' }}
        aoMudarCargaDoDia={chamadas.cargaDoDia}
        aoRegistrar={chamadas.registrar}
        aoIniciarPausa={chamadas.pausa}
        aoCancelarPausa={chamadas.cancelarPausa}
        chaveDaExecucao={(uid) => `v|${uid}|d`}
        previa={previa}
      />,
    );
    montados.push(arvore);
  });
  /** Os alvos de toque com a função de toque, pelo papel. */
  const alvos = (papel: 'checkbox' | 'button') => arvore.root.findAll((n) => n.props.accessibilityRole === papel && typeof n.props.onPress === 'function');
  /** As linhas fechadas da sanfona (séries pendentes fora de foco). */
  const fechadas = () => alvos('button').filter((n) => String(n.props.accessibilityLabel).endsWith('abrir para registrar'));
  /** Toca na linha fechada da série N: na prévia ela abre só na memória. */
  const abrir = (n: number) => Renderer.act(async () => {
    const alvo = fechadas().find((x) => String(x.props.accessibilityLabel).startsWith(`Série ${n},`));
    if (!alvo) throw new Error(`Série ${n} não está fechada`);
    alvo.props.onPress();
  });
  return { chamadas, alvos, fechadas, abrir, arvore };
}

describe('Ver como o aluno: o exercício em modo leitura', () => {
  it('série simples: os ✓ ficam desabilitados e tocar neles não registra nada', async () => {
    const t = await montar(simples, true);
    // Só a primeira abre; a segunda é uma linha fechada que se abre com o toque (só na memória da tela).
    expect(t.fechadas()).toHaveLength(1);
    for (const n of [1, 2]) {
      if (n > 1) await t.abrir(n);
      const marcas = t.alvos('checkbox');
      expect(marcas).toHaveLength(1);
      const [m] = marcas;
      expect(String(m.props.accessibilityLabel)).toMatch(new RegExp(`^Marcar série ${n} como feita`));
      expect(m.props.accessibilityState).toMatchObject({ disabled: true, checked: false });
      expect(m.props.disabled).toBe(true);
      await Renderer.act(async () => m.props.onPress()); // mesmo se o toque chegasse ao onPress
    }
    expect(t.chamadas.registrar).not.toHaveBeenCalled();
    expect(t.chamadas.cargaDoDia).not.toHaveBeenCalled();
    expect(t.chamadas.pausa).not.toHaveBeenCalled();
  });

  it('série com etapas (Cluster): ✓, "Não fiz" e "Concluir série" desabilitados e sem efeito', async () => {
    const t = await montar(comCluster, true);
    const alvos = [...t.alvos('checkbox'), ...t.alvos('button')].filter((n) => /feito|feita|Não fiz|Concluir/.test(String(n.props.accessibilityLabel)));
    expect(alvos.length).toBeGreaterThanOrEqual(4); // 2 ✓ + 2 "Não fiz" + "Concluir série"
    for (const a of alvos) {
      expect(a.props.accessibilityState).toMatchObject({ disabled: true });
      await Renderer.act(async () => a.props.onPress());
    }
    expect(t.chamadas.registrar).not.toHaveBeenCalled();
    expect(t.chamadas.pausa).not.toHaveBeenCalled();
  });

  it('cardio: o "feito" fica desabilitado e sem efeito', async () => {
    const t = await montar(cardio, true);
    const [marca] = t.alvos('checkbox');
    expect(marca.props.accessibilityState).toMatchObject({ disabled: true });
    await Renderer.act(async () => marca.props.onPress());
    expect(t.chamadas.registrar).not.toHaveBeenCalled();
  });

  it('o que está salvo no aparelho não aparece: nenhuma série sai marcada como feita', async () => {
    const t = await montar(simples, true);
    expect(t.alvos('checkbox').every((m) => m.props.accessibilityState.checked === false)).toBe(true);
    // Feita viraria a linha resumida com "Editar série N"; aqui a 2ª segue pendente (fechada) e a 1ª, aberta.
    expect(t.arvore.root.findAll((n) => /^Editar série/.test(String(n.props.accessibilityLabel)))).toHaveLength(0);
    expect(t.fechadas().map((n) => String(n.props.accessibilityLabel).split(',')[0])).toEqual(['Série 2']);
  });

  it('sem a prévia (o aluno), o ✓ continua habilitado e registra', async () => {
    const t = await montar(simples, false);
    const [marca] = t.alvos('checkbox');
    expect(marca.props.accessibilityState.disabled).toBeFalsy();
    await Renderer.act(async () => marca.props.onPress());
    expect(t.chamadas.registrar).toHaveBeenCalledTimes(1);
  });
});

/**
 * Cardio com vários blocos (hotfix 15/12): o contínuo e o intervalado aparecem na tela do exercício, na ordem, com os mesmos
 * textos na prévia do treinador e no aluno; campo vazio não aparece.
 */
describe('Cardio: todos os blocos, na prévia e no aluno', () => {
  const CONTINUO = { duracaoMin: 30, distanciaKm: 5, ritmo: '5:30', zona: 2, intervalos: null, modo: 'CONTINUO' as const };
  const SO_DURACAO = { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null, modo: 'CONTINUO' as const };
  const corrida = (blocos: Serie['cardio'][]) => exercicioDeTeste('co', {
    nome: 'Corrida', modalidade: 'CARDIO', unidade: 'nenhuma', observacao: 'Respire pelo nariz',
    series: blocos.map((c, n) => serieDeTeste('b' + n, { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: c })),
  });
  const juntar = (n: { children: unknown[] } | string): string => (typeof n === 'string' ? n : (n.children as ({ children: unknown[] } | string)[]).map(juntar).join(''));
  const textos = async (e: ExercicioPlano, previa: boolean) => {
    const t = await montar(e, previa);
    return t.arvore.root.findAll((n) => String(n.type) === 'Text' && String(n.parent?.type) !== 'Text', { deep: true }).map(juntar);
  };

  for (const previa of [true, false]) {
    const quem = previa ? 'prévia do treinador' : 'aluno';
    it(`contínuo + intervalado + só duração, na ordem (${quem})`, async () => {
      const t = await textos(corrida([CONTINUO, padraoDoProtocolo('SIT'), SO_DURACAO]), previa);
      const tudo = t.join(' | ');
      expect(t).toContain('30 min · 5 km · 5:30 · Zona 2');
      expect(t).toContain('6 × 30 s all-out / 3 min · ~25 min');
      expect(t).toContain('Aquecimento 4 min · Desaquecimento 3 min');
      expect(t).toContain('20 min');
      expect(t).toContain('Respire pelo nariz');
      expect(tudo.indexOf('30 min · 5 km')).toBeLessThan(tudo.indexOf('all-out'));
      expect(tudo.indexOf('all-out')).toBeLessThan(tudo.indexOf('Bloco 3'));
      // Campo vazio não aparece: nada de "—" nem de zona/ritmo/distância no bloco que só tem duração.
      expect(t.some((x) => x.includes('Zona —') || x === '—')).toBe(false);
    });

    it(`vários blocos de cada modo (${quem})`, async () => {
      const t = await textos(corrida([CONTINUO, padraoDoProtocolo('SIT'), SO_DURACAO, padraoDoProtocolo('SIT')]), previa);
      expect(t.filter((x) => x === '6 × 30 s all-out / 3 min · ~25 min')).toHaveLength(2);
      expect(t).toEqual(expect.arrayContaining(['Bloco 1 · Contínuo', 'Bloco 2 · SIT', 'Bloco 3 · Contínuo', 'Bloco 4 · SIT']));
    });
  }
});
