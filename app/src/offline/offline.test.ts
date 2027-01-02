import { ErroApi } from '../api/cliente';
import type { Atualizacao, EtapaRegistrada, LoteResponse, MarcacaoDoDiaEnvio, PreferenciaDeAguaEnvio, PreferenciaDeMarcacaoEnvio, RefeicaoMarcada, RegistroAguaEnvio, RegistroEnvio, RegistroMobilidadeEnvio, RegistroSessaoConcluidaEnvio } from '../api/tipos';
import { lembrarMontagem } from '../dominio/aparelho';
import { comPendencias, type EdicaoDoAparelho, type ResultadoDoAparelho } from '../dominio/aparelhoSincronizado';
import { inicioDaJanelaDeConclusao } from '../dominio/conclusaoDoTreino';
import { chavePasseio } from '../dominio/passeio';
import { chaveDoRascunhoDaSerie } from '../dominio/rascunhoDaSerie';
import { chaveDasPreferencias } from '../dominio/preferencias';
import { chavePrimeirosPassos } from '../dominio/primeirosPassos';
import { emMemoria } from './armazenamento';
import { fabricaNode, type FabricaDeTeste } from './bancoNode.apoioTeste';
import { CHAVE_FILAS_RETIDAS, registrarFilaRetida, varrerFilasRetidas } from './filasRetidas';
import { prepararEsquema, VERSAO_ESQUEMA } from './banco';
import { chaveDoDescarteDoTreino } from '../dominio/treinoEmAndamento';
import { BATIMENTO_E_CALORIAS_LIBERADOS } from '../dominio/registroDeCardio';
import { iniciarTimer, pausarTimer, retomarTimer, segundosFeitos } from '../dominio/cardio';
import type { DorRelatada, RegistroCardio } from '../api/tipos';
import { cardiosLidosDoServidor, cardiosParaDescartar, cardiosParaMoverParaHoje, fundirCardios, serieDoCardio } from './cardiosDoServidor';
import { chaveDoInicioDoTreino, chaveDoRascunhoDaAtualizacao, DIAS_FILA_RETIDA, lerRascunhoDaOcorrencia, RepositorioChaveValor, type DadosCardio, type DadosMobilidade, type DadosRegistro, type DadosSessaoConcluida, type RepositorioLocal } from './repositorioLocal';
import { RepositorioSqlite } from './repositorioSqlite';
import { pacoteParaGuardar, podeGravarNoTreino } from '../dominio/pacoteNoTreino';
import { RECUSA_DE_PASTA_CONCLUIDA, RECUSA_SEM_SERIES } from '../dominio/planoConcluido';
import { MOTIVO_CARDIO_RECUSADO, MOTIVO_MARCACAO_RECUSADA, MOTIVO_MOBILIDADE_FORA_DO_PLANO, Sincronizador } from './sincronizacao';

jest.mock('@react-native-async-storage/async-storage', () =>
  // O mock oficial só existe em CommonJS (fábrica do jest.mock não aceita import).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let ids = 0;
const novoId = () => `id-${++ids}`;
let relogio = Date.parse('2026-10-07T12:00:00Z');
const agora = () => new Date((relogio += 1000));

function serie(serieUid: string, extra: Partial<DadosRegistro> = {}): DadosRegistro {
  return {
    planoVersaoId: 'v1',
    sessaoUid: 's1',
    exercicioUid: 'e1',
    serieUid,
    exercicioId: 'x1',
    trabalho: false,
    data: '2026-10-07',
    carga: 20,
    repeticoes: 8,
    concluida: true,
    observacao: null,
    etapas: null,
    referenciaCarga: null,
    referenciaOrigem: null,
    ...extra,
  };
}

const aceitaTudoMobilidade = async (registros: RegistroMobilidadeEnvio[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});

const aceitaTudo = async (registros: RegistroEnvio[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});

/** As conclusões com a chave ligada (a maioria dos testes); a desligada tem teste próprio. */
const conclusoesLigadas = (enviar: (registros: RegistroSessaoConcluidaEnvio[]) => Promise<LoteResponse>) => ({ enviar, ligada: () => true });

/** Sincronizador que aceita toda a mobilidade: os testes das séries não mexem nela. */
const sincronizadorDe = (repo: RepositorioLocal, enviar: (registros: RegistroEnvio[]) => Promise<LoteResponse>) =>
  new Sincronizador(repo, enviar, aceitaTudoMobilidade);

/**
 * Um "aparelho": cria repositórios por usuário que compartilham o mesmo armazenamento. A mesma bateria roda nas duas
 * implementações (celular = SQLite, web = chave-valor): o contrato é um só.
 */
type Aparelho = (usuarioId: string, relogio?: () => Date) => RepositorioLocal;

const DIA_MS = 86_400_000;

const implementacoes: [string, () => Aparelho][] = [
  [
    'chave-valor (web)',
    () => {
      const kv = emMemoria();
      return (usuarioId, relogioDoTeste = agora) => new RepositorioChaveValor(kv, usuarioId, novoId, relogioDoTeste);
    },
  ],
  [
    'SQLite (celular)',
    () => {
      const fabrica = fabricaNode();
      return (usuarioId, relogioDoTeste = agora) => new RepositorioSqlite(fabrica, usuarioId, novoId, relogioDoTeste);
    },
  ],
];

const pacoteLegivel = (nome: string) =>
  ({ treino: null, marca: { nome }, configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 0.5 } }) as unknown as Parameters<RepositorioLocal['salvarPacote']>[0];

