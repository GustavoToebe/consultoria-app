import type { PacoteSalvo } from './repositorioLocal';

type Objeto = Record<string, unknown>;
const objeto = (v: unknown): v is Objeto => !!v && typeof v === 'object' && !Array.isArray(v);
const numero = (v: unknown) => v == null || (typeof v === 'number' && Number.isFinite(v));
const texto = (v: unknown) => v == null || typeof v === 'string';
const campos = (v: Objeto, permitidos: readonly string[]) => Object.keys(v).every((k) => permitidos.includes(k));
const lista = (v: unknown, conferir: (x: unknown) => boolean) => Array.isArray(v) && v.every(conferir);
const todos = (v: Objeto, chaves: readonly string[], conferir: (x: unknown) => boolean) => chaves.every((k) => conferir(v[k]));

const TIPOS_DE_TECNICA = [
  'REST_PAUSE', 'CLUSTER', 'DROP_SET', 'MYO_REPS', 'PARTIAL_REPS', 'FORCED_REPS',
  'NEGATIVA', 'SUPER_SLOW', 'VINTE_E_UM', 'EMOM', 'PIRAMIDE_CRESCENTE', 'PIRAMIDE_DECRESCENTE',
  'PIRAMIDE_TRUNCADA', 'DUPLA_PROGRESSAO', 'GVT', 'FST7', 'ESPECIALIZACAO',
];
const TECNICAS_DE_GRUPO = ['SUPERSET', 'AGONISTA_ANTAGONISTA', 'TRI_SET', 'GIANT_SET', 'CIRCUITO', 'PRE_EXAUSTAO', 'POS_EXAUSTAO'];
const PAPEIS = ['AQUECIMENTO', 'PREPARACAO', 'TRABALHO', 'POS_TRABALHO', 'OUTRO'];
const REGIOES = ['ALONGADA', 'ENCURTADA', 'LIVRE'];
const CAMPOS_NUMERICOS_DA_TECNICA = [
  'pausaSegundos',
  'pausaRespiracoes',
  'pausas',
  'quedas',
  'reducaoPercentual',
  'repsPorQueda',
  'miniSeries',
  'repsPorMiniSerie',
  'repsParciais',
  'repsAssistidas',
] as const;

/**
 * Carga nula é "sem carga". Única parte tolerante do formato: o `modo` pode ser de uma forma que este app não conhece e a
 * carga pode trazer chaves novas, sem recusar o pacote (a série mostra "Carga: atualize o app para ver", `dominio/modoDeCarga`);
 * o `modo` precisa ser um texto e os números que o app conhece continuam conferidos pelo tipo.
 */
function carga(v: unknown): boolean {
  if (v == null) return true;
  return objeto(v) && typeof v.modo === 'string' && v.modo !== '' && numero(v.percentualMin) && numero(v.percentualMax) && numero(v.valorKg)
    && numero(v.kgMin) && numero(v.kgMax);
}

function esforco(v: unknown): boolean {
  return v == null || (objeto(v) && campos(v, ['rir', 'rpe']) && numero(v.rir) && numero(v.rpe));
}

/** Perfil de resistência prescrito: só o formato de fora é conferido, para mudança dentro dele não apagar o treino salvo. */
const perfilPrescrito = (v: unknown) => v == null || objeto(v);

/** Carga de uma etapa: da série ou % da WS (docs/series-etapas.md). */
function cargaDaEtapa(v: unknown): boolean {
  return objeto(v) && campos(v, ['modo', 'percentual']) && ['DA_SERIE', 'PERCENTUAL_WS'].includes(String(v.modo)) && numero(v.percentual);
}

function retomada(v: unknown): boolean {
  return objeto(v) && campos(v, ['repsMin', 'repsMax', 'amrap', 'carga']) && numero(v.repsMin) && numero(v.repsMax)
    && (v.amrap == null || typeof v.amrap === 'boolean') && (v.carga == null || cargaDaEtapa(v.carga));
}

