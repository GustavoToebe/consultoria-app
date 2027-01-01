import { ErroApi } from '../api/cliente';
import type { LoteResponse, RegistroNotaEnvio, RegistroSessaoConcluidaEnvio } from '../api/tipos';
import { ESPERA_ROTA_NOVA_MS, MOTIVO_FALHOU, MOTIVO_RECUSADA, MOTIVO_SEM_ARQUIVO, TENTATIVAS_MAXIMAS, type MidiaPendente } from '../dominio/midiaDoTreino';
import { emMemoria } from './armazenamento';
import { VERSAO_ESQUEMA } from './banco';
import { fabricaNode } from './bancoNode.apoioTeste';
import { EnviadorDeMidias, ErroDeMidia } from './enviadorDeMidias';
import {
  chaveDoInicioDoTreino,
  DIAS_FILA_RETIDA,
  RepositorioChaveValor,
  type DadosNota,
  type DadosSessaoConcluida,
  type RepositorioLocal,
} from './repositorioLocal';
import { RepositorioSqlite } from './repositorioSqlite';
import { Sincronizador } from './sincronizacao';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let ids = 0;
const novoId = () => `id-${++ids}`;
let relogio = Date.parse('2026-10-07T12:00:00Z');
const agora = () => new Date((relogio += 1000));

type Aparelho = (usuarioId: string, relogioDoTeste?: () => Date) => RepositorioLocal;
const implementacoes: [string, () => Aparelho][] = [
  [
    'chave-valor (web)',
    () => {
      const kv = emMemoria();
      return (usuarioId, r = agora) => new RepositorioChaveValor(kv, usuarioId, novoId, r);
    },
  ],
  [
    'SQLite (celular)',
    () => {
      const fabrica = fabricaNode();
      return (usuarioId, r = agora) => new RepositorioSqlite(fabrica, usuarioId, novoId, r);
    },
  ],
];

const nota = (exercicioUid: string, extra: Partial<DadosNota> = {}): DadosNota => ({
  planoVersaoId: 'v1',
  sessaoUid: 's1',
  exercicioUid,
  exercicioId: 'x1',
  data: '2026-10-07',
  texto: 'ombro estalando',
  ...extra,
});

const treino = (sessaoUid: string, extra: Partial<DadosSessaoConcluida> = {}): DadosSessaoConcluida => ({
  planoVersaoId: 'v1',
  sessaoUid,
  data: '2026-10-07',
  concluida: true,
  resultado: 'COMPLETA',
  duracaoSegundos: 3600,
  comentario: 'treino pesado',
  ...extra,
});

const aceitaTudo = async (registros: { id: string }[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});
const semSeries = async (r: { id: string }[]) => aceitaTudo(r);
const conclusoesLigadas = (enviar: (r: RegistroSessaoConcluidaEnvio[]) => Promise<LoteResponse> = aceitaTudo) => ({ enviar, ligada: () => true });

describe.each(implementacoes)('conclusão com nome, esforço e início – %s', (_nome, criarAparelho) => {
  it('guarda os campos novos, o envio os leva e regravar sem eles não os esquece só por ser reaberto', async () => {
    const repo = criarAparelho()('u1');
    const concluido = await repo.registrarSessaoConcluida(
      treino('s1', { nome: 'Peito pesado', esforco: 8, inicioEm: '2026-10-07T11:00:00.000Z', comentario: 'x'.repeat(1000) }),
    );
    expect(concluido).toMatchObject({ nome: 'Peito pesado', esforco: 8, inicioEm: '2026-10-07T11:00:00.000Z' });
    const enviados: RegistroSessaoConcluidaEnvio[] = [];
    const sync = new Sincronizador(repo, semSeries, semSeries, conclusoesLigadas(async (r) => (enviados.push(...r), aceitaTudo(r))));
    await sync.sincronizar();
    expect(enviados[0]).toMatchObject({ id: concluido.id, nome: 'Peito pesado', esforco: 8, inicioEm: '2026-10-07T11:00:00.000Z' });
    expect(enviados[0].comentario).toHaveLength(1000);
    // Reabrir: o chamador devolve o que já estava (nome, esforço e início); resultado e duração ficam nulos.
    const reaberto = await repo.registrarSessaoConcluida(
      treino('s1', { concluida: false, resultado: null, duracaoSegundos: null, nome: 'Peito pesado', esforco: 8, inicioEm: '2026-10-07T11:00:00.000Z' }),
    );
    expect(reaberto).toMatchObject({ id: concluido.id, concluida: false, resultado: null, duracaoSegundos: null, nome: 'Peito pesado', esforco: 8, situacao: 'LOCAL' });
  });

  it('sem os campos novos valem nulo (quem grava como antes não quebra)', async () => {
    const repo = criarAparelho()('u1');
    expect(await repo.registrarSessaoConcluida(treino('s1'))).toMatchObject({ nome: null, esforco: null, inicioEm: null });
  });
});