describe.each(implementacoes)('offline do aluno – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  it('descarta pacote antigo sem apagar a fila e permite baixar o formato atual', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('fila'));
    const atual = { treino: { conteudo: { sessoes: [{ uid: 'x', exercicios: [{ uid: 'e', series: [{ uid: 's1', tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: { modo: 'CARGA_TRABALHO' }, esforco: { rir: 0 }, descansoSegundos: null, tecnica: null }] }], grupos: [] }] } }, configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 0.5 } };
    const antigo = JSON.parse(JSON.stringify(atual));
    antigo.treino.conteudo.sessoes[0].exercicios[0].series[0] = { uid: 's1', tipo: 'WS', repsMin: 3, repsMax: 6, intensidade: { modo: 'CARGA_TRABALHO', rir: 0 }, descansoSegundos: null, tecnica: null };
    antigo.treino.conteudo.sessoes[0].exercicios[0].series[0].alvoTexto = 'formato antigo';
    await repo.salvarPacote(antigo);
    expect(await repo.lerPacote()).toBeNull();
    expect(await repo.listar()).toHaveLength(1);
    await repo.salvarPacote(atual as never);
    expect((await repo.lerPacote())?.pacote).toEqual(atual);
  });

  it('pacote recusado por outro motivo de formato deixa a marca "pacoteRecusado" até um pacote válido ser salvo; a fila fica', async () => {
    const repo = aparelho('u1');
    // Nada salvo ainda: não há o que recusar.
    expect(await repo.lerPacote()).toBeNull();
    expect(await repo.lerPacoteRecusado()).toBe(false);
    await repo.registrar(serie('fila'));
    await repo.salvarPacote({ aluno: { nome: 'Fictício' } } as never); // sem a configuração: fora do formato atual
    expect(await repo.lerPacote()).toBeNull();
    expect(await repo.lerPacoteRecusado()).toBe(true);
    // A marca sobrevive a outra leitura (o pacote recusado nem entrou) e ao uso normal do aparelho.
    expect(await repo.lerPacote()).toBeNull();
    expect(await repo.lerPacoteRecusado()).toBe(true);
    expect(await repo.listar()).toHaveLength(1);
    // Um pacote válido salvo limpa a marca.
    const atual = { treino: null, marca: { nome: 'X' }, configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 0.5 } } as unknown as Parameters<RepositorioLocal['salvarPacote']>[0];
    await repo.salvarPacote(atual);
    expect(await repo.lerPacoteRecusado()).toBe(false);
    expect((await repo.lerPacote())?.pacote).toEqual(atual);
    expect(await repo.lerPacoteRecusado()).toBe(false);
    expect(await repo.listar()).toHaveLength(1);
  });

  it('pacote que o app não lê não substitui o que funcionava; o próximo legível limpa a marca e a fila fica', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('fila'));
    await repo.salvarPacote(pacoteLegivel('antes'));
    await repo.salvarPacote({ ...pacoteLegivel('novo'), configuracao: undefined } as never);
    expect((await repo.lerPacote())?.pacote).toEqual(pacoteLegivel('antes'));
    expect(await repo.lerPacoteRecusado()).toBe(true);
    expect((await repo.listar()).map((r) => r.serieUid)).toEqual(['fila']);
    await repo.salvarPacote(pacoteLegivel('depois'));
    expect((await repo.lerPacote())?.pacote).toEqual(pacoteLegivel('depois'));
    expect(await repo.lerPacoteRecusado()).toBe(false);
  });

  it('a marca do pacote recusado é de cada aluno e sai junto com o resto ao sair da conta', async () => {
    const ana = aparelho('u1');
    const bia = aparelho('u2');
    await ana.salvarPacote({ aluno: { nome: 'Fictício' } } as never);
    expect(await ana.lerPacote()).toBeNull();
    expect(await ana.lerPacoteRecusado()).toBe(true);
    expect(await bia.lerPacoteRecusado()).toBe(false);
    await ana.apagarTudo();
    expect(await aparelho('u1').lerPacoteRecusado()).toBe(false);
  });

  it('etapas da série (Cluster, Rest-pause) persistem ao reabrir, são trocadas inteiras e vão no envio (T18)', async () => {
    const etapas: EtapaRegistrada[] = [
      { posicao: 1, repeticoes: 4, carga: 40, situacao: 'FEITA' },
      { posicao: 2, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' },
    ];
    const repo = aparelho('u1');
    await repo.registrar(serie('cl', { etapas, referenciaCarga: 40, referenciaOrigem: 'BASE_DO_DIA', concluida: false, carga: 40, repeticoes: null }));
    await repo.fechar();
    const reaberto = aparelho('u1');
    expect((await reaberto.listar())[0]).toMatchObject({ etapas, referenciaCarga: 40, referenciaOrigem: 'BASE_DO_DIA', concluida: false, repeticoes: null });
    // A lista é trocada inteira (desfazer uma etapa tira a etapa), sem fundir com a anterior e sem duplicar a série.
    await reaberto.registrar(serie('cl', { etapas: [etapas[0]], referenciaCarga: 40, referenciaOrigem: 'BASE_DO_DIA', concluida: false }));
    const lista = await reaberto.listar();
    expect(lista).toHaveLength(1);
    expect(lista[0].etapas).toEqual([etapas[0]]);
    const enviados: RegistroEnvio[] = [];
    const sync = sincronizadorDe(reaberto, async (r) => {
      enviados.push(...r);
      return aceitaTudo(r);
    });
    await sync.sincronizar();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ etapas: [etapas[0]], referenciaCarga: 40, referenciaOrigem: 'BASE_DO_DIA' });
    // Série sem etapas vai com a lista nula.
    await reaberto.registrar(serie('ws'));
    await sync.sincronizar();
    expect(enviados[1]).toMatchObject({ serieUid: 'ws', etapas: null, referenciaCarga: null, referenciaOrigem: null });
  });

  it('troca do dia: o exercicioId da série (principal ou alternativa) vai no envio e trocar antes de enviar atualiza a mesma linha', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('s1', { exercicioId: 'x1', concluida: false }));
    // Trocou antes de marcar: é o mesmo registro (mesma série e dia) com o exercício da alternativa, sem duplicar.
    await repo.registrar(serie('s1', { exercicioId: 'alt1' }));
    await repo.registrar(serie('s2', { exercicioId: 'alt1' }));
    await repo.fechar();
    const reaberto = aparelho('u1');
    const lista = await reaberto.listar();
    expect(lista.map((r) => [r.serieUid, r.exercicioId])).toEqual([['s1', 'alt1'], ['s2', 'alt1']]);
    const enviados: RegistroEnvio[] = [];
    await sincronizadorDe(reaberto, async (r) => {
      enviados.push(...r);
      return aceitaTudo(r);
    }).sincronizar();
    expect(enviados.map((r) => r.exercicioId)).toEqual(['alt1', 'alt1']);
    // Registro sem exercício da biblioteca vai com nulo (= o principal).
    await reaberto.registrar(serie('s3', { exercicioId: null }));
    await sincronizadorDe(reaberto, async (r) => {
      enviados.push(...r);
      return aceitaTudo(r);
    }).sincronizar();
    expect(enviados[2]).toMatchObject({ serieUid: 's3', exercicioId: null });
  });

  it('série em placas: persiste ao reabrir, vai no envio e volta a kg ao regravar sem placas', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('p1', { carga: 30, placas: 6, pesoDaPlacaKg: 5 }));
    // Placas sem peso contam o padrão (5 kg); série com etapas ou sem exercício da biblioteca não guarda placas (D7).
    await repo.registrar(serie('p2', { carga: 15, placas: 3 }));
    await repo.registrar(serie('p3', { placas: 4, pesoDaPlacaKg: 5, etapas: [] }));
    await repo.registrar(serie('p4', { placas: 4, pesoDaPlacaKg: 5, exercicioId: null }));
    // Carga que não bate com placas × peso (o servidor recusaria): grava em kg.
    await repo.registrar(serie('p5', { carga: 25, placas: 6, pesoDaPlacaKg: 5 }));
    await repo.fechar();
    const reaberto = aparelho('u1');
    const porSerie = Object.fromEntries((await reaberto.listar()).map((r) => [r.serieUid, [r.carga, r.placas, r.pesoDaPlacaKg]]));
    expect(porSerie).toEqual({ p1: [30, 6, 5], p2: [15, 3, 5], p3: [20, null, null], p4: [20, null, null], p5: [25, null, null] });
    const enviados: RegistroEnvio[] = [];
    const sync = sincronizadorDe(reaberto, async (r) => {
      enviados.push(...r);
      return aceitaTudo(r);
    });
    await sync.sincronizar();
    expect(enviados.find((r) => r.serieUid === 'p1')).toMatchObject({ carga: 30, placas: 6, pesoDaPlacaKg: 5 });
    // Voltou a kg: a mesma linha (mesmo id), sem placas, e vai de novo.
    await reaberto.registrar(serie('p1', { carga: 32.5 }));
    const p1 = (await reaberto.listar()).filter((r) => r.serieUid === 'p1');
    expect(p1).toHaveLength(1);
    expect(p1[0]).toMatchObject({ id: enviados.find((r) => r.serieUid === 'p1')?.id, carga: 32.5, placas: null, pesoDaPlacaKg: null });
    await sync.sincronizar();
    expect(enviados.at(-1)).toMatchObject({ serieUid: 'p1', carga: 32.5, placas: null, pesoDaPlacaKg: null });
  });

  it('escolha de placas por exercício: guardada por aluno, sai ao sair da conta', async () => {
    const ana = aparelho('u1');
    const salvas = { porExercicio: { x1: { emPlacas: true, pesoDaPlacaKg: 7.5, alteradoEm: '2026-10-07T12:00:00.000Z' } }, pendentes: [{ exercicioId: 'x1', emPlacas: true, alteradoEm: '2026-10-07T12:00:00.000Z' }] };
    expect(await ana.lerPlacas()).toBeNull();
    await ana.salvarPlacas(salvas);
    await ana.fechar();
    expect(await aparelho('u1').lerPlacas()).toEqual(salvas);
    expect(await aparelho('u2').lerPlacas()).toBeNull();
    await aparelho('u1').apagarTudo();
    expect(await aparelho('u1').lerPlacas()).toBeNull();
  });

  it('rascunho da atualização persiste por pasta, fica isolado e some ao enviar ou sair', async () => {
    const repo = aparelho('u1');
    const salvo = {questionarioVersaoId:'v-uuid-1',respostas:{peso:80.5,sono:7,dor:false,extras:['a','b']}};
    await repo.salvarRascunhoAtualizacao('p1',salvo);
    expect(await aparelho('u2').lerRascunhoAtualizacao('p1')).toBeNull();
    expect(await repo.lerRascunhoAtualizacao('p2')).toBeNull();
    await repo.fechar();
    expect(await aparelho('u1').lerRascunhoAtualizacao('p1')).toEqual(salvo);
    await repo.apagarRascunhoAtualizacao('p1');
    expect(await repo.lerRascunhoAtualizacao('p1')).toBeNull();
    await repo.salvarRascunhoAtualizacao('p2',salvo);
    await repo.apagarTudo();
    await repo.salvarRascunhoAtualizacao('p1',salvo);
    expect(await aparelho('u1').lerRascunhoAtualizacao('p1')).toBeNull();
    expect(await aparelho('u1').lerRascunhoAtualizacao('p2')).toBeNull();
  });

  it('rascunho da ocorrência: chave pelo id; o guardado pela pasta (app antes da V153) passa intacto para a principal', async () => {
    const repo = aparelho('u1');
    const digitado = {questionarioVersaoId:'v-uuid-1',respostas:{peso:80.5,sono:7},fotosLocais:{fotos:['f1.jpg']}};
    // A principal é a atualização do painel, a cópia salva (aqui uma semanal, não a do fim).
    const principal = (id: string, pastaId: string) => repo.salvarAtualizacao({id,pastaId} as Atualizacao);
    expect(chaveDoRascunhoDaAtualizacao({id:'a-fim',pastaId:'p1'})).toBe('a-fim');
    expect(chaveDoRascunhoDaAtualizacao({id:null,pastaId:'p1'})).toBe('p1');
    await principal('a-semanal','p1');
    await repo.salvarRascunhoAtualizacao('p1',digitado);
    // Outra ocorrência da mesma pasta (o fim, aberto pelo id) não herda o rascunho da principal.
    expect(await lerRascunhoDaOcorrencia(repo,{id:'a-fim',pastaId:'p1'})).toBeNull();
    expect(await repo.lerRascunhoAtualizacao('p1')).toEqual(digitado);
    expect(await lerRascunhoDaOcorrencia(repo,{id:'a-semanal',pastaId:'p1'})).toEqual(digitado);
    expect(await repo.lerRascunhoAtualizacao('a-semanal')).toEqual(digitado);
    expect(await repo.lerRascunhoAtualizacao('p1')).toBeNull();
    // Já no id: lê de lá, sem olhar a pasta.
    await repo.salvarRascunhoAtualizacao('p1',{questionarioVersaoId:'v-velho',respostas:{}});
    expect(await lerRascunhoDaOcorrencia(repo,{id:'a-semanal',pastaId:'p1'})).toEqual(digitado);
    // Principal de outra pasta: o rascunho da pasta antiga fica onde está.
    await principal('a-p2','p2');
    expect(await lerRascunhoDaOcorrencia(repo,{id:'a-fim',pastaId:'p1'})).toBeNull();
    // Cópia salva antes da V153 (sem id): a pasta, como antes.
    expect(await lerRascunhoDaOcorrencia(repo,{id:null,pastaId:'p1'})).toEqual({questionarioVersaoId:'v-velho',respostas:{}});
  });

  it('rascunho da anamnese persiste por anamnese, fica isolado, separado do da atualização, e some ao sair', async () => {
    const repo = aparelho('u1');
    const salvo = {questionarioVersaoId:'v-anamnese',respostas:{pratica:true,qual:'Texto fictício'},fotosLocais:{fotos:['f1.jpg']}};
    await repo.salvarRascunhoAnamnese('a1',salvo);
    expect(await aparelho('u2').lerRascunhoAnamnese('a1')).toBeNull();
    expect(await repo.lerRascunhoAtualizacao('a1')).toBeNull();
    await repo.fechar();
    expect(await aparelho('u1').lerRascunhoAnamnese('a1')).toEqual(salvo);
    await repo.apagarRascunhoAnamnese('a1');
    expect(await repo.lerRascunhoAnamnese('a1')).toBeNull();
    await repo.salvarRascunhoAnamnese('a2',salvo);
    await repo.apagarTudo();
    expect(await aparelho('u1').lerRascunhoAnamnese('a2')).toBeNull();
  });

  it('histórico da semana fica isolado, sobrevive à reabertura e sai ao desconectar a conta', async () => {
    const repo = aparelho('u1');
    const salvo = {inicio:'2026-10-05',dias:[{data:'2026-10-05',sessoes:[]}]};
    await repo.salvarHistoricoSemana(salvo);
    expect(await aparelho('u2').lerHistoricoSemana()).toBeNull();
    expect(await aparelho('u1').lerHistoricoSemana()).toEqual(salvo);
    await repo.apagarTudo();
    await repo.salvarHistoricoSemana(salvo);
    expect(await aparelho('u1').lerHistoricoSemana()).toBeNull();
  });

  it('registrar de novo a mesma série no mesmo dia mantém o id e atualiza', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrar(serie('x'));
    const b = await repo.registrar(serie('x', { carga: 22.5 }));
    expect(b.id).toBe(a.id);
    expect(await repo.listar()).toHaveLength(1);
    expect((await repo.listar())[0].carga).toBe(22.5);
    expect(b.alteradoEm > a.alteradoEm).toBe(true);
  });

  it('envio repetido não duplica: o mesmo id vai de novo', async () => {
    const repo = aparelho('u1');
    const enviados: string[] = [];
    const sync = sincronizadorDe(repo, async (r) => {
      enviados.push(...r.map((x) => x.id));
      return aceitaTudo(r);
    });
    const a = await repo.registrar(serie('x'));
    await sync.sincronizar();
    await repo.registrar(serie('x', { repeticoes: 9 }));
    await sync.sincronizar();
    expect(enviados).toEqual([a.id, a.id]);
    expect((await repo.listar()).map((r) => r.situacao)).toEqual(['ENVIADO']);
  });

  it('registro alterado durante o envio continua pendente', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x'));
    const sync = sincronizadorDe(repo, async (r) => {
      await repo.registrar(serie('x', { carga: 25 }));
      return aceitaTudo(r);
    });
    await sync.sincronizar();
    const [r] = await repo.listar();
    expect(r.carga).toBe(25);
    expect(r.situacao).toBe('LOCAL');
  });

  it('RECUSADO vira FALHOU com motivo, e "tentar de novo" volta para a fila', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x'));
    const sync = sincronizadorDe(repo, async (r) => ({
      resultados: r.map((x) => ({ id: x.id, situacao: 'RECUSADO' as const, motivo: 'Data fora do período aceito.' })),
    }));
    await sync.sincronizar();
    const [r] = await repo.listar();
    expect(r.situacao).toBe('FALHOU');
    expect(r.motivo).toBe('Data fora do período aceito.');
    expect(await repo.reenviarFalhas()).toBe(1);
    expect((await repo.pendentes()).length).toBe(1);
  });

  it('falha de rede mantém LOCAL', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x'));
    const sync = sincronizadorDe(repo, async () => {
      throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect((await repo.listar())[0].situacao).toBe('LOCAL');
  });

  it('trava do contrato (403 CONTRATO_PENDENTE) mantém LOCAL e tenta de novo, sem virar erro do lote (D19)', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x'));
    let travado = true;
    const sync = sincronizadorDe(repo, async (registros) => {
      if (travado) throw new ErroApi(403, 'CONTRATO_PENDENTE', 'Assine o contrato para continuar.');
      return aceitaTudo(registros);
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    const [r] = await repo.listar();
    expect(r.situacao).toBe('LOCAL');
    expect(r.motivo ?? null).toBeNull();
    travado = false;
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect((await repo.listar())[0].situacao).toBe('ENVIADO');
  });

  it('dois alunos no mesmo aparelho não se misturam, e sair apaga só o de quem saiu', async () => {
    const ana = aparelho('ana');
    const bia = aparelho('bia');
    await ana.registrar(serie('x'));
    expect(await bia.listar()).toEqual([]);
    await bia.registrar(serie('y'));
    await ana.apagarTudo();
    expect(await ana.listar()).toEqual([]);
    expect(await bia.listar()).toHaveLength(1);
  });

  it('uma sincronização por vez', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x'));
    let chamadas = 0;
    const sync = sincronizadorDe(repo, async (r) => {
      chamadas++;
      return aceitaTudo(r);
    });
    await Promise.all([sync.sincronizar(), sync.sincronizar()]);
    expect(chamadas).toBe(1);
  });

  it('pacote, dieta e carga de trabalho voltam iguais', async () => {
    const repo = aparelho('u1');
    const pacote = { treino: null, marca: { nome: 'X' }, configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 0.5 } } as unknown as Parameters<RepositorioLocal['salvarPacote']>[0];
    await repo.salvarPacote(pacote);
    expect((await repo.lerPacote())?.pacote).toEqual(pacote);
    expect(await repo.lerDieta()).toBeNull();
    expect(await repo.salvarCargaDeTrabalho('e1', '2026-10-07', 30)).toEqual({ 'e1|2026-10-07': 30 });
    await repo.salvarCargaDeTrabalho('e1', '2026-10-08', 32.5);
    expect(await repo.salvarCargaDeTrabalho('e1', '2026-10-07', null)).toEqual({ 'e1|2026-10-08': 32.5 });
    expect(await repo.lerCargasDeTrabalho()).toEqual({ 'e1|2026-10-08': 32.5 });
  });

  it('mobilidade volta igual, não se mistura entre alunos e some quando o aluno sai da conta', async () => {
    const versao = {
      id: 'v1', planoId: 'p1', numero: 2, titulo: 'Mobilidade', inicio: '2026-10-01', fim: '2026-10-14', publicadoEm: '2026-10-01T10:00:00Z',
      conteudo: { orientacoes: null, secoes: [{ uid: 's1', titulo: 'Alongamentos', itens: [{ uid: 'i1', nome: 'Gato e vaca', prescricao: null, videoUrl: 'https://youtu.be/x' }] }] },
    };
    const ana = aparelho('ana');
    expect(await ana.lerMobilidade()).toBeNull();
    await ana.salvarMobilidade(versao);
    expect(await ana.lerMobilidade()).toEqual(versao);
    expect(await aparelho('bia').lerMobilidade()).toBeNull();
    await ana.apagarTudo();
    expect(await aparelho('ana').lerMobilidade()).toBeNull();
    await ana.salvarMobilidade(null);
    expect(await aparelho('ana').lerMobilidade()).toBeNull();
  });

  it('lista de compras volta igual, não se mistura entre alunos e some quando o aluno sai da conta', async () => {
    const lista = {
      versaoId: 'd1', periodo: 'duasSemanas' as const, escolhas: { almoco: 'b' },
      periodos: { duasSemanas: { comprados: ['a:arroz:g', 'avulso:x1'], ajustes: { 'a:arroz:g': { quantidade: '1', unidade: 'pacote' } }, avulsos: [{ id: 'x1', nome: 'Café', quantidade: null, unidade: null }] } },
    };
    const ana = aparelho('ana');
    expect(await ana.lerListaDeCompras()).toBeNull();
    await ana.salvarListaDeCompras(lista);
    expect(await ana.lerListaDeCompras()).toEqual(lista);
    expect(await aparelho('bia').lerListaDeCompras()).toBeNull();
    await ana.apagarTudo();
    expect(await aparelho('ana').lerListaDeCompras()).toBeNull();
  });

  it('demonstrações voltam iguais, não se misturam entre alunos e somem quando o aluno sai da conta', async () => {
    const lista = [
      { exercicioId: 'e1', imagens: ['Air_Bike/0.jpg', 'Air_Bike/1.jpg'], imagemPropriaEm: null },
      { exercicioId: 'e2', imagens: [], imagemPropriaEm: '2026-10-20T12:00:00Z' },
    ];
    const ana = aparelho('ana');
    expect(await ana.lerDemonstracoes()).toEqual([]);
    await ana.salvarDemonstracoes(lista);
    expect(await ana.lerDemonstracoes()).toEqual(lista);
    expect(await aparelho('bia').lerDemonstracoes()).toEqual([]);
    await ana.apagarTudo();
    expect(await aparelho('ana').lerDemonstracoes()).toEqual([]);
  });

  it('valores voltam com o tipo certo (carga decimal, repetições vazias, booleanos)', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x', { carga: 25.5, repeticoes: null, trabalho: true, concluida: false }));
    const [r] = await repo.listar();
    expect(r).toMatchObject({ carga: 25.5, repeticoes: null, trabalho: true, concluida: false, observacao: null });
  });

  it('pendentes vêm do mais antigo para o mais novo, até o limite', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('a'));
    await repo.registrar(serie('b'));
    await repo.registrar(serie('c'));
    await repo.registrar(serie('a', { carga: 21 }));
    expect((await repo.pendentes(2)).map((r) => r.serieUid)).toEqual(['b', 'c']);
    expect((await repo.listar()).map((r) => r.serieUid)).toEqual(['a', 'b', 'c']);
  });

  it('enviados há mais de 60 dias saem do aparelho; pendentes antigos ficam', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('velho', { data: '2026-07-01' }));
    await repo.registrar(serie('pendente', { data: '2026-07-01' }));
    await repo.registrar(serie('novo'));
    const [velho, , novo] = await repo.listar();
    await repo.aplicarResultados(
      [velho, novo],
      [velho, novo].map((r) => ({ id: r.id, situacao: 'ACEITO' as const, motivo: null })),
    );
    expect((await repo.listar()).map((r) => [r.serieUid, r.situacao])).toEqual([
      ['pendente', 'LOCAL'],
      ['novo', 'ENVIADO'],
    ]);
  });

  it('depois de sair da conta não grava mais nada', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('x'));
    await repo.apagarTudo();
    await repo.registrar(serie('y'));
    await repo.salvarCargaDeTrabalho('e1', '2026-10-07', 30);
    await repo.salvarRascunhoDeSerie('2026-10-07|v1|e1|x1|k', { carga: 30 }, '2026-10-07T12:00:00.000Z');
    expect(await repo.listar()).toEqual([]);
    expect(await repo.lerCargasDeTrabalho()).toEqual({});
    expect(await repo.lerRascunhosDeSerie()).toEqual({});
  });

  describe('rascunho da série (antes do ✓)', () => {
    const HOJE = '2026-10-07';
    const EM = '2026-10-07T12:00:00.000Z';
    const ref = { planoVersaoId: 'v1', exercicioUid: 'e1', exercicioId: 'x1', serieUid: 's1', data: HOJE };

    it('guarda a cada mudança, sobrevive a fechar o app e nunca entra na fila de envio', async () => {
      const repo = aparelho('u1');
      const chave = chaveDoRascunhoDaSerie(ref);
      await repo.salvarRascunhoDeSerie(chave, { carga: 90 }, EM);
      expect(await repo.salvarRascunhoDeSerie(chave, { repeticoes: 7 }, EM)).toEqual({ [chave]: { carga: 90, repeticoes: 7, em: EM } });
      await repo.fechar();
      const depois = aparelho('u1');
      expect(await depois.lerRascunhosDeSerie()).toEqual({ [chave]: { carga: 90, repeticoes: 7, em: EM } });
      expect(await depois.listar()).toEqual([]);
      expect(await depois.pendentes()).toEqual([]);
    });

    it('é do aluno: outro usuário no mesmo aparelho não vê', async () => {
      const chave = chaveDoRascunhoDaSerie(ref);
      await aparelho('u1').salvarRascunhoDeSerie(chave, { carga: 90 }, EM);
      expect(await aparelho('u2').lerRascunhosDeSerie()).toEqual({});
    });

    it('apaga quando os campos ficam vazios; na virada do dia fica (28/12)', async () => {
      const repo = aparelho('u1');
      const chave = chaveDoRascunhoDaSerie(ref);
      await repo.salvarRascunhoDeSerie(chave, { carga: 90, repeticoes: 7 }, EM);
      expect(await repo.salvarRascunhoDeSerie(chave, { carga: null, repeticoes: null }, EM)).toEqual({});
      await repo.salvarRascunhoDeSerie(chave, { carga: 90 }, EM);
      const doisDiasDepois = aparelho('u1', () => new Date('2026-10-09T12:00:00Z'));
      expect(await doisDiasDepois.lerRascunhosDeSerie()).toEqual({ [chave]: { carga: 90, repeticoes: null, em: EM } });
    });

    it('o ✓ (registrar) tira o rascunho da série e deixa o das outras', async () => {
      const repo = aparelho('u1');
      const doS1 = chaveDoRascunhoDaSerie(ref);
      const doS2 = chaveDoRascunhoDaSerie({ ...ref, serieUid: 's2' });
      await repo.salvarRascunhoDeSerie(doS1, { carga: 90, repeticoes: 7 }, EM);
      await repo.salvarRascunhoDeSerie(doS2, { carga: 80 }, EM);
      await repo.registrar(serie('s1', { data: HOJE, carga: 90, repeticoes: 7 }));
      expect(Object.keys(await repo.lerRascunhosDeSerie())).toEqual([doS2]);
      expect(await repo.pendentes()).toHaveLength(1);
    });

    it('sair da conta apaga o rascunho', async () => {
      const repo = aparelho('u1');
      await repo.salvarRascunhoDeSerie(chaveDoRascunhoDaSerie(ref), { carga: 90 }, EM);
      await repo.apagarTudo();
      expect(await aparelho('u1').lerRascunhosDeSerie()).toEqual({});
    });

    it('sessão recusada guarda a série da fila e o digitado (28/12)', async () => {
      const repo = aparelho('u1');
      await repo.registrar(serie('fila'));
      await repo.salvarRascunhoDeSerie(chaveDoRascunhoDaSerie(ref), { carga: 90 }, EM);
      expect(await repo.reterSoAFila()).toBe(2);
      const depois = aparelho('u1');
      expect(Object.keys(await depois.lerRascunhosDeSerie())).toEqual([chaveDoRascunhoDaSerie(ref)]);
      expect((await depois.listar()).map((r) => r.serieUid)).toEqual(['fila']);
    });

    describe('registrarPreenchida: o digitado vira registro uma vez só', () => {
      const chave = chaveDoRascunhoDaSerie(ref);
      const dados = serie('s1', { data: HOJE, carga: 90, repeticoes: 7 });

      it('troca o rascunho pelo registro na fila; a segunda chamada (fundo e pagehide juntos) não faz nada', async () => {
        const repo = aparelho('u1');
        await repo.salvarRascunhoDeSerie(chave, { carga: 90, repeticoes: 7 }, EM);
        const [a, b] = await Promise.all([repo.registrarPreenchida(dados, { chave, em: EM }), repo.registrarPreenchida(dados, { chave, em: EM })]);
        expect(a).toMatchObject({ carga: 90, repeticoes: 7, concluida: true, situacao: 'LOCAL' });
        expect(b).toBeNull();
        expect(await repo.pendentes()).toHaveLength(1);
        expect(await repo.lerRascunhosDeSerie()).toEqual({});
      });

      it('digitou de novo no meio: não grava o valor velho e mantém o novo', async () => {
        const repo = aparelho('u1');
        await repo.salvarRascunhoDeSerie(chave, { carga: 90, repeticoes: 7 }, EM);
        await repo.salvarRascunhoDeSerie(chave, { repeticoes: 8 }, '2026-10-07T12:00:01.000Z');
        expect(await repo.registrarPreenchida(dados, { chave, em: EM })).toBeNull();
        expect(await repo.pendentes()).toEqual([]);
        expect((await repo.lerRascunhosDeSerie())[chave]).toMatchObject({ carga: 90, repeticoes: 8 });
      });

      it('salvo dias depois leva o instante da digitação: o registro mais novo de outro aparelho ganha no servidor', async () => {
        const repo = aparelho('u1', () => new Date('2026-10-09T12:00:00Z'));
        await repo.salvarRascunhoDeSerie(chave, { carga: 90, repeticoes: 7 }, EM);
        expect((await repo.registrarPreenchida(dados, { chave, em: EM }))?.alteradoEm).toBe(EM);
      });
    });

    describe('desfazerMarcacao: só volta o que a ação gravou e ninguém mexeu', () => {
      const dados = serie('s1', { data: HOJE, carga: 40, repeticoes: 10 });

      it('desmarca a intacta, mesmo já enviada, com o mesmo id e de volta à fila', async () => {
        const repo = aparelho('u1');
        const gravado = await repo.registrar(dados);
        await repo.aplicarResultados([gravado], [{ id: gravado.id, situacao: 'ACEITO', motivo: null }]);
        expect(await repo.desfazerMarcacao(gravado)).toMatchObject({ id: gravado.id, carga: 40, repeticoes: 10, concluida: false, situacao: 'LOCAL' });
        expect(await repo.pendentes()).toHaveLength(1);
        // Segundo toque: o registro já não é o da ação.
        expect(await repo.desfazerMarcacao(gravado)).toBeNull();
      });

      it('corrigida depois: fica o valor novo', async () => {
        const repo = aparelho('u1');
        const gravado = await repo.registrar(dados);
        await repo.registrar({ ...dados, repeticoes: 12 });
        expect(await repo.desfazerMarcacao(gravado)).toBeNull();
        expect((await repo.listar())[0]).toMatchObject({ repeticoes: 12, concluida: true });
      });

      it('digitado depois na série: o rascunho fica e o registro não muda', async () => {
        const repo = aparelho('u1');
        const gravado = await repo.registrar(dados);
        // A digitação entra na fila antes do "Desfazer".
        const [, desfeito] = await Promise.all([repo.salvarRascunhoDeSerie(chaveDoRascunhoDaSerie(ref), { carga: 50, repeticoes: 8 }, EM), repo.desfazerMarcacao(gravado)]);
        expect(desfeito).toBeNull();
        expect((await repo.lerRascunhosDeSerie())[chaveDoRascunhoDaSerie(ref)]).toMatchObject({ carga: 50, repeticoes: 8 });
        expect((await repo.listar())[0]).toMatchObject({ carga: 40, concluida: true });
      });
    });
  });

  describe('sessão recusada pelo servidor: guarda só a fila de envio', () => {
    const instante = (t0: number, ms: number) => () => new Date(t0 + ms);

    /** Um aluno com tudo no aparelho: 2 registros na fila, 1 enviado, 1 recusado, plano, dieta, cargas e rascunho. */
    async function encher(repo: RepositorioLocal) {
      await repo.registrar(serie('fila-1'));
      await repo.registrar(serie('fila-2', { carga: 35, repeticoes: 6, observacao: 'pesado' }));
      await repo.registrar(serie('enviada'));
      await repo.registrar(serie('recusada'));
      const todos = await repo.listar();
      const [, , enviada, recusada] = todos;
      await repo.aplicarResultados(
        [enviada, recusada],
        [
          { id: enviada.id, situacao: 'ACEITO', motivo: null },
          { id: recusada.id, situacao: 'RECUSADO', motivo: 'Versão inexistente.' },
        ],
      );
      await repo.salvarPacote(pacoteLegivel('Fictício'));
      await repo.salvarDieta({ id: 'd1' } as never);
      await repo.salvarMobilidade({ id: 'm1' } as never);
      await repo.salvarListaDeCompras({ versaoId: 'd1', periodo: 'semana', escolhas: {}, periodos: {} });
      await repo.salvarDemonstracoes([{ exercicioId: 'e1', imagens: ['A/0.jpg'], imagemPropriaEm: null }]);
      await repo.salvarCargaDeTrabalho('e1', '2026-10-07', 30);
      await repo.salvarRascunhoAtualizacao('p1', { questionarioVersaoId: 'q1', respostas: { peso: 80 } });
      await repo.salvarRascunhoDeSerie('2026-10-07|v1|e1|x1|r1', { carga: 50, repeticoes: 8 }, '2026-10-07T12:00:00.000Z');
      await repo.salvarHistoricoSemana({ inicio: '2026-10-05', dias: [] });
      return todos;
    }

    it('apaga plano, dieta, mobilidade e o resto, e fica só com os registros não enviados e o digitado', async () => {
      const repo = aparelho('u1');
      const [fila1, fila2] = await encher(repo);
      expect(await repo.reterSoAFila()).toBe(4);

      const depois = aparelho('u1');
      expect(await depois.lerPacote()).toBeNull();
      expect(await depois.lerDieta()).toBeNull();
      expect(await depois.lerMobilidade()).toBeNull();
      expect(await depois.lerListaDeCompras()).toBeNull();
      expect(await depois.lerDemonstracoes()).toEqual([]);
      expect(await depois.lerAtualizacao()).toBeNull();
      expect(await depois.lerRascunhoAtualizacao('p1')).toBeNull();
      expect(await depois.lerHistoricoSemana()).toBeNull();
      expect(await depois.lerCargasDeTrabalho()).toEqual({});
      // 28/12: o digitado e a série recusada (com o motivo) não somem calados.
      expect(Object.keys(await depois.lerRascunhosDeSerie())).toEqual(['2026-10-07|v1|e1|x1|r1']);
      expect((await depois.listar()).map((r) => [r.serieUid, r.situacao])).toEqual([['fila-1', 'LOCAL'], ['fila-2', 'LOCAL'], ['recusada', 'FALHOU']]);
      // Os dois da fila voltam iguais (mesmo id, para o servidor reconhecer o reenvio); o enviado se foi.
      expect((await depois.listar()).slice(0, 2)).toEqual([fila1, fila2]);
      expect((await depois.pendentes()).map((r) => r.id)).toEqual([fila1.id, fila2.id]);
    });

    it('depois da recusa o repositório antigo não grava mais nada', async () => {
      const repo = aparelho('u1');
      await encher(repo);
      await repo.reterSoAFila();
      await repo.registrar(serie('tarde'));
      await repo.salvarPacote(pacoteLegivel('Fictício'));
      await repo.salvarCargaDeTrabalho('e1', '2026-10-07', 99);
      const depois = aparelho('u1');
      expect((await depois.listar()).map((r) => r.serieUid)).toEqual(['fila-1', 'fila-2', 'recusada']);
      expect(await depois.lerPacote()).toBeNull();
      expect(await depois.lerCargasDeTrabalho()).toEqual({});
    });

    it('sem nada na fila apaga tudo, como sair', async () => {
      const repo = aparelho('u1');
      await repo.registrar(serie('x'));
      const [x] = await repo.listar();
      await repo.aplicarResultados([x], [{ id: x.id, situacao: 'ACEITO', motivo: null }]);
      await repo.salvarPacote(pacoteLegivel('Fictício'));
      expect(await repo.reterSoAFila()).toBe(0);
      const depois = aparelho('u1');
      expect(await depois.listar()).toEqual([]);
      expect(await depois.lerPacote()).toBeNull();
      expect(await depois.descartarFilaRetidaVencida()).toBe('nenhuma');
    });

    it('o mesmo usuário que entra de novo envia a fila, e reenviar não duplica', async () => {
      const repo = aparelho('u1');
      const [fila1, fila2] = await encher(repo);
      await repo.reterSoAFila();

      const volta = aparelho('u1');
      expect(await volta.descartarFilaRetidaVencida()).toBe('retida');
      expect(await volta.retomarFilaRetida()).toBe(true);
      expect(await volta.retomarFilaRetida()).toBe(false);

      const enviados: RegistroEnvio[] = [];
      const sincronizador = sincronizadorDe(volta, async (registros) => {
        enviados.push(...registros);
        return aceitaTudo(registros);
      });
      expect(await sincronizador.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
      // O servidor é idempotente por id: o envio leva os mesmos ids que o aparelho já tinha antes da recusa.
      expect(enviados.map((e) => e.id)).toEqual([fila1.id, fila2.id]);
      expect(enviados[1]).toMatchObject({ carga: 35, repeticoes: 6, observacao: 'pesado', concluida: true });
      expect((await volta.listar()).map((r) => r.situacao)).toEqual(['ENVIADO', 'ENVIADO', 'FALHOU']);
      expect(await volta.pendentes()).toEqual([]);
      // Marca tirada: nada mais a descartar por prazo.
      expect(await aparelho('u1').descartarFilaRetidaVencida()).toBe('nenhuma');
    });

    it('outro usuário no aparelho não vê nem envia a fila do primeiro', async () => {
      const ana = aparelho('ana');
      await ana.registrar(serie('da-ana'));
      await ana.registrar(serie('da-ana-2'));
      await ana.reterSoAFila();

      const bia = aparelho('bia');
      await bia.descartarFilaRetidaVencida();
      await bia.retomarFilaRetida();
      expect(await bia.listar()).toEqual([]);
      expect(await bia.pendentes()).toEqual([]);
      const enviar = jest.fn(aceitaTudo);
      expect(await sincronizadorDe(bia, enviar).sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
      expect(enviar).not.toHaveBeenCalled();

      // A fila da Ana continua separada e retida, mesmo depois de a Bia registrar e enviar.
      await bia.registrar(serie('da-bia'));
      await sincronizadorDe(bia, enviar).sincronizar();
      expect(enviar.mock.calls.flatMap(([lote]) => lote.map((r) => r.serieUid))).toEqual(['da-bia']);
      const anaDepois = aparelho('ana');
      expect(await anaDepois.descartarFilaRetidaVencida()).toBe('retida');
      expect((await anaDepois.listar()).map((r) => r.serieUid)).toEqual(['da-ana', 'da-ana-2']);
    });

    it(`a fila vence em ${DIAS_FILA_RETIDA} dias e some inteira; o repositório segue usável`, async () => {
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      const repo = aparelho('u1', instante(t0, 0));
      await encher(repo);
      await repo.adicionarMidia({ sessaoConcluidaId: 's1', tipo: 'VIDEO', uriLocal: 'file:///v.mp4', tamanho: 10, duracaoSegundos: 3 });
      await repo.reterSoAFila();

      const quase = aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS - 1000));
      expect(await quase.descartarFilaRetidaVencida()).toBe('retida');
      expect(await quase.listar()).toHaveLength(3);

      const vencida = aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS));
      expect(await vencida.descartarFilaRetidaVencida()).toBe('vencida');
      expect(await vencida.listar()).toEqual([]);
      expect(await vencida.listarMidias()).toEqual([]);
      expect(await vencida.pendentes()).toEqual([]);
      expect(await vencida.descartarFilaRetidaVencida()).toBe('nenhuma');
      // Quem entra depois do prazo começa do zero e grava normalmente.
      await vencida.registrar(serie('novo'));
      expect((await vencida.listar()).map((r) => r.serieUid)).toEqual(['novo']);
    });

    it('reter de novo sem ter retomado (o "Sair" na pausa) não renova o prazo', async () => {
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      const repo = aparelho('u1', instante(t0, 0));
      await repo.registrar(serie('x'));
      await repo.reterSoAFila();
      expect(await aparelho('u1', instante(t0, 20 * DIA_MS)).reterSoAFila()).toBe(1);
      expect(await aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS)).descartarFilaRetidaVencida()).toBe('vencida');
    });

    it('a varredura do aparelho apaga a fila vencida de qualquer usuário, sem enviar e sem tocar nas outras', async () => {
      const listaDeFilas = emMemoria();
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      for (const id of ['ana', 'bia']) {
        const repo = aparelho(id, instante(t0, id === 'ana' ? 0 : 10 * DIA_MS));
        await repo.registrar(serie(`de-${id}`));
        await repo.reterSoAFila();
        await registrarFilaRetida(id, { kv: listaDeFilas });
      }
      await registrarFilaRetida('ana', { kv: listaDeFilas });
      expect(JSON.parse((await listaDeFilas.ler(CHAVE_FILAS_RETIDAS)) ?? '[]')).toEqual(['ana', 'bia']);

      const abrir = (id: string) => aparelho(id, instante(t0, DIAS_FILA_RETIDA * DIA_MS + 1000));
      expect(await varrerFilasRetidas({ kv: listaDeFilas, abrir })).toBe(1);
      expect(await aparelho('ana').listar()).toEqual([]);
      expect((await aparelho('bia').listar()).map((r) => r.serieUid)).toEqual(['de-bia']);
      expect(JSON.parse((await listaDeFilas.ler(CHAVE_FILAS_RETIDAS)) ?? '[]')).toEqual(['bia']);

      // Quem acabou de entrar fica de fora da varredura: o provider dele é que cuida da fila.
      const daAna = aparelho('ana', instante(t0, 0));
      await daAna.registrar(serie('de-ana-2'));
      await daAna.reterSoAFila();
      await registrarFilaRetida('ana', { kv: listaDeFilas });
      const todosVencidos = (id: string) => aparelho(id, instante(t0, 90 * DIA_MS));
      expect(await varrerFilasRetidas({ kv: listaDeFilas, abrir: todosVencidos, exceto: 'ana' })).toBe(1);
      expect((await aparelho('ana').listar()).map((r) => r.serieUid)).toEqual(['de-ana-2']);
      expect(JSON.parse((await listaDeFilas.ler(CHAVE_FILAS_RETIDAS)) ?? '[]')).toEqual(['ana']);
      await varrerFilasRetidas({ kv: listaDeFilas, abrir: todosVencidos });
      expect(await listaDeFilas.ler(CHAVE_FILAS_RETIDAS)).toBeNull();
    });

    it('a varredura para quando a fila da Bia vence depois da da Ana', async () => {
      const listaDeFilas = emMemoria();
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      for (const id of ['ana', 'bia']) {
        const repo = aparelho(id, instante(t0, id === 'ana' ? 0 : 10 * DIA_MS));
        await repo.registrar(serie(`de-${id}`));
        await repo.reterSoAFila();
        await registrarFilaRetida(id, { kv: listaDeFilas });
      }
      await varrerFilasRetidas({ kv: listaDeFilas, abrir: (id) => aparelho(id, instante(t0, DIAS_FILA_RETIDA * DIA_MS + 1000)) });
      // Mais tarde a da Bia também vence e a lista some.
      const maisTarde = (id: string) => aparelho(id, instante(t0, 41 * DIA_MS));
      expect(await varrerFilasRetidas({ kv: listaDeFilas, abrir: maisTarde })).toBe(1);
      expect(await listaDeFilas.ler(CHAVE_FILAS_RETIDAS)).toBeNull();
    });
  });
});