function tecnica(v: unknown): boolean {
  if (v == null) return true;
  return (
    objeto(v) &&
    campos(v, ['tipo', ...CAMPOS_NUMERICOS_DA_TECNICA, 'blocos', 'regiao', 'cargasDosBlocos', 'retomadas']) &&
    (v.cargasDosBlocos == null || lista(v.cargasDosBlocos, cargaDaEtapa)) &&
    (v.retomadas == null || lista(v.retomadas, retomada)) &&
    TIPOS_DE_TECNICA.includes(String(v.tipo)) &&
    (v.blocos == null || lista(v.blocos, (b) => typeof b === 'number' && Number.isFinite(b))) &&
    (v.regiao == null || REGIOES.includes(String(v.regiao))) &&
    todos(v, CAMPOS_NUMERICOS_DA_TECNICA, numero)
  );
}

const MODOS_DE_CARDIO = ['CONTINUO', 'INTERVALADO'];
const PROTOCOLOS_DE_CARDIO = ['CURTO', 'LONGO', 'SIT', 'RST', 'PERSONALIZADO'];
const TIPOS_DE_RECUPERACAO = ['ATIVA', 'PASSIVA'];
const umDe = (v: unknown, valores: readonly string[]) => v == null || (typeof v === 'string' && valores.includes(v));

/**
 * Bloco de cardio (docs/planos/cardio-e-hiit.md, D16): as chaves de antes mais as do intervalado novo (modo, protocolo,
 * aquecimento, desaquecimento, tipo da recuperação e esforço máximo), com os enums conferidos. Continua estrito: um enum
 * ou uma chave que este app não conhece recusa o pacote.
 */
function cardio(v: unknown): boolean {
  if (v == null) return true;
  const intervalos = (i: unknown) => i == null || (objeto(i) && campos(i, ['trabalhoSeg', 'descansoSeg', 'voltas']) && todos(i, ['trabalhoSeg', 'descansoSeg', 'voltas'], numero));
  return objeto(v)
    && campos(v, ['duracaoMin', 'distanciaKm', 'ritmo', 'zona', 'intervalos', 'modo', 'protocolo', 'aquecimentoSeg', 'desaquecimentoSeg', 'recuperacaoTipo', 'esforcoMaximo'])
    && todos(v, ['duracaoMin', 'distanciaKm', 'zona', 'aquecimentoSeg', 'desaquecimentoSeg'], numero) && texto(v.ritmo) && intervalos(v.intervalos)
    && umDe(v.modo, MODOS_DE_CARDIO) && umDe(v.protocolo, PROTOCOLOS_DE_CARDIO) && umDe(v.recuperacaoTipo, TIPOS_DE_RECUPERACAO)
    && (v.esforcoMaximo == null || typeof v.esforcoMaximo === 'boolean');
}

function faixaDeRepeticoes(v: unknown): boolean {
  return v == null || (objeto(v) && campos(v, ['min', 'max']) && typeof v.min === 'number' && typeof v.max === 'number');
}

function faixaPercentual(v: unknown): boolean {
  return objeto(v) && campos(v, ['min', 'max']) && typeof v.min === 'number' && numero(v.max);
}

const REGRAS_DE_PROGRESSAO = ['ATINGIR_TOPO', 'ULTRAPASSAR_FAIXA', 'SUPERAR_VOLUME'];

function tipoDeSerie(v: unknown): boolean {
  return (
    objeto(v) &&
    campos(v, ['codigo', 'nome', 'papel', 'repeticoes', 'cargaPadrao', 'esforcoPadrao', 'regraPercentuais', 'explicacao', 'somenteGuia', 'cor']) &&
    typeof v.codigo === 'string' &&
    typeof v.nome === 'string' &&
    PAPEIS.includes(String(v.papel)) &&
    faixaDeRepeticoes(v.repeticoes) &&
    carga(v.cargaPadrao) &&
    esforco(v.esforcoPadrao) &&
    (v.regraPercentuais == null || (objeto(v.regraPercentuais) && Object.values(v.regraPercentuais).every((f) => lista(f, faixaPercentual)))) &&
    texto(v.explicacao) &&
    (v.somenteGuia == null || typeof v.somenteGuia === 'boolean') &&
    // Cor do tipo (#RRGGBB do treinador): texto qualquer passa; fora do formato vira a cor padrão na tela (`normalizarHex`).
    texto(v.cor)
  );
}

