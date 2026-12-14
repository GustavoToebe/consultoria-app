import type { DiaDeTreino, MidiaDaSessao, NotaDoExercicioParaTreinador, SerieFeita, SessaoConcluidaDoServidor, TrocaDeExercicio } from '../api/tipos';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { foiEmPlacas, textoDoRegistro } from './cargaEmPlacas';
import { corDoTipoDeSerie } from './corDaSerie';
import type { SeloDaSerie } from './prescritoDaAtualizacao';
import { textoSerie } from './relatorio';
import { textoDaTroca } from './trocasDeExercicio';
import type { UnidadeDeCarga } from './unidadeDeCarga';
import { resumoDaConclusao, textoDaDuracao } from './conclusaoNaTela';
import { dataCurta } from './formatos';

/**
 * O treino concluído visto pelo treinador na ficha (`treinador/CartaoTreinosConcluidos` e a folha do treino; plano
 * `docs/planos/execucao-e-fim-do-treino-30-11.md`): textos da linha, os dados do registro e os exercícios com a nota do
 * aluno embaixo. A nota e o comentário são dado do aluno: só na tela, nunca em log nem aviso. Pura (sem rede nem relógio).
 */

/** Rótulo do texto da nota embaixo do exercício. */
export const ROTULO_DA_NOTA = 'Nota do aluno';
/** Selo da nota sem o texto (sem `ALUNO_SENSIVEL_LER`) e da linha da lista com nota. */
export const SELO_COM_NOTA = 'Com nota';
/** No lugar do que a equipe sem `ALUNO_SENSIVEL_LER` não vê (nota, comentário, esforço, fotos e vídeo; decisão de 30/11). */
export const SEM_PERMISSAO_PARA_O_TEXTO = 'Conteúdo restrito à sua permissão';
/** O que fica escondido no treino restrito (a API nem manda). */
export const O_QUE_FICA_RESTRITO = 'Notas, comentário, esforço, fotos e vídeo';

/**
 * A folha marca o "Visto" das notas (o aluno vê "Visto") ao abrir: só fora do modo restrito, com nota e com a sessão já no
 * servidor (`id`). Quem está restrito não conta como "abriu".
 */
export const deveMarcarNotasVistas = (s: Pick<SessaoConcluidaDoServidor, 'id' | 'comNota' | 'restrito'>): boolean =>
  !!s.id && !!s.comNota && !s.restrito;

/**
 * O aluno deixou observação no treino (selo "Observação", D15 de 14/12): nota de exercício com texto (`comNota`, vale mesmo
 * restrito) ou o comentário geral com texto. Restrito (sem `ALUNO_SENSIVEL_LER`) o comentário não conta nem se revela.
 */
export const temObservacaoDoAluno = (s: Pick<SessaoConcluidaDoServidor, 'comNota' | 'comentario' | 'restrito'>): boolean =>
  !!s.comNota || (!s.restrito && !!s.comentario?.trim());

/**
 * Linha da regra de atenção "Nota no treino" no painel da nota: ligada ou desligada para este aluno; nula (some) com as regras
 * de atenção desligadas no servidor ou sem a informação.
 */
export function textoDaRegraNotaNoTreino(ligada: boolean | null | undefined): string | null {
  if (ligada === true) return 'Regra de atenção "Nota no treino" ligada: você é avisado quando o aluno escreve uma nota.';
  if (ligada === false) return 'Regra de atenção "Nota no treino" desligada para este aluno.';
  return null;
}
/** A pergunta que o aluno respondeu no "Salvar treino". */
export const ROTULO_DO_COMENTARIO = 'Como foi o seu treino?';

/** "Esforço 7/10"; fora de 0 a 10 ou sem valor, nulo (o esforço é opcional: nunca vira zero). */
export function textoDoEsforco(esforco: number | null | undefined): string | null {
  return typeof esforco === 'number' && Number.isInteger(esforco) && esforco >= 0 && esforco <= 10 ? `Esforço ${esforco}/10` : null;
}

/** "1 foto ou vídeo" / "3 fotos e vídeos"; sem mídia, nulo. */
export function textoDasMidias(midias: number | null | undefined): string | null {
  if (!midias || midias < 1) return null;
  return midias === 1 ? '1 foto ou vídeo' : `${midias} fotos e vídeos`;
}