describe('SQLite no celular', () => {
  let fabrica: FabricaDeTeste;
  beforeEach(() => {
    fabrica = fabricaNode();
  });

  it('um banco por usuário; sair apaga o arquivo', async () => {
    const ana = new RepositorioSqlite(fabrica, 'ana', novoId, agora);
    const bia = new RepositorioSqlite(fabrica, 'bia', novoId, agora);
    await ana.registrar(serie('x'));
    await bia.registrar(serie('y'));
    expect(fabrica.nomes().sort()).toEqual(['treinos-ana.db', 'treinos-bia.db']);
    await ana.apagarTudo();
    expect(fabrica.nomes()).toEqual(['treinos-bia.db']);
  });

  it('a mesma série no mesmo dia é uma linha só (chave única igual à do servidor)', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrar(serie('x'));
    await repo.registrar(serie('x', { carga: 30 }));
    await repo.registrar(serie('x', { data: '2026-10-08' }));
    const linhas = await fabrica.banco('treinos-u1.db').todos<{ data: string; carga: number }>(
      'select data, carga from registro order by data',
    );
    expect(linhas).toEqual([
      { data: '2026-10-07', carga: 30 },
      { data: '2026-10-08', carga: 20 },
    ]);
  });

  it('fechar libera a conexão e a próxima operação reabre com os dados', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrar(serie('x'));
    expect(fabrica.abertas()).toBe(1);
    await repo.fechar();
    expect(fabrica.abertas()).toBe(0);
    expect(await repo.listar()).toHaveLength(1);
    expect(fabrica.abertas()).toBe(1);
  });

  it('sessão recusada: sobra no arquivo só a tabela de registros com a fila e a marca', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrar(serie('fila'));
    await repo.registrar(serie('enviada'));
    const [, enviada] = await repo.listar();
    await repo.aplicarResultados([enviada], [{ id: enviada.id, situacao: 'ACEITO', motivo: null }]);
    await repo.salvarDieta({ id: 'd1' } as never);
    await repo.salvarCargaDeTrabalho('e1', '2026-10-07', 30);
    await repo.reterSoAFila();
    const banco = fabrica.banco('treinos-u1.db');
    expect((await banco.todos<{ chave: string }>('select chave from kv')).map((l) => l.chave)).toEqual(['filaRetida']);
    expect(await banco.todos('select * from carga_trabalho')).toEqual([]);
    expect((await banco.todos<{ serie_uid: string }>('select serie_uid from registro')).map((l) => l.serie_uid)).toEqual(['fila']);
    expect(fabrica.abertas()).toBe(0);
  });

  it('sessão recusada sem fila apaga o arquivo; fila vencida esvazia as tabelas sem apagar o arquivo', async () => {
    const vazio = new RepositorioSqlite(fabrica, 'vazio', novoId, agora);
    await vazio.salvarDieta({ id: 'd1' } as never);
    await vazio.reterSoAFila();
    expect(fabrica.nomes()).not.toContain('treinos-vazio.db');

    const t0 = Date.parse('2026-10-07T12:00:00Z');
    const com = new RepositorioSqlite(fabrica, 'com', novoId, () => new Date(t0));
    await com.registrar(serie('x'));
    await com.reterSoAFila();
    expect(fabrica.nomes()).toContain('treinos-com.db');
    const tarde = new RepositorioSqlite(fabrica, 'com', novoId, () => new Date(t0 + DIAS_FILA_RETIDA * DIA_MS));
    expect(await tarde.descartarFilaRetidaVencida()).toBe('vencida');
    // O arquivo fica (outra conexão aberta o faria falhar ao apagar); o que importa é estar vazio.
    const banco = fabrica.banco('treinos-com.db');
    expect(await banco.todos('select * from registro')).toEqual([]);
    expect(await banco.todos('select * from kv')).toEqual([]);
  });

  it('transação: erro no meio não deixa metade gravada', async () => {
    const banco = fabrica.banco('t.db');
    await banco.executar('create table t (a text not null)');
    await expect(
      banco.transacao(async (t) => {
        await t.rodar('insert into t values (?)', ['ok']);
        await t.rodar('insert into t values (?)', [null]);
      }),
    ).rejects.toThrow();
    expect(await banco.todos('select a from t')).toEqual([]);
  });
});

describe('sessão recusada na web (chave-valor)', () => {
  it('sobram só os registros não enviados, a marca e o que já sobrevive ao sair; "Sair" depois apaga a fila também', async () => {
    const kv = emMemoria();
    const preferencias = chaveDasPreferencias('ana');
    for (const chave of [preferencias, chavePasseio('ana'), chavePrimeirosPassos('ana'), 'treinos:ana:favoritos', 'treinos:ana:pacote', 'treinos:bia:favoritos']) {
      await kv.gravar(chave, '1');
    }
    const ana = new RepositorioChaveValor(kv, 'ana', novoId, agora);
    await ana.registrar(serie('x'));
    await ana.reterSoAFila();
    const restam = (await kv.chaves()).filter((c) => c.startsWith('treinos:'));
    expect([...restam].sort()).toEqual(
      [preferencias, chavePasseio('ana'), chavePrimeirosPassos('ana'), 'treinos:ana:registros', 'treinos:ana:filaRetida', 'treinos:bia:favoritos'].sort(),
    );
    // A pessoa ainda tocou em "Sair" a tempo: aí a fila também vai embora.
    await new RepositorioChaveValor(kv, 'ana', novoId, agora).apagarTudo();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:ana:')).sort()).toEqual([preferencias, chavePasseio('ana'), chavePrimeirosPassos('ana')].sort());
  });
});

describe('sair da conta na web (chave-valor)', () => {
  it('guarda só a preferência de tela, o passeio já visto e os primeiros passos, e apenas os de quem saiu', async () => {
    const kv = emMemoria();
    const mantidas = [
      chaveDasPreferencias('ana'), chavePasseio('ana'), chavePrimeirosPassos('ana'),
      chaveDasPreferencias('bia'), chavePasseio('bia'), chavePrimeirosPassos('bia'),
    ];
    for (const chave of [...mantidas, 'treinos:ana:favoritos', 'treinos:ana:lembreteAtualizacaoPerguntado', 'treinos:bia:favoritos']) {
      await kv.gravar(chave, '1');
    }
    const ana = new RepositorioChaveValor(kv, 'ana', novoId, agora);
    await ana.registrar(serie('x'));
    await ana.apagarTudo();
    const restam = (await kv.chaves()).filter((c) => c.startsWith('treinos:'));
    expect([...restam].sort()).toEqual([...mantidas, 'treinos:bia:favoritos'].sort());
    expect(await ana.listar()).toEqual([]);
  });
});

function item(itemUid: string, extra: Partial<DadosMobilidade> = {}): DadosMobilidade {
  return { planoVersaoId: 'mv1', secaoUid: 'sec1', itemUid, data: '2026-10-07', feito: true, ...extra };
}

/**
 * Mobilidade marcada: a mesma bateria nas duas implementações. Ela entra na mesma fila de envio das séries (mesmo
 * repositório, sincronizador, ciclo e retenção), mas num depósito próprio que o treino não enxerga.
 */
describe.each(implementacoes)('aparelhos do aluno na fila – %s', (_nome, criarAparelho) => {
  const montagem = { aparelhoId: 'a1', apelido: 'Inclinado A', ajustes: [{ nome: 'Banco', posicao: 4, limite: 8 }], esquerdo: [], direito: [] };
  const usar = (repo: RepositorioLocal) =>
    repo.alterarAparelhos((a) => comPendencias(a, lembrarMontagem(a, 'sup', montagem, '2026-12-20', 'x')));
  /** Como o servidor: o mesmo conteúdo não sobe a versão. */
  const servidor = () => {
    const gravados = new Map<string, number>();
    const enviar = jest.fn(async (edicoes: EdicaoDoAparelho[]) => ({
      resultados: edicoes.map(({ versaoBase: _base, ...e }) => {
        gravados.set(e.id, gravados.get(e.id) ?? 1);
        return { id: e.id, situacao: 'ACEITO' as const, motivo: null, aparelho: { ...e, versao: gravados.get(e.id)!, ultimas: {} } };
      }),
    }));
    return { gravados, enviar };
  };
  const sincronizadorDosAparelhos = (repo: RepositorioLocal, enviar: (e: EdicaoDoAparelho[]) => Promise<{ resultados: ResultadoDoAparelho[] }>) =>
    new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, undefined, undefined, undefined, enviar);

  it('sincronizar duas vezes não duplica, e sem conexão a edição fica na fila', async () => {
    const repo = criarAparelho()('u1');
    await usar(repo);
    const semRede = sincronizadorDosAparelhos(repo, async () => {
      throw new ErroApi(0, 'SEM_CONEXAO', 'sem rede');
    });
    expect((await semRede.sincronizar()).tipo).toBe('semConexao');
    expect((await repo.lerAparelhos())[0]).toMatchObject({ situacao: 'LOCAL', versao: 0 });
    const { gravados, enviar } = servidor();
    const comRede = sincronizadorDosAparelhos(repo, enviar);
    await comRede.sincronizar();
    await comRede.sincronizar();
    expect(enviar).toHaveBeenCalledTimes(1);
    expect([...gravados]).toEqual([['a1', 1]]);
    expect(await repo.lerAparelhos()).toEqual([expect.objectContaining({ id: 'a1', versao: 1, situacao: 'ENVIADO' })]);
  });

  it('sair apaga; a sessão recusada guarda só o que não foi enviado; outro aluno não vê', async () => {
    const aparelho = criarAparelho();
    const ana = aparelho('u1');
    await usar(ana);
    expect(await aparelho('u2').lerAparelhos()).toEqual([]);
    expect(await ana.reterSoAFila()).toBe(1);
    const volta = aparelho('u1');
    expect(await volta.lerAparelhos()).toEqual([expect.objectContaining({ id: 'a1', situacao: 'LOCAL', ultimas: {} })]);
    await volta.apagarTudo();
    expect(await aparelho('u1').lerAparelhos()).toEqual([]);
  });

  it('recusado volta no "Tentar de novo"; o fim da sessão guarda o que não foi enviado, sem as montagens', async () => {
    const aparelho = criarAparelho();
    const repo = aparelho('u1');
    await usar(repo);
    const [base] = await repo.lerAparelhos();
    const copia = { id: 'c', versao: 2, apelido: 'Do servidor', ajustes: [], perfis: [], arquivado: false, ultimas: base!.ultimas };
    await repo.alterarAparelhos(() => [
      { ...base!, id: 'f', situacao: 'FALHOU', motivo: 'Limite' },
      { ...base!, id: 'c', situacao: 'CONFLITO', conflito: copia },
      { ...base!, id: 'e', situacao: 'ENVIADO' },
    ]);
    expect(await repo.reenviarFalhas()).toBe(1);
    expect((await repo.lerAparelhos())[0]).toMatchObject({ id: 'f', situacao: 'LOCAL' });
    await repo.alterarAparelhos((a) => a.map((x) => (x.id === 'e' ? { ...x, id: 'r', situacao: 'FALHOU' } : x)));
    expect(await repo.reterSoAFila()).toBe(3);
    const guardados = await aparelho('u1').lerAparelhos();
    expect(guardados.map((a) => [a.id, a.situacao, a.ultimas])).toEqual([['f', 'LOCAL', {}], ['c', 'CONFLITO', {}], ['r', 'FALHOU', {}]]);
    expect(guardados[1]!.conflito!.ultimas).toEqual({});
  });
});

