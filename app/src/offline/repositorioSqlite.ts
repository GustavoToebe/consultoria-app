import type { AnamneseDetalhe, Atualizacao, DemonstracaoDoAluno, EtapaRegistrada, DietaDoAluno, MobilidadeDoAluno, OrigemDaReferencia, PainelAluno, PreferenciaDeAgua, DorRelatada } from '../api/tipos';
import { nomeDoBanco, prepararEsquema, type BancoSql, type ConexaoSql, type FabricaBanco, type ValorSql } from './banco';
import type { ListaDeComprasSalva } from '../dominio/listaDeComprasDoAluno';
import { aplicarRascunho, podarRascunhos, semRascunhosDaSerie, type MudancaDoRascunho, type RascunhosDeSerie } from '../dominio/rascunhoDaSerie';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import type { UltimaNota } from '../dominio/notaDoExercicio';
import { pacoteNoFormatoAtual } from './formatoDoPacote';
import { lerPlacasSalvas, type PlacasSalvas } from './placasDoAluno';
import { lerCargaExtra } from '../dominio/unidadeDeCarga';
import { lerMontagem } from '../dominio/aparelho';
import { ehDoPlano } from '../dominio/registroDeCardio';
import { lerAparelhosLocais, reenviarAparelhos, type AparelhoLocal } from '../dominio/aparelhoSincronizado';
import { RECUSA_DE_PASTA_CONCLUIDA, RECUSA_SEM_SERIES } from '../dominio/planoConcluido';
import {
  filaRetidaVenceu,
  instanteDaDigitacao,
  limiteGuardados,
  proximoInstante,
  registroComPlacas,
  type DadosAgua,
  type DadosMarcacaoDoDia,
  type DadosMidia,
  type DadosNota,
  type DadosRegistro,
  type HistoricoSemanaSalvo,
  type MarcaDaFilaRetida,
  type MudancaDaMidia,
  type DadosMobilidade,
  type DadosSessaoConcluida,
  type PacoteSalvo,
  type MarcacaoDoDiaLocal,
  type PreferenciaDeAguaLocal,
  type PreferenciaDeMarcacaoLocal,
  type RegistroAguaLocal,
  type RegistroLocal,
  type RegistroMobilidadeLocal,
  type RegistroNotaLocal,
  type RegistroSessaoConcluidaLocal,
  type RepositorioLocal,
  type RascunhoAtualizacao,
  type ResultadoEnvio,
  type SituacaoDaFilaRetida,
  aparelhosRetidos,
  chaveDosDadosDoCardio,
  registroDeCardioLocal,
  type CardioEmAndamento,
  type DadosCardio,
  type RegistroCardioLocal,
} from './repositorioLocal';

interface LinhaRegistro {
  id: string;
  plano_versao_id: string;
  sessao_uid: string;
  exercicio_uid: string;
  serie_uid: string;
  exercicio_id: string | null;
  trabalho: number;
  data: string;
  carga: number | null;
  repeticoes: number | null;
  concluida: number;
  observacao: string | null;
  alterado_em: string;
  situacao: RegistroLocal['situacao'];
  motivo: string | null;
  etapas: string | null;
  referencia_carga: number | null;
  referencia_origem: string | null;
  placas: number | null;
  peso_da_placa_kg: number | null;
  carga_extra: string | null;
  montagem: string | null;
}

const COLUNAS =
  'id, plano_versao_id, sessao_uid, exercicio_uid, serie_uid, exercicio_id, trabalho, data, carga, repeticoes, ' +
  'concluida, observacao, alterado_em, situacao, motivo, etapas, referencia_carga, referencia_origem, placas, peso_da_placa_kg, carga_extra, montagem';

/** Etapas guardadas como JSON numa coluna de texto; texto ilegível vira nulo (o registro continua, sem detalhe). */
function lerEtapas(texto: string | null): EtapaRegistrada[] | null {
  if (!texto) return null;
  try {
    const lidas: unknown = JSON.parse(texto);
    return Array.isArray(lidas) ? (lidas as EtapaRegistrada[]) : null;
  } catch {
    return null;
  }
}

const paraRegistro = (l: LinhaRegistro): RegistroLocal => ({
  id: l.id,
  planoVersaoId: l.plano_versao_id,
  sessaoUid: l.sessao_uid,
  exercicioUid: l.exercicio_uid,
  serieUid: l.serie_uid,
  exercicioId: l.exercicio_id,
  trabalho: l.trabalho === 1,
  data: l.data,
  carga: l.carga,
  repeticoes: l.repeticoes,
  concluida: l.concluida === 1,
  observacao: l.observacao,
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
  etapas: lerEtapas(l.etapas),
  referenciaCarga: l.referencia_carga,
  referenciaOrigem: (l.referencia_origem as OrigemDaReferencia | null) ?? null,
  placas: l.placas,
  pesoDaPlacaKg: l.peso_da_placa_kg,
  cargaExtra: lerCargaExtra(l.carga_extra),
  montagem: lerMontagem(l.montagem),
});

interface LinhaMobilidade {
  id: string;
  plano_versao_id: string;
  secao_uid: string;
  item_uid: string;
  data: string;
  feito: number;
  alterado_em: string;
  situacao: RegistroMobilidadeLocal['situacao'];
  motivo: string | null;
}

const COLUNAS_MOBILIDADE = 'id, plano_versao_id, secao_uid, item_uid, data, feito, alterado_em, situacao, motivo';

const paraMobilidade = (l: LinhaMobilidade): RegistroMobilidadeLocal => ({
  id: l.id,
  planoVersaoId: l.plano_versao_id,
  secaoUid: l.secao_uid,
  itemUid: l.item_uid,
  data: l.data,
  feito: l.feito === 1,
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
});

interface LinhaCardio {
  id: string;
  data: string;
  tipo: RegistroCardioLocal['tipo'];
  plano_versao_id: string | null;
  sessao_uid: string | null;
  exercicio_uid: string | null;
  serie_uid: string | null;
  exercicio_id: string | null;
  duracao_seg: number;
  distancia_m: number | null;
  inclinacao: number | null;
  nivel: number | null;
  andares: number | null;
  esforco: number | null;
  removido: number;
  alterado_em: string;
  situacao: RegistroCardioLocal['situacao'];
  motivo: string | null;
}

const COLUNAS_CARDIO =
  'id, data, tipo, plano_versao_id, sessao_uid, exercicio_uid, serie_uid, exercicio_id, duracao_seg, distancia_m, inclinacao, nivel, andares, esforco, removido, alterado_em, situacao, motivo';

const ATUALIZA_CARDIO = COLUNAS_CARDIO.split(', ').slice(1).map((c) => `${c} = excluded.${c}`).join(', ');

const paraCardio = (l: LinhaCardio): RegistroCardioLocal => ({
  id: l.id,
  data: l.data,
  tipo: l.tipo,
  planoVersaoId: l.plano_versao_id,
  sessaoUid: l.sessao_uid,
  exercicioUid: l.exercicio_uid,
  serieUid: l.serie_uid,
  exercicioId: l.exercicio_id,
  duracaoSeg: l.duracao_seg,
  distanciaM: l.distancia_m,
  inclinacao: l.inclinacao,
  nivel: l.nivel,
  andares: l.andares,
  esforco: l.esforco,
  removido: l.removido === 1,
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
});

interface LinhaSessaoConcluida {
  id: string;
  plano_versao_id: string;
  sessao_uid: string;
  data: string;
  concluida: number;
  resultado: RegistroSessaoConcluidaLocal['resultado'];
  duracao_segundos: number | null;
  comentario: string | null;
  nome: string | null;
  inicio_em: string | null;
  esforco: number | null;
  so_guia: number | null;
  alterado_em: string;
  situacao: RegistroSessaoConcluidaLocal['situacao'];
  motivo: string | null;
}

const COLUNAS_CONCLUIDA =
  'id, plano_versao_id, sessao_uid, data, concluida, resultado, duracao_segundos, comentario, nome, inicio_em, esforco, so_guia, alterado_em, situacao, motivo';

const paraSessaoConcluida = (l: LinhaSessaoConcluida): RegistroSessaoConcluidaLocal => ({
  id: l.id,
  planoVersaoId: l.plano_versao_id,
  sessaoUid: l.sessao_uid,
  data: l.data,
  concluida: l.concluida === 1,
  resultado: l.resultado,
  duracaoSegundos: l.duracao_segundos,
  comentario: l.comentario,
  nome: l.nome,
  inicioEm: l.inicio_em,
  esforco: l.esforco,
  ...(l.so_guia ? { soGuia: true } : {}),
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
});

