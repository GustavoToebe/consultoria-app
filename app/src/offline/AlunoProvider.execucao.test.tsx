import type { ReactTestRenderer } from 'react-test-renderer';

import { ErroApi } from '../api/cliente';
import type { LoteResponse, PlacasDoExercicio, RegistroNotaEnvio, RegistroSessaoConcluidaEnvio, SessoesConcluidasResponse, UltimasNotasResponse } from '../api/tipos';
import { comSemDivisao } from '../dominio/aparelho';
import { comPendencias } from '../dominio/aparelhoSincronizado';
import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { exercicio, serie as seriePlano, sessao as sessaoPlano } from '../dominio/exemplosDeTreino.apoioTeste';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import { chaveDoRascunhoDaSerie } from '../dominio/rascunhoDaSerie';
import { chaveDoDescarteDoTreino } from '../dominio/treinoEmAndamento';
import { AlunoProvider, useAluno } from './AlunoProvider';
import { emMemoria } from './armazenamento';
import { RepositorioChaveValor, type DadosRegistro, type RepositorioLocal } from './repositorioLocal';

/**
 * Execução e fim do treino na ponte `useAluno()` (frente "Execução e fim do treino", E2): início explícito, notas do
 * exercício, "Salvar treino" com nome, esforço, início e mídia, reabrir e "Descartar treino". API, sessão, rede e
 * arquivos simulados; o repositório é o de verdade (chave-valor em memória), como em `AlunoProvider.retomada.test`.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockRetorno = true;
const mockSessaoFixa = { offline: false, atualizarMarca: () => undefined, aoSair: () => () => undefined };
jest.mock('../sessao/SessaoProvider', () => ({
  useSessao: () => ({ ...mockSessaoFixa, retornoHabilitado: mockRetorno }),
}));

const mockAceitaTudo = async (registros: { id: string }[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});
const mockEnviarConclusoes = jest.fn<Promise<LoteResponse>, [RegistroSessaoConcluidaEnvio[]]>();
const mockEnviarNotas = jest.fn<Promise<LoteResponse>, [RegistroNotaEnvio[]]>();
const mockEnviarRegistros = jest.fn<Promise<LoteResponse>, [{ id: string; concluida: boolean; etapas: unknown }[]]>();
const mockConclusoesDoServidor = jest.fn<Promise<SessoesConcluidasResponse>, [string, string]>();
const mockUltimasNotas = jest.fn<Promise<UltimasNotasResponse>, []>();
const mockPlacasDoServidor = jest.fn<Promise<PlacasDoExercicio[]>, []>();
const mockGuardarPlacas = jest.fn<Promise<PlacasDoExercicio>, [string, { emPlacas?: boolean; pesoDaPlacaKg?: number; alteradoNoAparelhoEm: string }]>();
const mockApagarMidia = jest.fn<Promise<void>, [string, string]>();
jest.mock('../api/rotas', () => ({
  apagarMidiaDaSessao: (s: string, m: string) => mockApagarMidia(s, m),
  placasDoAluno: () => mockPlacasDoServidor(),
  guardarPlacasDoAluno: (id: string, corpo: { alteradoNoAparelhoEm: string }) => mockGuardarPlacas(id, corpo),
  enviarRegistros: (r: { id: string; concluida: boolean; etapas: unknown }[]) => mockEnviarRegistros(r),
  enviarRegistrosMobilidade: (r: { id: string }[]) => mockAceitaTudo(r),
  enviarSessoesConcluidas: (r: RegistroSessaoConcluidaEnvio[]) => mockEnviarConclusoes(r),
  enviarNotasDeExercicio: (r: RegistroNotaEnvio[]) => mockEnviarNotas(r),
  ultimasNotasDoAluno: () => mockUltimasNotas(),
  sessoesConcluidasDoAluno: (de: string, ate: string) => mockConclusoesDoServidor(de, ate),
  painelAluno: () => Promise.reject(new Error('sem pacote no teste')),
  historicoAluno: () => Promise.resolve([]),
  demonstracoesDoAluno: () => Promise.resolve([]),
  mobilidadeAluno: () => Promise.reject(new Error('sem mobilidade no teste')),
  planosDaPastaAluno: () => Promise.reject(new Error('não usado')),
  registrosMobilidadeDoAluno: () => Promise.resolve([]),
}));
jest.mock('../aluno/atualizacao/lembretes', () => ({
  iniciarLembretesAtualizacao: () => undefined,
  reagendarLembretesAtualizacao: () => Promise.resolve(),
}));
jest.mock('./limparDadosDoAluno', () => ({ limparDadosDoAluno: () => Promise.resolve() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: () => () => undefined } }));
jest.mock('../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('./arquivoDeMidia', () => ({
  guardarMidiaLocal: jest.fn(async (_usuario: string, uri: string) => `guardado:${uri}`),
  apagarMidiaLocal: jest.fn(),
  apagarTodasAsMidiasLocais: jest.fn(),
  conciliarMidiasLocais: jest.fn(async () => undefined),
}));
const mockEnviarMidia = jest.fn<Promise<void>, [MidiaPendente]>();
jest.mock('./enviarMidia', () => ({ enviarMidiaDoAparelho: (m: MidiaPendente) => mockEnviarMidia(m) }));

let mockRepositorio: RepositorioLocal;
jest.mock('./abrirRepositorio', () => ({ abrirRepositorio: () => mockRepositorio }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { apagarMidiaLocal } = require('./arquivoDeMidia') as { apagarMidiaLocal: jest.Mock };

type Valor = ReturnType<typeof useAluno>;

const HOJE = hojeDoCiclo();
let ids = 0;
const chave = { planoVersaoId: 'v1', sessaoUid: 's1', data: HOJE };
const dadosDaConclusao = { ...chave, resultado: 'COMPLETA', duracaoSegundos: 3600, comentario: 'bom' };

const serie = (serieUid: string, extra: Partial<DadosRegistro> = {}): DadosRegistro => ({
  ...chave,
  exercicioUid: 'e1',
  serieUid,
  exercicioId: 'x1',
  trabalho: true,
  carga: 60,
  repeticoes: 10,
  concluida: true,
  observacao: null,
  etapas: null,
  referenciaCarga: null,
  referenciaOrigem: null,
  ...extra,
});

async function assentar(vezes = 8) {
  for (let i = 0; i < vezes; i++) {
    await Renderer.act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

let ultimo!: Valor;
const guardar = (valor: Valor) => {
  ultimo = valor;
};
function Sonda({ aoRender }: { aoRender: (valor: Valor) => void }) {
  aoRender(useAluno());
  return null;
}
const arvore = () => (
  <AlunoProvider usuarioId="u1">
    <Sonda aoRender={guardar} />
  </AlunoProvider>
);

let montado: ReactTestRenderer | null = null;
async function montar() {
  await Renderer.act(async () => {
    montado = Renderer.create(arvore());
  });
  await assentar();
}
/** Roda a ação dentro do `act` e deixa as promessas do provedor assentarem. */
async function agir<T>(acao: () => Promise<T>): Promise<T> {
  let resultado!: T;
  await Renderer.act(async () => {
    resultado = await acao();
  });
  await assentar(3);
  return resultado;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockRetorno = true;
  mockEnviarConclusoes.mockReset().mockImplementation(mockAceitaTudo);
  mockEnviarNotas.mockReset().mockImplementation(mockAceitaTudo);
  mockEnviarRegistros.mockReset().mockImplementation(mockAceitaTudo);
  mockConclusoesDoServidor.mockReset().mockResolvedValue({ sessoes: [], totalConcluidos: 0 });
  mockUltimasNotas.mockReset().mockResolvedValue({ ultimas: [] });
  mockPlacasDoServidor.mockReset().mockResolvedValue([]);
  // Eco do servidor: grava o que veio, com o instante do aparelho.
  mockGuardarPlacas.mockReset().mockImplementation(async (exercicioId, c) => ({ exercicioId, emPlacas: c.emPlacas ?? false, pesoDaPlacaKg: c.pesoDaPlacaKg ?? null, alteradoEm: c.alteradoNoAparelhoEm }));
  mockEnviarMidia.mockReset().mockResolvedValue(undefined);
  mockApagarMidia.mockReset().mockResolvedValue(undefined);
  apagarMidiaLocal.mockClear();
  mockRepositorio = new RepositorioChaveValor(emMemoria(), 'u1', () => `id-${++ids}`);
});