describe.each(implementacoes)('mobilidade na fila de envio – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  const instante = (t0: number, ms: number) => () => new Date(t0 + ms);

  it('marcar e desmarcar o mesmo item no mesmo dia é o mesmo registro (mesmo id, o último valor vale)', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarMobilidade(item('i1'));
    const b = await repo.registrarMobilidade(item('i1', { feito: false }));
    expect(b.id).toBe(a.id);
    expect(b.alteradoEm > a.alteradoEm).toBe(true);
    expect(b).toMatchObject({ feito: false, situacao: 'LOCAL', motivo: null });
    // Outro dia, outro item e outra versão são registros diferentes.
    const outroDia = await repo.registrarMobilidade(item('i1', { data: '2026-10-08' }));
    const outroItem = await repo.registrarMobilidade(item('i2'));
    const outraVersao = await repo.registrarMobilidade(item('i1', { planoVersaoId: 'mv2' }));
    expect(new Set([a.id, outroDia.id, outroItem.id, outraVersao.id]).size).toBe(4);
    expect(await repo.listarMobilidade()).toHaveLength(4);
  });

  it('é um depósito à parte: não aparece como série nem entra nos pendentes do treino', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('s1'));
    expect((await repo.listar()).map((r) => r.serieUid)).toEqual(['s1']);
    expect((await repo.pendentes()).map((r) => r.serieUid)).toEqual(['s1']);
    expect((await repo.pendentesMobilidade()).map((r) => r.itemUid)).toEqual(['i1']);
  });

  it('pendentes vêm do mais antigo para o mais novo, até o limite', async () => {
    const repo = aparelho('u1');
    for (const uid of ['a', 'b', 'c']) await repo.registrarMobilidade(item(uid));
    await repo.registrarMobilidade(item('a', { feito: false })); // mexeu de novo: agora é o mais novo
    expect((await repo.pendentesMobilidade()).map((r) => r.itemUid)).toEqual(['b', 'c', 'a']);
    expect((await repo.pendentesMobilidade(2)).map((r) => r.itemUid)).toEqual(['b', 'c']);
  });

  it('volta com o tipo certo (feito é booleano) depois de fechar e reabrir', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    await repo.registrarMobilidade(item('i2', { feito: false }));
    await repo.fechar();
    const lista = await aparelho('u1').listarMobilidade();
    expect(lista.map((r) => [r.itemUid, r.feito])).toEqual([['i1', true], ['i2', false]]);
  });

  it('o mesmo ciclo envia séries e mobilidade, e reenviar não manda de novo o que foi aceito', async () => {
    const repo = aparelho('u1');
    const marcado = await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('s1'));
    const series: RegistroEnvio[] = [];
    const itens: RegistroMobilidadeEnvio[] = [];
    const sync = new Sincronizador(
      repo,
      async (r) => {
        series.push(...r);
        return aceitaTudo(r);
      },
      async (r) => {
        itens.push(...r);
        return aceitaTudoMobilidade(r);
      },
    );
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
    expect(series.map((r) => r.serieUid)).toEqual(['s1']);
    expect(itens).toEqual([
      { id: marcado.id, planoVersaoId: 'mv1', secaoUid: 'sec1', itemUid: 'i1', data: '2026-10-07', feito: true, alteradoNoAparelhoEm: marcado.alteradoEm },
    ]);
    expect((await repo.listarMobilidade()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(itens).toHaveLength(1);
  });

  it('desmarcar depois de enviado manda o mesmo id com feito falso', async () => {
    const repo = aparelho('u1');
    const marcado = await repo.registrarMobilidade(item('i1'));
    const itens: RegistroMobilidadeEnvio[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, async (r) => {
      itens.push(...r);
      return aceitaTudoMobilidade(r);
    });
    await sync.sincronizar();
    await repo.registrarMobilidade(item('i1', { feito: false }));
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(itens.map((r) => [r.id, r.feito])).toEqual([[marcado.id, true], [marcado.id, false]]);
  });

  it('item alterado durante o envio continua pendente', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    const sync = new Sincronizador(repo, aceitaTudo, async (r) => {
      await repo.registrarMobilidade(item('i1', { feito: false }));
      return aceitaTudoMobilidade(r);
    });
    await sync.sincronizar();
    const [i1] = await repo.listarMobilidade();
    expect(i1).toMatchObject({ feito: false, situacao: 'LOCAL' });
    expect(await repo.pendentesMobilidade()).toHaveLength(1);
  });

  it('RECUSADO vira FALHOU com motivo, e "tentar de novo" põe séries e mobilidade de volta na fila', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('s1'));
    const sync = new Sincronizador(
      repo,
      async (r) => ({ resultados: r.map((x) => ({ id: x.id, situacao: 'RECUSADO' as const, motivo: 'Série recusada.' })) }),
      async (r) => ({ resultados: r.map((x) => ({ id: x.id, situacao: 'RECUSADO' as const, motivo: 'Item não existe nesta versão da mobilidade.' })) }),
    );
    await sync.sincronizar();
    const [recusado] = await repo.listarMobilidade();
    expect(recusado).toMatchObject({ situacao: 'FALHOU', motivo: 'Item não existe nesta versão da mobilidade.' });
    expect(await repo.pendentesMobilidade()).toEqual([]);
    expect(await repo.reenviarFalhas()).toBe(2);
    expect((await repo.pendentesMobilidade()).map((r) => r.itemUid)).toEqual(['i1']);
    expect((await repo.pendentes()).map((r) => r.serieUid)).toEqual(['s1']);
  });

  it('mobilidade fora do plano (403) falha com o motivo, sem derrubar o ciclo nem as séries', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    await repo.registrarMobilidade(item('i2'));
    await repo.registrar(serie('s1'));
    let tentativas = 0;
    const sync = new Sincronizador(repo, aceitaTudo, async () => {
      tentativas++;
      throw new ErroApi(403, 'FUNCIONALIDADE_FORA_DO_PLANO', 'Funcionalidade fora do plano.');
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(tentativas).toBe(1);
    expect((await repo.listarMobilidade()).map((r) => [r.situacao, r.motivo])).toEqual([
      ['FALHOU', MOTIVO_MOBILIDADE_FORA_DO_PLANO],
      ['FALHOU', MOTIVO_MOBILIDADE_FORA_DO_PLANO],
    ]);
    expect((await repo.listar()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    // Não repete em laço: sem pendência, o próximo ciclo nem chama a rota.
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(tentativas).toBe(1);
  });

  it('depois do 403, uma marcação nova é tentada uma vez no ciclo seguinte e o aluno lê um texto neutro', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    let tentativas = 0;
    const sync = new Sincronizador(repo, aceitaTudo, async () => {
      tentativas++;
      throw new ErroApi(403, 'FUNCIONALIDADE_FORA_DO_PLANO', 'Funcionalidade fora do plano.');
    });
    await sync.sincronizar();
    await repo.registrarMobilidade(item('i2'));
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(tentativas).toBe(2);
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(tentativas).toBe(2);
    const motivos = (await repo.listarMobilidade()).map((r) => r.motivo ?? '');
    expect(motivos).toEqual([MOTIVO_MOBILIDADE_FORA_DO_PLANO, MOTIVO_MOBILIDADE_FORA_DO_PLANO]);
    expect(MOTIVO_MOBILIDADE_FORA_DO_PLANO).not.toMatch(/403|FUNCIONALIDADE|plano|API/i);
  });

  it('sem conexão a mobilidade continua LOCAL; outro 4xx é erro do lote', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    const semRede = new Sincronizador(repo, aceitaTudo, async () => {
      throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
    });
    expect(await semRede.sincronizar()).toEqual({ tipo: 'semConexao' });
    const recusa = new Sincronizador(repo, aceitaTudo, async () => {
      throw new ErroApi(400, 'REQUISICAO_INVALIDA', 'Lote inválido.');
    });
    expect(await recusa.sincronizar()).toEqual({ tipo: 'erro', mensagem: 'Lote inválido.' });
    expect((await repo.listarMobilidade())[0].situacao).toBe('LOCAL');
  });

  it('séries com falha de rede não deixam a mobilidade passar na frente', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('s1'));
    const enviarMobilidade = jest.fn(aceitaTudoMobilidade);
    const sync = new Sincronizador(
      repo,
      async () => {
        throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
      },
      enviarMobilidade,
    );
    expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect(enviarMobilidade).not.toHaveBeenCalled();
  });

  it('lote de 300 por vez', async () => {
    const repo = aparelho('u1');
    for (let i = 0; i < 305; i++) await repo.registrarMobilidade(item(`i${i}`));
    const tamanhos: number[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, async (r) => {
      tamanhos.push(r.length);
      return aceitaTudoMobilidade(r);
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 305 });
    expect(tamanhos).toEqual([300, 5]);
  });

  it('dois alunos no mesmo aparelho não se misturam, e sair apaga só a mobilidade de quem saiu', async () => {
    const ana = aparelho('ana');
    const bia = aparelho('bia');
    await ana.registrarMobilidade(item('i1'));
    expect(await bia.listarMobilidade()).toEqual([]);
    await bia.registrarMobilidade(item('i2'));
    await ana.apagarTudo();
    expect(await ana.listarMobilidade()).toEqual([]);
    expect((await bia.listarMobilidade()).map((r) => r.itemUid)).toEqual(['i2']);
    // Depois de sair, o repositório antigo não grava mais nada.
    await ana.registrarMobilidade(item('i3'));
    expect(await aparelho('ana').listarMobilidade()).toEqual([]);
  });

  it('enviados há mais de 60 dias saem do aparelho; pendentes antigos ficam', async () => {
    const repo = aparelho('u1');
    await repo.registrarMobilidade(item('velho', { data: '2026-07-01' }));
    await repo.registrarMobilidade(item('pendente', { data: '2026-07-01' }));
    await repo.registrarMobilidade(item('novo'));
    const [velho, , novo] = await repo.listarMobilidade();
    await repo.aplicarResultadosMobilidade(
      [velho, novo],
      [velho, novo].map((r) => ({ id: r.id, situacao: 'ACEITO' as const, motivo: null })),
    );
    expect((await repo.listarMobilidade()).map((r) => [r.itemUid, r.situacao])).toEqual([
      ['pendente', 'LOCAL'],
      ['novo', 'ENVIADO'],
    ]);
  });

  describe('sessão recusada pelo servidor', () => {
    it('com só mobilidade na fila retém o não enviado, apaga o resto e o mesmo usuário envia ao voltar', async () => {
      const repo = aparelho('u1');
      const fila1 = await repo.registrarMobilidade(item('fila-1'));
      const fila2 = await repo.registrarMobilidade(item('fila-2', { feito: false }));
      await repo.registrarMobilidade(item('enviado'));
      await repo.registrarMobilidade(item('recusado'));
      const todos = await repo.listarMobilidade();
      const [, , enviado, recusado] = todos;
      await repo.aplicarResultadosMobilidade(
        [enviado, recusado],
        [
          { id: enviado.id, situacao: 'ACEITO', motivo: null },
          { id: recusado.id, situacao: 'RECUSADO', motivo: 'Item não existe nesta versão da mobilidade.' },
        ],
      );
      // Uma série já enviada não é fila: não pode segurar o arquivo nem ficar no aparelho.
      await repo.registrar(serie('s-enviada'));
      const [s] = await repo.listar();
      await repo.aplicarResultados([s], [{ id: s.id, situacao: 'ACEITO', motivo: null }]);
      await repo.salvarMobilidade({ id: 'm1' } as never);

      expect(await repo.reterSoAFila()).toBe(3);

      const volta = aparelho('u1');
      expect(await volta.lerMobilidade()).toBeNull();
      expect(await volta.listar()).toEqual([]);
      expect(await volta.listarMobilidade()).toEqual([fila1, fila2, expect.objectContaining({ id: recusado.id, situacao: 'FALHOU' })]);
      expect(await volta.descartarFilaRetidaVencida()).toBe('retida');
      expect(await volta.retomarFilaRetida()).toBe(true);

      const itens: RegistroMobilidadeEnvio[] = [];
      const sync = new Sincronizador(volta, aceitaTudo, async (r) => {
        itens.push(...r);
        return aceitaTudoMobilidade(r);
      });
      expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
      // Os mesmos ids de antes da recusa: o servidor reconhece o reenvio.
      expect(itens.map((r) => [r.id, r.feito])).toEqual([[fila1.id, true], [fila2.id, false]]);
      expect(await aparelho('u1').descartarFilaRetidaVencida()).toBe('nenhuma');
    });

    it('série e mobilidade na fila ficam juntas; sem nenhuma das duas apaga tudo', async () => {
      const repo = aparelho('u1');
      await repo.registrar(serie('s1'));
      await repo.registrarMobilidade(item('i1'));
      expect(await repo.reterSoAFila()).toBe(2);
      const volta = aparelho('u1');
      expect((await volta.listar()).map((r) => r.serieUid)).toEqual(['s1']);
      expect((await volta.listarMobilidade()).map((r) => r.itemUid)).toEqual(['i1']);

      const vazio = aparelho('vazio');
      await vazio.registrarMobilidade(item('i1'));
      const [i1] = await vazio.listarMobilidade();
      await vazio.aplicarResultadosMobilidade([i1], [{ id: i1.id, situacao: 'ACEITO', motivo: null }]);
      expect(await vazio.reterSoAFila()).toBe(0);
      const depois = aparelho('vazio');
      expect(await depois.listarMobilidade()).toEqual([]);
      expect(await depois.descartarFilaRetidaVencida()).toBe('nenhuma');
    });

    it(`a fila só de mobilidade vence em ${DIAS_FILA_RETIDA} dias e some inteira; o repositório segue usável`, async () => {
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      const repo = aparelho('u1', instante(t0, 0));
      await repo.registrarMobilidade(item('i1'));
      await repo.reterSoAFila();

      const quase = aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS - 1000));
      expect(await quase.descartarFilaRetidaVencida()).toBe('retida');
      expect(await quase.listarMobilidade()).toHaveLength(1);

      const vencida = aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS));
      expect(await vencida.descartarFilaRetidaVencida()).toBe('vencida');
      expect(await vencida.listarMobilidade()).toEqual([]);
      expect(await vencida.pendentesMobilidade()).toEqual([]);
      await vencida.registrarMobilidade(item('novo'));
      expect((await vencida.listarMobilidade()).map((r) => r.itemUid)).toEqual(['novo']);
    });

    it('a varredura do aparelho apaga a fila de mobilidade vencida sem enviar nada', async () => {
      const listaDeFilas = emMemoria();
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      const repo = aparelho('ana', instante(t0, 0));
      await repo.registrarMobilidade(item('i1'));
      await repo.reterSoAFila();
      await registrarFilaRetida('ana', { kv: listaDeFilas });
      const abrir = (id: string) => aparelho(id, instante(t0, DIAS_FILA_RETIDA * DIA_MS + 1000));
      expect(await varrerFilasRetidas({ kv: listaDeFilas, abrir })).toBe(1);
      expect(await aparelho('ana').listarMobilidade()).toEqual([]);
    });
  });
});

describe('mobilidade no SQLite do celular', () => {
  let fabrica: FabricaDeTeste;
  beforeEach(() => {
    fabrica = fabricaNode();
  });

  it('o mesmo item no mesmo dia é uma linha só (chave única: versão, item e dia)', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrarMobilidade(item('i1'));
    await repo.registrarMobilidade(item('i1', { feito: false }));
    await repo.registrarMobilidade(item('i1', { data: '2026-10-08' }));
    const linhas = await fabrica.banco('treinos-u1.db').todos<{ data: string; feito: number }>(
      'select data, feito from registro_mobilidade order by data',
    );
    expect(linhas).toEqual([
      { data: '2026-10-07', feito: 0 },
      { data: '2026-10-08', feito: 1 },
    ]);
  });

  it('sessão recusada: a tabela de mobilidade guarda só o que está na fila', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrarMobilidade(item('fila'));
    await repo.registrarMobilidade(item('enviado'));
    const [, enviado] = await repo.listarMobilidade();
    await repo.aplicarResultadosMobilidade([enviado], [{ id: enviado.id, situacao: 'ACEITO', motivo: null }]);
    await repo.reterSoAFila();
    const banco = fabrica.banco('treinos-u1.db');
    expect((await banco.todos<{ item_uid: string }>('select item_uid from registro_mobilidade')).map((l) => l.item_uid)).toEqual(['fila']);
    expect(await banco.todos('select * from registro')).toEqual([]);
    expect(fabrica.abertas()).toBe(0);
  });

  it('fila vencida esvazia a tabela de mobilidade sem apagar o arquivo', async () => {
    const t0 = Date.parse('2026-10-07T12:00:00Z');
    const com = new RepositorioSqlite(fabrica, 'com', novoId, () => new Date(t0));
    await com.registrarMobilidade(item('i1'));
    await com.reterSoAFila();
    const tarde = new RepositorioSqlite(fabrica, 'com', novoId, () => new Date(t0 + DIAS_FILA_RETIDA * DIA_MS));
    expect(await tarde.descartarFilaRetidaVencida()).toBe('vencida');
    expect(await fabrica.banco('treinos-com.db').todos('select * from registro_mobilidade')).toEqual([]);
  });

  it('esquema 1 → 2: o banco antigo ganha a tabela nova ao abrir e não perde o que tinha', async () => {
    // Um aparelho com o app da versão anterior: esquema 1 (sem `registro_mobilidade`) e uma série na fila.
    const antigo = fabrica.banco('treinos-u1.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table registro (
        id text primary key, plano_versao_id text not null, sessao_uid text not null, exercicio_uid text not null,
        serie_uid text not null, exercicio_id text, trabalho integer not null, data text not null, carga real,
        repeticoes integer, concluida integer not null, observacao text, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text,
        unique (plano_versao_id, serie_uid, data)
      );
      create table carga_trabalho (exercicio_uid text not null, data text not null, carga real not null, primary key (exercicio_uid, data));
      insert into registro values ('r-antigo', 'v1', 's1', 'e1', 'x', 'x1', 0, '2026-10-07', 20, 8, 1, null, '2026-10-07T12:00:00.000Z', 'LOCAL', null);
      pragma user_version = 1;
    `);
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(1);

    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    expect((await repo.pendentes()).map((r) => r.id)).toEqual(['r-antigo']);
    expect(await repo.listarMobilidade()).toEqual([]);
    const marcado = await repo.registrarMobilidade(item('i1'));
    expect((await repo.listarMobilidade()).map((r) => r.id)).toEqual([marcado.id]);
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
    expect(VERSAO_ESQUEMA).toBe(14);
  });

  it('esquema 8 antigo: a tabela da marcação por alimento é refeita e a área do aluno abre', async () => {
    const antigo = fabrica.banco('treinos-u8.db');
    await antigo.executar(`
      create table marcacao_da_dieta (
        id text primary key, data text not null unique, marcados text not null, refeicoes text not null, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text
      );
      insert into marcacao_da_dieta values ('m1', '2026-12-18', '[]', '[]', '2026-12-18T12:00:00.000Z', 'LOCAL', null);
      pragma user_version = 8;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u8', novoId, agora);
    expect(await repo.listarMarcacoesDaDieta()).toEqual([]);
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });

  it('esquema 2 → 3: o banco antigo ganha as colunas das etapas e a série da fila continua, sem detalhe', async () => {
    const antigo = fabrica.banco('treinos-u3.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table registro (
        id text primary key, plano_versao_id text not null, sessao_uid text not null, exercicio_uid text not null,
        serie_uid text not null, exercicio_id text, trabalho integer not null, data text not null, carga real,
        repeticoes integer, concluida integer not null, observacao text, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text,
        unique (plano_versao_id, serie_uid, data)
      );
      create table registro_mobilidade (
        id text primary key, plano_versao_id text not null, secao_uid text not null, item_uid text not null, data text not null,
        feito integer not null, alterado_em text not null, situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
        motivo text, unique (plano_versao_id, item_uid, data)
      );
      create table carga_trabalho (exercicio_uid text not null, data text not null, carga real not null, primary key (exercicio_uid, data));
      insert into registro values ('r-v2', 'v1', 's1', 'e1', 'x', 'x1', 0, '2026-10-07', 20, 8, 1, null, '2026-10-07T12:00:00.000Z', 'LOCAL', null);
      pragma user_version = 2;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u3', novoId, agora);
    const [r] = await repo.pendentes();
    expect(r).toMatchObject({ id: 'r-v2', etapas: null, referenciaCarga: null, referenciaOrigem: null, placas: null, pesoDaPlacaKg: null });
    const etapas: EtapaRegistrada[] = [{ posicao: 1, repeticoes: 5, carga: 20, situacao: 'FEITA' }];
    await repo.registrar(serie('y', { etapas, referenciaCarga: 20, referenciaOrigem: 'WS_ANTERIOR', concluida: false }));
    expect((await repo.listar()).find((x) => x.serieUid === 'y')?.etapas).toEqual(etapas);
    // Esquema 7: as colunas das placas entram pelo mesmo `alter table` e a série antiga ganha as placas ao ser regravada.
    await repo.registrar(serie('x', { carga: 30, placas: 6, pesoDaPlacaKg: 5 }));
    expect((await repo.listar()).find((x) => x.id === 'r-v2')).toMatchObject({ carga: 30, placas: 6, pesoDaPlacaKg: 5 });
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });
});

describe('mobilidade na web (chave-valor)', () => {
  it('sessão recusada: a chave da mobilidade fica junto com a marca; sem fila de mobilidade a chave sai', async () => {
    const kv = emMemoria();
    const ana = new RepositorioChaveValor(kv, 'ana', novoId, agora);
    await ana.registrarMobilidade(item('i1'));
    await ana.registrarMobilidade(item('i2'));
    const [, i2] = await ana.listarMobilidade();
    await ana.aplicarResultadosMobilidade([i2], [{ id: i2.id, situacao: 'ACEITO', motivo: null }]);
    await ana.reterSoAFila();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:ana:')).sort()).toEqual(
      ['treinos:ana:filaRetida', 'treinos:ana:registrosMobilidade'].sort(),
    );
    expect(JSON.parse((await kv.ler('treinos:ana:registrosMobilidade')) ?? '[]')).toHaveLength(1);

    // Só série na fila: a chave da mobilidade (com itens já enviados) não pode sobrar.
    const bia = new RepositorioChaveValor(kv, 'bia', novoId, agora);
    await bia.registrar(serie('s1'));
    await bia.registrarMobilidade(item('i1'));
    const [i1] = await bia.listarMobilidade();
    await bia.aplicarResultadosMobilidade([i1], [{ id: i1.id, situacao: 'ACEITO', motivo: null }]);
    await bia.reterSoAFila();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:bia:')).sort()).toEqual(
      ['treinos:bia:filaRetida', 'treinos:bia:registros'].sort(),
    );
  });

  it('"Sair" apaga a mobilidade junto com o resto', async () => {
    const kv = emMemoria();
    const ana = new RepositorioChaveValor(kv, 'ana', novoId, agora);
    await ana.registrarMobilidade(item('i1'));
    await ana.apagarTudo();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:ana:'))).toEqual([]);
  });
});

function treino(sessaoUid: string, extra: Partial<DadosSessaoConcluida> = {}): DadosSessaoConcluida {
  return {
    planoVersaoId: 'v1',
    sessaoUid,
    data: '2026-10-07',
    concluida: true,
    resultado: 'COMPLETA',
    duracaoSegundos: 3600,
    comentario: 'treino pesado',
    ...extra,
  };
}

const reaberto = { concluida: false, resultado: null, duracaoSegundos: null } as const;

const aceitaTudoConclusoes = async (registros: RegistroSessaoConcluidaEnvio[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});

/**
 * Treino concluído (passo 0.1 do Engajamento): a mesma bateria nas duas implementações. Entra na mesma fila de envio das
 * séries e da mobilidade (mesmo repositório, sincronizador, ciclo e retenção), em depósito próprio.
 */