function metodologia(v: unknown): boolean {
  return (
    objeto(v) &&
    campos(v, ['tipos', 'tecnicas', 'combinacoes', 'arredondamentoKg', 'instrucoesTreino', 'rodapePdf', 'regraDeProgressao']) &&
    lista(v.tipos, tipoDeSerie) &&
    Array.isArray(v.tecnicas) && v.tecnicas.length <= 17 &&
    lista(v.tecnicas, (t) => objeto(t) && campos(t, ['tipo', 'nome', 'explicacao', 'padrao']) && TIPOS_DE_TECNICA.includes(String(t.tipo)) && typeof t.nome === 'string' && texto(t.explicacao) && tecnica(t.padrao)) &&
    Array.isArray(v.combinacoes) && v.combinacoes.length <= 7 &&
    lista(v.combinacoes, (c) => objeto(c) && campos(c, ['tipo', 'nome', 'explicacao']) && TECNICAS_DE_GRUPO.includes(String(c.tipo)) && typeof c.nome === 'string' && texto(c.explicacao)) &&
    typeof v.arredondamentoKg === 'number' &&
    texto(v.instrucoesTreino) &&
    texto(v.rodapePdf) &&
    umDe(v.regraDeProgressao, REGRAS_DE_PROGRESSAO)
  );
}

function serie(v: unknown): boolean {
  return (
    objeto(v) &&
    campos(v, ['uid', 'tipo', 'repsMin', 'repsMax', 'amrap', 'carga', 'esforco', 'descansoSegundos', 'tecnica', 'cardio', 'alvoExtra', 'perfilDeResistencia']) &&
    typeof v.uid === 'string' &&
    texto(v.tipo) &&
    numero(v.repsMin) &&
    numero(v.repsMax) &&
    (v.amrap == null || typeof v.amrap === 'boolean') &&
    carga(v.carga) &&
    esforco(v.esforco) &&
    numero(v.descansoSegundos) &&
    tecnica(v.tecnica) &&
    cardio(v.cardio) &&
    texto(v.alvoExtra) &&
    perfilPrescrito(v.perfilDeResistencia)
  );
}

/** Alternativa de troca do dia (Lote B): cópia da biblioteca, `exercicioId` e `nome` obrigatórios, até 3 por exercício. */
const MAXIMO_DE_ALTERNATIVAS = 3;
function alternativa(v: unknown): boolean {
  return objeto(v) && campos(v, ['exercicioId', 'nome', 'videoUrl']) && typeof v.exercicioId === 'string' && v.exercicioId !== '' && typeof v.nome === 'string' && texto(v.videoUrl);
}

function exercicio(v: unknown): boolean {
  return (
    objeto(v) &&
    campos(v, ['uid', 'exercicioId', 'nome', 'modalidade', 'videoUrl', 'observacao', 'progressao', 'unidade', 'series', 'cadencia', 'isometriaSegundos', 'grupoUid', 'equipamento', 'alternativas', 'perfilDeResistencia']) &&
    typeof v.uid === 'string' &&
    lista(v.series, serie) &&
    (v.alternativas == null || (Array.isArray(v.alternativas) && v.alternativas.length <= MAXIMO_DE_ALTERNATIVAS && lista(v.alternativas, alternativa))) &&
    texto(v.grupoUid) &&
    texto(v.equipamento) &&
    numero(v.isometriaSegundos) &&
    perfilPrescrito(v.perfilDeResistencia)
  );
}

function grupo(v: unknown): boolean {
  return objeto(v) && campos(v, ['uid', 'tecnica', 'descansoAposSegundos', 'voltas']) && typeof v.uid === 'string' && TECNICAS_DE_GRUPO.includes(String(v.tecnica)) && numero(v.descansoAposSegundos) && numero(v.voltas);
}

