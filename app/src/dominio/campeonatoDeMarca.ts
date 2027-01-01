import type {
  CategoriaDaMedalha, ColocadoNoDesafio, CriterioDaMarca, Desafio, MarcaDoDesafio, SituacaoDaTentativa, TentativaDoCampeonato,
} from '../api/comunidadeTipos';
import { dataParaTela, plural } from './formatos';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/** Regras puras da marca e da tentativa (aluno e equipe; `desafios.ts` as usa). Limites espelham `RegrasDoCampeonato` (Java); a carga é sempre em kg. */
export const CARGA_MAXIMA_DA_TENTATIVA_KG = 999.99;
export const REPETICOES_MAXIMAS_DA_TENTATIVA = 999;

const MOTIVOS: Record<string, string> = {
  AMPLITUDE_INCOMPLETA: 'Amplitude incompleta',
  CARGA_NAO_APARECE: 'A carga não aparece',
  VIDEO_CORTADO: 'Vídeo cortado',
  TEVE_AJUDA: 'Teve ajuda',
  EXERCICIO_DIFERENTE: 'Exercício diferente',
};
/** Motivo desconhecido (app antigo, motivo novo) não aparece cru. */
export const textoDoMotivoDaRecusa = (motivo: string | null): string => (motivo && MOTIVOS[motivo]) || 'Sem motivo informado';

/** `ENVIANDO` numa lista é o vídeo que não chegou inteiro: não conta no limite e a equipe não o vê. */
const SELOS: Record<SituacaoDaTentativa, { texto: string; tipo: 'neutro' | 'sucesso' | 'perigo' }> = {
  ENVIANDO: { texto: 'Envio não terminado', tipo: 'neutro' },
  AGUARDANDO: { texto: 'Aguardando validação', tipo: 'neutro' },
  VALIDADA: { texto: 'Validada', tipo: 'sucesso' },
  RECUSADA: { texto: 'Recusada', tipo: 'perigo' },
};
export const seloDaTentativa = (s: SituacaoDaTentativa) => SELOS[s];

export const CATEGORIAS: Record<CategoriaDaMedalha, string> = { GERAL: 'Geral', FEMININO: 'Feminino', MASCULINO: 'Masculino' };

/** O campeonato é com o peso do corpo: a carga não é pedida e vai 0. */
export const semCarga = (m: Pick<MarcaDoDesafio, 'criterio' | 'cargaDefinidaKg'>) => m.criterio === 'REPETICOES' && !m.cargaDefinidaKg;

export function oQueVale(m: Pick<MarcaDoDesafio, 'criterio' | 'cargaDefinidaKg'>, unidade: UnidadeDeCarga): string {
  if (m.criterio === 'CARGA') return 'Maior carga';
  return semCarga(m) ? 'Mais repetições com o peso do corpo' : `Mais repetições com ${textoDaCarga(m.cargaDefinidaKg, unidade)}`;
}

/** O que classifica primeiro (`valor`) e a outra medida (`detalhe`; nula sem carga). */
export function partesDaMarca(cargaKg: number, repeticoes: number, criterio: CriterioDaMarca, unidade: UnidadeDeCarga): { valor: string; detalhe: string | null } {
  const reps = plural(repeticoes, 'repetição', 'repetições');
  if (!cargaKg) return { valor: reps, detalhe: null };
  const carga = textoDaCarga(cargaKg, unidade);
  return criterio === 'CARGA' ? { valor: carga, detalhe: reps } : { valor: reps, detalhe: carga };
}

export function textoDaMarca(cargaKg: number, repeticoes: number, criterio: CriterioDaMarca, unidade: UnidadeDeCarga): string {
  const p = partesDaMarca(cargaKg, repeticoes, criterio, unidade);
  return p.detalhe ? `${p.valor} · ${p.detalhe}` : p.valor;
}

/** Validada com valor diferente do que o aluno mandou. */
export const foiCorrigida = (t: TentativaDoCampeonato) => t.situacao === 'VALIDADA'
  && ((t.cargaValidadaKg ?? t.cargaKg) !== t.cargaKg || (t.repeticoesValidadas ?? t.repeticoes) !== t.repeticoes);