afterEach(async () => {
  await Renderer.act(async () => {
    montado?.unmount();
    montado = null;
  });
});

describe('início explícito do treino (D1)', () => {
  it('grava o início uma vez, o primeiro vence e a primeira série marcada depois não o troca', async () => {
    await montar();
    const primeiro = await agir(() => ultimo.iniciarTreino(chave));
    expect(primeiro).toEqual(expect.any(String));
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toBe(primeiro);
    await agir(() => new Promise((r) => setTimeout(r, 10)));
    expect(await agir(() => ultimo.iniciarTreino(chave))).toBe(primeiro);
    await agir(() => ultimo.registrar(serie('a')));
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toBe(primeiro);
  });

  it('plano B: sem "Começar treino", a primeira série marcada grava o início', async () => {
    await montar();
    await agir(() => ultimo.registrar(serie('a')));
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toEqual(expect.any(String));
  });

  it('chave desligada: nada é gravado e devolve nulo', async () => {
    mockRetorno = false;
    await montar();
    expect(await agir(() => ultimo.iniciarTreino(chave))).toBeNull();
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toBeNull();
    expect(await mockRepositorio.lerIniciosDoTreino()).toEqual({});
  });
});

describe('placas por exercício (D5 das placas)', () => {
  const semConexao = () => new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.');

  it('registra a série com placas e o peso daquele registro', async () => {
    await montar();
    await agir(() => ultimo.registrar(serie('a', { carga: 30, placas: 6, pesoDaPlacaKg: 5 })));
    expect(ultimo.registroDe('v1', 'a', HOJE)).toMatchObject({ carga: 30, placas: 6, pesoDaPlacaKg: 5 });
  });

  it('sem conexão: muda na hora, guarda no aparelho e reenvia na próxima sincronização', async () => {
    mockGuardarPlacas.mockRejectedValue(semConexao());
    await montar();
    expect(await agir(() => ultimo.definirPlacas('x1', { emPlacas: true }))).toEqual({ ok: true });
    await agir(() => ultimo.definirPlacas('x1', { pesoDaPlacaKg: 7.5 }));
    expect(ultimo.placasDoExercicio('x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: 7.5 });
    expect(await mockRepositorio.lerPlacas()).toMatchObject({ pendentes: [{ exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: 7.5 }] });
    mockGuardarPlacas.mockReset().mockImplementation(async (exercicioId, c) => ({ exercicioId, emPlacas: !!c.emPlacas, pesoDaPlacaKg: c.pesoDaPlacaKg ?? null, alteradoEm: c.alteradoNoAparelhoEm }));
    await agir(() => ultimo.sincronizarAgora());
    expect(mockGuardarPlacas).toHaveBeenCalledWith('x1', expect.objectContaining({ emPlacas: true, pesoDaPlacaKg: 7.5 }));
    expect(await mockRepositorio.lerPlacas()).toMatchObject({ pendentes: [] });
    expect(ultimo.placasDoExercicio('x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: 7.5 });
  });

  it('recusa definitiva (422) tira o pendente sem travar os outros; peso inválido não grava nada', async () => {
    mockGuardarPlacas.mockImplementation(async (exercicioId, c) => {
      if (exercicioId === 'x1') throw new ErroApi(422, 'PLACAS_INVALIDAS', 'Inválido.');
      return { exercicioId, emPlacas: !!c.emPlacas, pesoDaPlacaKg: null, alteradoEm: c.alteradoNoAparelhoEm };
    });
    await montar();
    await agir(() => ultimo.definirPlacas('x1', { emPlacas: true }));
    await agir(() => ultimo.definirPlacas('x2', { emPlacas: true }));
    expect(await mockRepositorio.lerPlacas()).toMatchObject({ pendentes: [] });
    expect(mockGuardarPlacas).toHaveBeenCalledWith('x2', expect.anything());
    const r = await agir(() => ultimo.definirPlacas('x3', { pesoDaPlacaKg: 0.1 }));
    expect(r.ok).toBe(false);
    expect(ultimo.placasDoExercicio('x3')).toEqual({ emPlacas: false, pesoDaPlacaKg: null });
  });

  it('erro passageiro (5xx, 409) deixa o pendente na fila e não segura os outros exercícios', async () => {
    mockGuardarPlacas.mockImplementation(async (exercicioId, c) => {
      if (exercicioId === 'x1') throw new ErroApi(503, null, 'Indisponível.');
      if (exercicioId === 'x2') throw new ErroApi(409, 'CONFLITO', 'Conflito.');
      return { exercicioId, emPlacas: !!c.emPlacas, pesoDaPlacaKg: null, alteradoEm: c.alteradoNoAparelhoEm };
    });
    mockGuardarPlacas.mockRejectedValueOnce(semConexao());
    await montar();
    // O primeiro envio cai sem conexão (para tudo); depois, um por um.
    await agir(() => ultimo.definirPlacas('x1', { emPlacas: true }));
    expect(mockGuardarPlacas).toHaveBeenCalledTimes(1);
    await agir(() => ultimo.definirPlacas('x2', { emPlacas: true }));
    await agir(() => ultimo.definirPlacas('x3', { emPlacas: true }));
    expect(mockGuardarPlacas).toHaveBeenCalledWith('x3', expect.anything());
    expect(await mockRepositorio.lerPlacas()).toMatchObject({ pendentes: [{ exercicioId: 'x1' }, { exercicioId: 'x2' }] });
    expect(ultimo.placasDoExercicio('x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: null });
  });

  it('o do servidor chega na abertura e vale offline depois (guardado no aparelho)', async () => {
    mockPlacasDoServidor.mockResolvedValue([{ exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: 10, alteradoEm: '2026-12-01T10:00:00.000Z' }]);
    await montar();
    expect(ultimo.placasDoExercicio('x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: 10 });
    expect(ultimo.placasDoExercicio(null)).toEqual({ emPlacas: false, pesoDaPlacaKg: null });
    expect(await mockRepositorio.lerPlacas()).toMatchObject({ porExercicio: { x1: { emPlacas: true, pesoDaPlacaKg: 10 } } });
  });
});

describe('notas do exercício (D5)', () => {
  const dados = { ...chave, exercicioUid: 'e1', exercicioId: 'x1', texto: '  ombro estalando  ' };

  it('salva normalizada, lê de volta, em branco apaga e passa de 300 não grava', async () => {
    await montar();
    expect(await agir(() => ultimo.salvarNotaDoExercicio(dados))).toEqual({ ok: true });
    expect(ultimo.notaDoExercicio('v1', 'e1', HOJE)).toBe('ombro estalando');
    const longa = await agir(() => ultimo.salvarNotaDoExercicio({ ...dados, texto: 'a'.repeat(301) }));
    expect(longa).toEqual({ ok: false, problema: expect.stringContaining('300') });
    expect(ultimo.notaDoExercicio('v1', 'e1', HOJE)).toBe('ombro estalando');
    expect(await agir(() => ultimo.salvarNotaDoExercicio({ ...dados, texto: '   ' }))).toEqual({ ok: true });
    expect(ultimo.notaDoExercicio('v1', 'e1', HOJE)).toBeNull();
  });

  it('vai ao servidor na sincronização e a resposta a marca como enviada', async () => {
    await montar();
    await agir(() => ultimo.salvarNotaDoExercicio(dados));
    await agir(() => ultimo.sincronizarAgora());
    expect(mockEnviarNotas.mock.calls.flatMap(([lote]) => lote.map((n) => [n.exercicioUid, n.texto]))).toEqual([['e1', 'ombro estalando']]);
    expect((await mockRepositorio.listarNotas()).map((n) => n.situacao)).toEqual(['ENVIADO']);
  });

  it('chave desligada: não grava', async () => {
    mockRetorno = false;
    await montar();
    expect(await agir(() => ultimo.salvarNotaDoExercicio(dados))).toEqual({ ok: false, problema: expect.any(String) });
    expect(await mockRepositorio.listarNotas()).toEqual([]);
    expect(ultimo.notaDoExercicio('v1', 'e1', HOJE)).toBeNull();
  });

  it('"Última vez" vem do cache do servidor, funciona offline e deixa de fora a nota do próprio dia', async () => {
    mockUltimasNotas.mockResolvedValue({ ultimas: [{ exercicioId: 'x1', data: '2026-11-20', texto: 'da última vez' }] });
    await montar();
    expect(ultimo.ultimaNotaDoExercicio('x1')).toEqual({ data: '2026-11-20', texto: 'da última vez' });
    await agir(() => ultimo.salvarNotaDoExercicio(dados));
    expect(ultimo.ultimaNotaDoExercicio('x1')?.texto).toBe('ombro estalando');
    expect(ultimo.ultimaNotaDoExercicio('x1', HOJE)).toEqual({ data: '2026-11-20', texto: 'da última vez' });
    expect(ultimo.ultimaNotaDoExercicio('x2')).toBeNull();
    // Segunda abertura sem internet: o cache gravado vale.
    await Renderer.act(async () => {
      montado?.unmount();
      montado = null;
    });
    mockUltimasNotas.mockRejectedValue(new Error('sem rede'));
    await montar();
    expect(ultimo.ultimaNotaDoExercicio('x1', HOJE)).toEqual({ data: '2026-11-20', texto: 'da última vez' });
  });
});

describe('Salvar treino: concluirTreino com nome, esforço, início e mídia (D2, D3, D4, D6)', () => {
  // D1 (21/12): concluir pede pelo menos uma série marcada do mesmo treino; os casos abaixo partem de uma.
  beforeEach(async () => {
    await mockRepositorio.registrar(serie('a'));
  });

  it('sem série marcada não conclui (a não ser a sessão só-guia) e nada é gravado', async () => {
    await montar();
    const r = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's3' }));
    expect(r).toEqual({ ok: false, problemas: { geral: 'Marque pelo menos uma série para concluir o treino.' } });
    // Série desmarcada não conta.
    await mockRepositorio.registrar(serie('b', { sessaoUid: 's3', concluida: false }));
    expect((await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's3' }))).ok).toBe(false);
    expect(await mockRepositorio.listarSessoesConcluidas()).toEqual([]);
  });

  it('treino já concluído aceita comentário e esforço novos mesmo com a série desmarcada; reaberto, volta a pedir série', async () => {
    await montar();
    expect((await agir(() => ultimo.concluirTreino(dadosDaConclusao))).ok).toBe(true);
    await mockRepositorio.registrar(serie('a', { concluida: false }));
    const editado = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, comentario: 'corrigido', esforco: 7 }));
    expect(editado.ok && editado.registro).toMatchObject({ comentario: 'corrigido', esforco: 7 });
    expect((await agir(() => ultimo.reabrirTreino(chave))).ok).toBe(true);
    expect((await agir(() => ultimo.concluirTreino(dadosDaConclusao))).ok).toBe(false);
  });

  // 23/12: a mesma conta do servidor (`IndiceVersao.sessaoSoGuia`), que olha só a sessão, nunca o que foi marcado.
  it('aquecimento anotado: não libera o treino com série de trabalho e a sessão só de aquecimento segue só-guia', async () => {
    const series = (...tipos: string[]) => [{ modalidade: 'MAQUINA', series: tipos.map((tipo) => ({ uid: `u-${tipo}`, tipo })) }];
    const sessoes = [{ uid: 's4', exercicios: series('WARM_UP', 'WORKING') }, { uid: 's5', exercicios: series('WARM_UP') }];
    jest.spyOn(mockRepositorio, 'lerPacote').mockResolvedValue({ pacote: { treino: { versaoId: 'v1', conteudo: { sessoes } } }, baixadoEm: '2026-12-23T10:00:00.000Z' } as never);
    await montar();
    for (const sessaoUid of ['s4', 's5']) await mockRepositorio.registrar(serie('u-WARM_UP', { sessaoUid }));
    expect((await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's4' }))).ok).toBe(false);
    await mockRepositorio.registrar(serie('u-WORKING', { sessaoUid: 's4' }));
    const comTrabalho = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's4' }));
    const soAquecimento = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's5' }));
    expect(comTrabalho.ok && !comTrabalho.registro.soGuia).toBe(true);
    expect(soAquecimento.ok && soAquecimento.registro.soGuia).toBe(true);
  });

  it('grava os campos novos e o envio os leva; o início do aparelho vale quando a tela não manda o seu', async () => {
    await montar();
    const inicio = await agir(() => ultimo.iniciarTreino(chave));
    const r = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, nome: '  Peito pesado ', esforco: 8, comentario: 'x'.repeat(1000) }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.registro).toMatchObject({ nome: 'Peito pesado', esforco: 8, inicioEm: inicio });
    await agir(() => ultimo.sincronizarAgora());
    expect(mockEnviarConclusoes.mock.calls[0][0][0]).toMatchObject({ nome: 'Peito pesado', esforco: 8, inicioEm: inicio });
    expect(ultimo.sessaoConcluidaDe('v1', 's1', HOJE)).toMatchObject({ nome: 'Peito pesado', esforco: 8, inicioEm: inicio });
  });

  it('início editado vale; início de outro dia trava com o problema no campo e nada é gravado', async () => {
    await montar();
    const editado = new Date(Date.now() - 3_600_000).toISOString();
    const bom = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, inicioEm: editado }));
    expect(bom.ok && bom.registro.inicioEm).toBe(editado);
    const ruim = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's2', inicioEm: '2020-01-01T10:00:00.000Z' }));
    expect(ruim).toEqual({ ok: false, problemas: { inicio: expect.any(String) } });
    expect((await mockRepositorio.listarSessoesConcluidas()).map((c) => c.sessaoUid)).toEqual(['s1']);
  });

  it('sem início explícito e com o do aparelho fora do que o servidor aceita (treino de ontem lançado hoje), vai sem início', async () => {
    await montar();
    await agir(() => ultimo.iniciarTreino({ ...chave, data: HOJE }));
    const ontem = new Date(Date.now() - 36 * 3_600_000);
    const diaDeOntem = hojeDoCiclo(ontem);
    await mockRepositorio.marcarInicioDoTreino(`v1|s9|${diaDeOntem}`, new Date().toISOString());
    await mockRepositorio.registrar(serie('a9', { sessaoUid: 's9', data: diaDeOntem }));
    const r = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, sessaoUid: 's9', data: diaDeOntem }));
    expect(r.ok && r.registro.inicioEm).toBeNull();
  });

  it('esforço fora de 0 a 10 e comentário acima de 1000 voltam como problema do campo', async () => {
    await montar();
    expect(await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, esforco: 11 }))).toEqual({ ok: false, problemas: { esforco: expect.any(String) } });
    expect(await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, comentario: 'a'.repeat(1001) }))).toEqual({ ok: false, problemas: { comentario: expect.any(String) } });
    expect(await mockRepositorio.listarSessoesConcluidas()).toEqual([]);
  });

  it('mídia: confere antes de gravar (nada fica pela metade), enfileira ligada à conclusão e só envia depois de a sessão ser aceita', async () => {
    await montar();
    const demais = Array.from({ length: 5 }, (_, i) => ({ tipo: 'FOTO' as const, uriLocal: `file:///${i}.jpg`, tamanho: 1000 }));
    expect(await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: demais }))).toEqual({ ok: false, problemas: { midia: expect.stringContaining('4 fotos') } });
    expect(await mockRepositorio.listarSessoesConcluidas()).toEqual([]);

    const r = await agir(() =>
      ultimo.concluirTreino({
        ...dadosDaConclusao,
        midias: [
          { tipo: 'FOTO', uriLocal: 'file:///a.jpg', tamanho: 1000 },
          { tipo: 'VIDEO', uriLocal: 'file:///v.mp4', tamanho: 5000, duracaoSegundos: 12 },
        ],
      }),
    );
    expect(r.ok).toBe(true);
    const sessaoId = r.ok ? r.registro.id : '';
    expect(ultimo.midias.map((m) => [m.sessaoConcluidaId, m.tipo, m.uriLocal, m.estado])).toEqual([
      [sessaoId, 'FOTO', 'guardado:file:///a.jpg', 'aguardando'],
      [sessaoId, 'VIDEO', 'guardado:file:///v.mp4', 'aguardando'],
    ]);
    expect(ultimo.midiasNaFila).toBe(2);
    expect(mockEnviarMidia).not.toHaveBeenCalled();
    await agir(() => ultimo.sincronizarAgora());
    await assentar();
    expect(mockEnviarMidia).toHaveBeenCalledTimes(2);
    expect(ultimo.midias.map((m) => m.estado)).toEqual(['enviada', 'enviada']);
    expect(ultimo.midiasNaFila).toBe(0);
  });

  it('concluir de novo o mesmo treino conta a mídia que já está na fila (não passa de 4 fotos)', async () => {
    await montar();
    const tres = Array.from({ length: 3 }, (_, i) => ({ tipo: 'FOTO' as const, uriLocal: `file:///${i}.jpg`, tamanho: 1000 }));
    expect((await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: tres }))).ok).toBe(true);
    const duas = tres.slice(0, 2).map((m) => ({ ...m, uriLocal: m.uriLocal + 'x' }));
    expect(await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: duas }))).toEqual({ ok: false, problemas: { midia: expect.stringContaining('4 fotos') } });
    expect(ultimo.midias).toHaveLength(3);
    expect((await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: duas.slice(0, 1) }))).ok).toBe(true);
    expect(ultimo.midias).toHaveLength(4);
  });

  it('arquivo que não pôde ser copiado: a conclusão grava e o resultado diz quantos não entraram', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { guardarMidiaLocal } = require('./arquivoDeMidia') as { guardarMidiaLocal: jest.Mock };
    guardarMidiaLocal.mockRejectedValueOnce(new Error('sem acesso'));
    await montar();
    const r = await agir(() =>
      ultimo.concluirTreino({ ...dadosDaConclusao, midias: [{ tipo: 'FOTO', uriLocal: 'file:///a.jpg', tamanho: 1 }, { tipo: 'FOTO', uriLocal: 'file:///b.jpg', tamanho: 1 }] }),
    );
    expect(r).toMatchObject({ ok: true, midiasNaoAdicionadas: 1 });
    expect(ultimo.midias.map((m) => m.uriLocal)).toEqual(['guardado:file:///b.jpg']);
  });

  it('apagar o que já foi enviado: só com o servidor aceitando o item sai do aparelho, e a vaga do treino volta', async () => {
    const { ErroApi } = jest.requireActual<typeof import('../api/cliente')>('../api/cliente');
    const video = { tipo: 'VIDEO' as const, uriLocal: 'file:///v.mp4', tamanho: 5000, duracaoSegundos: 12 };
    await montar();
    const r = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: [video] }));
    const sessaoId = r.ok ? r.registro.id : '';
    await agir(() => ultimo.sincronizarAgora());
    await assentar();
    const enviada = ultimo.midias[0]!;
    expect(enviada.estado).toBe('enviada');

    // Falhou no servidor: nada muda no aparelho.
    mockApagarMidia.mockRejectedValueOnce(new ErroApi(0, null, 'Sem conexão.'));
    await expect(agir(() => ultimo.apagarMidiaEnviada(sessaoId, enviada.id))).rejects.toThrow('Sem conexão.');
    expect(ultimo.midias).toHaveLength(1);
    expect(await agir(() => ultimo.adicionarMidia(sessaoId, video))).toMatchObject({ ok: false });

    const antes = mockConclusoesDoServidor.mock.calls.length;
    await agir(() => ultimo.apagarMidiaEnviada(sessaoId, enviada.id));
    expect(mockApagarMidia).toHaveBeenLastCalledWith(sessaoId, enviada.id);
    expect(ultimo.midias).toEqual([]);
    // As conclusões são lidas de novo (a contagem do servidor mudou).
    expect(mockConclusoesDoServidor.mock.calls.length).toBeGreaterThan(antes);
    expect(await agir(() => ultimo.adicionarMidia(sessaoId, video))).toMatchObject({ ok: true });
  });

  it('rota de mídia ausente no servidor não trava as outras filas: a mídia espera e a conclusão fica enviada', async () => {
    const { ErroApi } = jest.requireActual<typeof import('../api/cliente')>('../api/cliente');
    mockEnviarMidia.mockRejectedValue(new ErroApi(404, null, 'Não encontrado.'));
    await montar();
    await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: [{ tipo: 'FOTO', uriLocal: 'file:///a.jpg', tamanho: 1000 }] }));
    await agir(() => ultimo.sincronizarAgora());
    await assentar();
    expect((await mockRepositorio.listarSessoesConcluidas()).map((c) => c.situacao)).toEqual(['ENVIADO']);
    expect(ultimo.midias[0]).toMatchObject({ estado: 'aguardando', tentativas: 0, proximaTentativaEm: expect.any(String) });
    expect(ultimo.envio).toBe('ocioso');
  });

  it('adicionarMidia depois, reenviar o que falhou e remover apagando o arquivo', async () => {
    await montar();
    const r = await agir(() => ultimo.concluirTreino(dadosDaConclusao));
    const sessaoId = r.ok ? r.registro.id : '';
    const nova = await agir(() => ultimo.adicionarMidia(sessaoId, { tipo: 'FOTO', uriLocal: 'file:///b.jpg', tamanho: 500 }));
    expect(nova.ok).toBe(true);
    expect(await agir(() => ultimo.adicionarMidia(sessaoId, { tipo: 'VIDEO', uriLocal: 'file:///v.mp4', tamanho: 500, duracaoSegundos: 31 }))).toEqual({
      ok: false,
      problema: expect.stringContaining('30 segundos'),
    });
    const id = nova.ok ? nova.midia.id : '';
    await mockRepositorio.atualizarMidia(id, { estado: 'falhou', motivo: 'x' });
    expect(await agir(() => ultimo.reenviarMidia(id))).toBe(true);
    await agir(() => ultimo.removerMidia(id));
    expect(ultimo.midias).toEqual([]);
    expect(apagarMidiaLocal).toHaveBeenCalledWith('guardado:file:///b.jpg');
  });
});