function sessao(v: unknown): boolean {
  return (
    objeto(v) &&
    campos(v, ['uid', 'nome', 'diaSemana', 'tipo', 'frequenciaSemanal', 'observacao', 'cardio', 'exercicios', 'grupos']) &&
    typeof v.uid === 'string' &&
    lista(v.exercicios, exercicio) &&
    lista(v.grupos, grupo)
  );
}

/** Melhores de um exercício: números e a lista de repetições por carga. */
function melhoresDoExercicio(v: unknown): boolean {
  return (
    objeto(v) && typeof v.maiorCarga === 'number' && typeof v.maiorVolume === 'number' &&
    lista(v.repeticoesPorCarga, (r) => objeto(r) && typeof r.carga === 'number' && typeof r.repeticoes === 'number')
  );
}

/** Recordes do pacote (Engajamento 0.2): ausente com a chave desligada; presente, com o corte e um objeto por exercício. */
function recordesDoPacote(v: unknown): boolean {
  return v == null || (objeto(v) && typeof v.ate === 'string' && objeto(v.exercicios) && Object.values(v.exercicios).every(melhoresDoExercicio));
}

const numeroOuNulo = (v: unknown) => v === null || typeof v === 'number';

/** Uma série da última vez: tipo, ordem, números (ou nulos) e as etapas (ou nulo). */
function serieAnterior(v: unknown): boolean {
  return (
    objeto(v) && typeof v.tipo === 'string' && typeof v.ordem === 'number' && numeroOuNulo(v.carga) && numeroOuNulo(v.repeticoes) &&
    (v.etapas == null || lista(v.etapas, (e) => objeto(e) && typeof e.posicao === 'number' && typeof e.situacao === 'string'))
  );
}

/** Coluna "Anterior" do pacote (Engajamento 0.3): ausente com a chave desligada; presente, com o corte e um objeto por exercício. */
function anterioresDoPacote(v: unknown): boolean {
  return (
    v == null ||
    (objeto(v) && typeof v.ate === 'string' && objeto(v.exercicios) &&
      Object.values(v.exercicios).every((a) => objeto(a) && typeof a.data === 'string' && lista(a.series, serieAnterior)))
  );
}

function treinoNoFormatoAtual(treino: unknown): boolean {
  if (treino === null) return true;
  if (!objeto(treino) || !objeto(treino.conteudo)) return false;
  const c = treino.conteudo;
  // Treino por semanas: cada semana também passa pela sessão (sem isto um pacote só com semanas passaria vazio).
  return (c.metodologia == null || (objeto(c.metodologia) && metodologia(c.metodologia.configuracao))) && lista(c.sessoes, sessao)
    && (c.semanas == null || lista(c.semanas, (w) => objeto(w) && lista(w.sessoes, sessao)));
}

/**
 * Aceita somente a estrutura atual (série com `carga`/`esforco`, `tipo` em código, grupos na sessão, combinações na
 * metodologia), tolerando só a forma da `carga` (ver `carga`). Pacote ilegível que chega não substitui o guardado; o
 * guardado que o app já não lê é descartado. Sem conversão e sem apagar a fila; o repositório marca a recusa para a tela
 * avisar o aluno.
 */
export function pacoteNoFormatoAtual(v: unknown): v is PacoteSalvo {
  if (!objeto(v) || typeof v.salvoEm !== 'string' || !objeto(v.pacote)) return false;
  const p = v.pacote;
  if (!objeto(p.configuracao) || typeof p.configuracao.tipoTrabalho !== 'string' || typeof p.configuracao.arredondamentoKg !== 'number') return false;
  if (!recordesDoPacote(p.recordes) || !anterioresDoPacote(p.anteriores)) return false;
  // A versão nova que espera o treino acabar (`retencao`) também: ilegível, o pacote não entra e não há retenção.
  return treinoNoFormatoAtual(p.treino) && (p.retencao == null || (objeto(p.retencao) && treinoNoFormatoAtual(p.retencao.treino)));
}
