/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { campoDoProblema, larguraDosCampos, MENSAGEM_DE_REPS_INVALIDAS, opcaoDeReps, useCamposDaLinhaSimples } from './CamposDaLinhaSimples';

/**
 * Campos da linha do Simples: rótulo dentro, sem `rotuloAcessivel` (o nome começa por "Séries:", "Repetições:",
 * "Descanso:"), as opções do desenho e o caminho por `aplicarLinhaSimples`. Os controles viram marcadores com as props.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 1 }, fatorTexto: 1, preferencias: { corDasSeries: 'TIPO' } }),
}));
jest.mock('./CamposBasicos', () => ({ ErroDoCampo: () => null, AvisoDoCampo: () => null }));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/DicaDeTexto', () => ({ DicaDeTexto: () => null }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: () => null }));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('../../ui/ArrasteDaLista', () => ({ LARGURA_DA_ALCA: 24, useArrasteDaLista: () => ({}), AlcaDeArraste: () => null, ItemArrastavel: () => null }));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../../ui/EscolhaSuspensa', () => ({
  EscolhaSuspensa: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `escolha ${p.rotulo}`, escolha: p }),
}));
jest.mock('./CargaERirDaSerie', () => ({ EscolhaDoRir: () => null }));
jest.mock('../../ui/Folha', () => ({ LARGURA_FOLHA: 600, Folha: () => null }));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
interface PropsDaEscolha { rotulo: string; textoVazio?: string; rotuloAcessivel?: string; valor: unknown; rotuloDaBusca?: string; opcoes: { valor: unknown; rotulo: string }[]; aoMudar: (v: unknown) => void; digitado?: { opcao: (t: string) => unknown } }

function Sonda(p: { e: ExercicioPlano; aoMudar: (e: ExercicioPlano) => void; aoInteragir?: () => void }) {
  return <>{useCamposDaLinhaSimples({ exercicio: p.e, config: CONFIGURACAO_PADRAO, empilhado: false, aoMudar: p.aoMudar, aoInteragir: p.aoInteragir }).campos}</>;
}
function montar(e: ExercicioPlano, aoInteragir?: () => void) {
  const mudancas: ExercicioPlano[] = [];
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<Sonda e={e} aoMudar={(x) => mudancas.push(x)} aoInteragir={aoInteragir} />); });
  return { raiz, mudancas };
}
const escolha = (raiz: Raiz, rotulo: string) => raiz.root.findByProps({ testID: `escolha ${rotulo}` }).props.escolha as PropsDaEscolha;
const supino = exercicio('ex', { nome: 'Supino', series: [serie('s1', { repsMin: 8, repsMax: 10, descansoSegundos: 90 }), serie('s2', { repsMin: 8, repsMax: 10, descansoSegundos: 90 })] });

describe('useCamposDaLinhaSimples', () => {
  it('força: Séries, Repetições e Descanso, rótulo dentro, "Digite ou escolha" e sem rotuloAcessivel', () => {
    const { raiz } = montar(supino);
    for (const r of ['Séries', 'Repetições', 'Descanso']) {
      const p = escolha(raiz, r);
      expect(p.rotuloAcessivel).toBeUndefined();
      expect(p.rotuloDaBusca).toBe('Digite ou escolha');
    }
    expect(escolha(raiz, 'Séries').valor).toBe(2);
    expect(escolha(raiz, 'Repetições').valor).toBe('8 a 10');
    expect(escolha(raiz, 'Repetições').opcoes.map((o) => o.rotulo)).toEqual(['6 a 8', '8 a 10', '10 a 12', '12 a 15', 'AMRAP']);
    expect(raiz.root.findAllByProps({ testID: 'escolha Duração' })).toHaveLength(0);
  });

  it('mudar passa por aplicarLinhaSimples, sai pelo aoMudar e escolhe a linha', () => {
    const aoInteragir = jest.fn();
    const { raiz, mudancas } = montar(supino, aoInteragir);
    Renderer.act(() => escolha(raiz, 'Séries').aoMudar(4));
    expect(mudancas[0].series).toHaveLength(4);
    expect(aoInteragir).toHaveBeenCalled();
    Renderer.act(() => escolha(raiz, 'Repetições').aoMudar('AMRAP'));
    expect(mudancas[1].series.every((s) => s.amrap)).toBe(true);
  });

  it('repetições: "8-10" vira "8 a 10"; ilegível não vira opção e mostra a mensagem', () => {
    const { raiz, mudancas } = montar(supino);
    const reps = escolha(raiz, 'Repetições');
    expect(reps.digitado?.opcao('8-10')).toEqual({ valor: '8 a 10', rotulo: '8 a 10' });
    expect(reps.digitado?.opcao('abc')).toBeNull();
    expect(opcaoDeReps('12 a 8')).toBeNull();
    expect(reps.textoVazio).toBe(MENSAGEM_DE_REPS_INVALIDAS);
    expect(mudancas).toHaveLength(0);
    Renderer.act(() => reps.aoMudar('12 a 15'));
    expect(mudancas[0].series.every((s) => s.repsMin === 12 && s.repsMax === 15)).toBe(true);
  });

  it('o mesmo valor não grava nada', () => {
    const { raiz, mudancas } = montar(supino);
    Renderer.act(() => escolha(raiz, 'Descanso').aoMudar(90));
    expect(mudancas).toHaveLength(0);
  });

  it('sem séries: o campo Séries fica marcado como inválido', () => {
    const { raiz } = montar(exercicio('v', { nome: 'Remada', series: [] }));
    const invalidos = raiz.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'campo-invalido' && n.props['aria-invalid'] === true);
    expect(invalidos).toHaveLength(1);
    expect(invalidos[0].findByProps({ testID: 'escolha Séries' })).toBeTruthy();
  });

  it('cardio: só a Duração, com os minutos digitados de 1 a 600', () => {
    const bike = exercicio('c', { nome: 'Bike', modalidade: 'CARDIO', series: [serie('b1', { tipo: 'WORKING', repsMin: null, repsMax: null, cardio: { tipo: 'CONTINUO', duracaoMin: 15 } as never })] });
    const { raiz } = montar(bike);
    expect(raiz.root.findAllByProps({ testID: 'escolha Séries' })).toHaveLength(0);
    const d = escolha(raiz, 'Duração');
    expect(d.digitado?.opcao('25')).toEqual({ valor: 25, rotulo: '25 min' });
    expect(d.digitado?.opcao('25 min')).toEqual({ valor: 25, rotulo: '25 min' });
    expect(d.digitado?.opcao('0')).toBeNull();
    expect(d.digitado?.opcao('601')).toBeNull();
  });
});

describe('campoDoProblema e larguraDosCampos', () => {
  it('liga a chave do problema da série ao campo da linha', () => {
    expect(campoDoProblema('repsMin')).toBe('repeticoes');
    expect(campoDoProblema('amrap')).toBe('repeticoes');
    expect(campoDoProblema('descansoSegundos')).toBe('descanso');
    expect(campoDoProblema('cardio.duracaoMin')).toBe('duracao');
    expect(campoDoProblema('carga.valorKg')).toBeNull();
  });
  it('a soma das larguras cresce com o texto maior', () => {
    expect(larguraDosCampos(false)).toBeGreaterThan(larguraDosCampos(true));
    expect(larguraDosCampos(false, 1.3)).toBeGreaterThan(larguraDosCampos(false));
  });
});
