import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { Cardio, ExercicioPlano, Serie } from '../../api/tipos';
import type { CardioEmAndamento, DadosCardio, RegistroCardioLocal } from '../../offline/repositorioLocal';
import { BlocoDeCardio } from './BlocoDeCardio';
import type { JanelaDoCardio } from './JanelaDoCardio';

/**
 * O bloco de cardio com o cronômetro guardado no aparelho: um por vez (D7), o fim do intervalado marca o ✓ uma vez só e
 * abre o "Como foi?", voltar à tela depois não marca de novo, e desmarcar com registro pergunta antes de apagar (D4). A tela
 * cheia entra falsa: `janela` é o que o bloco mandou a ela.
 */
let mockEmAndamento: CardioEmAndamento | null = null;
let mockCardios: RegistroCardioLocal[] = [];
let mockRedesenhar = () => {};
let mockRecusa: string | null = null;
const mockAvisar = jest.fn();
const mockSalvar = jest.fn((_: DadosCardio) => Promise.resolve());
const mockPacote = { pacote: { treino: { versaoId: 'v1', conteudo: { sessoes: [{ uid: 'ses', exercicios: [{ uid: 'ex', series: [] }] }] } }, tiposDeCardio: { cat: 'ESTEIRA' } } };
jest.mock('../../offline/AlunoProvider', () => ({
  useAluno: () => ({
    pacote: mockPacote, cardios: mockCardios, registros: [], registrar: () => Promise.resolve(), cardioEmAndamento: mockEmAndamento, salvarCardio: mockSalvar, recusaDeComecar: () => mockRecusa,
    definirCardioEmAndamento: (e: CardioEmAndamento | null) => { mockEmAndamento = e; mockRedesenhar(); return Promise.resolve(); },
  }),
}));
type Janela = Parameters<typeof JanelaDoCardio>[0];
let mockJanela: Janela | null = null;
jest.mock('./JanelaDoCardio', () => ({
  JanelaDoCardio: (p: Janela) => {
    mockJanela = p;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(() => () => { mockJanela = null; }, []);
    return null;
  },
}));
jest.mock('expo-router', () => ({ router: { push: () => undefined, replace: () => undefined } }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: (...a: unknown[]) => mockAvisar(...a) }) }));
// No jest o `expo-crypto` não gera nada.
jest.mock('../../dominio/uid', () => ({ novoUid: () => 'id-novo' }));
jest.mock('../../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../ui/PainelConfirmacao', () => ({
  PainelConfirmacao: (p: { visivel: boolean; titulo: string; rotuloConfirmar: string; aoConfirmar: () => void; acaoPrincipal?: { rotulo: string; aoTocar: () => void } }) => {
    const { createElement: criar, Fragment } = require('react'); const { Pressable, Text } = require('react-native');
    return p.visivel ? criar(Fragment, null, criar(Text, null, p.titulo), criar(Pressable, { accessibilityLabel: p.rotuloConfirmar, onPress: p.aoConfirmar }),
      p.acaoPrincipal ? criar(Pressable, { accessibilityLabel: p.acaoPrincipal.rotulo, onPress: p.acaoPrincipal.aoTocar }) : null) : null;
  },
}));
jest.mock('../MarcarSerie', () => ({
  MarcarSerie: ({ aoTocar }: { aoTocar: () => void }) => require('react').createElement(require('react-native').Pressable, { accessibilityLabel: 'feito', onPress: aoTocar }),
}));
jest.mock('../../ui/Botao', () => {
  const React = require('react'); const { Pressable } = require('react-native');
  return {
    Botao: React.forwardRef(function Botao({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }, ref: unknown) {
      return React.createElement(Pressable, { ref, accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar });
    }),
  };
});
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').CLARO, variante: 'claro', bordas: { bloco: 1, item: 1 }, fatorTexto: 1 }),
}));
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
/* eslint-enable @typescript-eslint/no-require-imports */

const TIROS: Cardio = { intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 2 } };
const CONTINUO: Cardio = { duracaoMin: 40 };
const DIA = '2026-10-19';
const outro: CardioEmAndamento = { data: DIA, tipo: 'BIKE', timer: { inicioEm: 0, pausadoEm: null } };
const gravado: RegistroCardioLocal = {
  id: 'c1', data: DIA, tipo: 'ESTEIRA', planoVersaoId: 'v1', sessaoUid: 'ses', exercicioUid: 'ex', serieUid: 'b1', exercicioId: 'cat', duracaoSeg: 2400, distanciaM: null,
  inclinacao: null, nivel: null, andares: null, esforco: null, removido: false, alteradoEm: '2026-10-19T12:00:00.000Z', situacao: 'ENVIADO', motivo: null,
};