describe('Descartar treino em andamento (15/12)', () => {
  it('tira só o andamento: séries e notas ficam, o início sai, a marca fica no aparelho e a sincronização não desmarca nada', async () => {
    await montar();
    await agir(() => ultimo.iniciarTreino(chave));
    await agir(() => ultimo.registrar(serie('a')));
    await agir(() => ultimo.salvarNotaDoExercicio({ ...chave, exercicioUid: 'e1', exercicioId: 'x1', texto: 'nota' }));
    expect(await agir(() => ultimo.descartarAndamento(chave))).toEqual({ ok: true });
    const locais = await mockRepositorio.listar();
    expect(locais.map((s) => [s.serieUid, s.concluida])).toEqual([['a', true]]);
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toBeNull();
    expect(ultimo.notaDoExercicio('v1', 'e1', HOJE)).toBe('nota');
    const marca = ultimo.iniciosDoTreino[chaveDoDescarteDoTreino('v1', 's1', HOJE)];
    expect(marca! > locais[0]!.alteradoEm).toBe(true);
    expect(await mockRepositorio.lerIniciosDoTreino()).toMatchObject({ [chaveDoDescarteDoTreino('v1', 's1', HOJE)]: marca });
    await agir(() => ultimo.sincronizarAgora());
    expect(mockEnviarRegistros.mock.calls.flatMap(([lote]) => lote).every((s) => s.concluida)).toBe(true);
  });

  it('treino concluído não descarta e a chave desligada não faz nada', async () => {
    await montar();
    await agir(() => ultimo.registrar(serie('a')));
    await agir(() => ultimo.concluirTreino(dadosDaConclusao));
    expect(await agir(() => ultimo.descartarAndamento(chave))).toEqual({ ok: false, motivo: expect.stringContaining('concluído') });
    mockRetorno = false;
    await Renderer.act(async () => {
      montado!.update(arvore());
    });
    expect(await agir(() => ultimo.descartarAndamento(chave))).toMatchObject({ ok: false });
  });
});