/** O que os colegas passam a ver de quem entra; dito antes do aceite. */
export function avisoAoParticipar(m: Pick<MarcaDoDesafio, 'placarEscondido' | 'separaPorSexo'>): string {
  return `${m.placarEscondido ? 'Depois do resultado, os' : 'Os'} participantes veem o seu nome, do jeito que aparece na Comunidade, a sua colocação e a sua melhor marca validada`
    + `${m.separaPorSexo ? ', no placar geral e no feminino ou masculino, conforme o seu cadastro' : ''}. O seu vídeo só a equipe vê, a não ser que você escolha mostrar.`;
}

export const prazoDoEnvio = (d: Pick<Desafio, 'fim'>) =>
  `Até ${dataParaTela(d.fim)}, 23:59 (horário de Brasília). Vale a hora em que o vídeo chega ao servidor.`;

/** Quantas já contam no limite: o envio que não terminou não conta. */
export const tentativasUsadas = (d: Pick<Desafio, 'minhasTentativas'>) =>
  (d.minhasTentativas ?? []).filter((t) => t.situacao !== 'ENVIANDO').length;

/** Fala da regra, nunca da idade de quem lê (o mesmo texto do `CAMPEONATO_SO_MAIORES` da API). */
export const TEXTO_SO_MAIORES =
  'Para participar, é preciso ter 18 anos ou mais e a data de nascimento no cadastro. Fale com seu treinador.';

/** Por que não dá para enviar agora; `null` = pode. Só para quem participa. */
export function motivoSemEnvio(d: Desafio): string | null {
  const maximo = d.marca?.tentativasMaximas ?? 0;
  if (d.podeParticipar === false) return TEXTO_SO_MAIORES;
  if (d.situacao === 'AGENDADO') return `Os envios abrem em ${dataParaTela(d.inicio)}.`;
  if (d.situacao !== 'EM_ANDAMENTO') return 'O prazo de envio acabou.';
  if (tentativasUsadas(d) >= maximo) return maximo === 1 ? 'Você já usou a sua tentativa.' : `Você já usou as ${maximo} tentativas.`;
  return null;
}

export interface CamposDaTentativa { cargaKg: number | null; repeticoes: number | null; temVideo: boolean }
export type ErrosDaTentativa = Partial<Record<'cargaKg' | 'repeticoes' | 'video', string>>;

export function errosDaTentativa(c: CamposDaTentativa, m: MarcaDoDesafio, unidade: UnidadeDeCarga): ErrosDaTentativa {
  const erros: ErrosDaTentativa = {};
  if (!semCarga(m)) {
    if (c.cargaKg === null || c.cargaKg <= 0) erros.cargaKg = 'Informe a carga.';
    else if (c.cargaKg > CARGA_MAXIMA_DA_TENTATIVA_KG) erros.cargaKg = `A carga vai até ${textoDaCarga(CARGA_MAXIMA_DA_TENTATIVA_KG, unidade)}.`;
    else if (Math.abs(c.cargaKg * 100 - Math.round(c.cargaKg * 100)) > 1e-6) erros.cargaKg = 'Use até 2 casas depois da vírgula.';
    else if (m.criterio === 'REPETICOES' && c.cargaKg < (m.cargaDefinidaKg ?? 0)) {
      erros.cargaKg = `Este campeonato vale com pelo menos ${textoDaCarga(m.cargaDefinidaKg, unidade)}.`;
    }
  }
  if (c.repeticoes === null || c.repeticoes < 1) erros.repeticoes = 'Informe as repetições.';
  else if (c.repeticoes > REPETICOES_MAXIMAS_DA_TENTATIVA) erros.repeticoes = `As repetições vão até ${REPETICOES_MAXIMAS_DA_TENTATIVA}.`;
  if (!c.temVideo) erros.video = 'Escolha o vídeo da tentativa.';
  return erros;
}