interface LinhaNota {
  id: string;
  plano_versao_id: string;
  sessao_uid: string;
  exercicio_uid: string;
  exercicio_id: string | null;
  data: string;
  texto: string | null;
  alterado_em: string;
  situacao: RegistroNotaLocal['situacao'];
  motivo: string | null;
}

const COLUNAS_NOTA = 'id, plano_versao_id, sessao_uid, exercicio_uid, exercicio_id, data, texto, alterado_em, situacao, motivo';

const paraNota = (l: LinhaNota): RegistroNotaLocal => ({
  id: l.id,
  planoVersaoId: l.plano_versao_id,
  sessaoUid: l.sessao_uid,
  exercicioUid: l.exercicio_uid,
  exercicioId: l.exercicio_id,
  data: l.data,
  texto: l.texto,
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
});

interface LinhaMidia {
  id: string;
  sessao_concluida_id: string;
  tipo: MidiaPendente['tipo'];
  uri_local: string;
  tamanho: number;
  duracao_segundos: number | null;
  estado: MidiaPendente['estado'];
  tentativas: number;
  proxima_tentativa_em: string | null;
  motivo: string | null;
  criada_em: string;
}

const COLUNAS_MIDIA = 'id, sessao_concluida_id, tipo, uri_local, tamanho, duracao_segundos, estado, tentativas, proxima_tentativa_em, motivo, criada_em';
/** As colunas da mídia com o apelido da tabela, para o `join` com a sessão concluída. */
const COLUNAS_MIDIA_M = COLUNAS_MIDIA.split(', ').map((c) => `m.${c}`).join(', ');

const paraMidia = (l: LinhaMidia): MidiaPendente => ({
  id: l.id,
  sessaoConcluidaId: l.sessao_concluida_id,
  tipo: l.tipo,
  uriLocal: l.uri_local,
  tamanho: l.tamanho,
  duracaoSegundos: l.duracao_segundos,
  estado: l.estado,
  tentativas: l.tentativas,
  proximaTentativaEm: l.proxima_tentativa_em,
  motivo: l.motivo,
  criadaEm: l.criada_em,
});

interface LinhaAgua {
  id: string;
  data: string;
  agua_ml: number;
  registros: string | null;
  alterado_em: string;
  situacao: RegistroAguaLocal['situacao'];
  motivo: string | null;
}

const COLUNAS_AGUA = 'id, data, agua_ml, registros, alterado_em, situacao, motivo';

const paraAgua = (l: LinhaAgua): RegistroAguaLocal => ({
  id: l.id,
  data: l.data,
  aguaMl: l.agua_ml,
  registros: l.registros === null ? null : (JSON.parse(l.registros) as RegistroAguaLocal['registros']),
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
});

interface LinhaMarcacao {
  id: string;
  data: string;
  refeicoes_marcadas: string;
  refeicoes: string;
  alterado_em: string;
  situacao: MarcacaoDoDiaLocal['situacao'];
  motivo: string | null;
}

const COLUNAS_MARCACAO = 'id, data, refeicoes_marcadas, refeicoes, alterado_em, situacao, motivo';

const paraMarcacao = (l: LinhaMarcacao): MarcacaoDoDiaLocal => ({
  id: l.id,
  data: l.data,
  refeicoesMarcadas: JSON.parse(l.refeicoes_marcadas) as MarcacaoDoDiaLocal['refeicoesMarcadas'],
  refeicoes: JSON.parse(l.refeicoes) as MarcacaoDoDiaLocal['refeicoes'],
  alteradoEm: l.alterado_em,
  situacao: l.situacao,
  motivo: l.motivo,
});

const paraLinha = (r: RegistroLocal): ValorSql[] => [
  r.id,
  r.planoVersaoId,
  r.sessaoUid,
  r.exercicioUid,
  r.serieUid,
  r.exercicioId,
  r.trabalho ? 1 : 0,
  r.data,
  r.carga,
  r.repeticoes,
  r.concluida ? 1 : 0,
  r.observacao,
  r.alteradoEm,
  r.situacao,
  r.motivo,
  r.etapas ? JSON.stringify(r.etapas) : null,
  r.referenciaCarga ?? null,
  r.referenciaOrigem ?? null,
  r.placas ?? null,
  r.pesoDaPlacaKg ?? null,
  r.cargaExtra ? JSON.stringify(r.cargaExtra) : null,
  r.montagem ? JSON.stringify(r.montagem) : null,
];

const INSERIR_REGISTRO = `insert into registro (${COLUNAS}) values (${COLUNAS.split(',').map(() => '?').join(', ')})`;

/**
 * Repositório do aluno no celular: um banco SQLite por usuário (`treinos-<usuarioId>.db`). Cada operação roda numa
 * transação, e uma por vez (fila em memória), como o repositório chave-valor. Gravar uma série mexe só na linha dela,
 * não reescreve a lista inteira.
 */
export class RepositorioSqlite implements RepositorioLocal {
  private fila: Promise<unknown> = Promise.resolve();
  private conexao: Promise<ConexaoSql> | null = null;
  private encerrado = false;