let arvore: ReactTestRenderer | null = null;
beforeEach(() => {
  jest.useFakeTimers();
  mockEmAndamento = null; mockCardios = []; mockJanela = null; mockSalvar.mockClear();
  mockRecusa = null; mockAvisar.mockClear();
});
afterEach(async () => {
  await Renderer.act(async () => arvore?.unmount());
  jest.useRealTimers();
});

async function montar(cardio: Cardio, { feita = false, execucao = `v1|b1|${DIA}` } = {}) {
  const aoMarcar = jest.fn();
  let marcada = feita;
  const elemento = () => (
    <BlocoDeCardio serie={{ uid: 'b1', cardio } as Serie} numero={1} feita={marcada} ativa ultimaDoExercicio={false} aoMarcar={(c) => { marcada = c; aoMarcar(c); }}
      exercicio={{ uid: 'ex', exercicioId: 'cat' } as ExercicioPlano} data={DIA} execucao={execucao} />
  );
  await Renderer.act(async () => { arvore = Renderer.create(elemento()); });
  mockRedesenhar = () => arvore?.update(elemento());
  const achar = (nome: string): ReactTestInstance[] => arvore!.root.findAll((n) => n.props.accessibilityLabel === nome && typeof n.props.onPress === 'function' && typeof n.type !== 'string');
  return {
    aoMarcar,
    tem: (nome: string) => achar(nome).length > 0,
    tocar: (nome: string) => Renderer.act(async () => { achar(nome)[0].props.onPress(); }),
    naJanela: (f: (j: Janela) => void) => Renderer.act(async () => { f(mockJanela!); }),
    passar: (s: number) => Renderer.act(async () => { jest.advanceTimersByTime(s * 1000); }),
  };
}

