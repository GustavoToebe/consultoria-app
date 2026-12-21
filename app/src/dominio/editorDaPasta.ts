import type { PlanoResumo, Problema, TipoPlano } from '../api/tipos';
import { planoPendente, TIPOS_DA_PASTA, type PlanosDaPasta } from './publicarPasta';

/**
 * Editor da pasta (pedido de 18/12, `docs/planos/editor-da-pasta-18-12.md`): Treino, Dieta e Mobilidade da mesma pasta
 * trocam sem perguntar e os rascunhos ficam em memória até sair da pasta. Aqui, sem React nem HTTP: o que está pendente,
 * quantos, o texto da janela única de saída e o resultado da publicação item a item.
 */

export const ROTULO_DO_TIPO: Record<TipoPlano, string> = { treino: 'Treino', dieta: 'Dieta', mobilidade: 'Mobilidade' };

/** A dica (e o nome acessível) da bolinha âmbar da aba com alteração ainda não salva. */
export const DICA_NAO_SALVO = 'Alterações não salvas';

/** Conflito de versão (409 `CONFLITO_EDICAO`). Autor e hora dependem de campo novo na API (D8 do plano). */
export const TEXTO_DO_CONFLITO_DO_PLANO =
  'Outro membro da equipe alterou este plano. Recarregue para ver a versão dele; o que você mudou aqui desde o último salvamento será perdido.';

export const MOTIVO_NADA_A_PUBLICAR_NA_PASTA = 'Nada para publicar: o aluno já vê tudo desta pasta.';