describe.each(implementacoes)('notas do exercício – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  it('mesma nota (versão, exercício e dia) é um registro só: mantém o id e troca o texto', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarNota(nota('e1'));
    const b = await repo.registrarNota(nota('e1', { texto: 'melhorou' }));
    expect(a).not.toBeNull();
    expect(b).toMatchObject({ id: a!.id, texto: 'melhorou', situacao: 'LOCAL' });
    expect(b!.alteradoEm > a!.alteradoEm).toBe(true);
    await repo.registrarNota(nota('e2'));
    await repo.registrarNota(nota('e1', { data: '2026-10-08' }));
    expect(await repo.listarNotas()).toHaveLength(3);
  });

  it('apagar uma nota que nunca existiu não grava nada; apagar a que existe a deixa na fila com texto nulo', async () => {
    const repo = aparelho('u1');
    expect(await repo.registrarNota(nota('e1', { texto: null }))).toBeNull();
    expect(await repo.listarNotas()).toEqual([]);
    const criada = await repo.registrarNota(nota('e1'));
    await repo.aplicarResultadosNotas([criada!], [{ id: criada!.id, situacao: 'ACEITO', motivo: null }]);
    const apagada = await repo.registrarNota(nota('e1', { texto: null }));
    expect(apagada).toMatchObject({ id: criada!.id, texto: null, situacao: 'LOCAL' });
    expect((await repo.pendentesNotas()).map((n) => n.id)).toEqual([criada!.id]);
  });

  it('resultado do servidor: ACEITO vira ENVIADO, RECUSADO vira FALHOU; mudou no meio do envio continua LOCAL; "tentar de novo" volta', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarNota(nota('e1'));
    const b = await repo.registrarNota(nota('e2'));
    const c = await repo.registrarNota(nota('e3'));
    await repo.registrarNota(nota('e3', { texto: 'mudou no meio' }));
    await repo.aplicarResultadosNotas(
      [a!, b!, c!],
      [
        { id: a!.id, situacao: 'ACEITO', motivo: null },
        { id: b!.id, situacao: 'RECUSADO', motivo: 'Data fora do período.' },
        { id: c!.id, situacao: 'ACEITO', motivo: null },
      ],
    );
    const lista = await repo.listarNotas();
    expect(lista.map((n) => [n.exercicioUid, n.situacao])).toEqual([['e1', 'ENVIADO'], ['e2', 'FALHOU'], ['e3', 'LOCAL']]);
    expect(lista[1].motivo).toBe('Data fora do período.');
    expect(await repo.reenviarFalhas()).toBe(1);
    expect((await repo.pendentesNotas()).map((n) => n.exercicioUid)).toEqual(['e2', 'e3']);
  });

  it('"Descartar treino" apaga o texto das notas daquele treino e as deixa na fila para apagar lá também', async () => {
    const repo = aparelho('u1');
    await repo.registrarNota(nota('e1'));
    await repo.registrarNota(nota('e2', { sessaoUid: 's2' }));
    const antes = await repo.listarNotas();
    await repo.aplicarResultadosNotas(antes, antes.map((n) => ({ id: n.id, situacao: 'ACEITO' as const, motivo: null })));
    expect(await repo.apagarNotasDoTreino({ planoVersaoId: 'v1', sessaoUid: 's1', data: '2026-10-07' })).toBe(1);
    const depois = await repo.listarNotas();
    expect(depois.find((n) => n.exercicioUid === 'e1')).toMatchObject({ texto: null, situacao: 'LOCAL' });
    expect(depois.find((n) => n.exercicioUid === 'e2')).toMatchObject({ texto: 'ombro estalando', situacao: 'ENVIADO' });
    // Já apagada: nada a fazer na segunda vez.
    expect(await repo.apagarNotasDoTreino({ planoVersaoId: 'v1', sessaoUid: 's1', data: '2026-10-07' })).toBe(0);
  });

  it('o cache das últimas notas e o início do treino apagado', async () => {
    const repo = aparelho('u1');
    expect(await repo.lerUltimasNotas()).toEqual([]);
    await repo.salvarUltimasNotas([{ exercicioId: 'x1', data: '2026-10-01', texto: 'antiga' }]);
    expect(await repo.lerUltimasNotas()).toEqual([{ exercicioId: 'x1', data: '2026-10-01', texto: 'antiga' }]);
    const chave = chaveDoInicioDoTreino('v1', 's1', '2026-10-07');
    await repo.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z');
    await repo.apagarInicioDoTreino(chave);
    expect(await repo.inicioDoTreino(chave)).toBeNull();
    await repo.apagarInicioDoTreino(chave); // de novo: sem erro
    expect(await repo.marcarInicioDoTreino(chave, '2026-10-07T13:00:00.000Z')).toBe('2026-10-07T13:00:00.000Z');
  });

  it('dois alunos no mesmo aparelho não se misturam; "Sair" apaga notas, últimas e mídia', async () => {
    const ana = aparelho('ana');
    const bia = aparelho('bia');
    await ana.registrarNota(nota('e1'));
    await ana.salvarUltimasNotas([{ exercicioId: 'x1', data: '2026-10-01', texto: 'ana' }]);
    await ana.adicionarMidia({ sessaoConcluidaId: 'ss1', tipo: 'FOTO', uriLocal: 'file:///a.jpg', tamanho: 10, duracaoSegundos: null });
    expect(await bia.listarNotas()).toEqual([]);
    expect(await bia.listarMidias()).toEqual([]);
    expect(await bia.lerUltimasNotas()).toEqual([]);
    await ana.apagarTudo();
    expect(await ana.listarNotas()).toEqual([]);
    expect(await ana.listarMidias()).toEqual([]);
    expect(await ana.lerUltimasNotas()).toEqual([]);
    // Depois de sair, o repositório antigo não grava mais nada.
    await ana.registrarNota(nota('e9'));
    expect(await aparelho('ana').listarNotas()).toEqual([]);
  });

  it('fim da sessão: a fila retida guarda o que falta enviar (conclusão, nota, mídia e placas); a última nota sai', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('fila'));
    await repo.registrarNota(nota('e1'));
    await repo.salvarUltimasNotas([{ exercicioId: 'x1', data: '2026-10-01', texto: 'a' }]);
    await repo.adicionarMidia({ sessaoConcluidaId: 'ss1', tipo: 'VIDEO', uriLocal: 'file:///v.mp4', tamanho: 10, duracaoSegundos: 8 });
    await repo.salvarPlacas({ porExercicio: {}, pendentes: [{ exercicioId: 'x1' } as never] });
    expect(await repo.reterSoAFila()).toBe(4);
    const volta = aparelho('u1');
    expect(await volta.listarNotas()).toHaveLength(1);
    expect(await volta.listarMidias()).toHaveLength(1);
    expect(await volta.lerPlacas()).toEqual({ porExercicio: {}, pendentes: [{ exercicioId: 'x1' }] });
    expect(await volta.lerUltimasNotas()).toEqual([]);
    expect((await volta.listarSessoesConcluidas()).map((c) => c.sessaoUid)).toEqual(['fila']);
  });

  it('a sessão já aceita fica enquanto houver foto dela por enviar, e a foto sai quando o dono volta', async () => {
    const repo = aparelho('u2');
    const sessao = await repo.registrarSessaoConcluida(treino('s1'));
    await repo.aplicarResultadosSessoesConcluidas([sessao], [{ id: sessao.id, situacao: 'ACEITO', motivo: null }]);
    await repo.adicionarMidia({ sessaoConcluidaId: sessao.id, tipo: 'FOTO', uriLocal: 'file:///f.jpg', tamanho: 10, duracaoSegundos: null });
    expect(await repo.reterSoAFila()).toBeGreaterThan(0);
    expect(await aparelho('u2').midiasParaEnviar('2030-01-01T00:00:00.000Z')).toHaveLength(1);
  });

  it('o que o servidor recusou também fica: o aviso do "Sair" o conta como não enviado', async () => {
    const repo = aparelho('u3');
    await repo.registrarSessaoConcluida(treino('s1'));
    const [conclusao] = await repo.listarSessoesConcluidas();
    await repo.aplicarResultadosSessoesConcluidas([conclusao], [{ id: conclusao.id, situacao: 'RECUSADO', motivo: 'x' }]);
    await repo.registrarNota(nota('e1'));
    const [daNota] = await repo.listarNotas();
    await repo.aplicarResultadosNotas([daNota], [{ id: daNota.id, situacao: 'RECUSADO', motivo: 'x' }]);
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 500 });
    const [agua] = await repo.listarAgua();
    await repo.aplicarResultadosAgua([agua], [{ id: agua.id, situacao: 'RECUSADO', motivo: 'x' }]);
    expect(await repo.reterSoAFila()).toBe(3);
    const volta = aparelho('u3');
    expect((await volta.listarSessoesConcluidas())[0].situacao).toBe('FALHOU');
    expect((await volta.listarNotas())[0].situacao).toBe('FALHOU');
    expect((await volta.listarAgua())[0].situacao).toBe('FALHOU');
  });

  it('fila retida vencida apaga também notas e mídia', async () => {
    const t0 = Date.parse('2026-10-07T12:00:00Z');
    const com = aparelho('com', () => new Date(t0));
    await com.registrarSessaoConcluida(treino('s1'));
    await com.registrarNota(nota('e1'));
    await com.reterSoAFila();
    const tarde = aparelho('com', () => new Date(t0 + DIAS_FILA_RETIDA * 86_400_000));
    expect(await tarde.descartarFilaRetidaVencida()).toBe('vencida');
    expect(await tarde.listarNotas()).toEqual([]);
  });
});

