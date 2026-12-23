import type { ConteudoDieta, ConteudoTreino, Sessao } from '../api/tipos';
import type { SessaoDetalhe } from '../servicos/importacaoAssistida';
import { motivoDoErroDoArquivo } from './importacaoAssistida';
import { normalizarDieta } from './dieta';
import { comUidsNovos as treinoComUidsNovos, normalizarTreino } from './editorTreino';
import { todasAsSessoes } from './semanasDoTreino';

/**
 * O arquivo do "Trazer pronto" dos editores (A3 do bloco 7): o arquivo passa pela leitura da importação assistida (a mesma do
 * Painel, com IA quando o plano permite) numa sessão descartável, e só o conteúdo lido volta ao rascunho aberto. Aqui fica a
 * regra pura de o que sai da sessão lida; falar com a API é do `servicos/arquivoNoEditor`.
 */

/** Espera máxima pela leitura (a importação lê um arquivo por vez e a IA demora): depois disso a folha desiste e limpa a sessão. */
export const ESPERA_MAXIMA_DA_LEITURA_MS = 90_000;
export const INTERVALO_DA_LEITURA_MS = 1_500;

/** Recusa com texto próprio para a pessoa (o `textoDoErro` da tela esconde o texto de `Error` comum e mostraria só "Algo deu errado"). */
export class RecusaDaLeitura extends Error {
  override name = 'RecusaDaLeitura';
}
/** Pelo `name`, não por `instanceof`: subclasse de `Error` perde o protótipo em alguns alvos do Babel. */
export const ehRecusaDaLeitura = (e: unknown): e is Error => e instanceof Error && e.name === 'RecusaDaLeitura';

export type MotivoSemConteudo = 'ARQUIVO_NAO_LIDO' | 'SEM_CONTEUDO' | 'VARIAS_PESSOAS';

export type LeituraDoArquivo<T> =
  | { ok: true; conteudo: T; avisos: string[] }
  | { ok: false; motivo: MotivoSemConteudo; mensagem: string };

const MENSAGENS: Record<Exclude<MotivoSemConteudo, 'ARQUIVO_NAO_LIDO'>, (tipo: 'treino' | 'dieta') => string> = {
  SEM_CONTEUDO: (tipo) => `Não encontramos ${tipo === 'treino' ? 'um treino' : 'uma dieta'} neste arquivo. Confira o arquivo ou use a importação assistida.`,
  VARIAS_PESSOAS: () => 'Este arquivo parece ter mais de uma pessoa. Use a importação assistida.',
};

const dietaTemItem = (d: ConteudoDieta): boolean => {
  const n = normalizarDieta(d);
  return [...n.refeicoes, ...n.variacoes.flatMap((v) => v.refeicoes)].length > 0;
};

function falha(sessao: SessaoDetalhe, tipo: 'treino' | 'dieta', grupos: number): LeituraDoArquivo<never> {
  const comErro = sessao.arquivos.find((a) => a.erroCodigo);
  if (comErro?.erroCodigo) return { ok: false, motivo: 'ARQUIVO_NAO_LIDO', mensagem: motivoDoErroDoArquivo(comErro.erroCodigo) };
  if (grupos > 1) return { ok: false, motivo: 'VARIAS_PESSOAS', mensagem: MENSAGENS.VARIAS_PESSOAS(tipo) };
  return { ok: false, motivo: 'SEM_CONTEUDO', mensagem: MENSAGENS.SEM_CONTEUDO(tipo) };
}

/** A dieta lida do arquivo. Só vale um grupo com refeição; mais de um (várias pessoas) é recusado, nunca escolhido às cegas. */
export function dietaDoArquivo(sessao: SessaoDetalhe): LeituraDoArquivo<ConteudoDieta> {
  const grupos = sessao.grupos.filter((g) => g.estado !== 'IGNORADO' && g.dieta && dietaTemItem(g.dieta));
  if (grupos.length !== 1) return falha(sessao, 'dieta', grupos.length);
  return { ok: true, conteudo: grupos[0].dieta as ConteudoDieta, avisos: grupos[0].avisos ?? [] };
}

/** As divisões de um treino lido (todas as semanas viram divisões em sequência), com uids novos para o rascunho. */
export const sessoesDoTreinoLido = (treino: ConteudoTreino): Sessao[] => todasAsSessoes(treinoComUidsNovos(normalizarTreino(treino)));

/** As divisões lidas do arquivo, prontas para o rascunho. */
export function treinoDoArquivo(sessao: SessaoDetalhe): LeituraDoArquivo<Sessao[]> {
  const grupos = sessao.grupos.filter((g) => g.estado !== 'IGNORADO' && g.treino && todasAsSessoes(normalizarTreino(g.treino)).some((s) => s.exercicios.length > 0));
  if (grupos.length !== 1) return falha(sessao, 'treino', grupos.length);
  return { ok: true, conteudo: sessoesDoTreinoLido(grupos[0].treino as ConteudoTreino), avisos: grupos[0].avisos ?? [] };
}