/** Metadados da linha da lista: "Fiz tudo · 52 min · Esforço 7/10 · 2 fotos e vídeos" (só o que o aluno informou). */
export function metadadosDaLinha(s: Pick<SessaoConcluidaDoServidor, 'resultado' | 'duracaoSegundos' | 'esforco' | 'midias'>): string {
  return [resumoDaConclusao(s), textoDoEsforco(s.esforco), textoDasMidias(s.midias)].filter(Boolean).join(' · ');
}

/** O nome que o aluno deu ao registrar, só quando difere do nome da sessão do plano; senão nulo. */
export function nomeRegistrado(s: Pick<SessaoConcluidaDoServidor, 'nome' | 'sessaoNome'>): string | null {
  const nome = s.nome?.trim();
  if (!nome) return null;
  return nome === (s.sessaoNome ?? '').trim() ? null : nome;
}

/** Título do treino: o nome registrado, senão o da sessão, senão "Treino". */
export const tituloDoTreino = (s: Pick<SessaoConcluidaDoServidor, 'nome' | 'sessaoNome'>) => nomeRegistrado(s) ?? (s.sessaoNome?.trim() || 'Treino');

/**
 * Início em Brasília (D2): "07:32"; começado na véspera (antes da meia-noite), "29/11 23:50". Sem início, nulo.
 */
export function textoDoInicio(s: Pick<SessaoConcluidaDoServidor, 'inicioEm' | 'data'>): string | null {
  if (!s.inicioEm || Number.isNaN(Date.parse(s.inicioEm))) return null;
  const dia = dataEmBrasilia(s.inicioEm);
  const hora = horaEmBrasilia(s.inicioEm);
  return dia === s.data ? hora : `${dataCurta(dia)} ${hora}`;
}

/** Duração em texto ("52 min") ou nula. */
export const textoDaDuracaoDoTreino = (s: Pick<SessaoConcluidaDoServidor, 'duracaoSegundos'>) =>
  s.duracaoSegundos != null ? textoDaDuracao(s.duracaoSegundos) : null;

/** A nota de um exercício: `texto` nulo = há nota, mas quem vê não tem `ALUNO_SENSIVEL_LER` (a API só manda nota com texto). */
export interface NotaNaLinha { texto: string | null }

export interface ExercicioDoTreino {
  chave: string;
  /** O exercício da biblioteca (liga o recorde do treino ao cartão do exercício); nulo sem a biblioteca. */
  exercicioId: string | null;
  nome: string;
  series: SerieFeita[];
  nota: NotaNaLinha | null;
}

/** As notas desta sessão: mesmo dia e mesma sessão do plano (a rota do treinador não traz a versão). */
export function notasDaSessao(notas: readonly NotaDoExercicioParaTreinador[], s: Pick<SessaoConcluidaDoServidor, 'sessaoUid' | 'data'>) {
  return notas.filter((n) => n.sessaoUid === s.sessaoUid && n.data === s.data);
}

/**
 * Os exercícios do treino, na ordem do registro, cada um com a nota embaixo. Nota de exercício sem série marcada (o aluno
 * escreveu e não registrou carga) entra no fim, com o nome que a API mandou. Várias notas no mesmo exercício (não deveria
 * haver: a chave natural é uma por dia) ficam juntas.
 */