/** "Treino", "Treino e Dieta", "Treino, Dieta e Mobilidade". */
export function juntarComE(partes: readonly string[]): string {
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

export interface ItemDaPasta {
  tipo: TipoPlano;
  planoId: string;
  /** "Treino"; com dois pendentes do mesmo tipo, "Treino · <título>". */
  rotulo: string;
  /** A versão (lock) que a tela conhece do plano, para publicar sem passar por cima de ninguém. */
  versao: number;
  /** Há alteração na tela que o servidor ainda não tem. */
  naoSalvo: boolean;
  /** Por que não dá para publicar este item (sem permissão); nulo = pode. */
  motivo: string | null;
}

/**
 * Os planos da pasta que o aluno ainda não vê como estão: alteração só na tela (`naoSalvos`, ids dos planos) ou rascunho do
 * servidor não publicado (`planoPendente`). O plano aberto vale pelo `aberto` (mais novo que a lista); lista que não chegou
 * (`null`) não entra, salvo o aberto. Ordem: treino, dieta, mobilidade.
 */
export function itensParaPublicar({ planos, aberto, naoSalvos, podePublicar }: {
  planos: PlanosDaPasta | null;
  aberto: { tipo: TipoPlano; plano: PlanoResumo };
  naoSalvos: ReadonlySet<string>;
  podePublicar: (tipo: TipoPlano) => boolean;
}): ItemDaPasta[] {
  const itens: ItemDaPasta[] = [];
  for (const tipo of TIPOS_DA_PASTA) {
    const lista = planos?.[tipo] ?? (tipo === aberto.tipo ? [aberto.plano] : []);
    const comOAberto = tipo === aberto.tipo
      ? [...lista.filter((p) => p.id !== aberto.plano.id), aberto.plano]
      : lista;
    const pendentes = comOAberto.filter((p) => naoSalvos.has(p.id) || planoPendente(p));
    for (const p of pendentes) {
      itens.push({
        tipo,
        planoId: p.id,
        rotulo: pendentes.length > 1 ? `${ROTULO_DO_TIPO[tipo]} · ${p.titulo}` : ROTULO_DO_TIPO[tipo],
        versao: p.versao,
        naoSalvo: naoSalvos.has(p.id),
        motivo: podePublicar(tipo) ? null : `Sem permissão para publicar ${ROTULO_DO_TIPO[tipo].toLowerCase()}.`,
      });
    }
  }
  return itens;
}

/** Quantos o "Publicar alterações (N)" publica: os pendentes que a pessoa pode publicar. */
export const contagemPublicavel = (itens: readonly ItemDaPasta[]) => itens.filter((i) => !i.motivo).length;

/** Por que "Publicar alterações" está desabilitado: nada pendente, ou pendente só do que a pessoa não pode publicar. Nulo = liberado. */
export function motivoDoPublicarAlteracoes(itens: readonly ItemDaPasta[]): string | null {
  if (contagemPublicavel(itens) > 0) return null;
  return itens.length ? (itens[0].motivo ?? MOTIVO_NADA_A_PUBLICAR_NA_PASTA) : MOTIVO_NADA_A_PUBLICAR_NA_PASTA;
}

export const rotuloDoPublicarAlteracoes = (n: number) => (n > 0 ? `Publicar alterações (${n})` : 'Publicar alterações');

/** "3 alterações" / "1 alteração": o resumo de cada linha da pergunta de sair (sem o número, só "Alterações"). */
export function resumoDasAlteracoes(n: number | undefined): string {
  return n && n > 0 ? `${n} ${n === 1 ? 'alteração' : 'alterações'}` : 'Alterações não salvas';
}

/** "Você tem alterações não salvas na pasta Plano 16." (o nome uma vez só); sem nome, "...em Treino e Dieta." */
export function textoDaSaidaDaPasta(rotulos: readonly string[], pasta?: string | null): string {
  if (pasta) return `Você tem alterações não salvas na pasta ${pasta}.`;
  return rotulos.length ? `Você tem alterações não salvas em ${juntarComE(rotulos)}.` : 'Você tem alterações não salvas.';
}

export type ResultadoDoItem =
  | { tipo: 'publicado'; numero: number }
  /** 422 `PLANO_INVALIDO`: nada deste item foi publicado. */
  | { tipo: 'erros'; erros: Problema[] }
  /** 422 `CONFIRMAR_AVISOS`: pode publicar, mas a pessoa confirma ("Publicar mesmo assim"). */
  | { tipo: 'avisos'; avisos: Problema[] }
  | { tipo: 'conflito' }
  | { tipo: 'falha'; mensagem: string };

const contagem = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** A linha do item no resultado da publicação. */
export function textoDoResultado(r: ResultadoDoItem): string {
  switch (r.tipo) {
    case 'publicado': return `Publicado (versão ${r.numero}).`;
    case 'erros': return `Não publicado: ${contagem(r.erros.length, 'erro para corrigir', 'erros para corrigir')}.`;
    case 'avisos': return `Não publicado ainda: ${contagem(r.avisos.length, 'aviso para conferir', 'avisos para conferir')}.`;
    case 'conflito': return `Não publicado. ${TEXTO_DO_CONFLITO_DO_PLANO}`;
    case 'falha': return `Não publicado: ${r.mensagem}`;
  }
}

/** O aviso rápido depois de publicar: o que passou fica publicado; o que falhou fica com o motivo na lista. */
export function resumoDosResultados(rs: readonly { rotulo: string; resultado: ResultadoDoItem }[]): { texto: string; tom: 'sucesso' | 'atencao' | 'perigo' } {
  const ok = rs.filter((r) => r.resultado.tipo === 'publicado').map((r) => r.rotulo);
  const nao = rs.filter((r) => r.resultado.tipo !== 'publicado').map((r) => r.rotulo);
  if (!nao.length) return { texto: `Publicado: ${juntarComE(ok)}.`, tom: 'sucesso' };
  if (!ok.length) return { texto: 'Nada foi publicado. Confira o motivo de cada item.', tom: 'perigo' };
  return { texto: `Publicado: ${juntarComE(ok)}. Não publicado: ${juntarComE(nao)} (confira o motivo).`, tom: 'atencao' };
}