describe('reabrir preserva o que o aluno escreveu no Salvar', () => {
  it('nome, esforço, início e comentário ficam; resultado e duração voltam a nulo', async () => {
    await montar();
    const inicioEm = new Date(Date.now() - 3_600_000).toISOString();
    await mockRepositorio.registrar(serie('a'));
    await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, nome: 'Costas', esforco: 6, inicioEm }));
    const r = await agir(() => ultimo.reabrirTreino(chave));
    expect(r.ok && r.registro).toMatchObject({ concluida: false, resultado: null, duracaoSegundos: null, comentario: 'bom', nome: 'Costas', esforco: 6, inicioEm });
  });
});

describe('Descartar treino', () => {
  it('desmarca as séries do dia (inclusive as com etapas), apaga início, texto das notas e mídia, e o envio leva o "apagar"', async () => {
    await montar();
    await agir(() => ultimo.iniciarTreino(chave));
    await agir(() => ultimo.registrar(serie('a')));
    await agir(() => ultimo.registrar(serie('b', { exercicioUid: 'e2', concluida: false, etapas: [{ posicao: 1, repeticoes: 5, carga: 40, situacao: 'FEITA' }] })));
    await agir(() => ultimo.registrar(serie('outro-dia', { data: '2026-01-01' })));
    await agir(() => ultimo.salvarNotaDoExercicio({ ...chave, exercicioUid: 'e1', exercicioId: 'x1', texto: 'nota' }));
    // Mídia da sessão (reaberta, para poder descartar).
    const c = await agir(() => ultimo.concluirTreino({ ...dadosDaConclusao, midias: [{ tipo: 'FOTO', uriLocal: 'file:///a.jpg', tamanho: 10 }] }));
    await agir(() => ultimo.reabrirTreino(chave));
    expect(c.ok).toBe(true);

    const r = await agir(() => ultimo.descartarTreino(chave));
    expect(r).toEqual({ ok: true, series: 2, notas: 1 });
    const locais = await mockRepositorio.listar();
    expect(locais.filter((s) => s.data === HOJE).map((s) => [s.serieUid, s.concluida, s.carga, s.repeticoes, s.etapas, s.situacao])).toEqual([
      ['a', false, null, null, null, 'LOCAL'],
      ['b', false, null, null, [], 'LOCAL'],
    ]);
    expect(locais.find((s) => s.serieUid === 'outro-dia')?.concluida).toBe(true);
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toBeNull();
    expect(ultimo.notaDoExercicio('v1', 'e1', HOJE)).toBeNull();
    expect(ultimo.midias).toEqual([]);
    expect(apagarMidiaLocal).toHaveBeenCalledWith('guardado:file:///a.jpg');
    // O servidor recebe o registro desmarcado (o "apagar" que funciona offline) e a nota apagada.
    await agir(() => ultimo.sincronizarAgora());
    const enviadas = mockEnviarRegistros.mock.calls.flatMap(([lote]) => lote).filter((s) => s.concluida === false);
    expect(enviadas.length).toBeGreaterThanOrEqual(2);
    expect(mockEnviarNotas.mock.calls.flatMap(([lote]) => lote.map((n) => n.texto)).at(-1)).toBeNull();
  });

  it('treino concluído não descarta (reabra antes) e a chave desligada não faz nada', async () => {
    await montar();
    await agir(() => ultimo.registrar(serie('a')));
    await agir(() => ultimo.concluirTreino(dadosDaConclusao));
    expect(await agir(() => ultimo.descartarTreino(chave))).toEqual({ ok: false, motivo: expect.stringContaining('concluído') });
    expect((await mockRepositorio.listar())[0].concluida).toBe(true);
    mockRetorno = false;
    await Renderer.act(async () => {
      montado!.update(arvore());
    });
    expect(await agir(() => ultimo.descartarTreino(chave))).toMatchObject({ ok: false });
  });
});