describe('bloco de cardio do aluno', () => {
  it('com o plano novo no aparelho, o cronômetro do plano antigo nem começa', async () => {
    mockRecusa = 'Há um plano novo.';
    const t = await montar(CONTINUO);
    await t.tocar('Começar cardio do bloco 1');
    expect(mockEmAndamento).toBeNull();
    expect(mockAvisar).toHaveBeenCalledWith('Há um plano novo.', 'perigo');
  });

  it('contínuo: começar guarda o cronômetro com o vínculo do plano e abre a tela cheia; finalizar para o relógio e abre o "Como foi?" com o tempo', async () => {
    const t = await montar(CONTINUO);
    await t.tocar('Começar cardio do bloco 1');
    expect(mockEmAndamento).toMatchObject({ id: 'id-novo', data: DIA, tipo: 'ESTEIRA', planoVersaoId: 'v1', sessaoUid: 'ses', exercicioUid: 'ex', serieUid: 'b1', timer: { pausadoEm: null } });
    expect(mockJanela?.etapa).toEqual({ em: 'durante' });
    await t.passar(65);
    await t.naJanela((j) => j.aoFinalizar());
    expect(mockEmAndamento?.timer.pausadoEm).not.toBeNull();
    // O resumo leva o id criado ao começar: gravar o mesmo cronômetro duas vezes atualiza o mesmo cardio.
    expect(mockJanela?.etapa).toMatchObject({ em: 'como', alvo: { id: mockEmAndamento?.id, doCronometro: true, textos: { duracao: '1:05' }, pedido: CONTINUO } });
    expect(t.aoMarcar).not.toHaveBeenCalled();
  });

  it('fechar a tela cheia não para o tempo: o bloco oferece "Continuar" e ela reabre no mesmo cronômetro', async () => {
    const t = await montar(CONTINUO);
    await t.tocar('Começar cardio do bloco 1');
    await t.naJanela((j) => j.aoFechar());
    expect(mockJanela).toBeNull();
    expect(mockEmAndamento?.timer.pausadoEm).toBeNull();
    await t.passar(30);
    await t.tocar('Continuar cardio do bloco 1');
    expect(mockJanela!.etapa).toEqual({ em: 'durante' });
    await t.naJanela((j) => j.aoFinalizar());
    expect(mockJanela!.etapa).toMatchObject({ alvo: { textos: { duracao: '0:30' } } });
  });

  it('com outro cardio em andamento, pergunta: finalizar o atual ou descartar e começar este', async () => {
    mockEmAndamento = outro;
    const t = await montar(CONTINUO);
    await t.tocar('Começar cardio do bloco 1');
    expect(mockEmAndamento).toBe(outro);
    expect(t.tem('Finalizar o atual')).toBe(true);
    await t.tocar('Descartar e começar outro');
    expect(mockEmAndamento).toMatchObject({ serieUid: 'b1' });
  });

  it('fim do intervalado com a tela cheia aberta: é ela quem conta, e o bloco marca uma vez', async () => {
    const t = await montar(TIROS);
    await t.tocar('Começar cardio do bloco 1');
    await t.passar(200);
    expect(t.aoMarcar).not.toHaveBeenCalled();
    await t.naJanela((j) => j.aoChegarAoFim(mockEmAndamento!.timer));
    expect(t.aoMarcar.mock.calls).toEqual([[true]]);
    expect(mockJanela!.etapa.em).toBe('como');
  });

  it('fim do intervalado com ela fechada: marca uma vez, abre o "Como foi?" e guarda o tempo; voltar à tela não marca de novo', async () => {
    const t = await montar(TIROS);
    await t.tocar('Começar cardio do bloco 1');
    await t.naJanela((j) => j.aoFechar());
    await t.passar(200);
    expect(t.aoMarcar.mock.calls).toEqual([[true]]);
    expect(mockJanela!.etapa.em).toBe('como');
    expect(mockEmAndamento?.timer.pausadoEm).not.toBeNull();
    await Renderer.act(async () => arvore?.unmount());
    const volta = await montar(TIROS, { feita: true });
    await volta.passar(5);
    expect(volta.aoMarcar).not.toHaveBeenCalled();
    expect(mockJanela).toBeNull();
    expect(volta.tem('Salvar cardio do bloco 1')).toBe(true);
    // Desfazer o ✓ desse fim leva o tempo guardado junto.
    await volta.tocar('feito');
    expect(volta.aoMarcar.mock.calls).toEqual([[false]]);
    expect(mockEmAndamento).toBeNull();
  });

  it('desmarcar com registro pergunta e apaga; sem registro, desmarca direto', async () => {
    mockCardios = [gravado];
    const t = await montar(CONTINUO, { feita: true });
    await t.tocar('feito');
    expect(t.aoMarcar).not.toHaveBeenCalled();
    await t.tocar('Desmarcar e apagar');
    expect(t.aoMarcar.mock.calls).toEqual([[false]]);
    expect(mockSalvar).toHaveBeenCalledWith({ ...gravado, removido: true });
    mockSalvar.mockClear();
    await Renderer.act(async () => arvore?.unmount());
    mockCardios = [];
    const semRegistro = await montar(CONTINUO, { feita: true });
    await semRegistro.tocar('feito');
    expect(semRegistro.aoMarcar.mock.calls).toEqual([[false]]);
    expect(mockSalvar).not.toHaveBeenCalled();
  });

  it('intervalado já registrado não oferece o cronômetro de novo', async () => {
    mockCardios = [gravado];
    const t = await montar(TIROS, { feita: true });
    expect(t.tem('Começar cardio do bloco 1')).toBe(false);
    expect(t.tem('Editar registro do bloco 1')).toBe(true);
  });

  it('desmarcar e apagar com o timer terminado leva o cronômetro junto', async () => {
    mockCardios = [gravado];
    mockEmAndamento = { data: DIA, tipo: 'ESTEIRA', planoVersaoId: 'v1', serieUid: 'b1', cardio: TIROS, timer: { inicioEm: 0, pausadoEm: 600_000 } };
    const t = await montar(TIROS, { feita: true });
    await t.tocar('feito');
    await t.tocar('Desmarcar e apagar');
    expect(mockEmAndamento).toBeNull();
  });

  it('bloco de outra versão do plano: só o ✓, sem cronômetro nem registro', async () => {
    const t = await montar(CONTINUO, { execucao: `v0|b1|${DIA}` });
    expect(t.tem('Começar cardio do bloco 1')).toBe(false);
    expect(t.tem('Registrar o que fiz no bloco 1')).toBe(false);
  });
});
