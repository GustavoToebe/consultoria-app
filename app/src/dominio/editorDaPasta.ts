import type { PlanoResumo, Problema, TipoPlano } from '../api/tipos';
import type { SituacaoDoEditor, TipoDoSeloDoEditor } from './barraDoEditor';
import { horaDoSalvamento } from './estadoDoRascunho';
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

/** O selo de estado da barra do editor (21/12): um texto curto, o tom e o porquê (a dica dele e o motivo dos botões). */
export interface EstadoDaBarra { texto: string; tipo: TipoDoSeloDoEditor; explicacao: string }

/**
 * O estado num lugar só (pedido de 21/12), do que "Publicar" publica: a pasta inteira, ou o plano fora de pasta. O que está
 * acontecendo ou falhou vem antes; depois "Alterações não salvas" (qualquer aba), "Rascunho salvo" (falta publicar) e "Tudo
 * publicado". Só diz "Tudo" quando as listas da pasta chegaram (`conferidos`), e nunca com versão agendada ou plano fora de uso:
 * nesses o aluno ainda não vê.
 */
export function estadoDaBarra({ situacao, mensagemDeErro, salvoAs, itens, agendados, foraDeUso, daPasta, conferidos, publicacao }: {
  situacao: SituacaoDoEditor;
  mensagemDeErro?: string | null;
  salvoAs: Date | null;
  /** Pendentes de publicar (`itensParaPublicar`). */
  itens: readonly ItemDaPasta[];
  /** Planos sem pendência com a versão agendada: "Treino: agendado para 30/11". */
  agendados: readonly string[];
  /** O plano aberto foi publicado, mas não é o que o aluno usa. */
  foraDeUso: boolean;
  daPasta: boolean;
  /** Os outros planos da pasta são conhecidos (as listas chegaram). */
  conferidos: boolean;
  /** "Publicado v3 em 19/10 às 18:32" do plano aberto. */
  publicacao: string;
}): EstadoDaBarra {
  if (situacao === 'salvando') return { texto: 'Salvando…', tipo: 'neutro', explicacao: 'O rascunho está sendo salvo.' };
  if (situacao === 'erro') return { texto: 'Falha ao salvar', tipo: 'perigo', explicacao: mensagemDeErro ?? 'O rascunho não foi salvo. Tente de novo.' };
  if (situacao === 'conflito') return { texto: 'Alterado em outra aba', tipo: 'perigo', explicacao: 'Recarregue o plano antes de salvar ou publicar.' };
  if (situacao === 'dataInvalida') return { texto: 'Data inválida', tipo: 'perigo', explicacao: 'Alterações não salvas: confira o título e as datas.' };
  const naoSalvos = itens.filter((i) => i.naoSalvo).map((i) => i.rotulo);
  if (naoSalvos.length) return { texto: 'Alterações não salvas', tipo: 'atencao', explicacao: `Falta salvar: ${juntarComE(naoSalvos)}.` };
  if (itens.length) {
    return { texto: 'Rascunho salvo', tipo: 'neutro', explicacao: `${salvoAs ? `Salvo às ${horaDoSalvamento(salvoAs)}. ` : ''}Falta publicar: ${juntarComE(itens.map((i) => i.rotulo))}.` };
  }
  if (agendados.length) return { texto: 'Publicação agendada', tipo: 'neutro', explicacao: `Nada para publicar. ${agendados.join('; ')}.` };
  if (foraDeUso) return { texto: 'Fora de uso', tipo: 'neutro', explicacao: 'Este plano já foi publicado, mas não é o que o aluno usa agora.' };
  if (daPasta && !conferidos) return { texto: 'Publicado', tipo: 'sucesso', explicacao: 'O aluno já vê este plano. Os outros da pasta não foram conferidos.' };
  return { texto: 'Tudo publicado', tipo: 'sucesso', explicacao: `${daPasta ? MOTIVO_NADA_A_PUBLICAR_NA_PASTA : 'Nada para publicar: o aluno já vê este plano.'} ${publicacao}.` };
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