describe.each(implementacoes)('treino concluído na fila de envio – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  const instante = (t0: number, ms: number) => () => new Date(t0 + ms);

  it('concluir, reabrir e regravar o mesmo treino é o mesmo registro (mesma chave natural, uma linha)', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarSessaoConcluida(treino('s1'));
    const b = await repo.registrarSessaoConcluida(treino('s1', reaberto));
    expect(b.id).toBe(a.id);
    expect(b.alteradoEm > a.alteradoEm).toBe(true);
    expect(b).toMatchObject({ concluida: false, resultado: null, duracaoSegundos: null, comentario: 'treino pesado', situacao: 'LOCAL', motivo: null });
    const c = await repo.registrarSessaoConcluida(treino('s1', { resultado: 'PARCIAL', duracaoSegundos: 1800, comentario: null }));
    expect(c.id).toBe(a.id);
    expect(await repo.listarSessoesConcluidas()).toHaveLength(1);
    expect((await repo.listarSessoesConcluidas())[0]).toMatchObject({ concluida: true, resultado: 'PARCIAL', duracaoSegundos: 1800, comentario: null });
    // Outro dia, outra sessão e outra versão são registros diferentes.
    const outroDia = await repo.registrarSessaoConcluida(treino('s1', { data: '2026-10-08' }));
    const outraSessao = await repo.registrarSessaoConcluida(treino('s2'));
    const outraVersao = await repo.registrarSessaoConcluida(treino('s1', { planoVersaoId: 'v2' }));
    expect(new Set([a.id, outroDia.id, outraSessao.id, outraVersao.id]).size).toBe(4);
  });

  it('é um depósito à parte: não aparece como série nem como mobilidade, e volta com os tipos certos ao reabrir', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('s1'));
    await repo.registrarSessaoConcluida(treino('s2', { ...reaberto, comentario: null }));
    await repo.registrar(serie('x'));
    expect((await repo.listar()).map((r) => r.serieUid)).toEqual(['x']);
    expect((await repo.pendentes()).map((r) => r.serieUid)).toEqual(['x']);
    expect(await repo.listarMobilidade()).toEqual([]);
    await repo.fechar();
    const lista = await aparelho('u1').listarSessoesConcluidas();
    expect(lista.map((r) => [r.sessaoUid, r.concluida, r.resultado, r.duracaoSegundos, r.comentario])).toEqual([
      ['s1', true, 'COMPLETA', 3600, 'treino pesado'],
      ['s2', false, null, null, null],
    ]);
  });

  it('pendentes vêm do mais antigo para o mais novo, até o limite', async () => {
    const repo = aparelho('u1');
    for (const uid of ['a', 'b', 'c']) await repo.registrarSessaoConcluida(treino(uid));
    await repo.registrarSessaoConcluida(treino('a', { comentario: 'de novo' }));
    expect((await repo.pendentesSessoesConcluidas()).map((r) => r.sessaoUid)).toEqual(['b', 'c', 'a']);
    expect((await repo.pendentesSessoesConcluidas(2)).map((r) => r.sessaoUid)).toEqual(['b', 'c']);
  });

  it('aplicar resultados: ACEITO vira ENVIADO, RECUSADO vira FALHOU com motivo, alterado no meio do envio continua LOCAL', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('ok'));
    await repo.registrarSessaoConcluida(treino('ruim'));
    await repo.registrarSessaoConcluida(treino('mudou'));
    const [ok, ruim, mudou] = await repo.listarSessoesConcluidas();
    await repo.registrarSessaoConcluida(treino('mudou', { resultado: 'PARCIAL' }));
    await repo.aplicarResultadosSessoesConcluidas(
      [ok, ruim, mudou],
      [
        { id: ok.id, situacao: 'ACEITO', motivo: null },
        { id: ruim.id, situacao: 'RECUSADO', motivo: 'Data fora do prazo.' },
        { id: mudou.id, situacao: 'ACEITO', motivo: null },
      ],
    );
    expect((await repo.listarSessoesConcluidas()).map((r) => [r.sessaoUid, r.situacao, r.motivo])).toEqual([
      ['ok', 'ENVIADO', null],
      ['ruim', 'FALHOU', 'Data fora do prazo.'],
      ['mudou', 'LOCAL', null],
    ]);
    expect(await repo.reenviarFalhas()).toBe(1);
    expect((await repo.pendentesSessoesConcluidas()).map((r) => r.sessaoUid).sort()).toEqual(['mudou', 'ruim']);
  });

  it('enviados há mais de 60 dias saem do aparelho; pendentes antigos ficam', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('velho', { data: '2026-07-01' }));
    await repo.registrarSessaoConcluida(treino('pendente', { data: '2026-07-01' }));
    await repo.registrarSessaoConcluida(treino('novo'));
    const [velho, , novo] = await repo.listarSessoesConcluidas();
    await repo.aplicarResultadosSessoesConcluidas(
      [velho, novo],
      [velho, novo].map((r) => ({ id: r.id, situacao: 'ACEITO' as const, motivo: null })),
    );
    expect((await repo.listarSessoesConcluidas()).map((r) => [r.sessaoUid, r.situacao])).toEqual([
      ['pendente', 'LOCAL'],
      ['novo', 'ENVIADO'],
    ]);
  });

  it('o ciclo envia séries, depois mobilidade, depois conclusões, e o envio não leva o início do treino', async () => {
    const repo = aparelho('u1');
    const concluido = await repo.registrarSessaoConcluida(treino('s1', { comentario: null }));
    await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('x'));
    await repo.marcarInicioDoTreino(chaveDoInicioDoTreino('v1', 's1', '2026-10-07'), '2026-10-07T12:00:00.000Z');
    const ordem: string[] = [];
    const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
    const sync = new Sincronizador(
      repo,
      async (r) => {
        ordem.push('series');
        return aceitaTudo(r);
      },
      async (r) => {
        ordem.push('mobilidade');
        return aceitaTudoMobilidade(r);
      },
      conclusoesLigadas(async (r) => {
        ordem.push('conclusoes');
        conclusoes.push(...r);
        return aceitaTudoConclusoes(r);
      }),
    );
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 3 });
    expect(ordem).toEqual(['series', 'mobilidade', 'conclusoes']);
    expect(conclusoes).toEqual([
      {
        id: concluido.id,
        planoVersaoId: 'v1',
        sessaoUid: 's1',
        data: '2026-10-07',
        concluida: true,
        resultado: 'COMPLETA',
        duracaoSegundos: 3600,
        comentario: null,
        nome: null,
        inicioEm: null,
        esforco: null,
        alteradoNoAparelhoEm: concluido.alteradoEm,
      },
    ]);
    // O início do treino (só do aparelho) não vai na fila; `inicioEm` é o campo editável da conclusão, nulo aqui.
    expect(JSON.stringify(conclusoes)).not.toMatch(/iniciado/i);
    expect((await repo.listarSessoesConcluidas()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
  });

  it('série ainda na fila depois do envio: a conclusão espera o próximo ciclo (o servidor a recusaria sem as séries)', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('s1'));
    await repo.registrar(serie('x'));
    const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
    let responde = false;
    // Primeiro ciclo: o servidor não devolve resultado para a série (ela continua LOCAL).
    const sync = new Sincronizador(
      repo,
      async (r) => (responde ? aceitaTudo(r) : { resultados: [] }),
      aceitaTudoMobilidade,
      conclusoesLigadas(async (r) => {
        conclusoes.push(...r);
        return aceitaTudoConclusoes(r);
      }),
    );
    await sync.sincronizar();
    expect(conclusoes).toEqual([]);
    expect((await repo.listarSessoesConcluidas()).map((r) => r.situacao)).toEqual(['LOCAL']);
    responde = true;
    await sync.sincronizar();
    expect(conclusoes.map((r) => r.sessaoUid)).toEqual(['s1']);
    expect((await repo.listarSessoesConcluidas()).map((r) => r.situacao)).toEqual(['ENVIADO']);
  });

  it('reabrir depois de enviado manda o mesmo id com concluida falso e resultado e duração nulos', async () => {
    const repo = aparelho('u1');
    const feito = await repo.registrarSessaoConcluida(treino('s1'));
    const enviados: RegistroSessaoConcluidaEnvio[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, conclusoesLigadas(async (r) => {
      enviados.push(...r);
      return aceitaTudoConclusoes(r);
    }));
    await sync.sincronizar();
    await repo.registrarSessaoConcluida(treino('s1', reaberto));
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(enviados.map((r) => [r.id, r.concluida, r.resultado, r.duracaoSegundos, r.comentario])).toEqual([
      [feito.id, true, 'COMPLETA', 3600, 'treino pesado'],
      [feito.id, false, null, null, 'treino pesado'],
    ]);
  });

  it('503 RETORNO_INDISPONIVEL em pleno envio: a conclusão continua LOCAL, uma só chamada, séries e mobilidade intactas', async () => {
    const repo = aparelho('u1');
    const s1 = await repo.registrarSessaoConcluida(treino('s1'));
    const s2 = await repo.registrarSessaoConcluida(treino('s2'));
    await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('x'));
    let tentativas = 0;
    let aviso = 0;
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, {
      enviar: async () => {
        tentativas++;
        throw new ErroApi(503, 'RETORNO_INDISPONIVEL', 'Recurso indisponível.');
      },
      ligada: () => true,
      aoDesligar: () => {
        aviso++;
      },
    });
    // Sem erro e sem encerrar a sessão: o ciclo termina "ok" e as séries e a mobilidade foram enviadas.
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
    expect(tentativas).toBe(1);
    expect(aviso).toBe(1);
    // Não vira FALHOU: continua LOCAL, sem motivo, com o mesmo id e o mesmo instante.
    expect(await repo.listarSessoesConcluidas()).toEqual([s1, s2]);
    expect((await repo.listarSessoesConcluidas()).map((r) => [r.situacao, r.motivo])).toEqual([['LOCAL', null], ['LOCAL', null]]);
    expect((await repo.listar()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    expect((await repo.listarMobilidade()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    expect((await repo.pendentesSessoesConcluidas()).map((r) => r.id)).toEqual([s1.id, s2.id]);
  });

  it('chave desligada: as conclusões não são enviadas nem tentadas, ficam LOCAL; ao ligar, o mesmo registro é enviado', async () => {
    const repo = aparelho('u1');
    const concluido = await repo.registrarSessaoConcluida(treino('s1'));
    await repo.registrarMobilidade(item('i1'));
    await repo.registrar(serie('x'));
    let ligada = false;
    const enviarConclusoes = jest.fn(aceitaTudoConclusoes);
    const enviarSeries = jest.fn(aceitaTudo);
    // Uma só instância: prova que a chave é lida a cada ciclo, não capturada na criação.
    const sync = new Sincronizador(repo, enviarSeries, aceitaTudoMobilidade, { enviar: enviarConclusoes, ligada: () => ligada });

    // Desligada: séries e mobilidade seguem normalmente; a conclusão fica como está.
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
    expect(enviarSeries).toHaveBeenCalledTimes(1);
    expect(enviarConclusoes).not.toHaveBeenCalled();
    expect(await repo.listarSessoesConcluidas()).toEqual([concluido]);
    expect(concluido.situacao).toBe('LOCAL');
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(enviarConclusoes).not.toHaveBeenCalled();

    // A chave volta: o mesmo registro (mesmo id) é enviado e vira ENVIADO.
    ligada = true;
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(enviarConclusoes).toHaveBeenCalledTimes(1);
    expect(enviarConclusoes.mock.calls[0][0].map((r) => [r.id, r.concluida, r.alteradoNoAparelhoEm])).toEqual([[concluido.id, true, concluido.alteradoEm]]);
    expect((await repo.listarSessoesConcluidas()).map((r) => [r.id, r.situacao])).toEqual([[concluido.id, 'ENVIADO']]);
  });

  it('retomada depois de mais de 60 dias: as conclusões LOCAL fora da janela saem sem envio; o resto fica', async () => {
    const repo = aparelho('u1');
    // Hoje (de Brasília) = 2026-10-07: a janela começa em 2026-08-08.
    const limite = inicioDaJanelaDeConclusao('2026-10-07');
    expect(limite).toBe('2026-08-08');
    await repo.registrarSessaoConcluida(treino('velha', { data: '2026-08-07' }));
    await repo.registrarSessaoConcluida(treino('reaberta', { ...reaberto, data: '2026-07-01' }));
    const noLimite = await repo.registrarSessaoConcluida(treino('limite', { data: '2026-08-08' }));
    const recente = await repo.registrarSessaoConcluida(treino('recente'));
    const falhou = await repo.registrarSessaoConcluida(treino('falhou', { data: '2026-07-02' }));
    const enviada = await repo.registrarSessaoConcluida(treino('enviada', { data: '2026-08-09' }));
    await repo.aplicarResultadosSessoesConcluidas(
      [falhou, enviada],
      [
        { id: falhou.id, situacao: 'RECUSADO', motivo: 'Data fora do prazo.' },
        { id: enviada.id, situacao: 'ACEITO', motivo: null },
      ],
    );

    expect(await repo.descartarSessoesConcluidasAntesDe(limite)).toBe(2);
    // Saíram só as LOCAL antes do limite (concluída e reaberta); a FALHOU e a ENVIADA não são desta regra.
    expect((await repo.listarSessoesConcluidas()).map((r) => [r.sessaoUid, r.situacao])).toEqual([
      ['limite', 'LOCAL'],
      ['recente', 'LOCAL'],
      ['falhou', 'FALHOU'],
      ['enviada', 'ENVIADO'],
    ]);
    // Repetir não muda nada; o envio leva só as que ficaram, com o mesmo id.
    expect(await repo.descartarSessoesConcluidasAntesDe(limite)).toBe(0);
    const enviar = jest.fn(aceitaTudoConclusoes);
    await new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, conclusoesLigadas(enviar)).sincronizar();
    expect(enviar.mock.calls.flatMap(([lote]) => lote.map((r) => r.id))).toEqual([noLimite.id, recente.id]);
    // Persistiu: reaberto, o aparelho não as traz de volta.
    await repo.fechar();
    expect((await aparelho('u1').listarSessoesConcluidas()).map((r) => r.sessaoUid)).toEqual(['limite', 'recente', 'falhou', 'enviada']);
  });

  it('503 RETORNO_INDISPONIVEL e depois a chave volta: a conclusão que provocou o 503 é reenviada com o mesmo id', async () => {
    const repo = aparelho('u1');
    const concluido = await repo.registrarSessaoConcluida(treino('s1'));
    let ligada = true;
    let jaFalhou = false;
    const enviados: string[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, {
      enviar: async (r) => {
        if (!jaFalhou) {
          jaFalhou = true;
          throw new ErroApi(503, 'RETORNO_INDISPONIVEL', 'Recurso indisponível.');
        }
        enviados.push(...r.map((x) => x.id));
        return aceitaTudoConclusoes(r);
      },
      ligada: () => ligada,
      aoDesligar: () => {
        ligada = false;
      },
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(ligada).toBe(false);
    // Enquanto a chave está desligada, o ciclo seguinte nem chama a rota (sem laço).
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(enviados).toEqual([]);
    expect((await repo.listarSessoesConcluidas())[0].situacao).toBe('LOCAL');
    ligada = true;
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(enviados).toEqual([concluido.id]);
    expect((await repo.listarSessoesConcluidas())[0].situacao).toBe('ENVIADO');
  });

  it('outro 503 é sem conexão (continua LOCAL); um 4xx é erro do lote', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('s1'));
    const fora = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, conclusoesLigadas(async () => {
      throw new ErroApi(503, 'INDISPONIVEL', 'Fora do ar.');
    }));
    expect(await fora.sincronizar()).toEqual({ tipo: 'semConexao' });
    const recusa = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, conclusoesLigadas(async () => {
      throw new ErroApi(400, 'REQUISICAO_INVALIDA', 'Lote inválido.');
    }));
    expect(await recusa.sincronizar()).toEqual({ tipo: 'erro', mensagem: 'Lote inválido.' });
    expect((await repo.listarSessoesConcluidas())[0].situacao).toBe('LOCAL');
  });

  it('séries com falha de rede não deixam as conclusões passarem na frente', async () => {
    const repo = aparelho('u1');
    await repo.registrarSessaoConcluida(treino('s1'));
    await repo.registrar(serie('x'));
    const enviarConclusoes = jest.fn(aceitaTudoConclusoes);
    const sync = new Sincronizador(
      repo,
      async () => {
        throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
      },
      aceitaTudoMobilidade,
      conclusoesLigadas(enviarConclusoes),
    );
    expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect(enviarConclusoes).not.toHaveBeenCalled();
  });

  it('lote de 300 por vez', async () => {
    const repo = aparelho('u1');
    for (let i = 0; i < 305; i++) await repo.registrarSessaoConcluida(treino(`s${i}`));
    const tamanhos: number[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, conclusoesLigadas(async (r) => {
      tamanhos.push(r.length);
      return aceitaTudoConclusoes(r);
    }));
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 305 });
    expect(tamanhos).toEqual([300, 5]);
  });

  it('dois alunos no mesmo aparelho não se misturam, e "Sair" apaga as conclusões e o início de quem saiu', async () => {
    const ana = aparelho('ana');
    const bia = aparelho('bia');
    const chave = chaveDoInicioDoTreino('v1', 's1', '2026-10-07');
    await ana.registrarSessaoConcluida(treino('s1'));
    await ana.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z');
    expect(await bia.listarSessoesConcluidas()).toEqual([]);
    expect(await bia.inicioDoTreino(chave)).toBeNull();
    await bia.registrarSessaoConcluida(treino('s2'));
    await ana.apagarTudo();
    expect(await ana.listarSessoesConcluidas()).toEqual([]);
    expect(await ana.inicioDoTreino(chave)).toBeNull();
    expect((await bia.listarSessoesConcluidas()).map((r) => r.sessaoUid)).toEqual(['s2']);
    // Depois de sair, o repositório antigo não grava mais nada.
    await ana.registrarSessaoConcluida(treino('s3'));
    await ana.marcarInicioDoTreino(chave, '2026-10-07T13:00:00.000Z');
    const volta = aparelho('ana');
    expect(await volta.listarSessoesConcluidas()).toEqual([]);
    expect(await volta.lerIniciosDoTreino()).toEqual({});
  });

  describe('início do treino', () => {
    const chave = chaveDoInicioDoTreino('v1', 's1', '2026-10-07');

    it('grava uma única vez e nunca sobrescreve', async () => {
      const repo = aparelho('u1');
      expect(await repo.inicioDoTreino(chave)).toBeNull();
      expect(await repo.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z')).toBe('2026-10-07T12:00:00.000Z');
      expect(await repo.marcarInicioDoTreino(chave, '2026-10-07T12:30:00.000Z')).toBe('2026-10-07T12:00:00.000Z');
      expect(await repo.inicioDoTreino(chave)).toBe('2026-10-07T12:00:00.000Z');
      const outra = chaveDoInicioDoTreino('v1', 's2', '2026-10-07');
      await repo.marcarInicioDoTreino(outra, '2026-10-07T13:00:00.000Z');
      await repo.fechar();
      expect(await aparelho('u1').lerIniciosDoTreino()).toEqual({
        [chave]: '2026-10-07T12:00:00.000Z',
        [outra]: '2026-10-07T13:00:00.000Z',
      });
    });

    it('marca do "Descartar treino em andamento" (15/12): grava, troca apagando antes, sobrevive a reabrir e não mexe nas séries', async () => {
      const repo = aparelho('u1');
      await repo.registrar(serie('s1'));
      await repo.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z');
      const marca = chaveDoDescarteDoTreino('v1', 's1', '2026-10-07');
      // O que o `descartarAndamento` faz: apaga o início e regrava a marca.
      await repo.apagarInicioDoTreino(chave);
      await repo.apagarInicioDoTreino(marca);
      await repo.marcarInicioDoTreino(marca, '2026-10-07T12:30:00.000Z');
      await repo.apagarInicioDoTreino(marca);
      await repo.marcarInicioDoTreino(marca, '2026-10-07T13:00:00.000Z');
      await repo.fechar();
      const volta = aparelho('u1');
      expect(await volta.lerIniciosDoTreino()).toEqual({ [marca]: '2026-10-07T13:00:00.000Z' });
      expect((await volta.listar()).map((r) => [r.serieUid, r.concluida, r.situacao])).toEqual([['s1', true, 'LOCAL']]);
    });

    it('início com mais de 60 dias sai do aparelho na próxima marcação', async () => {
      const repo = aparelho('u1');
      await repo.marcarInicioDoTreino(chaveDoInicioDoTreino('v1', 's1', '2026-01-01'), '2026-01-01T10:00:00.000Z');
      await repo.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z');
      expect(Object.keys(await repo.lerIniciosDoTreino())).toEqual([chave]);
    });

    it('não vai na fila retida: a recusa da sessão guarda só as conclusões LOCAL e leva o início embora', async () => {
      const repo = aparelho('u1');
      await repo.registrarSessaoConcluida(treino('fila'));
      await repo.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z');
      expect(await repo.reterSoAFila()).toBe(1);
      const volta = aparelho('u1');
      expect(await volta.lerIniciosDoTreino()).toEqual({});
      expect(await volta.inicioDoTreino(chave)).toBeNull();
    });
  });

  describe('sessão recusada pelo servidor', () => {
    it('retém as conclusões não enviadas, apaga o resto e o mesmo usuário envia ao voltar com os mesmos ids', async () => {
      const repo = aparelho('u1');
      const fila1 = await repo.registrarSessaoConcluida(treino('fila-1'));
      const fila2 = await repo.registrarSessaoConcluida(treino('fila-2', reaberto));
      await repo.registrarSessaoConcluida(treino('enviada'));
      await repo.registrarSessaoConcluida(treino('recusada'));
      const [, , enviada, recusada] = await repo.listarSessoesConcluidas();
      await repo.aplicarResultadosSessoesConcluidas(
        [enviada, recusada],
        [
          { id: enviada.id, situacao: 'ACEITO', motivo: null },
          { id: recusada.id, situacao: 'RECUSADO', motivo: 'Data fora do prazo.' },
        ],
      );
      // Uma série já enviada não é fila: não pode ficar no aparelho.
      await repo.registrar(serie('s-enviada'));
      const [s] = await repo.listar();
      await repo.aplicarResultados([s], [{ id: s.id, situacao: 'ACEITO', motivo: null }]);

      expect(await repo.reterSoAFila()).toBe(3);

      const volta = aparelho('u1');
      expect(await volta.listar()).toEqual([]);
      expect(await volta.listarSessoesConcluidas()).toEqual([fila1, fila2, expect.objectContaining({ id: recusada.id, situacao: 'FALHOU' })]);
      expect(await volta.descartarFilaRetidaVencida()).toBe('retida');
      expect(await volta.retomarFilaRetida()).toBe(true);

      const enviados: RegistroSessaoConcluidaEnvio[] = [];
      const sync = new Sincronizador(volta, aceitaTudo, aceitaTudoMobilidade, conclusoesLigadas(async (r) => {
        enviados.push(...r);
        return aceitaTudoConclusoes(r);
      }));
      expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
      expect(enviados.map((r) => [r.id, r.concluida])).toEqual([[fila1.id, true], [fila2.id, false]]);
    });

    it('sem nenhuma fila apaga tudo, e a fila só de conclusão vence em 30 dias e some inteira', async () => {
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      const vazio = aparelho('vazio');
      await vazio.registrarSessaoConcluida(treino('s1'));
      const [s1] = await vazio.listarSessoesConcluidas();
      await vazio.aplicarResultadosSessoesConcluidas([s1], [{ id: s1.id, situacao: 'ACEITO', motivo: null }]);
      expect(await vazio.reterSoAFila()).toBe(0);
      expect(await aparelho('vazio').listarSessoesConcluidas()).toEqual([]);

      const repo = aparelho('u1', instante(t0, 0));
      await repo.registrarSessaoConcluida(treino('i1'));
      await repo.reterSoAFila();
      const quase = aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS - 1000));
      expect(await quase.descartarFilaRetidaVencida()).toBe('retida');
      expect(await quase.listarSessoesConcluidas()).toHaveLength(1);
      const vencida = aparelho('u1', instante(t0, DIAS_FILA_RETIDA * DIA_MS));
      expect(await vencida.descartarFilaRetidaVencida()).toBe('vencida');
      expect(await vencida.listarSessoesConcluidas()).toEqual([]);
      await vencida.registrarSessaoConcluida(treino('novo'));
      expect((await vencida.listarSessoesConcluidas()).map((r) => r.sessaoUid)).toEqual(['novo']);
    });

    it('a varredura do aparelho apaga a fila de conclusões vencida sem enviar nada', async () => {
      const listaDeFilas = emMemoria();
      const t0 = Date.parse('2026-10-07T12:00:00Z');
      const repo = aparelho('ana', instante(t0, 0));
      await repo.registrarSessaoConcluida(treino('s1'));
      await repo.reterSoAFila();
      await registrarFilaRetida('ana', { kv: listaDeFilas });
      const abrir = (id: string) => aparelho(id, instante(t0, DIAS_FILA_RETIDA * DIA_MS + 1000));
      expect(await varrerFilasRetidas({ kv: listaDeFilas, abrir })).toBe(1);
      expect(await aparelho('ana').listarSessoesConcluidas()).toEqual([]);
    });
  });
});