describe.each(implementacoes)('envio das notas pelo Sincronizador – %s', (_nome, criarAparelho) => {
  const montar = (repo: RepositorioLocal, enviarNotas: (r: RegistroNotaEnvio[]) => Promise<LoteResponse>, opcoes: { ligada?: () => boolean; aoDesligar?: () => void; enviarConclusoes?: (r: RegistroSessaoConcluidaEnvio[]) => Promise<LoteResponse> } = {}) => {
    const ordem: string[] = [];
    const sync = new Sincronizador(
      repo,
      async (r) => (ordem.push('series'), aceitaTudo(r)),
      async (r) => (ordem.push('mobilidade'), aceitaTudo(r)),
      { enviar: async (r) => (ordem.push('conclusoes'), (opcoes.enviarConclusoes ?? aceitaTudo)(r)), ligada: opcoes.ligada ?? (() => true), aoDesligar: opcoes.aoDesligar },
      async (r) => (ordem.push('agua'), aceitaTudo(r)),
      async (r) => (ordem.push('notas'), enviarNotas(r)),
    );
    return { sync, ordem };
  };

  it('vão depois das conclusões, levam os campos do contrato e reenviar não manda de novo o aceito', async () => {
    const repo = criarAparelho()('u1');
    const n = await repo.registrarNota(nota('e1', { exercicioId: null }));
    await repo.registrarSessaoConcluida(treino('s1'));
    const enviadas: RegistroNotaEnvio[] = [];
    const { sync, ordem } = montar(repo, async (r) => (enviadas.push(...r), aceitaTudo(r)));
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
    expect(ordem).toEqual(['conclusoes', 'notas']);
    expect(enviadas).toEqual([
      { id: n!.id, planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', exercicioId: null, data: '2026-10-07', texto: 'ombro estalando', alteradoNoAparelhoEm: n!.alteradoEm },
    ]);
    expect((await repo.listarNotas()).map((x) => x.situacao)).toEqual(['ENVIADO']);
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
  });

  it('chave desligada: a nota não é tentada e fica LOCAL', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrarNota(nota('e1'));
    const enviar = jest.fn(aceitaTudo);
    const { sync } = montar(repo, enviar, { ligada: () => false });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(enviar).not.toHaveBeenCalled();
    expect((await repo.pendentesNotas()).length).toBe(1);
  });

  it.each([404, 405, 501, 503])('rota nova ausente (%s): ok, a nota fica LOCAL e nada mais da fila trava', async (status) => {
    const repo = criarAparelho()('u1');
    await repo.registrarSessaoConcluida(treino('s1'));
    await repo.registrarNota(nota('e1'));
    const { sync } = montar(repo, async () => {
      throw new ErroApi(status, null, 'indisponível');
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect((await repo.listarSessoesConcluidas()).map((c) => c.situacao)).toEqual(['ENVIADO']);
    expect((await repo.listarNotas()).map((x) => [x.situacao, x.motivo])).toEqual([['LOCAL', null]]);
  });

  it('503 RETORNO_INDISPONIVEL avisa a sessão e deixa a nota LOCAL', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrarNota(nota('e1'));
    const aoDesligar = jest.fn();
    const { sync } = montar(repo, async () => {
      throw new ErroApi(503, 'RETORNO_INDISPONIVEL', 'desligado');
    }, { aoDesligar });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(aoDesligar).toHaveBeenCalledTimes(1);
    expect((await repo.pendentesNotas()).length).toBe(1);
  });

  it('5xx e falta de rede esperam a próxima passada; 4xx do lote é erro', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrarNota(nota('e1'));
    expect(await montar(repo, async () => { throw new ErroApi(500, null, 'x'); }).sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect(await montar(repo, async () => { throw new ErroApi(0, null, 'sem rede'); }).sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect(await montar(repo, async () => { throw new ErroApi(422, 'X', 'recusado'); }).sync.sincronizar()).toEqual({ tipo: 'erro', mensagem: 'recusado' });
    expect((await repo.pendentesNotas()).length).toBe(1);
  });

  it('a nota apagada vai com texto nulo', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrarNota(nota('e1'));
    await repo.registrarNota(nota('e1', { texto: null }));
    const enviadas: RegistroNotaEnvio[] = [];
    await montar(repo, async (r) => (enviadas.push(...r), aceitaTudo(r))).sync.sincronizar();
    expect(enviadas.map((e) => e.texto)).toEqual([null]);
  });
});

const midia = (extra: Partial<Parameters<RepositorioLocal['adicionarMidia']>[0]> = {}) => ({
  sessaoConcluidaId: 'sessao-1',
  tipo: 'FOTO' as const,
  uriLocal: 'file:///foto.jpg',
  tamanho: 1000,
  duracaoSegundos: null,
  ...extra,
});

describe.each(implementacoes)('fila de mídia – %s', (_nome, criarAparelho) => {
  it('nasce aguardando; só vai quando a sessão concluída foi aceita (ENVIADO); espera vencida; limite', async () => {
    const repo = criarAparelho()('u1');
    const sessao = await repo.registrarSessaoConcluida(treino('s1'));
    const a = await repo.adicionarMidia(midia({ sessaoConcluidaId: sessao.id }));
    await repo.adicionarMidia(midia({ sessaoConcluidaId: sessao.id, uriLocal: 'file:///2.jpg' }));
    expect(a).toMatchObject({ estado: 'aguardando', tentativas: 0, proximaTentativaEm: null, motivo: null });
    const agoraIso = '2030-01-01T00:00:00.000Z';
    expect(await repo.midiasParaEnviar(agoraIso)).toEqual([]); // a sessão ainda é LOCAL
    await repo.aplicarResultadosSessoesConcluidas([sessao], [{ id: sessao.id, situacao: 'ACEITO', motivo: null }]);
    expect((await repo.midiasParaEnviar(agoraIso)).map((m) => m.uriLocal)).toEqual(['file:///foto.jpg', 'file:///2.jpg']);
    expect(await repo.midiasParaEnviar(agoraIso, 1)).toHaveLength(1);
    await repo.atualizarMidia(a.id, { proximaTentativaEm: '2030-01-01T01:00:00.000Z', motivo: 'espera' });
    expect((await repo.midiasParaEnviar(agoraIso)).map((m) => m.uriLocal)).toEqual(['file:///2.jpg']);
    expect((await repo.midiasParaEnviar('2030-01-01T01:00:00.000Z')).map((m) => m.id)).toContain(a.id);
  });

  it('sessão reaberta (volta a LOCAL) segura a mídia até ser aceita de novo', async () => {
    const repo = criarAparelho()('u1');
    const sessao = await repo.registrarSessaoConcluida(treino('s1'));
    await repo.aplicarResultadosSessoesConcluidas([sessao], [{ id: sessao.id, situacao: 'ACEITO', motivo: null }]);
    await repo.adicionarMidia(midia({ sessaoConcluidaId: sessao.id }));
    await repo.registrarSessaoConcluida(treino('s1', { concluida: false, resultado: null, duracaoSegundos: null }));
    expect(await repo.midiasParaEnviar('2030-01-01T00:00:00.000Z')).toEqual([]);
  });

  it('reenviar só vale para o que falhou; remover devolve o item (para apagar o arquivo); sessão inteira sai junto', async () => {
    const repo = criarAparelho()('u1');
    const a = await repo.adicionarMidia(midia());
    const b = await repo.adicionarMidia(midia({ uriLocal: 'file:///b.jpg' }));
    const c = await repo.adicionarMidia(midia({ sessaoConcluidaId: 'outra', uriLocal: 'file:///c.jpg' }));
    expect(await repo.reenviarMidia(a.id)).toBe(false);
    await repo.atualizarMidia(a.id, { estado: 'falhou', tentativas: 8, motivo: MOTIVO_FALHOU });
    expect(await repo.reenviarMidia(a.id)).toBe(true);
    expect((await repo.listarMidias()).find((m) => m.id === a.id)).toMatchObject({ estado: 'aguardando', tentativas: 0, proximaTentativaEm: null, motivo: null });
    expect(await repo.removerMidia(b.id)).toMatchObject({ id: b.id, uriLocal: 'file:///b.jpg' });
    expect(await repo.removerMidia(b.id)).toBeNull();
    expect((await repo.removerMidiasDaSessao('sessao-1')).map((m) => m.id)).toEqual([a.id]);
    expect((await repo.listarMidias()).map((m) => m.id)).toEqual([c.id]);
  });

  it('o que ficou "enviando" (app fechado no meio) volta a aguardando', async () => {
    const repo = criarAparelho()('u1');
    const a = await repo.adicionarMidia(midia());
    await repo.atualizarMidia(a.id, { estado: 'enviando' });
    expect(await repo.recolocarMidiasEnviando()).toBe(1);
    expect((await repo.listarMidias())[0].estado).toBe('aguardando');
    expect(await repo.recolocarMidiasEnviando()).toBe(0);
  });

  it('mídia de mais de 60 dias sai na próxima adição', async () => {
    let t = Date.parse('2026-10-07T12:00:00Z');
    const repo = criarAparelho()('u1', () => new Date(t));
    await repo.adicionarMidia(midia());
    t += 61 * 86_400_000;
    await repo.adicionarMidia(midia({ uriLocal: 'file:///2.jpg' }));
    expect((await repo.listarMidias()).map((m) => m.uriLocal)).toEqual(['file:///2.jpg']);
  });
});

describe('EnviadorDeMidias', () => {
  const montar = async (enviar: (m: MidiaPendente) => Promise<void>, opcoes: { ligada?: () => boolean; aoDesligar?: () => void; quantas?: number } = {}) => {
    const repo = new RepositorioSqlite(fabricaNode(), 'u1', novoId, agora);
    const sessao = await repo.registrarSessaoConcluida(treino('s1'));
    await repo.aplicarResultadosSessoesConcluidas([sessao], [{ id: sessao.id, situacao: 'ACEITO', motivo: null }]);
    const itens: MidiaPendente[] = [];
    for (let i = 0; i < (opcoes.quantas ?? 1); i++) itens.push(await repo.adicionarMidia(midia({ sessaoConcluidaId: sessao.id, uriLocal: `file:///${i}.jpg` })));
    const t0 = Date.parse('2030-01-01T00:00:00.000Z');
    const enviador = new EnviadorDeMidias(repo, enviar, { ligada: opcoes.ligada ?? (() => true), aoDesligar: opcoes.aoDesligar, agora: () => new Date(t0) });
    const estado = async () => (await repo.listarMidias()).map((m) => ({ estado: m.estado, tentativas: m.tentativas, proxima: m.proximaTentativaEm, motivo: m.motivo }));
    return { repo, enviador, itens, estado, t0 };
  };

  it('envia e marca enviada', async () => {
    const enviar = jest.fn(async () => undefined);
    const { enviador, estado } = await montar(enviar, { quantas: 2 });
    expect(await enviador.enviarPendentes()).toBe(2);
    expect(enviar).toHaveBeenCalledTimes(2);
    expect((await estado()).map((e) => e.estado)).toEqual(['enviada', 'enviada']);
    expect(await enviador.enviarPendentes()).toBe(0);
    expect(enviar).toHaveBeenCalledTimes(2);
  });

  it('chave "Concluir treino" desligada: nada é tentado', async () => {
    const enviar = jest.fn(async () => undefined);
    const { enviador, estado } = await montar(enviar, { ligada: () => false });
    expect(await enviador.enviarPendentes()).toBe(0);
    expect(enviar).not.toHaveBeenCalled();
    expect((await estado())[0].estado).toBe('aguardando');
  });

  it.each([404, 405, 501, 503])('rota nova ausente (%s): volta a aguardando com espera maior, não gasta tentativa e para o ciclo', async (status) => {
    const enviar = jest.fn(async () => {
      throw new ErroApi(status, null, 'sem a rota');
    });
    const { enviador, estado, t0 } = await montar(enviar, { quantas: 2 });
    expect(await enviador.enviarPendentes()).toBe(0);
    expect(enviar).toHaveBeenCalledTimes(1);
    const [primeira, segunda] = await estado();
    expect(primeira).toMatchObject({ estado: 'aguardando', tentativas: 0, proxima: new Date(t0 + ESPERA_ROTA_NOVA_MS).toISOString() });
    expect(segunda).toMatchObject({ estado: 'aguardando', proxima: null });
  });

  it('4xx de validação marca falhou sem repetir o texto do servidor, e o próximo item segue', async () => {
    let vez = 0;
    const enviar = jest.fn(async () => {
      if (++vez === 1) throw new ErroApi(422, 'MIDIA_INVALIDA', 'texto do servidor');
    });
    const { enviador, estado } = await montar(enviar, { quantas: 2 });
    expect(await enviador.enviarPendentes()).toBe(1);
    const [a, b] = await estado();
    expect(a.estado).toBe('falhou');
    expect(a.motivo).toBe(MOTIVO_RECUSADA);
    expect(a.motivo).not.toContain('texto do servidor');
    expect(b.estado).toBe('enviada');
  });

  it('erro de rede: espera crescente e para o ciclo; 5xx: espera e o próximo item segue; na 8ª tentativa falhou', async () => {
    const semRede = await montar(async () => {
      throw new ErroApi(0, null, 'sem rede');
    }, { quantas: 2 });
    expect(await semRede.enviador.enviarPendentes()).toBe(0);
    expect((await semRede.estado()).map((e) => [e.estado, e.tentativas])).toEqual([['aguardando', 1], ['aguardando', 0]]);

    const quinhentos = await montar(async () => {
      throw new ErroApi(500, null, 'x');
    }, { quantas: 2 });
    await quinhentos.enviador.enviarPendentes();
    expect((await quinhentos.estado()).map((e) => [e.estado, e.tentativas])).toEqual([['aguardando', 1], ['aguardando', 1]]);

    const ultima = await montar(async () => {
      throw new ErroApi(500, null, 'x');
    });
    await ultima.repo.atualizarMidia(ultima.itens[0].id, { tentativas: TENTATIVAS_MAXIMAS - 1 });
    await ultima.enviador.enviarPendentes();
    expect((await ultima.estado())[0]).toMatchObject({ estado: 'falhou', tentativas: TENTATIVAS_MAXIMAS, motivo: MOTIVO_FALHOU });
  });

  it('arquivo que sumiu falha na hora; reenviar volta a aguardando', async () => {
    const { enviador, repo, itens, estado } = await montar(async () => {
      throw new ErroDeMidia(MOTIVO_SEM_ARQUIVO, true);
    });
    await enviador.enviarPendentes();
    expect((await estado())[0]).toMatchObject({ estado: 'falhou', motivo: MOTIVO_SEM_ARQUIVO });
    expect(await repo.reenviarMidia(itens[0].id)).toBe(true);
    expect((await estado())[0]).toMatchObject({ estado: 'aguardando', tentativas: 0 });
  });

  it('503 RETORNO_INDISPONIVEL avisa a sessão e deixa a mídia aguardando', async () => {
    const aoDesligar = jest.fn();
    const { enviador, estado } = await montar(async () => {
      throw new ErroApi(503, 'RETORNO_INDISPONIVEL', 'desligado');
    }, { aoDesligar });
    await enviador.enviarPendentes();
    expect(aoDesligar).toHaveBeenCalledTimes(1);
    expect((await estado())[0]).toMatchObject({ estado: 'aguardando', tentativas: 0, proxima: null });
  });

  it('uma execução por vez: chamadas juntas dividem o mesmo ciclo', async () => {
    let solta: () => void = () => undefined;
    const enviar = jest.fn(() => new Promise<void>((resolve) => (solta = resolve)));
    const { enviador } = await montar(enviar);
    const a = enviador.enviarPendentes();
    const b = enviador.enviarPendentes();
    expect(a).toBe(b);
    await new Promise((r) => setTimeout(r, 20));
    solta();
    expect(await a).toBe(1);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('o que ficou "enviando" de um app fechado é retomado no primeiro ciclo', async () => {
    const enviar = jest.fn(async () => undefined);
    const { enviador, repo, itens, estado } = await montar(enviar);
    await repo.atualizarMidia(itens[0].id, { estado: 'enviando' });
    expect(await enviador.enviarPendentes()).toBe(1);
    expect((await estado())[0].estado).toBe('enviada');
  });
});

describe('esquema do SQLite', () => {
  it('versão 5 → 6: sessao_concluida ganha nome, início e esforço e as tabelas novas aparecem; a fila antiga continua', async () => {
    const fabrica = fabricaNode();
    const antigo = fabrica.banco('treinos-u5.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table sessao_concluida (
        id text primary key, plano_versao_id text not null, sessao_uid text not null, data text not null, concluida integer not null,
        resultado text, duracao_segundos integer, comentario text, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text,
        unique (plano_versao_id, sessao_uid, data)
      );
      insert into sessao_concluida values ('c-v5', 'v1', 's1', '2026-10-07', 1, 'COMPLETA', 3600, 'antigo', '2026-10-07T12:00:00.000Z', 'LOCAL', null);
      pragma user_version = 5;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u5', novoId, agora);
    expect(await repo.pendentesSessoesConcluidas()).toEqual([
      expect.objectContaining({ id: 'c-v5', comentario: 'antigo', nome: null, inicioEm: null, esforco: null }),
    ]);
    expect(await repo.registrarNota(nota('e1'))).not.toBeNull();
    expect((await repo.adicionarMidia(midia())).estado).toBe('aguardando');
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
    expect(VERSAO_ESQUEMA).toBe(14);
  });
});