  constructor(
    private readonly fabrica: FabricaBanco,
    readonly usuarioId: string,
    private readonly novoId: () => string,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  private get nome() {
    return nomeDoBanco(this.usuarioId);
  }

  private abrir(): Promise<ConexaoSql> {
    if (!this.conexao) {
      const abrindo = (async () => {
        const conexao = await this.fabrica.abrir(this.nome);
        await prepararEsquema(conexao.banco);
        return conexao;
      })();
      // Falhou ao abrir: a próxima operação tenta de novo.
      abrindo.catch(() => {
        if (this.conexao === abrindo) this.conexao = null;
      });
      this.conexao = abrindo;
    }
    return this.conexao;
  }

  /**
   * Uma operação por vez, como no chave-valor. Depois de `apagarTudo` (sair da conta) não abre o banco de novo:
   * leitura devolve vazio e escrita é ignorada, para nada recriar o arquivo de quem saiu.
   */
  private emFila<T>(semBanco: T, op: (banco: BancoSql) => Promise<T>): Promise<T> {
    const executar = async () => {
      if (this.encerrado) return semBanco;
      const { banco } = await this.abrir();
      return op(banco);
    };
    const resultado = this.fila.then(executar, executar);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  // ---- Documentos (pacote e dieta) ----
  lerAtualizacao(): Promise<Atualizacao | null> { return this.emFila(null,b => this.lerDocumento(b,'atualizacao')); }
  salvarAtualizacao(atualizacao: Atualizacao): Promise<void> { return this.emFila(undefined,b => this.gravarDocumento(b,'atualizacao',atualizacao)); }
  lerRascunhoAtualizacao(pastaId: string): Promise<RascunhoAtualizacao | null> {
    return this.emFila(null,b => this.lerDocumento(b,`atualizacao:rascunho:${pastaId}`));
  }
  salvarRascunhoAtualizacao(pastaId: string, rascunho: RascunhoAtualizacao): Promise<void> {
    return this.emFila(undefined,b => this.gravarDocumento(b,`atualizacao:rascunho:${pastaId}`,rascunho));
  }
  apagarRascunhoAtualizacao(pastaId: string): Promise<void> {
    return this.emFila(undefined, async b => { await b.rodar('delete from kv where chave = ?',[`atualizacao:rascunho:${pastaId}`]); });
  }
  lerAnamnese(): Promise<AnamneseDetalhe | null> { return this.emFila(null,b => this.lerDocumento<AnamneseDetalhe>(b,'anamnese')); }
  salvarAnamnese(anamnese: AnamneseDetalhe | null): Promise<void> { return this.emFila(undefined,b => this.gravarDocumento(b,'anamnese',anamnese)); }
  lerRascunhoAnamnese(anamneseId: string): Promise<RascunhoAtualizacao | null> {
    return this.emFila(null,b => this.lerDocumento(b,`anamnese:rascunho:${anamneseId}`));
  }
  salvarRascunhoAnamnese(anamneseId: string, rascunho: RascunhoAtualizacao): Promise<void> {
    return this.emFila(undefined,b => this.gravarDocumento(b,`anamnese:rascunho:${anamneseId}`,rascunho));
  }
  apagarRascunhoAnamnese(anamneseId: string): Promise<void> {
    return this.emFila(undefined, async b => { await b.rodar('delete from kv where chave = ?',[`anamnese:rascunho:${anamneseId}`]); });
  }

  private async lerDocumento<T>(banco: BancoSql, chave: string): Promise<T | null> {
    const linha = await banco.primeiro<{ valor: string }>('select valor from kv where chave = ?', [chave]);
    if (!linha) return null;
    try {
      return JSON.parse(linha.valor) as T;
    } catch {
      return null;
    }
  }

  private async gravarDocumento(banco: BancoSql, chave: string, valor: unknown): Promise<void> {
    await banco.rodar(
      'insert into kv (chave, valor) values (?, ?) on conflict (chave) do update set valor = excluded.valor',
      [chave, JSON.stringify(valor)],
    );
  }

  lerPacote(): Promise<PacoteSalvo | null> {
    return this.emFila(null, async (b) => {
      const salvo = await this.lerDocumento<unknown>(b, 'pacote');
      if (pacoteNoFormatoAtual(salvo)) return salvo;
      await b.rodar('delete from kv where chave = ?', ['pacote']);
      // Só havendo algo recusado: nada salvo não é recusa (e depois do "Sair" `emFila` nem chega aqui).
      if (salvo !== null) await this.gravarDocumento(b, 'pacoteRecusado', true);
      return null;
    });
  }

  salvarPacote(pacote: PainelAluno): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const salvo = { pacote, salvoEm: this.agora().toISOString() };
      // Formato que este app não lê (o treinador usou algo mais novo): o plano guardado fica, só a marca entra.
      if (!pacoteNoFormatoAtual(salvo)) return this.gravarDocumento(b, 'pacoteRecusado', true);
      await b.rodar('delete from kv where chave = ?', ['pacoteRecusado']);
      await this.gravarDocumento(b, 'pacote', salvo);
    });
  }

  lerPacoteRecusado(): Promise<boolean> {
    return this.emFila(false, async (b) => (await this.lerDocumento<boolean>(b, 'pacoteRecusado')) === true);
  }

  lerDieta(): Promise<DietaDoAluno | null> {
    return this.emFila(null, (b) => this.lerDocumento<DietaDoAluno>(b, 'dieta'));
  }

  salvarDieta(dieta: DietaDoAluno | null): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'dieta', dieta));
  }

  // Mesma tabela kv da dieta: sai com ela no "Sair" e na sessão recusada.
  lerListaDeCompras(): Promise<unknown> {
    return this.emFila(null, (b) => this.lerDocumento<unknown>(b, 'listaDeCompras'));
  }

  salvarListaDeCompras(lista: ListaDeComprasSalva | null): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'listaDeCompras', lista));
  }

  // Mesma tabela kv da dieta: o documento da mobilidade vista (só leitura) não precisa de tabela própria.
  lerMobilidade(): Promise<MobilidadeDoAluno | null> {
    return this.emFila(null, (b) => this.lerDocumento<MobilidadeDoAluno>(b, 'mobilidade'));
  }

  salvarMobilidade(mobilidade: MobilidadeDoAluno | null): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'mobilidade', mobilidade));
  }

  lerDemonstracoes(): Promise<DemonstracaoDoAluno[]> {
    return this.emFila([], async (b) => (await this.lerDocumento<DemonstracaoDoAluno[]>(b, 'demonstracoes')) ?? []);
  }

  salvarDemonstracoes(demonstracoes: DemonstracaoDoAluno[]): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'demonstracoes', demonstracoes));
  }

  lerHistoricoSemana(): Promise<HistoricoSemanaSalvo | null> {
    return this.emFila(null, b => this.lerDocumento<HistoricoSemanaSalvo>(b, 'historicoSemana'));
  }
  salvarHistoricoSemana(historico: HistoricoSemanaSalvo): Promise<void> {
    return this.emFila(undefined, b => this.gravarDocumento(b, 'historicoSemana', historico));
  }

  // ---- Carga de trabalho do dia ----

  private async todasAsCargas(banco: BancoSql): Promise<Record<string, number>> {
    const linhas = await banco.todos<{ exercicio_uid: string; data: string; carga: number }>(
      'select exercicio_uid, data, carga from carga_trabalho',
    );
    return Object.fromEntries(linhas.map((l) => [`${l.exercicio_uid}|${l.data}`, l.carga]));
  }

  lerCargasDeTrabalho(): Promise<Record<string, number>> {
    return this.emFila({}, (b) => this.todasAsCargas(b));
  }

  salvarCargaDeTrabalho(exercicioUid: string, data: string, carga: number | null): Promise<Record<string, number>> {
    return this.emFila({}, (b) =>
      b.transacao(async (t) => {
        if (carga === null) {
          await t.rodar('delete from carga_trabalho where exercicio_uid = ? and data = ?', [exercicioUid, data]);
        } else {
          await t.rodar(
            'insert into carga_trabalho (exercicio_uid, data, carga) values (?, ?, ?) ' +
              'on conflict (exercicio_uid, data) do update set carga = excluded.carga',
            [exercicioUid, data, carga],
          );
        }
        return this.todasAsCargas(t);
      }),
    );
  }

  // ---- Rascunho das séries (antes do ✓): documento `rascunhosDeSerie` na tabela kv, fora da fila de envio ----

  lerRascunhosDeSerie(): Promise<RascunhosDeSerie> {
    return this.emFila({}, (b) =>
      b.transacao(async (t) => {
        const lidos = await this.lerDocumento<unknown>(t, 'rascunhosDeSerie');
        const podados = podarRascunhos(lidos, limiteGuardados(this.agora()));
        if (lidos && typeof lidos === 'object' && Object.keys(lidos).length !== Object.keys(podados).length) {
          await this.gravarDocumento(t, 'rascunhosDeSerie', podados);
        }
        return podados;
      }),
    );
  }

  salvarRascunhoDeSerie(chave: string, mudanca: MudancaDoRascunho | null, em: string): Promise<RascunhosDeSerie> {
    return this.emFila({}, (b) =>
      b.transacao(async (t) => {
        const novos = aplicarRascunho(podarRascunhos(await this.lerDocumento<unknown>(t, 'rascunhosDeSerie'), limiteGuardados(this.agora())), chave, mudanca, em);
        await this.gravarDocumento(t, 'rascunhosDeSerie', novos);
        return novos;
      }),
    );
  }

  // ---- Registros ----

  listar(): Promise<RegistroLocal[]> {
    return this.emFila([], async (b) =>
      (await b.todos<LinhaRegistro>(`select ${COLUNAS} from registro order by rowid`)).map(paraRegistro),
    );
  }

  registrar(dados: DadosRegistro): Promise<RegistroLocal> {
    const semBanco: RegistroLocal = { ...dados, id: '', alteradoEm: '', situacao: 'LOCAL', motivo: null };
    return this.emFila(semBanco, (b) => b.transacao((t) => this.gravarRegistro(t, dados, this.agora())));
  }

  registrarPreenchida(dados: DadosRegistro, rascunho: { chave: string; em: string }): Promise<RegistroLocal | null> {
    return this.emFila(null, (b) =>
      b.transacao(async (t) => {
        const atual = podarRascunhos(await this.lerDocumento<unknown>(t, 'rascunhosDeSerie'), '')[rascunho.chave];
        return atual?.em === rascunho.em ? this.gravarRegistro(t, dados, instanteDaDigitacao(rascunho.em, this.agora())) : null;
      }),
    );
  }

  desfazerMarcacao(gravado: Pick<RegistroLocal, 'id' | 'alteradoEm'>): Promise<RegistroLocal | null> {
    return this.emFila(null, (b) =>
      b.transacao(async (t) => {
        const linha = await t.primeiro<LinhaRegistro>(`select ${COLUNAS} from registro where id = ? and alterado_em = ?`, [gravado.id, gravado.alteradoEm]);
        if (!linha) return null;
        const atual = paraRegistro(linha);
        const rascunhos = podarRascunhos(await this.lerDocumento<unknown>(t, 'rascunhosDeSerie'), '');
        return semRascunhosDaSerie(rascunhos, atual) === rascunhos ? this.gravarRegistro(t, { ...atual, concluida: false }, this.agora()) : null;
      }),
    );
  }

  /** Dentro da transação: o registro da série no dia (mesmo id) e a saída do rascunho dela. */
  private async gravarRegistro(t: BancoSql, dados: DadosRegistro, instante: Date): Promise<RegistroLocal> {
    const anterior = await t.primeiro<{ id: string; alterado_em: string }>(
      'select id, alterado_em from registro where plano_versao_id = ? and serie_uid = ? and data = ?',
      [dados.planoVersaoId, dados.serieUid, dados.data],
    );
    const registro: RegistroLocal = {
      ...registroComPlacas(dados),
      id: anterior?.id ?? this.novoId(),
      alteradoEm: proximoInstante(instante, anterior?.alterado_em),
      situacao: 'LOCAL',
      motivo: null,
    };
    if (anterior) {
      await t.rodar(
        'update registro set sessao_uid = ?, exercicio_uid = ?, exercicio_id = ?, trabalho = ?, carga = ?, ' +
          "repeticoes = ?, concluida = ?, observacao = ?, alterado_em = ?, situacao = 'LOCAL', motivo = null, " +
          'etapas = ?, referencia_carga = ?, referencia_origem = ?, placas = ?, peso_da_placa_kg = ?, carga_extra = ?, montagem = ? where id = ?',
        [
          registro.sessaoUid,
          registro.exercicioUid,
          registro.exercicioId,
          registro.trabalho ? 1 : 0,
          registro.carga,
          registro.repeticoes,
          registro.concluida ? 1 : 0,
          registro.observacao,
          registro.alteradoEm,
          registro.etapas ? JSON.stringify(registro.etapas) : null,
          registro.referenciaCarga ?? null,
          registro.referenciaOrigem ?? null,
          registro.placas ?? null,
          registro.pesoDaPlacaKg ?? null,
          registro.cargaExtra ? JSON.stringify(registro.cargaExtra) : null,
          registro.montagem ? JSON.stringify(registro.montagem) : null,
          registro.id,
        ],
      );
    } else {
      await t.rodar(INSERIR_REGISTRO, paraLinha(registro));
    }
    // O registro manda nos campos da série daqui em diante: o rascunho dela sai, na mesma transação.
    const rascunhos = (await this.lerDocumento<Record<string, unknown>>(t, 'rascunhosDeSerie')) ?? {};
    const semOsDela = semRascunhosDaSerie(rascunhos, dados);
    if (semOsDela !== rascunhos) await this.gravarDocumento(t, 'rascunhosDeSerie', semOsDela);
    return registro;
  }

  pendentes(limite = 300): Promise<RegistroLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaRegistro>(
          `select ${COLUNAS} from registro where situacao = 'LOCAL' order by alterado_em, rowid limit ?`,
          [limite],
        )
      ).map(paraRegistro),
    );
  }

  aplicarResultados(enviados: Pick<RegistroLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          // Só muda se ainda é o mesmo valor que foi enviado: mudou no meio do envio, continua LOCAL.
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar(
            "update registro set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?",
            [situacao, motivo, r.id, alteradoEm],
          );
        }
        await t.rodar("delete from registro where situacao = 'ENVIADO' and data < ?", [limiteGuardados(this.agora())]);
      }),
    );
  }

  // ---- Mobilidade (tabela própria, mesma fila de envio) ----

  listarMobilidade(): Promise<RegistroMobilidadeLocal[]> {
    return this.emFila([], async (b) =>
      (await b.todos<LinhaMobilidade>(`select ${COLUNAS_MOBILIDADE} from registro_mobilidade order by rowid`)).map(
        paraMobilidade,
      ),
    );
  }

  registrarMobilidade(dados: DadosMobilidade): Promise<RegistroMobilidadeLocal> {
    const semBanco: RegistroMobilidadeLocal = { ...dados, id: '', alteradoEm: '', situacao: 'LOCAL', motivo: null };
    return this.emFila(semBanco, (b) =>
      b.transacao(async (t) => {
        const anterior = await t.primeiro<{ id: string; alterado_em: string }>(
          'select id, alterado_em from registro_mobilidade where plano_versao_id = ? and item_uid = ? and data = ?',
          [dados.planoVersaoId, dados.itemUid, dados.data],
        );
        const registro: RegistroMobilidadeLocal = {
          ...dados,
          id: anterior?.id ?? this.novoId(),
          alteradoEm: proximoInstante(this.agora(), anterior?.alterado_em),
          situacao: 'LOCAL',
          motivo: null,
        };
        if (anterior) {
          await t.rodar(
            "update registro_mobilidade set secao_uid = ?, feito = ?, alterado_em = ?, situacao = 'LOCAL', motivo = null " +
              'where id = ?',
            [registro.secaoUid, registro.feito ? 1 : 0, registro.alteradoEm, registro.id],
          );
        } else {
          await t.rodar(
            `insert into registro_mobilidade (${COLUNAS_MOBILIDADE}) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              registro.id,
              registro.planoVersaoId,
              registro.secaoUid,
              registro.itemUid,
              registro.data,
              registro.feito ? 1 : 0,
              registro.alteradoEm,
              registro.situacao,
              registro.motivo,
            ],
          );
        }
        return registro;
      }),
    );
  }

  pendentesMobilidade(limite = 300): Promise<RegistroMobilidadeLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaMobilidade>(
          `select ${COLUNAS_MOBILIDADE} from registro_mobilidade where situacao = 'LOCAL' order by alterado_em, rowid limit ?`,
          [limite],
        )
      ).map(paraMobilidade),
    );
  }

  aplicarResultadosMobilidade(
    enviados: Pick<RegistroMobilidadeLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar(
            "update registro_mobilidade set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?",
            [situacao, motivo, r.id, alteradoEm],
          );
        }
        await t.rodar("delete from registro_mobilidade where situacao = 'ENVIADO' and data < ?", [
          limiteGuardados(this.agora()),
        ]);
      }),
    );
  }

  recusarPendentesDaMobilidade(motivo: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      await b.rodar("update registro_mobilidade set situacao = 'FALHOU', motivo = ? where situacao = 'LOCAL'", [motivo]);
    });
  }

  // ---- Água do dia (tabela própria, mesma fila de envio) ----

  listarAgua(): Promise<RegistroAguaLocal[]> {
    return this.emFila([], async (b) =>
      (await b.todos<LinhaAgua>(`select ${COLUNAS_AGUA} from agua_do_dia order by rowid`)).map(paraAgua),
    );
  }

  registrarAgua(dados: DadosAgua): Promise<RegistroAguaLocal> {
    const semBanco: RegistroAguaLocal = { ...dados, registros: dados.registros ?? null, id: '', alteradoEm: '', situacao: 'LOCAL', motivo: null };
    return this.emFila(semBanco, (b) =>
      b.transacao(async (t) => {
        const anterior = await t.primeiro<{ id: string; alterado_em: string }>(
          'select id, alterado_em from agua_do_dia where data = ?',
          [dados.data],
        );
        const registro: RegistroAguaLocal = {
          data: dados.data,
          aguaMl: dados.aguaMl,
          registros: dados.registros ?? null,
          id: anterior?.id ?? this.novoId(),
          alteradoEm: proximoInstante(this.agora(), anterior?.alterado_em),
          situacao: 'LOCAL',
          motivo: null,
        };
        if (anterior) {
          await t.rodar("update agua_do_dia set agua_ml = ?, registros = ?, alterado_em = ?, situacao = 'LOCAL', motivo = null where id = ?", [
            registro.aguaMl,
            registro.registros && JSON.stringify(registro.registros),
            registro.alteradoEm,
            registro.id,
          ]);
        } else {
          await t.rodar(`insert into agua_do_dia (${COLUNAS_AGUA}) values (?, ?, ?, ?, ?, ?, ?)`, [
            registro.id,
            registro.data,
            registro.aguaMl,
            registro.registros && JSON.stringify(registro.registros),
            registro.alteradoEm,
            registro.situacao,
            registro.motivo,
          ]);
        }
        return registro;
      }),
    );
  }

  pendentesAgua(limite = 300): Promise<RegistroAguaLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaAgua>(
          `select ${COLUNAS_AGUA} from agua_do_dia where situacao = 'LOCAL' order by alterado_em, rowid limit ?`,
          [limite],
        )
      ).map(paraAgua),
    );
  }

  aplicarResultadosAgua(enviados: Pick<RegistroAguaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar(
            "update agua_do_dia set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?",
            [situacao, motivo, r.id, alteradoEm],
          );
        }
        await t.rodar("delete from agua_do_dia where situacao = 'ENVIADO' and data < ?", [limiteGuardados(this.agora())]);
      }),
    );
  }

  // ---- Marcação da dieta (tabela própria, mesma fila de envio) ----

  listarMarcacoesDaDieta(): Promise<MarcacaoDoDiaLocal[]> {
    return this.emFila([], async (b) =>
      (await b.todos<LinhaMarcacao>(`select ${COLUNAS_MARCACAO} from marcacao_da_dieta order by rowid`)).map(paraMarcacao),
    );
  }

  registrarMarcacaoDoDia(dados: DadosMarcacaoDoDia): Promise<MarcacaoDoDiaLocal> {
    const semBanco: MarcacaoDoDiaLocal = { ...dados, id: '', alteradoEm: '', situacao: 'LOCAL', motivo: null };
    return this.emFila(semBanco, (b) =>
      b.transacao(async (t) => {
        const anterior = await t.primeiro<{ id: string; alterado_em: string }>(
          'select id, alterado_em from marcacao_da_dieta where data = ?',
          [dados.data],
        );
        const registro: MarcacaoDoDiaLocal = {
          data: dados.data,
          refeicoesMarcadas: dados.refeicoesMarcadas,
          refeicoes: dados.refeicoes,
          id: anterior?.id ?? this.novoId(),
          alteradoEm: proximoInstante(this.agora(), anterior?.alterado_em),
          situacao: 'LOCAL',
          motivo: null,
        };
        const marcadas = JSON.stringify(registro.refeicoesMarcadas);
        const refeicoes = JSON.stringify(registro.refeicoes);
        if (anterior) {
          await t.rodar(
            "update marcacao_da_dieta set refeicoes_marcadas = ?, refeicoes = ?, alterado_em = ?, situacao = 'LOCAL', motivo = null where id = ?",
            [marcadas, refeicoes, registro.alteradoEm, registro.id],
          );
        } else {
          await t.rodar(`insert into marcacao_da_dieta (${COLUNAS_MARCACAO}) values (?, ?, ?, ?, ?, ?, ?)`, [
            registro.id,
            registro.data,
            marcadas,
            refeicoes,
            registro.alteradoEm,
            registro.situacao,
            registro.motivo,
          ]);
        }
        return registro;
      }),
    );
  }

  pendentesMarcacoesDaDieta(limite = 100): Promise<MarcacaoDoDiaLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaMarcacao>(
          `select ${COLUNAS_MARCACAO} from marcacao_da_dieta where situacao = 'LOCAL' order by alterado_em, rowid limit ?`,
          [limite],
        )
      ).map(paraMarcacao),
    );
  }

  aplicarResultadosMarcacoesDaDieta(enviados: Pick<MarcacaoDoDiaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar(
            "update marcacao_da_dieta set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?",
            [situacao, motivo, r.id, alteradoEm],
          );
        }
        await t.rodar("delete from marcacao_da_dieta where situacao = 'ENVIADO' and data < ?", [limiteGuardados(this.agora())]);
      }),
    );
  }

  recusarPendentesDasMarcacoes(motivo: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      await b.rodar("update marcacao_da_dieta set situacao = 'FALHOU', motivo = ? where situacao = 'LOCAL'", [motivo]);
    });
  }

  lerPreferenciaDeMarcacao(): Promise<PreferenciaDeMarcacaoLocal | null> {
    return this.emFila(null, (b) => this.lerDocumento<PreferenciaDeMarcacaoLocal>(b, 'preferenciaDeMarcacao'));
  }

  gravarPreferenciaDeMarcacao(ativa: boolean): Promise<PreferenciaDeMarcacaoLocal> {
    const semBanco: PreferenciaDeMarcacaoLocal = { ativa, alteradoEm: '', situacao: 'LOCAL' };
    return this.emFila(semBanco, async (b) => {
      const anterior = await this.lerDocumento<PreferenciaDeMarcacaoLocal>(b, 'preferenciaDeMarcacao');
      const preferencia: PreferenciaDeMarcacaoLocal = { ativa, alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm), situacao: 'LOCAL' };
      await this.gravarDocumento(b, 'preferenciaDeMarcacao', preferencia);
      return preferencia;
    });
  }

  marcarPreferenciaDeMarcacaoEnviada(alteradoEm: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const atual = await this.lerDocumento<PreferenciaDeMarcacaoLocal>(b, 'preferenciaDeMarcacao');
      if (atual && atual.situacao === 'LOCAL' && atual.alteradoEm === alteradoEm) {
        await this.gravarDocumento(b, 'preferenciaDeMarcacao', { ...atual, situacao: 'ENVIADO' });
      }
    });
  }

  registrarDor(dor: DorRelatada): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const lista = (await this.lerDocumento<DorRelatada[]>(b, 'doresRelatadas')) ?? [];
      await this.gravarDocumento(b, 'doresRelatadas', [...lista.filter((d) => d.pedidoId !== dor.pedidoId), dor]);
    });
  }

  pendentesDor(): Promise<DorRelatada[]> {
    return this.emFila([], async (b) => (await this.lerDocumento<DorRelatada[]>(b, 'doresRelatadas')) ?? []);
  }

  removerDor(pedidoId: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const lista = (await this.lerDocumento<DorRelatada[]>(b, 'doresRelatadas')) ?? [];
      await this.gravarDocumento(b, 'doresRelatadas', lista.filter((d) => d.pedidoId !== pedidoId));
    });
  }

  lerPreferenciaDeAgua(): Promise<PreferenciaDeAguaLocal | null> {
    return this.emFila(null, (b) => this.lerDocumento<PreferenciaDeAguaLocal>(b, 'preferenciaDeAgua'));
  }

  gravarPreferenciaDeAgua(p: PreferenciaDeAgua): Promise<PreferenciaDeAguaLocal> {
    const semBanco: PreferenciaDeAguaLocal = { recipientes: p.recipientes, metaMl: p.metaMl, metaDoTreinadorMl: p.metaDoTreinadorMl, alteradoEm: '', situacao: 'LOCAL' };
    return this.emFila(semBanco, async (b) => {
      const anterior = await this.lerDocumento<PreferenciaDeAguaLocal>(b, 'preferenciaDeAgua');
      // A meta do treinador é só leitura: fica a que o servidor mandou, nunca a que a tela devolve.
      const preferencia: PreferenciaDeAguaLocal = { ...semBanco, metaDoTreinadorMl: anterior?.metaDoTreinadorMl, alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm) };
      await this.gravarDocumento(b, 'preferenciaDeAgua', preferencia);
      return preferencia;
    });
  }

  guardarPreferenciaDeAguaDoServidor(p: PreferenciaDeAgua): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const atual = await this.lerDocumento<PreferenciaDeAguaLocal>(b, 'preferenciaDeAgua');
      // Escolha do aluno ainda não enviada não é pisada, mas a meta do treinador (só leitura) sempre acompanha o servidor.
      if (atual?.situacao === 'LOCAL') {
        if (p.metaDoTreinadorMl !== undefined) await this.gravarDocumento(b, 'preferenciaDeAgua', { ...atual, metaDoTreinadorMl: p.metaDoTreinadorMl });
        return;
      }
      await this.gravarDocumento(b, 'preferenciaDeAgua', { recipientes: p.recipientes, metaMl: p.metaMl, metaDoTreinadorMl: p.metaDoTreinadorMl, alteradoEm: atual?.alteradoEm ?? '', situacao: 'ENVIADO' });
    });
  }

  marcarPreferenciaDeAguaEnviada(alteradoEm: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const atual = await this.lerDocumento<PreferenciaDeAguaLocal>(b, 'preferenciaDeAgua');
      if (atual && atual.situacao === 'LOCAL' && atual.alteradoEm === alteradoEm) {
        await this.gravarDocumento(b, 'preferenciaDeAgua', { ...atual, situacao: 'ENVIADO' });
      }
    });
  }

  // ---- Conclusões do treino (tabela própria, mesma fila de envio) ----

  // ---- Cardio (tabela própria, mesma fila de envio) ----

  listarCardios(): Promise<RegistroCardioLocal[]> {
    return this.emFila([], async (b) => (await b.todos<LinhaCardio>(`select ${COLUNAS_CARDIO} from registro_cardio order by rowid`)).map(paraCardio));
  }

  registrarCardio(dados: DadosCardio): Promise<RegistroCardioLocal> {
    const semBanco = registroDeCardioLocal(dados, null, () => '', this.agora());
    return this.emFila(semBanco, (b) =>
      b.transacao(async (t) => {
        const anterior = ehDoPlano(dados)
          ? await t.primeiro<LinhaCardio>(`select ${COLUNAS_CARDIO} from registro_cardio where plano_versao_id = ? and serie_uid = ? and data = ?`, [
              dados.planoVersaoId!,
              dados.serieUid!,
              dados.data,
            ])
          : await t.primeiro<LinhaCardio>(`select ${COLUNAS_CARDIO} from registro_cardio where id = ?`, [chaveDosDadosDoCardio(dados)]);
        const r = registroDeCardioLocal(dados, anterior ? paraCardio(anterior) : null, this.novoId, this.agora());
        // Upsert pelo id (o do anterior, se havia): a linha mantém a posição de criação.
        await t.rodar(`insert into registro_cardio (${COLUNAS_CARDIO}) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do update set ${ATUALIZA_CARDIO}`, [
          r.id, r.data, r.tipo, r.planoVersaoId, r.sessaoUid, r.exercicioUid, r.serieUid, r.exercicioId, r.duracaoSeg,
          r.distanciaM, r.inclinacao, r.nivel, r.andares, r.esforco, r.removido ? 1 : 0, r.alteradoEm, r.situacao, r.motivo,
        ]);
        return r;
      }),
    );
  }

  pendentesCardios(limite = 100): Promise<RegistroCardioLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaCardio>(`select ${COLUNAS_CARDIO} from registro_cardio where situacao = 'LOCAL' order by alterado_em, rowid limit ?`, [limite])
      ).map(paraCardio),
    );
  }

  aplicarResultadosCardios(enviados: Pick<RegistroCardioLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar("update registro_cardio set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?", [
            situacao,
            motivo,
            r.id,
            alteradoEm,
          ]);
        }
        await t.rodar("delete from registro_cardio where situacao = 'ENVIADO' and data < ?", [limiteGuardados(this.agora())]);
      }),
    );
  }

  recusarPendentesDosCardios(motivo: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      await b.rodar("update registro_cardio set situacao = 'FALHOU', motivo = ? where situacao = 'LOCAL'", [motivo]);
    });
  }

  lerCardioEmAndamento(): Promise<CardioEmAndamento | null> {
    return this.emFila(null, (b) => this.lerDocumento<CardioEmAndamento>(b, 'cardioEmAndamento'));
  }

  salvarCardioEmAndamento(emAndamento: CardioEmAndamento | null): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'cardioEmAndamento', emAndamento));
  }

  listarSessoesConcluidas(): Promise<RegistroSessaoConcluidaLocal[]> {
    return this.emFila([], async (b) =>
      (await b.todos<LinhaSessaoConcluida>(`select ${COLUNAS_CONCLUIDA} from sessao_concluida order by rowid`)).map(
        paraSessaoConcluida,
      ),
    );
  }

  registrarSessaoConcluida(dados: DadosSessaoConcluida): Promise<RegistroSessaoConcluidaLocal> {
    const semBanco: RegistroSessaoConcluidaLocal = { ...dados, nome: dados.nome ?? null, inicioEm: dados.inicioEm ?? null, esforco: dados.esforco ?? null, id: '', alteradoEm: '', situacao: 'LOCAL', motivo: null };
    return this.emFila(semBanco, (b) =>
      b.transacao(async (t) => {
        const anterior = await t.primeiro<{ id: string; alterado_em: string }>(
          'select id, alterado_em from sessao_concluida where plano_versao_id = ? and sessao_uid = ? and data = ?',
          [dados.planoVersaoId, dados.sessaoUid, dados.data],
        );
        const registro: RegistroSessaoConcluidaLocal = {
          ...dados,
          nome: dados.nome ?? null,
          inicioEm: dados.inicioEm ?? null,
          esforco: dados.esforco ?? null,
          id: anterior?.id ?? this.novoId(),
          alteradoEm: proximoInstante(this.agora(), anterior?.alterado_em),
          situacao: 'LOCAL',
          motivo: null,
        };
        if (anterior) {
          await t.rodar(
            'update sessao_concluida set concluida = ?, resultado = ?, duracao_segundos = ?, comentario = ?, ' +
              "nome = ?, inicio_em = ?, esforco = ?, so_guia = ?, alterado_em = ?, situacao = 'LOCAL', motivo = null where id = ?",
            [
              registro.concluida ? 1 : 0,
              registro.resultado,
              registro.duracaoSegundos,
              registro.comentario,
              registro.nome,
              registro.inicioEm,
              registro.esforco,
              registro.soGuia ? 1 : 0,
              registro.alteradoEm,
              registro.id,
            ],
          );
        } else {
          await t.rodar(`insert into sessao_concluida (${COLUNAS_CONCLUIDA}) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            registro.id,
            registro.planoVersaoId,
            registro.sessaoUid,
            registro.data,
            registro.concluida ? 1 : 0,
            registro.resultado,
            registro.duracaoSegundos,
            registro.comentario,
            registro.nome,
            registro.inicioEm,
            registro.esforco,
            registro.soGuia ? 1 : 0,
            registro.alteradoEm,
            registro.situacao,
            registro.motivo,
          ]);
        }
        return registro;
      }),
    );
  }

  pendentesSessoesConcluidas(limite = 300): Promise<RegistroSessaoConcluidaLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaSessaoConcluida>(
          `select ${COLUNAS_CONCLUIDA} from sessao_concluida where situacao = 'LOCAL' order by alterado_em, rowid limit ?`,
          [limite],
        )
      ).map(paraSessaoConcluida),
    );
  }

  aplicarResultadosSessoesConcluidas(
    enviados: Pick<RegistroSessaoConcluidaLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar(
            "update sessao_concluida set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?",
            [situacao, motivo, r.id, alteradoEm],
          );
        }
        await t.rodar("delete from sessao_concluida where situacao = 'ENVIADO' and data < ?", [limiteGuardados(this.agora())]);
      }),
    );
  }

  descartarSessoesConcluidasAntesDe(limite: string): Promise<number> {
    return this.emFila(0, async (b) =>
      (await b.rodar("delete from sessao_concluida where situacao = 'LOCAL' and data < ?", [limite])).alteradas,
    );
  }

  // ---- Notas dos exercícios (tabela própria, mesma fila de envio) ----

  listarNotas(): Promise<RegistroNotaLocal[]> {
    return this.emFila([], async (b) => (await b.todos<LinhaNota>(`select ${COLUNAS_NOTA} from nota_de_exercicio order by rowid`)).map(paraNota));
  }

  registrarNota(dados: DadosNota): Promise<RegistroNotaLocal | null> {
    return this.emFila(null, (b) =>
      b.transacao(async (t) => {
        const anterior = await t.primeiro<{ id: string; alterado_em: string }>(
          'select id, alterado_em from nota_de_exercicio where plano_versao_id = ? and exercicio_uid = ? and data = ?',
          [dados.planoVersaoId, dados.exercicioUid, dados.data],
        );
        if (!anterior && dados.texto === null) return null;
        const registro: RegistroNotaLocal = {
          ...dados,
          id: anterior?.id ?? this.novoId(),
          alteradoEm: proximoInstante(this.agora(), anterior?.alterado_em),
          situacao: 'LOCAL',
          motivo: null,
        };
        if (anterior) {
          await t.rodar(
            "update nota_de_exercicio set sessao_uid = ?, exercicio_id = ?, texto = ?, alterado_em = ?, situacao = 'LOCAL', motivo = null where id = ?",
            [registro.sessaoUid, registro.exercicioId, registro.texto, registro.alteradoEm, registro.id],
          );
        } else {
          await t.rodar(`insert into nota_de_exercicio (${COLUNAS_NOTA}) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            registro.id,
            registro.planoVersaoId,
            registro.sessaoUid,
            registro.exercicioUid,
            registro.exercicioId,
            registro.data,
            registro.texto,
            registro.alteradoEm,
            registro.situacao,
            registro.motivo,
          ]);
        }
        return registro;
      }),
    );
  }

  pendentesNotas(limite = 300): Promise<RegistroNotaLocal[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaNota>(
          `select ${COLUNAS_NOTA} from nota_de_exercicio where situacao = 'LOCAL' order by alterado_em, rowid limit ?`,
          [limite],
        )
      ).map(paraNota),
    );
  }

  aplicarResultadosNotas(enviados: Pick<RegistroNotaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(undefined, (b) =>
      b.transacao(async (t) => {
        const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
        for (const r of resultados) {
          const alteradoEm = enviadoEm.get(r.id);
          if (alteradoEm === undefined) continue;
          const [situacao, motivo] =
            r.situacao === 'RECUSADO' ? ['FALHOU', r.motivo ?? 'Recusado pelo servidor.'] : ['ENVIADO', null];
          await t.rodar(
            "update nota_de_exercicio set situacao = ?, motivo = ? where id = ? and situacao = 'LOCAL' and alterado_em = ?",
            [situacao, motivo, r.id, alteradoEm],
          );
        }
        await t.rodar("delete from nota_de_exercicio where situacao = 'ENVIADO' and data < ?", [limiteGuardados(this.agora())]);
      }),
    );
  }

  apagarNotasDoTreino(treino: { planoVersaoId: string; sessaoUid: string; data: string }): Promise<number> {
    return this.emFila(0, (b) =>
      b.transacao(async (t) => {
        const linhas = await t.todos<{ id: string; alterado_em: string }>(
          'select id, alterado_em from nota_de_exercicio where plano_versao_id = ? and sessao_uid = ? and data = ? and texto is not null',
          [treino.planoVersaoId, treino.sessaoUid, treino.data],
        );
        for (const l of linhas) {
          await t.rodar(
            "update nota_de_exercicio set texto = null, alterado_em = ?, situacao = 'LOCAL', motivo = null where id = ?",
            [proximoInstante(this.agora(), l.alterado_em), l.id],
          );
        }
        return linhas.length;
      }),
    );
  }

  lerUltimasNotas(): Promise<UltimaNota[]> {
    return this.emFila([], async (b) => (await this.lerDocumento<UltimaNota[]>(b, 'ultimasNotas')) ?? []);
  }

  salvarUltimasNotas(ultimas: UltimaNota[]): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'ultimasNotas', ultimas));
  }

  // Mesma tabela kv: sai com o resto no "Sair" e na sessão recusada.
  lerPlacas(): Promise<unknown> {
    return this.emFila(null, (b) => this.lerDocumento<unknown>(b, 'placasDoAluno'));
  }

  salvarPlacas(placas: PlacasSalvas): Promise<void> {
    return this.emFila(undefined, (b) => this.gravarDocumento(b, 'placasDoAluno', placas));
  }

  lerAparelhos(): Promise<AparelhoLocal[]> {
    return this.emFila<AparelhoLocal[]>([], async (b) => lerAparelhosLocais(await this.lerDocumento<unknown>(b, 'aparelhos')));
  }

  alterarAparelhos(mudar: (atuais: AparelhoLocal[]) => AparelhoLocal[]): Promise<AparelhoLocal[]> {
    return this.emFila<AparelhoLocal[]>([], async (b) => {
      const novos = mudar(lerAparelhosLocais(await this.lerDocumento<unknown>(b, 'aparelhos')));
      await this.gravarDocumento(b, 'aparelhos', novos);
      return novos;
    });
  }

  // ---- Fila de mídia do treino (tabela própria; o envio espera a sessão concluída ser aceita) ----

  listarMidias(): Promise<MidiaPendente[]> {
    return this.emFila([], async (b) => (await b.todos<LinhaMidia>(`select ${COLUNAS_MIDIA} from midia_pendente order by rowid`)).map(paraMidia));
  }

  adicionarMidia(dados: DadosMidia): Promise<MidiaPendente> {
    const semBanco: MidiaPendente = { ...dados, id: '', estado: 'aguardando', tentativas: 0, proximaTentativaEm: null, motivo: null, criadaEm: '' };
    return this.emFila(semBanco, (b) =>
      b.transacao(async (t) => {
        const agora = this.agora();
        const midia: MidiaPendente = { ...dados, id: this.novoId(), estado: 'aguardando', tentativas: 0, proximaTentativaEm: null, motivo: null, criadaEm: agora.toISOString() };
        // Aproveita para tirar o que é de mais de 60 dias, como as demais marcas do aparelho.
        await t.rodar('delete from midia_pendente where substr(criada_em, 1, 10) < ?', [limiteGuardados(agora)]);
        await t.rodar(`insert into midia_pendente (${COLUNAS_MIDIA}) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
          midia.id,
          midia.sessaoConcluidaId,
          midia.tipo,
          midia.uriLocal,
          midia.tamanho,
          midia.duracaoSegundos,
          midia.estado,
          midia.tentativas,
          midia.proximaTentativaEm,
          midia.motivo,
          midia.criadaEm,
        ]);
        return midia;
      }),
    );
  }

  midiasParaEnviar(agoraIso: string, limite = 3): Promise<MidiaPendente[]> {
    return this.emFila([], async (b) =>
      (
        await b.todos<LinhaMidia>(
          `select ${COLUNAS_MIDIA_M} from midia_pendente m join sessao_concluida s on s.id = m.sessao_concluida_id ` +
            "where m.estado = 'aguardando' and s.situacao = 'ENVIADO' and (m.proxima_tentativa_em is null or m.proxima_tentativa_em <= ?) " +
            'order by m.criada_em, m.rowid limit ?',
          [agoraIso, limite],
        )
      ).map(paraMidia),
    );
  }

  atualizarMidia(id: string, mudanca: MudancaDaMidia): Promise<void> {
    return this.emFila(undefined, async (b) => {
      const colunas: Record<keyof MudancaDaMidia, string> = {
        estado: 'estado',
        tentativas: 'tentativas',
        proximaTentativaEm: 'proxima_tentativa_em',
        motivo: 'motivo',
      };
      const chaves = (Object.keys(mudanca) as (keyof MudancaDaMidia)[]).filter((k) => k in colunas);
      if (!chaves.length) return;
      await b.rodar(`update midia_pendente set ${chaves.map((k) => `${colunas[k]} = ?`).join(', ')} where id = ?`, [...chaves.map((k) => mudanca[k] ?? null), id]);
    });
  }

  recolocarMidiasEnviando(): Promise<number> {
    return this.emFila(0, async (b) => (await b.rodar("update midia_pendente set estado = 'aguardando' where estado = 'enviando'")).alteradas);
  }

  reenviarMidia(id: string): Promise<boolean> {
    return this.emFila(false, async (b) =>
      (
        await b.rodar(
          "update midia_pendente set estado = 'aguardando', tentativas = 0, proxima_tentativa_em = null, motivo = null where id = ? and estado = 'falhou'",
          [id],
        )
      ).alteradas > 0,
    );
  }

  removerMidia(id: string): Promise<MidiaPendente | null> {
    return this.emFila(null, (b) =>
      b.transacao(async (t) => {
        const linha = await t.primeiro<LinhaMidia>(`select ${COLUNAS_MIDIA} from midia_pendente where id = ?`, [id]);
        if (!linha) return null;
        await t.rodar('delete from midia_pendente where id = ?', [id]);
        return paraMidia(linha);
      }),
    );
  }

  removerMidiasDaSessao(sessaoConcluidaId: string): Promise<MidiaPendente[]> {
    return this.emFila([], (b) =>
      b.transacao(async (t) => {
        const linhas = await t.todos<LinhaMidia>(`select ${COLUNAS_MIDIA} from midia_pendente where sessao_concluida_id = ?`, [sessaoConcluidaId]);
        if (linhas.length) await t.rodar('delete from midia_pendente where sessao_concluida_id = ?', [sessaoConcluidaId]);
        return linhas.map(paraMidia);
      }),
    );
  }

  // ---- Início do treino (só no aparelho, fora da fila) ----

  apagarInicioDoTreino(chave: string): Promise<void> {
    return this.emFila(undefined, async (b) => {
      await b.rodar('delete from inicio_do_treino where chave = ?', [chave]);
    });
  }

  lerIniciosDoTreino(): Promise<Record<string, string>> {
    return this.emFila({}, async (b) =>
      Object.fromEntries(
        (await b.todos<{ chave: string; iniciado_em: string }>('select chave, iniciado_em from inicio_do_treino')).map((l) => [
          l.chave,
          l.iniciado_em,
        ]),
      ),
    );
  }

  marcarInicioDoTreino(chave: string, instanteIso: string): Promise<string> {
    return this.emFila(instanteIso, (b) =>
      b.transacao(async (t) => {
        // Insere só se ausente: o primeiro instante é o que vale, nunca é sobrescrito.
        await t.rodar('insert into inicio_do_treino (chave, data, iniciado_em) values (?, ?, ?) on conflict (chave) do nothing', [
          chave,
          chave.slice(chave.lastIndexOf('|') + 1),
          instanteIso,
        ]);
        await t.rodar('delete from inicio_do_treino where data < ?', [limiteGuardados(this.agora())]);
        return (await t.primeiro<{ iniciado_em: string }>('select iniciado_em from inicio_do_treino where chave = ?', [chave]))?.iniciado_em ?? instanteIso;
      }),
    );
  }

  inicioDoTreino(chave: string): Promise<string | null> {
    return this.emFila(null, async (b) =>
      (await b.primeiro<{ iniciado_em: string }>('select iniciado_em from inicio_do_treino where chave = ?', [chave]))?.iniciado_em ?? null,
    );
  }

  reenviarRecusadosDaPastaConcluida(conclusoesDesde: string): Promise<number> {
    return this.emFila(0, (b) =>
      b.transacao(async (t) => {
        // A conclusão primeiro: é pela série ainda recusada que se acha o treino dela.
        let n = (await t.rodar(
          `update sessao_concluida set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU' and motivo = ? and data >= ? and exists (
             select 1 from registro r where r.situacao = 'FALHOU' and r.motivo = ? and r.plano_versao_id = sessao_concluida.plano_versao_id
               and r.sessao_uid = sessao_concluida.sessao_uid and r.data = sessao_concluida.data)`,
          [RECUSA_SEM_SERIES, conclusoesDesde, RECUSA_DE_PASTA_CONCLUIDA],
        )).alteradas;
        for (const tabela of ['registro', 'registro_mobilidade', 'registro_cardio']) {
          n += (await t.rodar(`update ${tabela} set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU' and motivo = ?`,
            [RECUSA_DE_PASTA_CONCLUIDA])).alteradas;
        }
        return n;
      }),
    );
  }

  reenviarFalhas(): Promise<number> {
    return this.emFila(0, (b) =>
      b.transacao(async (t) => {
        const series = await t.rodar("update registro set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'");
        const mobilidade = await t.rodar(
          "update registro_mobilidade set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'",
        );
        const conclusoes = await t.rodar(
          "update sessao_concluida set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'",
        );
        const agua = await t.rodar("update agua_do_dia set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'");
        const marcacoes = await t.rodar("update marcacao_da_dieta set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'");
        const notas = await t.rodar("update nota_de_exercicio set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'");
        const cardios = await t.rodar("update registro_cardio set situacao = 'LOCAL', motivo = null where situacao = 'FALHOU'");
        const aparelhos = lerAparelhosLocais(await this.lerDocumento<unknown>(t, 'aparelhos'));
        const falhos = aparelhos.filter((a) => a.situacao === 'FALHOU').length;
        if (falhos) await this.gravarDocumento(t, 'aparelhos', reenviarAparelhos(aparelhos));
        return series.alteradas + mobilidade.alteradas + conclusoes.alteradas + agua.alteradas + marcacoes.alteradas + notas.alteradas + cardios.alteradas + falhos;
      }),
    );
  }

  apagarTudo(): Promise<void> {
    const executar = async () => {
      this.encerrado = true;
      let falha: { erro: unknown } | null = null;
      // Esvazia antes: apagar o arquivo falha calado (outra conexão aberta no mesmo banco, `bancoExpo.apagar`).
      try {
        await this.esvaziar((await this.abrir()).banco);
      } catch (erro) {
        falha = { erro };
      }
      await this.fecharConexao();
      await this.fabrica.apagar(this.nome);
      if (falha) {
        // Não apagou: quem pediu continua na conta, então volta a gravar.
        this.encerrado = false;
        throw falha.erro;
      }
    };
    const resultado = this.fila.then(executar, executar);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  /**
   * Tira do banco tudo o que é dado da pessoa, menos os registros. `secure_delete` vai dentro da transação porque o
   * expo-sqlite a roda em outra conexão; ele faz as páginas liberadas serem zeradas, sem resto legível no arquivo.
   */
  private async apagarDadosDaPessoa(t: BancoSql): Promise<void> {
    await t.executar('pragma secure_delete = on');
    await t.rodar('delete from kv');
    await t.rodar('delete from carga_trabalho');
    // O início do treino é só do aparelho e não é fila: sai com o resto dos dados da pessoa.
    await t.rodar('delete from inicio_do_treino');
  }

  /** Todas as tabelas vazias, com as páginas zeradas (`secure_delete`). */
  private async esvaziar(banco: BancoSql): Promise<void> {
    await banco.transacao(async (t) => {
      await this.apagarDadosDaPessoa(t);
      await t.rodar('delete from registro');
      await t.rodar('delete from registro_mobilidade');
      await t.rodar('delete from sessao_concluida');
      await t.rodar('delete from agua_do_dia');
      await t.rodar('delete from marcacao_da_dieta');
      await t.rodar('delete from registro_cardio');
      await t.rodar('delete from nota_de_exercicio');
      await t.rodar('delete from midia_pendente');
    });
    await banco.executar('vacuum').catch(() => undefined);
  }

  reterSoAFila(): Promise<number> {
    const executar = async () => {
      if (this.encerrado) return 0;
      const { banco } = await this.abrir();
      const retidos = await banco.transacao(async (t) => {
        // A preferência ainda não enviada mora em `kv` e é a única linha dali que fica (o resto da fila é por tabela).
        const preferencia = await this.lerDocumento<PreferenciaDeMarcacaoLocal>(t, 'preferenciaDeMarcacao');
        const daAgua = await this.lerDocumento<PreferenciaDeAguaLocal>(t, 'preferenciaDeAgua');
        // Lida antes de o `kv` ser limpo: reter de novo sem ter retomado (o "Sair" na pausa) não renova o prazo.
        const marca = await this.lerDocumento<MarcaDaFilaRetida>(t, 'filaRetida');
        // A série recusada e o digitado ainda sem salvar também ficam (28/12): só existem aqui, e o aluno resolve ao voltar.
        const digitado = podarRascunhos(await this.lerDocumento<unknown>(t, 'rascunhosDeSerie'), limiteGuardados(this.agora()));
        const digitados = Object.keys(digitado).length;
        const aparelhos = aparelhosRetidos(lerAparelhosLocais(await this.lerDocumento<unknown>(t, 'aparelhos')));
        const placas = lerPlacasSalvas(await this.lerDocumento<unknown>(t, 'placasDoAluno')).pendentes;
        const dores = (await this.lerDocumento<DorRelatada[]>(t, 'doresRelatadas')) ?? [];
        await this.apagarDadosDaPessoa(t);
        if (dores.length) await this.gravarDocumento(t, 'doresRelatadas', dores);
        if (placas.length) await this.gravarDocumento(t, 'placasDoAluno', { porExercicio: {}, pendentes: placas });
        if (aparelhos.length) await this.gravarDocumento(t, 'aparelhos', aparelhos);
        if (digitados) await this.gravarDocumento(t, 'rascunhosDeSerie', digitado);
        if (preferencia?.situacao === 'LOCAL') await this.gravarDocumento(t, 'preferenciaDeMarcacao', preferencia);
        if (daAgua?.situacao === 'LOCAL') await this.gravarDocumento(t, 'preferenciaDeAgua', daAgua);
        await t.rodar("delete from registro where situacao = 'ENVIADO'");
        await t.rodar("delete from registro_mobilidade where situacao = 'ENVIADO'");
        await t.rodar("delete from nota_de_exercicio where situacao = 'ENVIADO'");
        await t.rodar("delete from midia_pendente where estado = 'enviada'");
        // A sessão já aceita fica enquanto houver foto ou vídeo dela por enviar (a mídia só sai depois dela).
        await t.rodar("delete from sessao_concluida where situacao = 'ENVIADO' and id not in (select sessao_concluida_id from midia_pendente)");
        await t.rodar("delete from agua_do_dia where situacao = 'ENVIADO'");
        await t.rodar("delete from marcacao_da_dieta where situacao = 'ENVIADO'");
        await t.rodar("delete from registro_cardio where situacao = 'ENVIADO'");
        const { n } = (await t.primeiro<{ n: number }>(
          'select (select count(*) from registro) + (select count(*) from registro_mobilidade) + ' +
            '(select count(*) from sessao_concluida) + (select count(*) from agua_do_dia) + ' +
            '(select count(*) from marcacao_da_dieta) + (select count(*) from registro_cardio) + ' +
            '(select count(*) from nota_de_exercicio) + (select count(*) from midia_pendente) as n',
        )) ?? { n: 0 };
        const preferencias = (preferencia?.situacao === 'LOCAL' ? 1 : 0) + (daAgua?.situacao === 'LOCAL' ? 1 : 0) + aparelhos.length + digitados + placas.length + dores.length;
        if (n > 0 || preferencias > 0) await this.gravarDocumento(t, 'filaRetida', { desde: marca?.desde ?? this.agora().toISOString() });
        return n + preferencias;
      });
      this.encerrado = true;
      // Os dados já saíram na transação; apagar o arquivo (sem fila) é só arrumação, e o `vacuum` encolhe o que sobrou.
      if (retidos === 0) {
        await this.fecharConexao();
        await this.fabrica.apagar(this.nome);
      } else {
        await banco.executar('vacuum').catch(() => undefined);
        await this.fecharConexao();
      }
      return retidos;
    };
    const resultado = this.fila.then(executar, executar);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  descartarFilaRetidaVencida(): Promise<SituacaoDaFilaRetida> {
    const executar = async (): Promise<SituacaoDaFilaRetida> => {
      if (this.encerrado) return 'nenhuma';
      const { banco } = await this.abrir();
      const marca = await this.lerDocumento<MarcaDaFilaRetida>(banco, 'filaRetida');
      if (!marca) return 'nenhuma';
      if (!filaRetidaVenceu(marca.desde, this.agora())) return 'retida';
      // Esvazia as tabelas em vez de apagar o arquivo: outra conexão (a varredura do aparelho e o provider do mesmo
      // usuário podem abrir o banco juntos) faria a exclusão do arquivo falhar sem aviso e a fila vencida seria enviada.
      await this.esvaziar(banco);
      return 'vencida';
    };
    const resultado = this.fila.then(executar, executar);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  retomarFilaRetida(): Promise<boolean> {
    return this.emFila(false, async (b) => (await b.rodar("delete from kv where chave = 'filaRetida'")).alteradas > 0);
  }

  fechar(): Promise<void> {
    const resultado = this.fila.then(
      () => this.fecharConexao(),
      () => this.fecharConexao(),
    );
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  private async fecharConexao(): Promise<void> {
    const aberta = this.conexao;
    this.conexao = null;
    if (!aberta) return;
    try {
      await (await aberta).fechar();
    } catch {
      // Não chegou a abrir: nada a fechar.
    }
  }
}