describe('treino concluído no SQLite do celular', () => {
  let fabrica: FabricaDeTeste;
  beforeEach(() => {
    fabrica = fabricaNode();
  });

  it('o mesmo treino no mesmo dia é uma linha só (chave única: versão, sessão e dia)', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrarSessaoConcluida(treino('s1'));
    await repo.registrarSessaoConcluida(treino('s1', reaberto));
    await repo.registrarSessaoConcluida(treino('s1', { data: '2026-10-08' }));
    const linhas = await fabrica.banco('treinos-u1.db').todos<{ data: string; concluida: number; resultado: string | null }>(
      'select data, concluida, resultado from sessao_concluida order by data',
    );
    expect(linhas).toEqual([
      { data: '2026-10-07', concluida: 0, resultado: null },
      { data: '2026-10-08', concluida: 1, resultado: 'COMPLETA' },
    ]);
  });

  it('a marca de só-guia fica gravada e sai quando a conclusão é refeita sem ela', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrarSessaoConcluida(treino('s1', { soGuia: true }));
    expect((await repo.listarSessoesConcluidas())[0].soGuia).toBe(true);
    await repo.registrarSessaoConcluida(treino('s1', reaberto));
    expect((await repo.listarSessoesConcluidas())[0].soGuia).toBeUndefined();
  });

  it('sessão recusada: a tabela guarda só o que está na fila e o início do treino sai', async () => {
    const repo = new RepositorioSqlite(fabrica, 'u1', novoId, agora);
    await repo.registrarSessaoConcluida(treino('fila'));
    await repo.registrarSessaoConcluida(treino('enviada'));
    const [, enviada] = await repo.listarSessoesConcluidas();
    await repo.aplicarResultadosSessoesConcluidas([enviada], [{ id: enviada.id, situacao: 'ACEITO', motivo: null }]);
    await repo.marcarInicioDoTreino(chaveDoInicioDoTreino('v1', 'fila', '2026-10-07'), '2026-10-07T12:00:00.000Z');
    await repo.reterSoAFila();
    const banco = fabrica.banco('treinos-u1.db');
    expect((await banco.todos<{ sessao_uid: string }>('select sessao_uid from sessao_concluida')).map((l) => l.sessao_uid)).toEqual(['fila']);
    expect(await banco.todos('select * from inicio_do_treino')).toEqual([]);
    expect(fabrica.abertas()).toBe(0);
  });

  it('fila vencida esvazia as tabelas novas sem apagar o arquivo', async () => {
    const t0 = Date.parse('2026-10-07T12:00:00Z');
    const com = new RepositorioSqlite(fabrica, 'com', novoId, () => new Date(t0));
    await com.registrarSessaoConcluida(treino('s1'));
    await com.reterSoAFila();
    const tarde = new RepositorioSqlite(fabrica, 'com', novoId, () => new Date(t0 + DIAS_FILA_RETIDA * DIA_MS));
    expect(await tarde.descartarFilaRetidaVencida()).toBe('vencida');
    expect(await fabrica.banco('treinos-com.db').todos('select * from sessao_concluida')).toEqual([]);
  });

  it('esquema 3 → 4: o banco antigo ganha as tabelas novas e a série da fila continua', async () => {
    const antigo = fabrica.banco('treinos-u4.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table registro (
        id text primary key, plano_versao_id text not null, sessao_uid text not null, exercicio_uid text not null,
        serie_uid text not null, exercicio_id text, trabalho integer not null, data text not null, carga real,
        repeticoes integer, concluida integer not null, observacao text, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text,
        etapas text, referencia_carga real, referencia_origem text,
        unique (plano_versao_id, serie_uid, data)
      );
      create table registro_mobilidade (
        id text primary key, plano_versao_id text not null, secao_uid text not null, item_uid text not null, data text not null,
        feito integer not null, alterado_em text not null, situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
        motivo text, unique (plano_versao_id, item_uid, data)
      );
      create table carga_trabalho (exercicio_uid text not null, data text not null, carga real not null, primary key (exercicio_uid, data));
      insert into registro values ('r-v3', 'v1', 's1', 'e1', 'x', 'x1', 0, '2026-10-07', 20, 8, 1, null, '2026-10-07T12:00:00.000Z', 'LOCAL', null, null, null, null);
      pragma user_version = 3;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u4', novoId, agora);
    expect((await repo.pendentes()).map((r) => r.id)).toEqual(['r-v3']);
    expect(await repo.listarSessoesConcluidas()).toEqual([]);
    const feito = await repo.registrarSessaoConcluida(treino('s1'));
    expect((await repo.listarSessoesConcluidas()).map((r) => r.id)).toEqual([feito.id]);
    const chave = chaveDoInicioDoTreino('v1', 's1', '2026-10-07');
    await repo.marcarInicioDoTreino(chave, '2026-10-07T12:00:00.000Z');
    expect(await repo.lerIniciosDoTreino()).toEqual({ [chave]: '2026-10-07T12:00:00.000Z' });
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });
});

describe('treino concluído na web (chave-valor)', () => {
  it('sessão recusada: a chave das conclusões fica junto com a marca e o início do treino não fica', async () => {
    const kv = emMemoria();
    const ana = new RepositorioChaveValor(kv, 'ana', novoId, agora);
    await ana.registrarSessaoConcluida(treino('s1'));
    await ana.registrarSessaoConcluida(treino('s2'));
    const [, s2] = await ana.listarSessoesConcluidas();
    await ana.aplicarResultadosSessoesConcluidas([s2], [{ id: s2.id, situacao: 'ACEITO', motivo: null }]);
    await ana.marcarInicioDoTreino(chaveDoInicioDoTreino('v1', 's1', '2026-10-07'), '2026-10-07T12:00:00.000Z');
    await ana.reterSoAFila();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:ana:')).sort()).toEqual(
      ['treinos:ana:filaRetida', 'treinos:ana:sessoesConcluidas'].sort(),
    );
    expect(JSON.parse((await kv.ler('treinos:ana:sessoesConcluidas')) ?? '[]')).toHaveLength(1);

    // Só série na fila: a chave das conclusões (com enviadas) não pode sobrar.
    const bia = new RepositorioChaveValor(kv, 'bia', novoId, agora);
    await bia.registrar(serie('s1'));
    await bia.registrarSessaoConcluida(treino('s1'));
    const [c1] = await bia.listarSessoesConcluidas();
    await bia.aplicarResultadosSessoesConcluidas([c1], [{ id: c1.id, situacao: 'ACEITO', motivo: null }]);
    await bia.reterSoAFila();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:bia:')).sort()).toEqual(
      ['treinos:bia:filaRetida', 'treinos:bia:registros'].sort(),
    );
  });

  it('"Sair" apaga as conclusões e o início do treino junto com o resto', async () => {
    const kv = emMemoria();
    const ana = new RepositorioChaveValor(kv, 'ana', novoId, agora);
    await ana.registrarSessaoConcluida(treino('s1'));
    await ana.marcarInicioDoTreino(chaveDoInicioDoTreino('v1', 's1', '2026-10-07'), '2026-10-07T12:00:00.000Z');
    await ana.apagarTudo();
    expect((await kv.chaves()).filter((c) => c.startsWith('treinos:ana:'))).toEqual([]);
  });
});

const aceitaTudoAgua = async (registros: RegistroAguaEnvio[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});

/**
 * Água do dia: a mesma bateria nas duas implementações. Mesma fila de envio (repositório, sincronizador, ciclo e
 * retenção), depósito próprio; um registro por dia, e tirar um copo é o mesmo registro.
 */
describe.each(implementacoes)('água do dia na fila de envio – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  it('o mesmo dia é o mesmo registro (mesmo id, o último valor vale); zero é zero; volta igual depois de reabrir', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarAgua({ data: '2026-10-07', aguaMl: 250 });
    const b = await repo.registrarAgua({ data: '2026-10-07', aguaMl: 0 });
    expect(b.id).toBe(a.id);
    expect(b.alteradoEm > a.alteradoEm).toBe(true);
    expect(b).toMatchObject({ aguaMl: 0, situacao: 'LOCAL', motivo: null });
    const outroDia = await repo.registrarAgua({ data: '2026-10-06', aguaMl: 1500 });
    expect(outroDia.id).not.toBe(a.id);
    await repo.fechar();
    expect((await aparelho('u1').listarAgua()).map((r) => [r.data, r.aguaMl])).toEqual([['2026-10-07', 0], ['2026-10-06', 1500]]);
    // Outro aluno no aparelho não vê.
    expect(await aparelho('u2').listarAgua()).toEqual([]);
  });

  it('é um depósito à parte, vai no mesmo ciclo das séries e reenviar não manda de novo o aceito', async () => {
    const repo = aparelho('u1');
    const agua = await repo.registrarAgua({ data: '2026-10-07', aguaMl: 750 });
    await repo.registrar(serie('s1'));
    expect((await repo.pendentes()).map((r) => r.serieUid)).toEqual(['s1']);
    const enviados: RegistroAguaEnvio[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, async (r) => {
      enviados.push(...r);
      return aceitaTudoAgua(r);
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
    expect(enviados).toEqual([{ id: agua.id, data: '2026-10-07', aguaMl: 750, alteradoNoAparelhoEm: agua.alteradoEm }]);
    expect((await repo.listarAgua()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    // Tirar um copo depois de enviado manda o mesmo id com o valor novo.
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 500 });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(enviados.map((r) => [r.id, r.aguaMl])).toEqual([[agua.id, 750], [agua.id, 500]]);
  });

  it('alterada durante o envio continua pendente; RECUSADO vira FALHOU e "tentar de novo" a devolve à fila', async () => {
    const repo = aparelho('u1');
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 250 });
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, async (r) => {
      await repo.registrarAgua({ data: '2026-10-07', aguaMl: 500 });
      return aceitaTudoAgua(r);
    });
    await sync.sincronizar();
    expect((await repo.pendentesAgua()).map((r) => r.aguaMl)).toEqual([500]);

    const recusa = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, async (r) => ({
      resultados: r.map((x) => ({ id: x.id, situacao: 'RECUSADO' as const, motivo: 'Dia que ainda não chegou.' })),
    }));
    await recusa.sincronizar();
    expect((await repo.listarAgua())[0]).toMatchObject({ situacao: 'FALHOU', motivo: 'Dia que ainda não chegou.' });
    expect(await repo.pendentesAgua()).toEqual([]);
    expect(await repo.reenviarFalhas()).toBe(1);
    expect(await repo.pendentesAgua()).toHaveLength(1);
  });

  it('falha de rede mantém LOCAL', async () => {
    const repo = aparelho('u1');
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 250 });
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, async () => {
      throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect((await repo.listarAgua())[0].situacao).toBe('LOCAL');
  });

  it('sessão recusada: a água não enviada fica com a fila, a enviada sai; o mesmo aluno a envia ao voltar', async () => {
    const repo = aparelho('u1');
    const enviada = await repo.registrarAgua({ data: '2026-10-06', aguaMl: 1000 });
    await repo.aplicarResultadosAgua([enviada], [{ id: enviada.id, situacao: 'ACEITO', motivo: null }]);
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 250 });
    await repo.salvarDieta({ id: 'd1' } as never);
    expect(await repo.reterSoAFila()).toBe(1);
    const depois = aparelho('u1');
    expect(await depois.lerDieta()).toBeNull();
    expect((await depois.listarAgua()).map((r) => [r.data, r.situacao])).toEqual([['2026-10-07', 'LOCAL']]);
    expect(await depois.retomarFilaRetida()).toBe(true);
    const enviados: RegistroAguaEnvio[] = [];
    await new Sincronizador(depois, aceitaTudo, aceitaTudoMobilidade, undefined, async (r) => {
      enviados.push(...r);
      return aceitaTudoAgua(r);
    }).sincronizar();
    expect(enviados.map((r) => r.data)).toEqual(['2026-10-07']);
    // "Sair" apaga tudo, a água também.
    await depois.apagarTudo();
    expect(await aparelho('u1').listarAgua()).toEqual([]);
  });

  it('marcações do dia (18/12): vão inteiras com o total; sem elas (dia de antes) o campo nem vai; remover é reenviar sem ela', async () => {
    const repo = aparelho('u1');
    const m1 = { id: 'm1', hora: '2026-10-07T14:03:00.000Z', ml: 250 };
    const m2 = { id: 'm2', hora: '2026-10-07T16:40:00.000Z', ml: 500 };
    const antigo = await repo.registrarAgua({ data: '2026-10-06', aguaMl: 750 });
    expect(antigo.registros).toBeNull();
    const dia = await repo.registrarAgua({ data: '2026-10-07', aguaMl: 750, registros: [m1, m2] });
    // Reabrir o aparelho traz a lista como foi gravada.
    expect((await aparelho('u1').listarAgua()).map((r) => r.registros)).toEqual([null, [m1, m2]]);
    const enviados: RegistroAguaEnvio[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, async (r) => {
      enviados.push(...r);
      return aceitaTudoAgua(r);
    });
    await sync.sincronizar();
    expect(enviados).toEqual([
      { id: antigo.id, data: '2026-10-06', aguaMl: 750, alteradoNoAparelhoEm: antigo.alteradoEm },
      { id: dia.id, data: '2026-10-07', aguaMl: 750, registros: [m1, m2], alteradoNoAparelhoEm: dia.alteradoEm },
    ]);
    expect('registros' in enviados[0]).toBe(false);
    // Remover: o mesmo dia (mesmo id), a lista sem a marcação; o último que sai manda a lista vazia (zera no servidor).
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 500, registros: [m2] });
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 0, registros: [] });
    await sync.sincronizar();
    expect(enviados[enviados.length - 1]).toMatchObject({ id: dia.id, aguaMl: 0, registros: [] });
  });

  it('sem internet a marcação espera na fila e vai quando a rede volta', async () => {
    const repo = aparelho('u1');
    const m = { id: 'm1', hora: '2026-10-07T14:03:00.000Z', ml: 300 };
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 300, registros: [m] });
    let rede = false;
    const enviados: RegistroAguaEnvio[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, async (r) => {
      if (!rede) throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
      enviados.push(...r);
      return aceitaTudoAgua(r);
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect((await repo.pendentesAgua()).map((r) => r.registros)).toEqual([[m]]);
    rede = true;
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(enviados[0].registros).toEqual([m]);
    expect(await repo.pendentesAgua()).toEqual([]);
  });

  describe('recipientes e meta (preferência da água, 18/12)', () => {
    const recipientes = [{ id: 'c1', nome: 'Copo grande', ml: 300 }];
    const sincronizadorDaAgua = (repo: RepositorioLocal, envio: (p: PreferenciaDeAguaEnvio) => Promise<void>) =>
      new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, undefined, undefined, envio);

    it('a meta do treinador é só leitura: acompanha o servidor, sobrevive à gravação do aluno e nunca vai no envio', async () => {
      const repo = aparelho('u1');
      await repo.guardarPreferenciaDeAguaDoServidor({ recipientes, metaMl: null, metaDoTreinadorMl: 2500 });
      expect(await repo.lerPreferenciaDeAgua()).toMatchObject({ metaMl: null, metaDoTreinadorMl: 2500, situacao: 'ENVIADO' });
      // O aluno grava a própria escolha (a tela até devolve o campo, mas a cópia local mantém a do servidor).
      const p = await repo.gravarPreferenciaDeAgua({ recipientes, metaMl: 3000, metaDoTreinadorMl: 9999 });
      expect(p).toMatchObject({ metaMl: 3000, metaDoTreinadorMl: 2500, situacao: 'LOCAL' });
      // O treinador removeu a meta: a cópia acompanha mesmo com a escolha do aluno ainda LOCAL, sem pisar nela.
      await repo.guardarPreferenciaDeAguaDoServidor({ recipientes: [], metaMl: null, metaDoTreinadorMl: null });
      expect(await repo.lerPreferenciaDeAgua()).toMatchObject({ recipientes, metaMl: 3000, metaDoTreinadorMl: null, situacao: 'LOCAL' });
      const enviados: PreferenciaDeAguaEnvio[] = [];
      await sincronizadorDaAgua(repo, async (e) => { enviados.push(e); }).sincronizar();
      expect(enviados).toHaveLength(1);
      expect(enviados[0]).toEqual({ recipientes, metaMl: 3000, alteradoNoAparelhoEm: p.alteradoEm });
      expect('metaDoTreinadorMl' in enviados[0]).toBe(false);
    });

    it('gravar é LOCAL na hora; a do servidor não pisa na LOCAL; enviada vira ENVIADO e a do servidor passa a valer', async () => {
      const repo = aparelho('u1');
      expect(await repo.lerPreferenciaDeAgua()).toBeNull();
      await repo.guardarPreferenciaDeAguaDoServidor({ recipientes: [], metaMl: null });
      expect(await repo.lerPreferenciaDeAgua()).toMatchObject({ recipientes: [], metaMl: null, situacao: 'ENVIADO' });
      const p = await repo.gravarPreferenciaDeAgua({ recipientes, metaMl: 3000 });
      expect(p).toMatchObject({ recipientes, metaMl: 3000, situacao: 'LOCAL' });
      await repo.guardarPreferenciaDeAguaDoServidor({ recipientes: [], metaMl: null });
      expect(await aparelho('u1').lerPreferenciaDeAgua()).toEqual(p);
      expect(await aparelho('u2').lerPreferenciaDeAgua()).toBeNull();

      const enviados: PreferenciaDeAguaEnvio[] = [];
      let rede = false;
      const sync = sincronizadorDaAgua(repo, async (e) => {
        if (!rede) throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
        enviados.push(e);
      });
      expect(await sync.sincronizar()).toEqual({ tipo: 'semConexao' });
      expect((await repo.lerPreferenciaDeAgua())?.situacao).toBe('LOCAL');
      rede = true;
      expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
      expect(enviados).toEqual([{ recipientes, metaMl: 3000, alteradoNoAparelhoEm: p.alteradoEm }]);
      expect((await repo.lerPreferenciaDeAgua())?.situacao).toBe('ENVIADO');
      await sync.sincronizar();
      expect(enviados).toHaveLength(1);
      // Outro aparelho mudou: a próxima busca do servidor vale aqui.
      await repo.guardarPreferenciaDeAguaDoServidor({ recipientes: [], metaMl: 2000 });
      expect(await repo.lerPreferenciaDeAgua()).toMatchObject({ recipientes: [], metaMl: 2000, situacao: 'ENVIADO' });
    });

    it('400 não derruba o ciclo nem repete em laço; mudar durante o envio continua LOCAL', async () => {
      const repo = aparelho('u1');
      await repo.gravarPreferenciaDeAgua({ recipientes, metaMl: null });
      expect(await sincronizadorDaAgua(repo, async () => { throw new ErroApi(400, 'REQUISICAO_INVALIDA', 'Inválido'); }).sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
      expect((await repo.lerPreferenciaDeAgua())?.situacao).toBe('LOCAL');
      await sincronizadorDaAgua(repo, async () => { await repo.gravarPreferenciaDeAgua({ recipientes: [], metaMl: null }); }).sincronizar();
      expect(await repo.lerPreferenciaDeAgua()).toMatchObject({ recipientes: [], situacao: 'LOCAL' });
    });

    it('sessão recusada: a LOCAL fica com a fila (e conta), a ENVIADA sai', async () => {
      const pendente = aparelho('u1');
      await pendente.gravarPreferenciaDeAgua({ recipientes, metaMl: null });
      expect(await pendente.reterSoAFila()).toBe(1);
      expect(await aparelho('u1').lerPreferenciaDeAgua()).toMatchObject({ recipientes, situacao: 'LOCAL' });

      const enviada = aparelho('u2');
      const p = await enviada.gravarPreferenciaDeAgua({ recipientes, metaMl: null });
      await enviada.marcarPreferenciaDeAguaEnviada(p.alteradoEm);
      expect(await enviada.reterSoAFila()).toBe(0);
      expect(await aparelho('u2').lerPreferenciaDeAgua()).toBeNull();
    });
  });

  it('enviada há mais de 60 dias sai do aparelho; pendente antiga fica', async () => {
    const t0 = Date.parse('2026-10-07T12:00:00Z');
    const repo = aparelho('u1', () => new Date(t0));
    const antiga = await repo.registrarAgua({ data: '2026-07-01', aguaMl: 250 });
    await repo.registrarAgua({ data: '2026-07-02', aguaMl: 250 });
    await repo.aplicarResultadosAgua([antiga], [{ id: antiga.id, situacao: 'ACEITO', motivo: null }]);
    expect((await repo.listarAgua()).map((r) => r.data)).toEqual(['2026-07-02']);
  });
});