export function exerciciosDoTreino(
  dias: readonly DiaDeTreino[],
  s: Pick<SessaoConcluidaDoServidor, 'planoVersaoId' | 'sessaoUid' | 'data'>,
  notas: readonly NotaDoExercicioParaTreinador[],
  trocas: readonly TrocaDeExercicio[] = [],
): ExercicioDoTreino[] {
  // A troca "só hoje" deste treino vira o nome do exercício: "Trocou Leg press por Hack (só hoje)".
  const trocaDe = (uid: string) => trocas.find((t) => t.data === s.data && t.planoVersaoId === s.planoVersaoId && t.sessaoUid === s.sessaoUid && t.exercicioUid === uid);
  const nomeDe = (e: { exercicioUid: string; nome: string }) => { const t = trocaDe(e.exercicioUid); return t ? textoDaTroca(t) : e.nome; };
  const daSessao = notasDaSessao(notas, s);
  const notaDe = (uid: string): NotaNaLinha | null => {
    const doExercicio = daSessao.filter((n) => n.exercicioUid === uid);
    if (!doExercicio.length) return null;
    const textos = doExercicio.map((n) => n.texto?.trim()).filter((t): t is string => !!t);
    return { texto: textos.length ? textos.join('\n') : null };
  };
  const sessao = dias.find((d) => d.data === s.data)?.sessoes.find((x) => x.planoVersaoId === s.planoVersaoId && x.sessaoUid === s.sessaoUid);
  const registrados = (sessao?.exercicios ?? []).map((e) => ({ chave: e.exercicioUid, exercicioId: e.exercicioId, nome: nomeDe(e), series: e.series, nota: notaDe(e.exercicioUid) }));
  const vistos = new Set(registrados.map((e) => e.chave));
  const soComNota: ExercicioDoTreino[] = [];
  for (const n of daSessao) {
    if (vistos.has(n.exercicioUid)) continue;
    vistos.add(n.exercicioUid);
    soComNota.push({ chave: n.exercicioUid, exercicioId: n.exercicioId, nome: n.exercicioNome?.trim() || 'Exercício', series: [], nota: notaDe(n.exercicioUid) });
  }
  return [...registrados, ...soComNota];
}

/**
 * A série no resumo do treinador: em placas, "WS 6 placas (≈ 30 kg, estimado) × 10" (D8); o resto, o texto de sempre
 * (`textoSerie`, que também cobre as etapas: série com etapas nunca é em placas, D7).
 */
export function textoDaSerieFeita(s: SerieFeita, unidade: UnidadeDeCarga): string {
  if (s.etapas || !foiEmPlacas(s)) return textoSerie(s, unidade);
  return `${s.tipo?.trim() || 'Série'} ${textoDoRegistro(s, unidade, 'treinador')} × ${s.repeticoes ?? (s.concluida ? 'sem repetições' : '—')}`;
}

/**
 * As séries feitas como os selos da "Prescrição no envio" (`SeloDaSerieNaTela`, 11/12): um selo por série, com o texto do
 * registro ("Feeder 33,5 kg × 5", "Working 48 kg × 7+4 = 11" no rest-pause) e a cor do tipo. `tipo` da série feita é o NOME
 * (a API manda o nome da metodologia), então a cor vem do papel: um tipo criado pelo treinador ou o Top set ficam na cor do
 * papel, e série sem papel (cardio, histórico antigo) fica neutra.
 */
export function selosDasSeriesFeitas(series: readonly SerieFeita[], unidade: UnidadeDeCarga): SeloDaSerie[] {
  return series.map((s, i) => {
    const texto = textoDaSerieFeita(s, unidade);
    return { chave: s.id || `${s.serieUid}:${i}`, texto, dica: texto, cor: corDoTipoDeSerie(null, s.papel) };
  });
}

/** "0:12" (o vídeo tem até 30 s; até 59:59 por garantia). */
export function duracaoDoVideo(segundos: number | null | undefined): string | null {
  if (segundos == null || !(segundos >= 0)) return null;
  const s = Math.round(segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Fotos e vídeo na ordem do envio, separados: as fotos vão à grade, o vídeo ao player. */
export function separarMidias(midias: readonly MidiaDaSessao[]): { fotos: MidiaDaSessao[]; videos: MidiaDaSessao[] } {
  const ordenadas = [...midias].sort((a, b) => a.ordem - b.ordem);
  return { fotos: ordenadas.filter((m) => m.tipo === 'FOTO'), videos: ordenadas.filter((m) => m.tipo === 'VIDEO') };
}

/** "Foto 2 de 4" (nome acessível da miniatura e título da foto aberta). */
export const rotuloDaFoto = (indice: number, total: number) => `Foto ${indice + 1} de ${total}`;

/** Exercício com recorde neste treino (o 🏆 ao lado do nome no registro aberto): pelo exercício da biblioteca. */
export function comRecorde(e: Pick<ExercicioDoTreino, 'exercicioId'>, recordes: readonly { exercicioId: string }[]): boolean {
  return !!e.exercicioId && recordes.some((r) => r.exercicioId === e.exercicioId);
}