describe('digitou, salvou (28/12)', () => {
  const contexto = { sessaoUid: 's1', sessaoNome: 'Peito', exercicioNome: 'Supino', numero: 1, semCarga: false, preparacao: false, trabalho: true };
  const ref = (serieUid: string, data = HOJE) => ({ planoVersaoId: 'v1', exercicioUid: 'e1', exercicioId: 'x1', serieUid, data });
  const digitar = (serieUid: string, m: { carga?: number; repeticoes?: number; invalido?: boolean }, data = HOJE) =>
    agir(async () => ultimo.salvarRascunhoDaSerie(ref(serieUid, data), { ...m, contexto }));
  // Só o que nasceu neste teste (id posterior): o provedor de um teste anterior ainda pode terminar um envio já desmontado.
  let primeiroId = 0;
  const enviados = () => mockEnviarRegistros.mock.calls
    .flatMap(([lote]) => lote as unknown as (DadosRegistro & { id: string })[])
    .filter((r) => Number(r.id.slice(3)) > primeiroId);
  let aoFundo: (estado: string) => void = () => undefined;

  beforeEach(() => {
    primeiroId = ids;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppState } = require('react-native') as typeof import('react-native');
    const ouvintes: ((estado: string) => void)[] = [];
    aoFundo = (estado) => ouvintes.forEach((o) => o(estado));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, ouvinte) => {
      ouvintes.push(ouvinte as (estado: string) => void);
      return { remove: () => undefined } as never;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('o caso do relato: digitou peso e repetições, não tocou em nada e bloqueou o celular; as séries são enviadas uma vez', async () => {
    await montar();
    // Envio atrasado do teste anterior (máquina carregada) não conta como envio deste.
    mockEnviarRegistros.mockClear();
    await digitar('a', { carga: 40, repeticoes: 10 });
    await digitar('b', { carga: 42.5, repeticoes: 8 });
    expect(await mockRepositorio.pendentes()).toEqual([]);
    await agir(async () => { aoFundo('background'); aoFundo('background'); });
    await agir(() => ultimo.sincronizarAgora());
    expect(enviados().map((r) => [r.serieUid, r.carga, r.repeticoes, r.concluida])).toEqual([['a', 40, 10, true], ['b', 42.5, 8, true]]);
    expect(await mockRepositorio.lerRascunhosDeSerie()).toEqual({});
  });

  it('central de notificações do iPhone (inactive), só o peso e texto inválido não salvam sozinhos e continuam guardados', async () => {
    await montar();
    await digitar('a', { carga: 40, repeticoes: 10 });
    await agir(async () => aoFundo('inactive'));
    expect(ultimo.registroDe('v1', 'a', HOJE)).toBeUndefined();
    await digitar('b', { carga: 40 });
    await digitar('c', { carga: 40, repeticoes: 8, invalido: true });
    await agir(async () => aoFundo('background'));
    expect((await mockRepositorio.listar()).map((r) => r.serieUid)).toEqual(['a']);
    expect(Object.keys(ultimo.rascunhosDeSerie)).toHaveLength(2);
  });

  it('app morto antes de salvar: a próxima abertura salva o de hoje; o de outro dia espera a revisão e sai na data do treino', async () => {
    const antigo = '2026-12-01' < HOJE && HOJE < '2027-01-20' ? '2026-12-01' : HOJE;
    const EM = `${antigo}T12:00:00.000Z`;
    await mockRepositorio.salvarRascunhoDeSerie(chaveDoRascunhoDaSerie(ref('hoje')), { carga: 40, repeticoes: 10, contexto }, new Date().toISOString());
    await mockRepositorio.salvarRascunhoDeSerie(chaveDoRascunhoDaSerie(ref('velha', antigo)), { carga: 50, contexto }, EM);
    await montar();
    expect((await mockRepositorio.listar()).map((r) => r.serieUid)).toEqual(['hoje']);
    if (antigo === HOJE) return;
    expect(Object.keys(ultimo.rascunhosDeSerie)).toHaveLength(1);
    const salvas = await agir(() => ultimo.salvarPreenchidas(() => true, true));
    expect(salvas.map((s) => s.registro)).toMatchObject([{ serieUid: 'velha', data: antigo, carga: 50, repeticoes: null, concluida: true, alteradoEm: EM }]);
  });

  it('app morto antes de salvar, na máquina que não divide o peso: a abertura espera a leitura das máquinas e a série leva a marca', async () => {
    const plano = exercicio('e1', { exercicioId: 'x1', series: [seriePlano('hoje')], perfilDeResistencia: { divisao: [{ nome: 'Em cima', percentual: 70 }, { nome: 'Embaixo', percentual: 30 }] } });
    await mockRepositorio.salvarPacote({
      treino: { versaoId: 'v1', conteudo: { sessoes: [sessaoPlano('s1', [plano])] } }, marca: { nome: 'Equipe Fictícia' }, configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 0.5 },
    } as unknown as Parameters<RepositorioLocal['salvarPacote']>[0]);
    expect(await mockRepositorio.lerPacote()).not.toBeNull();
    await mockRepositorio.alterarAparelhos((a) => comPendencias(a, comSemDivisao(a, { id: 'padrao-x1', apelido: 'Máquina 1' }, true)));
    await mockRepositorio.salvarRascunhoDeSerie(chaveDoRascunhoDaSerie(ref('hoje')), { carga: 40, repeticoes: 10, contexto }, new Date().toISOString());
    const ler = mockRepositorio.lerAparelhos.bind(mockRepositorio);
    jest.spyOn(mockRepositorio, 'lerAparelhos').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return ler();
    });
    await montar();
    await assentar();
    expect((await mockRepositorio.listar()).map((r) => [r.serieUid, r.montagem?.semDivisao])).toEqual([['hoje', true]]);
  });

  it('desmarcada (ou "Desfazer") não volta a se salvar até mudar o número', async () => {
    await montar();
    await agir(() => ultimo.registrar(serie('a', { concluida: false })));
    await agir(async () => aoFundo('background'));
    expect(ultimo.registroDe('v1', 'a', HOJE)?.concluida).toBe(false);
    await digitar('a', { carga: 60, repeticoes: 11 });
    await agir(async () => aoFundo('background'));
    expect(ultimo.registroDe('v1', 'a', HOJE)).toMatchObject({ concluida: true, repeticoes: 11 });
  });

  it('"Repetir" não é digitar: só se salva depois de o aluno mudar um número', async () => {
    await montar();
    await agir(async () => ultimo.salvarRascunhoDaSerie(ref('a'), { repetido: true, carga: 60, repeticoes: 3, contexto }));
    await agir(async () => aoFundo('background'));
    expect(ultimo.registroDe('v1', 'a', HOJE)).toBeUndefined();
    await digitar('a', { repeticoes: 4 });
    await agir(async () => aoFundo('background'));
    expect(ultimo.registroDe('v1', 'a', HOJE)).toMatchObject({ carga: 60, repeticoes: 4, concluida: true });
  });

  it('digitar não marca o treino como começado; descartar apaga só o que se pediu', async () => {
    await montar();
    await digitar('a', { carga: 40 });
    await digitar('b', { carga: 40 });
    expect(ultimo.inicioDoTreino('v1', 's1', HOJE)).toBeNull();
    await agir(() => ultimo.descartarRascunhos([chaveDoRascunhoDaSerie(ref('a'))]));
    expect(Object.keys(await mockRepositorio.lerRascunhosDeSerie())).toEqual([chaveDoRascunhoDaSerie(ref('b'))]);
  });
});