describe('água do dia no SQLite', () => {
  it('esquema 4 → 5: o banco antigo ganha a tabela da água e a fila continua', async () => {
    const fabrica = fabricaNode();
    const antigo = fabrica.banco('treinos-u5.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table registro (
        id text primary key, plano_versao_id text not null, sessao_uid text not null, exercicio_uid text not null,
        serie_uid text not null, exercicio_id text, trabalho integer not null, data text not null, carga real,
        repeticoes integer, concluida integer not null, observacao text, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text,
        etapas text, referencia_carga real, referencia_origem text,
        unique (plano_versao_id, serie_uid, data)
      );
      create table carga_trabalho (exercicio_uid text not null, data text not null, carga real not null, primary key (exercicio_uid, data));
      insert into registro values ('r-v4', 'v1', 's1', 'e1', 'x', 'x1', 0, '2026-10-07', 20, 8, 1, null, '2026-10-07T12:00:00.000Z', 'LOCAL', null, null, null, null);
      pragma user_version = 4;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u5', novoId, agora);
    expect((await repo.pendentes()).map((r) => r.id)).toEqual(['r-v4']);
    expect(await repo.listarAgua()).toEqual([]);
    const agua = await repo.registrarAgua({ data: '2026-10-07', aguaMl: 250 });
    expect((await repo.listarAgua()).map((r) => r.id)).toEqual([agua.id]);
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });

  it('esquema 12 → 13: o registro ganha a coluna da montagem; o banco de antes dela abre sem perder a fila', async () => {
    const fabrica = fabricaNode();
    const antigo = fabrica.banco('treinos-u12.db');
    await prepararEsquema(antigo);
    await antigo.executar(`
      alter table registro drop column montagem;
      insert into kv values ('marca', '1');
      pragma user_version = 12;
    `);
    await prepararEsquema(antigo);
    expect((await antigo.todos<{ name: string }>('pragma table_info(registro)')).map((c) => c.name)).toContain('montagem');
    expect(await antigo.primeiro('select valor from kv where chave = ?', ['marca'])).toEqual({ valor: '1' });
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });

  it('esquema 8 → 10: a água do dia ganha a coluna das marcações; o dia que já estava na fila continua sem elas', async () => {
    const fabrica = fabricaNode();
    const antigo = fabrica.banco('treinos-u8.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table agua_do_dia (
        id text primary key, data text not null unique, agua_ml integer not null, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text
      );
      insert into agua_do_dia values ('a-v8', '2026-10-07', 750, '2026-10-07T12:00:00.000Z', 'LOCAL', null);
      pragma user_version = 8;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u8', novoId, agora);
    expect(await repo.pendentesAgua()).toEqual([expect.objectContaining({ id: 'a-v8', aguaMl: 750, registros: null })]);
    const m = { id: 'm1', hora: '2026-10-07T14:00:00.000Z', ml: 250 };
    await repo.registrarAgua({ data: '2026-10-07', aguaMl: 1000, registros: [{ ...m, id: 'm1-anterior-0', ml: 750 }, m] });
    expect((await repo.listarAgua())[0]).toMatchObject({ id: 'a-v8', aguaMl: 1000, registros: [{ id: 'm1-anterior-0', hora: m.hora, ml: 750 }, m] });
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });
});

const aceitaTudoMarcacao = async (registros: MarcacaoDoDiaEnvio[]): Promise<LoteResponse> => ({
  resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});

const alimento = (refeicaoUid: string): RefeicaoMarcada => ({ refeicaoUid, kcal: 120, proteina: 10, carboidrato: 8, gordura: 3 });
const refeicoesDoDia = [{ uid: 'r1', nome: 'Café da manhã', itens: 2 }];

/**
 * Marcação da dieta: a mesma bateria nas duas implementações. Mesma fila de envio, depósito próprio; um registro por dia
 * (regravar é o mesmo id) e a preferência "Marcar alimentos da dieta" num depósito pequeno.
 */
describe.each(implementacoes)('marcação da dieta na fila de envio – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  it('o mesmo dia é o mesmo registro (mesmo id, o último vale); volta igual depois de reabrir; outro aluno não vê', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('i1')], refeicoes: refeicoesDoDia });
    const b = await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('i1'), alimento('i2')], refeicoes: refeicoesDoDia });
    expect(b.id).toBe(a.id);
    expect(b.alteradoEm > a.alteradoEm).toBe(true);
    expect(b).toMatchObject({ situacao: 'LOCAL', motivo: null });
    const vazio = await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [], refeicoes: refeicoesDoDia });
    expect(vazio.id).toBe(a.id);
    await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('i1'), alimento('i2')], refeicoes: refeicoesDoDia });
    const outroDia = await repo.registrarMarcacaoDoDia({ data: '2026-12-17', refeicoesMarcadas: [alimento('i9')], refeicoes: refeicoesDoDia });
    expect(outroDia.id).not.toBe(a.id);
    await repo.fechar();
    const lidos = await aparelho('u1').listarMarcacoesDaDieta();
    expect(lidos.map((r) => [r.data, r.refeicoesMarcadas.map((m) => m.refeicaoUid)])).toEqual([['2026-12-18', ['i1', 'i2']], ['2026-12-17', ['i9']]]);
    expect(lidos[0].refeicoes).toEqual(refeicoesDoDia);
    expect(await aparelho('u2').listarMarcacoesDaDieta()).toEqual([]);
  });

  it('vai no mesmo ciclo das séries, pelo envio de marcação; reenviar não manda o aceito de novo', async () => {
    const repo = aparelho('u1');
    const dia = await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('i1')], refeicoes: refeicoesDoDia });
    await repo.registrar(serie('s1'));
    const enviados: MarcacaoDoDiaEnvio[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async (r) => {
      enviados.push(...r);
      return aceitaTudoMarcacao(r);
    });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 2 });
    expect(enviados).toEqual([{ id: dia.id, data: '2026-12-18', refeicoesMarcadas: [alimento('i1')], refeicoes: refeicoesDoDia, alteradoNoAparelhoEm: dia.alteradoEm }]);
    expect((await repo.listarMarcacoesDaDieta()).map((r) => r.situacao)).toEqual(['ENVIADO']);
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [], refeicoes: refeicoesDoDia });
    expect(await sync.sincronizar()).toEqual({ tipo: 'ok', enviados: 1 });
    expect(enviados.map((r) => [r.id, r.refeicoesMarcadas.length])).toEqual([[dia.id, 1], [dia.id, 0]]);
  });

  it('pendentes: só LOCAL, do mais antigo ao mais novo; alterado durante o envio continua pendente', async () => {
    const repo = aparelho('u1');
    await repo.registrarMarcacaoDoDia({ data: '2026-12-17', refeicoesMarcadas: [alimento('a')], refeicoes: refeicoesDoDia });
    await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('b')], refeicoes: refeicoesDoDia });
    await repo.registrarMarcacaoDoDia({ data: '2026-12-17', refeicoesMarcadas: [alimento('c')], refeicoes: refeicoesDoDia });
    expect((await repo.pendentesMarcacoesDaDieta()).map((r) => r.data)).toEqual(['2026-12-18', '2026-12-17']);
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async (r) => {
      await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('d')], refeicoes: refeicoesDoDia });
      return aceitaTudoMarcacao(r);
    });
    await sync.sincronizar();
    expect((await repo.pendentesMarcacoesDaDieta()).map((r) => [r.data, r.refeicoesMarcadas[0].refeicaoUid])).toEqual([['2026-12-18', 'd']]);
  });

  it('RECUSADO vira FALHOU com o motivo, não volta sozinho e "tentar de novo" a devolve à fila', async () => {
    const repo = aparelho('u1');
    await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('a')], refeicoes: refeicoesDoDia });
    const recusa = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async (r) => ({
      resultados: r.map((x) => ({ id: x.id, situacao: 'RECUSADO' as const, motivo: 'Dia que ainda não chegou.' })),
    }));
    await recusa.sincronizar();
    expect((await repo.listarMarcacoesDaDieta())[0]).toMatchObject({ situacao: 'FALHOU', motivo: 'Dia que ainda não chegou.' });
    expect(await repo.pendentesMarcacoesDaDieta()).toEqual([]);
    expect(await repo.reenviarFalhas()).toBe(1);
    expect(await repo.pendentesMarcacoesDaDieta()).toHaveLength(1);
  });

  it('403 marca FALHOU com texto neutro, sem erro e sem repetir; falha de rede mantém LOCAL; rota nova ausente não trava', async () => {
    const repo = aparelho('u1');
    await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('a')], refeicoes: refeicoesDoDia });
    let chamadas = 0;
    const proibido = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async () => {
      chamadas++;
      throw new ErroApi(403, 'CONTRATO_PENDENTE', 'Contrato');
    });
    expect(await proibido.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(await proibido.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect(chamadas).toBe(1);
    expect((await repo.listarMarcacoesDaDieta())[0]).toMatchObject({ situacao: 'FALHOU', motivo: MOTIVO_MARCACAO_RECUSADA });

    const rede = aparelho('u2');
    await rede.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('a')], refeicoes: refeicoesDoDia });
    const semRede = new Sincronizador(rede, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async () => {
      throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão');
    });
    expect(await semRede.sincronizar()).toEqual({ tipo: 'semConexao' });
    expect((await rede.listarMarcacoesDaDieta())[0].situacao).toBe('LOCAL');

    const antiga = new Sincronizador(rede, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async () => {
      throw new ErroApi(404, 'NAO_ENCONTRADO', 'Rota');
    });
    expect(await antiga.sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
    expect((await rede.listarMarcacoesDaDieta())[0].situacao).toBe('LOCAL');
  });

  it('manda no máximo 100 dias por envio', async () => {
    const repo = aparelho('u1');
    for (let i = 0; i < 101; i++) {
      await repo.registrarMarcacaoDoDia({ data: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, refeicoesMarcadas: [], refeicoes: [] });
    }
    const tamanhos: number[] = [];
    const sync = new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async (r) => {
      tamanhos.push(r.length);
      return aceitaTudoMarcacao(r);
    });
    await sync.sincronizar();
    expect(tamanhos).toEqual([100, 1]);
  });

  it('sessão recusada: fica só o dia LOCAL; o enviado e a dieta saem; o mesmo aluno envia ao voltar; "Sair" apaga tudo', async () => {
    const repo = aparelho('u1');
    const enviado = await repo.registrarMarcacaoDoDia({ data: '2026-12-17', refeicoesMarcadas: [alimento('a')], refeicoes: refeicoesDoDia });
    await repo.aplicarResultadosMarcacoesDaDieta([enviado], [{ id: enviado.id, situacao: 'ACEITO', motivo: null }]);
    await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('b')], refeicoes: refeicoesDoDia });
    await repo.salvarDieta({ id: 'd1' } as never);
    expect(await repo.reterSoAFila()).toBe(1);
    const depois = aparelho('u1');
    expect(await depois.lerDieta()).toBeNull();
    expect((await depois.listarMarcacoesDaDieta()).map((r) => [r.data, r.situacao])).toEqual([['2026-12-18', 'LOCAL']]);
    expect(await depois.retomarFilaRetida()).toBe(true);
    const enviados: MarcacaoDoDiaEnvio[] = [];
    await new Sincronizador(depois, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, async (r) => {
      enviados.push(...r);
      return aceitaTudoMarcacao(r);
    }).sincronizar();
    expect(enviados.map((r) => r.data)).toEqual(['2026-12-18']);
    await depois.apagarTudo();
    expect(await aparelho('u1').listarMarcacoesDaDieta()).toEqual([]);
  });

  it('enviado há mais de 60 dias sai do aparelho; pendente antigo fica', async () => {
    const t0 = Date.parse('2026-12-18T12:00:00Z');
    const repo = aparelho('u1', () => new Date(t0));
    const antigo = await repo.registrarMarcacaoDoDia({ data: '2026-10-01', refeicoesMarcadas: [], refeicoes: [] });
    await repo.registrarMarcacaoDoDia({ data: '2026-10-02', refeicoesMarcadas: [], refeicoes: [] });
    await repo.aplicarResultadosMarcacoesDaDieta([antigo], [{ id: antigo.id, situacao: 'ACEITO', motivo: null }]);
    expect((await repo.listarMarcacoesDaDieta()).map((r) => r.data)).toEqual(['2026-10-02']);
  });

  describe('preferência "Marcar alimentos da dieta"', () => {
    const enviaPreferencia = (enviados: PreferenciaDeMarcacaoEnvio[], falha?: ErroApi) => async (p: PreferenciaDeMarcacaoEnvio) => {
      if (falha) throw falha;
      enviados.push(p);
    };
    const sincronizadorDaPreferencia = (repo: RepositorioLocal, envio: (p: PreferenciaDeMarcacaoEnvio) => Promise<void>) =>
      new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, undefined, envio);

    it('nunca mexeu = nada guardado; gravar é LOCAL na hora e o mais novo substitui', async () => {
      const repo = aparelho('u1');
      expect(await repo.lerPreferenciaDeMarcacao()).toBeNull();
      const a = await repo.gravarPreferenciaDeMarcacao(false);
      expect(a).toMatchObject({ ativa: false, situacao: 'LOCAL' });
      const b = await repo.gravarPreferenciaDeMarcacao(true);
      expect(b.alteradoEm > a.alteradoEm).toBe(true);
      expect(await aparelho('u1').lerPreferenciaDeMarcacao()).toEqual(b);
      expect(await aparelho('u2').lerPreferenciaDeMarcacao()).toBeNull();
    });

    it('o envio manda ativa e alteradoNoAparelhoEm e vira ENVIADO; falha de rede continua LOCAL; mudar durante o envio continua LOCAL', async () => {
      const repo = aparelho('u1');
      const p = await repo.gravarPreferenciaDeMarcacao(false);
      const enviados: PreferenciaDeMarcacaoEnvio[] = [];
      const semRede = sincronizadorDaPreferencia(repo, enviaPreferencia([], new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão')));
      expect(await semRede.sincronizar()).toEqual({ tipo: 'semConexao' });
      expect((await repo.lerPreferenciaDeMarcacao())?.situacao).toBe('LOCAL');
      expect(await sincronizadorDaPreferencia(repo, enviaPreferencia(enviados)).sincronizar()).toEqual({ tipo: 'ok', enviados: 0 });
      expect(enviados).toEqual([{ ativa: false, alteradoNoAparelhoEm: p.alteradoEm }]);
      expect((await repo.lerPreferenciaDeMarcacao())?.situacao).toBe('ENVIADO');
      await sincronizadorDaPreferencia(repo, enviaPreferencia(enviados)).sincronizar();
      expect(enviados).toHaveLength(1);

      const durante = await repo.gravarPreferenciaDeMarcacao(true);
      await sincronizadorDaPreferencia(repo, async () => {
        await repo.gravarPreferenciaDeMarcacao(false);
      }).sincronizar();
      expect(durante.ativa).toBe(true);
      expect(await repo.lerPreferenciaDeMarcacao()).toMatchObject({ ativa: false, situacao: 'LOCAL' });
    });

    it('403 não derruba o ciclo nem repete em laço (fica LOCAL)', async () => {
      const repo = aparelho('u1');
      await repo.gravarPreferenciaDeMarcacao(false);
      const r = await sincronizadorDaPreferencia(repo, enviaPreferencia([], new ErroApi(403, 'PERMISSAO_NEGADA', 'Negado'))).sincronizar();
      expect(r).toEqual({ tipo: 'ok', enviados: 0 });
      expect((await repo.lerPreferenciaDeMarcacao())?.situacao).toBe('LOCAL');
    });

    it('sessão recusada: a LOCAL fica com a fila (e conta), a ENVIADA sai; "Sair" apaga as duas', async () => {
      const pendente = aparelho('u1');
      await pendente.gravarPreferenciaDeMarcacao(false);
      expect(await pendente.reterSoAFila()).toBe(1);
      expect(await aparelho('u1').lerPreferenciaDeMarcacao()).toMatchObject({ ativa: false, situacao: 'LOCAL' });
      await aparelho('u1').apagarTudo();
      expect(await aparelho('u1').lerPreferenciaDeMarcacao()).toBeNull();

      const enviada = aparelho('u2');
      const p = await enviada.gravarPreferenciaDeMarcacao(false);
      await enviada.marcarPreferenciaDeMarcacaoEnviada(p.alteradoEm);
      expect(await enviada.reterSoAFila()).toBe(0);
      expect(await aparelho('u2').lerPreferenciaDeMarcacao()).toBeNull();
    });
  });
});

describe('marcação da dieta no SQLite', () => {
  it('esquema 7 → 8: o banco antigo ganha a tabela da marcação e a fila continua', async () => {
    const fabrica = fabricaNode();
    const antigo = fabrica.banco('treinos-u8.db');
    await antigo.executar(`
      create table kv (chave text primary key, valor text not null);
      create table registro (
        id text primary key, plano_versao_id text not null, sessao_uid text not null, exercicio_uid text not null,
        serie_uid text not null, exercicio_id text, trabalho integer not null, data text not null, carga real,
        repeticoes integer, concluida integer not null, observacao text, alterado_em text not null,
        situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')), motivo text,
        etapas text, referencia_carga real, referencia_origem text, placas integer, peso_da_placa_kg real,
        unique (plano_versao_id, serie_uid, data)
      );
      create table carga_trabalho (exercicio_uid text not null, data text not null, carga real not null, primary key (exercicio_uid, data));
      insert into registro values ('r-v7', 'v1', 's1', 'e1', 'x', 'x1', 0, '2026-12-18', 20, 8, 1, null, '2026-12-18T12:00:00.000Z', 'LOCAL', null, null, null, null, null, null);
      pragma user_version = 7;
    `);
    const repo = new RepositorioSqlite(fabrica, 'u8', novoId, agora);
    expect((await repo.pendentes()).map((r) => r.id)).toEqual(['r-v7']);
    expect(await repo.listarMarcacoesDaDieta()).toEqual([]);
    const dia = await repo.registrarMarcacaoDoDia({ data: '2026-12-18', refeicoesMarcadas: [alimento('i1')], refeicoes: refeicoesDoDia });
    expect((await repo.listarMarcacoesDaDieta()).map((r) => r.id)).toEqual([dia.id]);
    expect((await antigo.primeiro<{ user_version: number }>('pragma user_version'))?.user_version).toBe(VERSAO_ESQUEMA);
  });
});

// ---- Cardio (docs/planos/cardio-registro-e-imagem.md) ----

const cardio = (extra: Partial<DadosCardio> = {}): DadosCardio => ({ data: '2026-10-07', tipo: 'ESTEIRA', duracaoSeg: 600, ...extra });
const doPlano = (serieUid: string, extra: Partial<DadosCardio> = {}) =>
  cardio({ planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid, exercicioId: 'x1', ...extra });
const doServidorCardio = (extra: Partial<RegistroCardio> = {}): RegistroCardio => ({
  id: 'remoto', data: '2026-10-07', tipo: 'BIKE', duracaoSeg: 900, removido: false, alteradoNoAparelhoEm: '2026-10-07T23:00:00.000Z', ...extra,
});
const TREINO = { planoVersaoId: 'v1', sessaoUid: 's1', data: '2026-10-07' };