/** Só MP4 e MOV. Na web o navegador diz o tipo do arquivo; no celular (`null`) o servidor confere. */
export const formatoDeVideoAceito = (tipo: string | null) => tipo === null || tipo === 'video/mp4' || tipo === 'video/quicktime';
export const VIDEO_DE_OUTRO_FORMATO = 'Escolha um vídeo em MP4 ou MOV.';

/** As linhas de uma categoria, com a colocação dela; `GERAL` é o placar como veio. Quem não tem categoria só está na geral. */
export function placarDaCategoria(linhas: readonly ColocadoNoDesafio[], categoria: CategoriaDaMedalha): ColocadoNoDesafio[] {
  if (categoria === 'GERAL') return [...linhas];
  return linhas.filter((l) => l.categoria === categoria)
    .map((l) => ({ ...l, posicao: l.posicaoCategoria ?? l.posicao }))
    .sort((a, b) => a.posicao - b.posicao);
}

/** Como o aluno terminou; `null` enquanto o resultado não fecha ou para quem não participou. A medalha é uma só: a da categoria, quando há. */
export function meuResultado(d: Desafio): string | null {
  if (d.tipo !== 'MARCA' || d.situacao !== 'ENCERRADO' || !d.participando) return null;
  const eu = d.placar.find((l) => l.voce);
  if (!eu) return 'Você não entrou no placar: nenhuma tentativa sua foi validada.';
  const categoria = eu.categoria && eu.posicaoCategoria ? eu.categoria : null;
  const colocacao = categoria ? (eu.posicaoCategoria as number) : eu.posicao;
  const onde = categoria ? `${colocacao}º lugar no ${CATEGORIAS[categoria].toLowerCase()} e em ${eu.posicao}º no geral` : `${colocacao}º lugar`;
  return `Você ficou em ${onde}.${colocacao <= 3 ? ' A medalha está no seu perfil da Comunidade.' : ''}`;
}

/** Nada preenchido: não há o que guardar no aparelho. */
export const rascunhoVazio = (r: { cargaKg: number | null; repeticoes: number | null; video: unknown }): boolean =>
  r.cargaKg === null && r.repeticoes === null && !r.video;

/** O rascunho guardado já chegou à equipe (a resposta se perdeu): a tentativa de mesmo id saiu de `ENVIANDO`. */
export const rascunhoJaEnviado = (id: string, d: Desafio): boolean => !!d.minhasTentativas?.some((t) => t.id === id && t.situacao !== 'ENVIANDO');

/**
 * O que se guarda do campeonato junto do rascunho, para ele aparecer ao reabrir sem internet: só o que o cartão e a folha
 * leem, sem nada dos colegas nem texto da equipe (motivo, observação, revisão). Campo novo da API só vai ao aparelho se entrar aqui.
 */
export const retratoDoDesafio = (d: Desafio): Desafio => ({
  id: d.id, tipo: d.tipo, titulo: d.titulo, descricao: d.descricao, premio: d.premio, empate: d.empate, inicio: d.inicio, fim: d.fim,
  sincronizaAte: d.sincronizaAte, situacao: d.situacao, podId: null, podNome: d.podNome, participantes: d.participantes, participando: d.participando,
  premioEntregueEm: d.premioEntregueEm, podeParticipar: d.podeParticipar, mostrarVideo: d.mostrarVideo,
  marca: d.marca && {
    exercicioId: d.marca.exercicioId, exercicioNome: d.marca.exercicioNome, criterio: d.marca.criterio, cargaDefinidaKg: d.marca.cargaDefinidaKg,
    tentativasMaximas: d.marca.tentativasMaximas, placarEscondido: d.marca.placarEscondido, separaPorSexo: d.marca.separaPorSexo,
  },
  minhasTentativas: d.minhasTentativas?.map((t) => ({
    id: t.id, situacao: t.situacao, cargaKg: t.cargaKg, repeticoes: t.repeticoes, cargaValidadaKg: t.cargaValidadaKg,
    repeticoesValidadas: t.repeticoesValidadas, enviadaEm: t.enviadaEm, temVideo: t.temVideo, motivo: null, observacao: null, decididaEm: null,
  })),
  placar: [], paraConferir: [], revisao: null,
});