describe.each(implementacoes)('cardio na fila de envio – %s', (_nome, criarAparelho) => {
  let aparelho: Aparelho;
  beforeEach(() => {
    aparelho = criarAparelho();
  });

  const sincronizadorDoCardio = (repo: RepositorioLocal, enviar: (r: RegistroCardio[]) => Promise<LoteResponse>) =>
    new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, undefined, undefined, undefined, undefined, enviar);
  const responde = (situacao: 'ACEITO' | 'RECUSADO', enviados: RegistroCardio[] = []) => async (lote: RegistroCardio[]): Promise<LoteResponse> => {
    enviados.push(...lote);
    return { resultados: lote.map((r) => ({ id: r.id, situacao, motivo: situacao === 'RECUSADO' ? 'Data fora do período aceito.' : null })) };
  };

  it('do plano é um por série e dia; avulsos podem ser vários no dia; persiste ao reabrir', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarCardio(doPlano('c1'));
    const b = await repo.registrarCardio(doPlano('c1', { duracaoSeg: 700, distanciaM: 1500 }));
    expect(b.id).toBe(a.id);
    await repo.registrarCardio(doPlano('c2'));
    const avulso = await repo.registrarCardio(cardio());
    await repo.registrarCardio(cardio());
    await repo.registrarCardio({ ...avulso, duracaoSeg: 601 });
    await repo.fechar();
    const lista = await aparelho('u1').listarCardios();
    expect(lista).toHaveLength(4);
    expect(lista.find((r) => r.id === a.id)).toMatchObject({ duracaoSeg: 700, distanciaM: 1500, situacao: 'LOCAL' });
    expect(lista.find((r) => r.id === avulso.id)?.duracaoSeg).toBe(601);
  });

  it('batimento e calorias não são gravados nem enviados (D15)', async () => {
    // Ao liberar a trava, o depósito e o envio precisam ganhar os dois campos.
    expect(BATIMENTO_E_CALORIAS_LIBERADOS).toBe(false);
    const repo = aparelho('u1');
    const comSensiveis = { ...cardio({ esforco: 7 }), batimentoMedio: 150, calorias: 300 };
    await repo.registrarCardio(comSensiveis);
    const enviados: RegistroCardio[] = [];
    await sincronizadorDoCardio(repo, responde('ACEITO', enviados)).sincronizar();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ esforco: 7 });
    for (const r of [enviados[0], (await repo.listarCardios())[0]]) {
      expect(r).not.toHaveProperty('batimentoMedio');
      expect(r).not.toHaveProperty('calorias');
    }
  });

  it('envia uma vez, o reenvio leva o mesmo id e o RECUSADO vira FALHOU até "tentar de novo"', async () => {
    const repo = aparelho('u1');
    const r = await repo.registrarCardio(doPlano('c1'));
    const enviados: RegistroCardio[] = [];
    await sincronizadorDoCardio(repo, responde('ACEITO', enviados)).sincronizar();
    await sincronizadorDoCardio(repo, responde('ACEITO', enviados)).sincronizar();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ id: r.id, serieUid: 'c1', removido: false, alteradoNoAparelhoEm: r.alteradoEm });
    await repo.registrarCardio(doPlano('c1', { duracaoSeg: 650 }));
    await sincronizadorDoCardio(repo, responde('RECUSADO', enviados)).sincronizar();
    expect(enviados[1].id).toBe(r.id);
    expect((await repo.listarCardios())[0]).toMatchObject({ situacao: 'FALHOU', motivo: 'Data fora do período aceito.' });
    expect(await repo.pendentesCardios()).toEqual([]);
    expect(await repo.reenviarFalhas()).toBe(1);
    expect(await repo.pendentesCardios()).toHaveLength(1);
  });

  it('mudança feita durante o envio continua na fila', async () => {
    const repo = aparelho('u1');
    await repo.registrarCardio(doPlano('c1'));
    await sincronizadorDoCardio(repo, async (lote) => {
      await repo.registrarCardio(doPlano('c1', { duracaoSeg: 800 }));
      return responde('ACEITO')(lote);
    }).sincronizar();
    expect((await repo.listarCardios())[0]).toMatchObject({ duracaoSeg: 800, situacao: 'LOCAL' });
    expect(await repo.pendentesCardios()).toHaveLength(1);
  });

  it.each([404, 405, 501, 503])('rota ainda inexistente (%i): fica LOCAL, sem erro', async (status) => {
    const repo = aparelho('u1');
    await repo.registrarCardio(cardio());
    const r = await sincronizadorDoCardio(repo, async () => { throw new ErroApi(status, 'X', 'x'); }).sincronizar();
    expect(r.tipo).toBe('ok');
    expect(await repo.pendentesCardios()).toHaveLength(1);
  });

  it('403 marca FALHOU com texto neutro; a trava do contrato e o 500 deixam LOCAL', async () => {
    const repo = aparelho('u1');
    await repo.registrarCardio(cardio());
    for (const erro of [new ErroApi(403, 'CONTRATO_PENDENTE', 'x'), new ErroApi(500, 'X', 'x')]) {
      const r = await sincronizadorDoCardio(repo, async () => { throw erro; }).sincronizar();
      expect(r.tipo).toBe('semConexao');
      expect(await repo.pendentesCardios()).toHaveLength(1);
    }
    await sincronizadorDoCardio(repo, async () => { throw new ErroApi(403, 'ACESSO_NEGADO', 'x'); }).sincronizar();
    expect((await repo.listarCardios())[0]).toMatchObject({ situacao: 'FALHOU', motivo: MOTIVO_CARDIO_RECUSADO });
  });

  it('um 5xx do cardio não segura as séries (é o último depósito do ciclo)', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('s1'));
    await repo.registrarCardio(cardio());
    await sincronizadorDoCardio(repo, async () => { throw new ErroApi(500, 'X', 'x'); }).sincronizar();
    expect(await repo.pendentes()).toEqual([]);
    expect(await repo.pendentesCardios()).toHaveLength(1);
  });

  it('série ainda na fila depois do envio: o cardio espera o próximo ciclo', async () => {
    const repo = aparelho('u1');
    await repo.registrar(serie('s1'));
    await repo.registrarCardio(cardio());
    const enviados: RegistroCardio[] = [];
    await new Sincronizador(repo, async () => ({ resultados: [] }), aceitaTudoMobilidade, undefined, undefined, undefined, undefined, undefined, undefined, undefined, responde('ACEITO', enviados)).sincronizar();
    expect(enviados).toEqual([]);
    expect(await repo.pendentesCardios()).toHaveLength(1);
  });

  it('salvar marca o ✓ na data da sessão, uma vez; avulso e removido não marcam', async () => {
    const repo = aparelho('u1');
    const dados = doPlano('c1', { data: '2026-10-06' });
    const marca = serieDoCardio(dados, await repo.listar());
    expect(marca).toMatchObject({ serieUid: 'c1', data: '2026-10-06', concluida: true, carga: null, repeticoes: null, trabalho: false });
    await repo.registrar(marca!);
    expect(serieDoCardio(dados, await repo.listar())).toBeNull();
    expect(serieDoCardio(cardio(), [])).toBeNull();
    // Excluir desmarca a série marcada sem perder campo. A que não está carregada não vira registro inventado (o servidor
    // desmarca); a já desmarcada, não muda.
    const excluir = { ...dados, removido: true };
    const comDados = (await repo.listar()).map((r) => ({ ...r, observacao: 'leve', carga: 5, repeticoes: 3 }));
    expect(serieDoCardio(excluir, comDados)).toMatchObject({ serieUid: 'c1', concluida: false, observacao: 'leve', carga: 5, repeticoes: 3 });
    expect(serieDoCardio(excluir, [])).toBeNull();
    await repo.registrar(serieDoCardio(excluir, await repo.listar())!);
    expect(serieDoCardio(excluir, await repo.listar())).toBeNull();
    expect(serieDoCardio({ ...cardio(), removido: true }, [])).toBeNull();
    // Desmarcou, trocou o exercício do dia e registrou: o ✓ vai com o exercício do cardio, não com o antigo.
    expect(serieDoCardio({ ...dados, exercicioId: 'x2' }, await repo.listar())).toMatchObject({ concluida: true, exercicioId: 'x2' });
  });

  it('o do aparelho ganha do servidor e o removido esconde a cópia do servidor', async () => {
    const repo = aparelho('u1');
    const remotos = cardiosLidosDoServidor([
      doServidorCardio(),
      doServidorCardio({ id: 'outro-id', planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid: 'c1' }),
    ]);
    await repo.registrarCardio(doPlano('c1'));
    expect(fundirCardios(await repo.listarCardios(), remotos)).toHaveLength(2);
    // Excluir o avulso que só o servidor tem: mesmo id e mudança mais nova que a dele, apesar do relógio atrasado daqui.
    const removido = await repo.registrarCardio({ ...remotos[0], removido: true });
    expect(removido.id).toBe('remoto');
    expect(removido.alteradoEm > remotos[0].alteradoEm).toBe(true);
    const vivos = fundirCardios(await repo.listarCardios(), remotos).filter((r) => !r.removido);
    expect(vivos.map((r) => r.serieUid)).toEqual(['c1']);
    expect(await repo.pendentesCardios()).toHaveLength(2);
  });

  it('mover para hoje grava um novo (id novo) e remove o antigo, sem sobrescrever o de hoje', async () => {
    const repo = aparelho('u1');
    const a = await repo.registrarCardio(doPlano('c1'));
    await repo.registrarCardio(doPlano('c2'));
    const deHoje = await repo.registrarCardio(doPlano('c2', { data: '2026-10-08', duracaoSeg: 999 }));
    await repo.registrarCardio(cardio());
    const mover = cardiosParaMoverParaHoje(fundirCardios(await repo.listarCardios(), []), TREINO, '2026-10-08');
    for (const c of [...mover.novos, ...mover.removidos]) await repo.registrarCardio(c);
    const lista = await repo.listarCardios();
    const vivos = lista.filter((r) => !r.removido && r.serieUid);
    expect(vivos.map((r) => [r.serieUid, r.data, r.duracaoSeg]).sort()).toEqual([['c1', '2026-10-08', 600], ['c2', '2026-10-08', 999]]);
    expect(vivos.find((r) => r.serieUid === 'c1')?.id).not.toBe(a.id);
    expect(vivos.find((r) => r.serieUid === 'c2')?.id).toBe(deHoje.id);
    expect(lista.filter((r) => r.removido).map((r) => r.data)).toEqual(['2026-10-07', '2026-10-07']);
  });

  it('descartar o treino marca como removido o cardio da sessão (inclusive o do servidor), não o avulso', async () => {
    const repo = aparelho('u1');
    await repo.registrarCardio(doPlano('c1'));
    await repo.registrarCardio(cardio());
    const remotos = cardiosLidosDoServidor([doServidorCardio({ planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid: 'c9' })]);
    for (const c of cardiosParaDescartar(fundirCardios(await repo.listarCardios(), remotos), TREINO)) await repo.registrarCardio(c);
    const lista = await repo.listarCardios();
    expect(lista.filter((r) => r.removido).map((r) => r.serieUid).sort()).toEqual(['c1', 'c9']);
    expect(lista.filter((r) => !r.removido)).toHaveLength(1);
  });

  it('cronômetro: pausa, app morto, reabre pelo relógio e mantém a data do começo na virada do dia', async () => {
    const t0 = Date.parse('2026-10-07T23:59:00Z');
    const repo = aparelho('u1');
    expect(await repo.lerCardioEmAndamento()).toBeNull();
    await repo.salvarCardioEmAndamento({ data: '2026-10-07', tipo: null, timer: pausarTimer(iniciarTimer(t0), t0 + 90_000) });
    await repo.fechar();
    const depois = aparelho('u1');
    const lido = (await depois.lerCardioEmAndamento())!;
    expect(lido.data).toBe('2026-10-07');
    expect(segundosFeitos(lido.timer, t0 + DIA_MS)).toBe(90);
    expect(segundosFeitos(retomarTimer(lido.timer, t0 + DIA_MS), t0 + DIA_MS + 10_000)).toBe(100);
    await depois.salvarCardioEmAndamento(null);
    expect(await depois.lerCardioEmAndamento()).toBeNull();
  });

  it('sessão recusada: fica só o cardio não enviado (o em andamento sai); ao voltar ele é enviado; vencida é apagada', async () => {
    const repo = aparelho('u1');
    const enviado = await repo.registrarCardio(cardio());
    await repo.aplicarResultadosCardios([enviado], [{ id: enviado.id, situacao: 'ACEITO', motivo: null }]);
    const fica = await repo.registrarCardio(cardio());
    await repo.salvarCardioEmAndamento({ data: '2026-10-07', tipo: 'BIKE', timer: iniciarTimer(0) });
    expect(await repo.reterSoAFila()).toBe(1);
    const volta = aparelho('u1');
    expect(await volta.descartarFilaRetidaVencida()).toBe('retida');
    expect((await volta.listarCardios()).map((r) => r.id)).toEqual([fica.id]);
    expect(await volta.lerCardioEmAndamento()).toBeNull();
    const vencida = aparelho('u1', () => new Date(Date.parse('2027-01-01T00:00:00Z')));
    expect(await vencida.descartarFilaRetidaVencida()).toBe('vencida');
    expect(await vencida.listarCardios()).toEqual([]);
  });

  it('é de cada aluno e sai ao sair da conta', async () => {
    const ana = aparelho('u1');
    await ana.registrarCardio(cardio());
    expect(await aparelho('u2').listarCardios()).toEqual([]);
    await ana.apagarTudo();
    expect(await aparelho('u1').listarCardios()).toEqual([]);
  });
});

describe('cardio no SQLite', () => {
  it('esquema 13 → 14: ganha a tabela e a fila que já existia continua', async () => {
    const fabrica = fabricaNode();
    const antigo = fabrica.banco('treinos-u13.db');
    const repo = new RepositorioSqlite(fabrica, 'u13', novoId, agora);
    await repo.registrar(serie('fila'));
    await repo.fechar();
    await antigo.executar('drop table registro_cardio; pragma user_version = 13;');
    const reaberto = new RepositorioSqlite(fabrica, 'u13', novoId, agora);
    await reaberto.registrarCardio(cardio());
    expect(await reaberto.listarCardios()).toHaveLength(1);
    expect(await reaberto.pendentes()).toHaveLength(1);
  });
});

it('pacote guardado que o app já não lê (outra versão do app o gravou) é apagado e marca a recusa', async () => {
  const kv = emMemoria();
  await kv.gravar('treinos:u1:pacote', JSON.stringify({ salvoEm: '2026-10-19T12:00:00Z', pacote: { treino: null } }));
  const repo = new RepositorioChaveValor(kv, 'u1', novoId);
  expect(await repo.lerPacote()).toBeNull();
  expect(await kv.ler('treinos:u1:pacote')).toBeNull();
  expect(await repo.lerPacoteRecusado()).toBe(true);
});

/**
 * D6 revista (29/12): o que o aluno fez no plano antigo que ainda estava no aparelho chega inteiro, e o que tinha ficado como
 * falha por pasta concluída volta sozinho para a fila, sem laço quando a nova recusa é por outro motivo.
 */
describe.each(implementacoes)('plano anterior na fila de envio – %s', (_nome, criarAparelho) => {
  const OUTRO = 'Série não existe nesta versão do plano.';
  const doPlano = { planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid: 'bike' };

  /** Um envio de cada depósito, na ordem em que o sincronizador os chama. */
  function servidor(repo: RepositorioLocal, motivo: (deposito: string, r: { id: string; serieUid?: string }) => string | null) {
    const enviados: string[] = [];
    const rota = (deposito: string) => async (registros: { id: string }[]): Promise<LoteResponse> => {
      enviados.push(...registros.map(() => deposito));
      return {
        resultados: registros.map((r) => {
          const m = motivo(deposito, r);
          return { id: r.id, situacao: m ? 'RECUSADO' : 'ACEITO', motivo: m };
        }),
      };
    };
    const sync = new Sincronizador(repo, rota('series'), rota('mobilidade'), conclusoesLigadas(rota('conclusoes')),
      undefined, undefined, undefined, undefined, undefined, undefined, rota('cardios'));
    return { sync, enviados };
  }

  const treinar = async (repo: RepositorioLocal) => {
    await repo.registrar(serie('a'));
    await repo.registrar(serie('b'));
    await repo.registrarMobilidade(item('m1'));
    await repo.registrarCardio({ data: '2026-10-07', tipo: 'ESTEIRA', duracaoSeg: 600, ...doPlano });
    await repo.registrarSessaoConcluida(treino('s1'));
  };

  const situacoes = async (repo: RepositorioLocal) =>
    [...(await repo.listar()), ...(await repo.listarMobilidade()), ...(await repo.listarCardios()), ...(await repo.listarSessoesConcluidas())]
      .map((r) => r.situacao);

  it('offline no plano antigo, o novo chega antes do envio: nada se perde e tudo vai na versão antiga', async () => {
    const repo = criarAparelho()('u1');
    await repo.salvarPacote(pacoteLegivel('antigo'));
    await treinar(repo);
    const semRede = new Sincronizador(repo, async () => {
      throw new ErroApi(0, 'SEM_CONEXAO', 'sem rede');
    }, aceitaTudoMobilidade);
    expect((await semRede.sincronizar()).tipo).toBe('semConexao');
    await repo.salvarPacote(pacoteLegivel('novo'));
    const { sync, enviados } = servidor(repo, () => null);
    expect((await sync.sincronizar()).tipo).toBe('ok');
    expect(enviados).toEqual(['series', 'series', 'mobilidade', 'conclusoes', 'cardios']);
    expect(await situacoes(repo)).toEqual(Array(5).fill('ENVIADO'));
    expect((await repo.listar()).map((r) => r.planoVersaoId)).toEqual(['v1', 'v1']);
  });

  it('o que falhou por pasta concluída volta sozinho com a conclusão do treino, e o resto fica como estava', async () => {
    const aparelho = criarAparelho();
    const repo = aparelho('u1');
    await treinar(repo);
    await repo.registrar(serie('ruim'));
    await repo.registrarSessaoConcluida(treino('s2'));
    const antigo = servidor(repo, (deposito, r) =>
      deposito === 'conclusoes' ? RECUSA_SEM_SERIES : r.serieUid === 'ruim' ? OUTRO : RECUSA_DE_PASTA_CONCLUIDA);
    await antigo.sync.sincronizar();
    expect(await situacoes(repo)).toEqual(Array(7).fill('FALHOU'));

    await repo.fechar();
    const reaberto = aparelho('u1');
    // As duas séries, a mobilidade, o cardio e a conclusão de s1; a série de outro motivo e a conclusão de s2 ficam.
    expect(await reaberto.reenviarRecusadosDaPastaConcluida('2026-08-01')).toBe(5);
    expect((await reaberto.listar()).find((r) => r.serieUid === 'ruim')).toMatchObject({ situacao: 'FALHOU', motivo: OUTRO });
    expect((await reaberto.listarSessoesConcluidas()).map((r) => [r.sessaoUid, r.situacao])).toEqual([['s1', 'LOCAL'], ['s2', 'FALHOU']]);
    const novo = servidor(reaberto, () => null);
    await novo.sync.sincronizar();
    expect(novo.enviados).toEqual(['series', 'series', 'mobilidade', 'conclusoes', 'cardios']);
    expect(await reaberto.reenviarRecusadosDaPastaConcluida('2026-08-01')).toBe(0);
  });

  it('versão nova ilegível no meio do treino: não entra, não há retenção e outra sessão grava no dia seguinte', async () => {
    const repo = criarAparelho()('u1');
    const painel = (versaoId: string, conteudo: unknown) => ({ ...pacoteLegivel(versaoId), treino: { versaoId, conteudo }, ultimasCargas: {} }) as never;
    await repo.salvarPacote(painel('v1', { sessoes: [] }));
    await repo.registrar(serie('a'));
    const andamento = { registros: await repo.listar(), inicios: {}, conclusoes: [] };
    const novo = pacoteParaGuardar({ salvo: (await repo.lerPacote())!.pacote, novo: painel('v2', { sessoes: 'formato mais novo' }), andamento, hoje: '2026-10-07', agora: agora() });
    expect(novo.retencao?.treino?.versaoId).toBe('v2');
    await repo.salvarPacote(novo);
    const guardado = (await repo.lerPacote())!.pacote;
    expect(guardado.treino?.versaoId).toBe('v1');
    expect(guardado.retencao).toBeUndefined();
    expect(await repo.lerPacoteRecusado()).toBe(true);
    expect(podeGravarNoTreino(guardado, { planoVersaoId: 'v1', sessaoUid: 's2', data: '2026-10-08' })).toBe(true);
  });

  it('conclusão fora da janela não volta para a fila: continua como falha, à vista', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrar(serie('a'));
    await repo.registrarSessaoConcluida(treino('s1'));
    await servidor(repo, (deposito) => (deposito === 'conclusoes' ? RECUSA_SEM_SERIES : RECUSA_DE_PASTA_CONCLUIDA)).sync.sincronizar();
    expect(await repo.reenviarRecusadosDaPastaConcluida('2026-12-01')).toBe(1);
    expect((await repo.listarSessoesConcluidas())[0]).toMatchObject({ situacao: 'FALHOU', motivo: RECUSA_SEM_SERIES });
  });

  it('recusado de novo por outro motivo: não volta na abertura seguinte', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrar(serie('a'));
    await servidor(repo, () => RECUSA_DE_PASTA_CONCLUIDA).sync.sincronizar();
    expect(await repo.reenviarRecusadosDaPastaConcluida('2026-08-01')).toBe(1);
    await servidor(repo, () => OUTRO).sync.sincronizar();
    expect(await repo.reenviarRecusadosDaPastaConcluida('2026-08-01')).toBe(0);
    expect((await repo.listar())[0]).toMatchObject({ situacao: 'FALHOU', motivo: OUTRO });
  });
});

// "Senti dor" (cuidados A2): fica no aparelho sem internet, vai uma vez e sobrevive à sessão recusada.
describe.each(implementacoes)('relato de dor na fila – %s', (_nome, criarAparelho) => {
  const dor: DorRelatada = { pedidoId: 'dor-1', regiao: 'JOELHO', regiaoTexto: null, lado: null, intensidade: 7, data: '2026-10-19', exercicioId: null };
  const comDor = (repo: RepositorioLocal, enviarDor: (d: typeof dor) => Promise<void>) =>
    new Sincronizador(repo, aceitaTudo, aceitaTudoMobilidade, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, enviarDor);

  it('sem conexão fica na fila; com ela vai uma vez e sai', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrarDor(dor);
    await repo.registrarDor(dor);
    expect(await comDor(repo, async () => { throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão'); }).sincronizar()).toMatchObject({ tipo: 'semConexao' });
    expect(await repo.pendentesDor()).toEqual([dor]);
    const enviados: unknown[] = [];
    expect(await comDor(repo, async (d) => { enviados.push(d); }).sincronizar()).toMatchObject({ tipo: 'ok' });
    expect(enviados).toEqual([dor]);
    expect(await repo.pendentesDor()).toEqual([]);
  });

  it('a recusa de um relato não segura os seguintes', async () => {
    const repo = criarAparelho()('u1');
    await repo.registrarDor(dor);
    await repo.registrarDor({ ...dor, pedidoId: 'dor-2' });
    const resultado = await comDor(repo, async (d) => { if (d.pedidoId === 'dor-1') throw new ErroApi(422, 'CUIDADO_LIMITE', 'Limite.'); }).sincronizar();
    expect(resultado).toEqual({ tipo: 'erro', mensagem: 'Limite.' });
    expect(await repo.pendentesDor()).toEqual([dor]);
  });

  it('recusa do servidor não apaga o relato, e a sessão recusada o guarda', async () => {
    const aparelho = criarAparelho();
    const repo = aparelho('u1');
    await repo.registrarDor(dor);
    expect(await comDor(repo, async () => { throw new ErroApi(422, 'CUIDADO_LIMITE', 'Limite.'); }).sincronizar()).toEqual({ tipo: 'erro', mensagem: 'Limite.' });
    expect(await repo.reterSoAFila()).toBe(1);
    expect(await aparelho('u1').pendentesDor()).toEqual([dor]);
  });
});
