import type { ConteudoMobilidadeApi } from '../api/tipos';
import { NOMES_DOS_DIAS } from './calendario';
import { dataCurta, diaDaSemanaIso } from './formatos';
import { itemParaTela } from './mobilidade';

type Secao = ConteudoMobilidadeApi['secoes'][number];

/** Um item da mobilidade em fila, com o bloco de onde veio: o passo a passo mostra um por vez, na ordem da lista. */
export interface PassoDaMobilidade {
  uid: string;
  secaoUid: string;
  bloco: string;
  nome: string;
  /** O texto do treinador, como ele escreveu; `null` sem dose (não se mostra "—" como dose grande). */
  dose: string | null;
  observacao: string | null;
  video: string | null;
}

/** O nome do bloco na tela (seção sem título, no plano de um bloco só, é "Mobilidade"). */
export const nomeDoBloco = (secao: Pick<Secao, 'titulo'>): string => secao.titulo?.trim() || 'Mobilidade';

export function passosDaMobilidade(conteudo: ConteudoMobilidadeApi): PassoDaMobilidade[] {
  return conteudo.secoes.flatMap((secao) => secao.itens.map((item) => {
    const { nome, observacao, video } = itemParaTela(item);
    return { uid: item.uid, secaoUid: secao.uid, bloco: nomeDoBloco(secao), nome, dose: item.prescricao?.trim() || null, observacao, video };
  }));
}

/** Onde o passo a passo abre: no primeiro que falta; com tudo feito, `null` (a tela mostra o fim). */
export function primeiroQueFalta(passos: readonly PassoDaMobilidade[], feitos: ReadonlySet<string>): number | null {
  const i = passos.findIndex((p) => !feitos.has(p.uid));
  return i < 0 ? null : i;
}

/**
 * O próximo passo depois do `indice`; `null` = acabou a fila. `soOsQueFaltam` ("Fazer os que faltam") pula o que já está
 * feito, para a segunda volta não passar de novo pela lista inteira.
 */
export function proximoPasso(passos: readonly PassoDaMobilidade[], indice: number, feitos: ReadonlySet<string>, soOsQueFaltam: boolean): number | null {
  for (let i = indice + 1; i < passos.length; i++) if (!soOsQueFaltam || !feitos.has(passos[i].uid)) return i;
  return null;
}

/** O que fazer com o dia, no botão do cartão. */
export function acaoDoDia(c: { feitos: number; total: number }): 'comecar' | 'continuar' | 'resumo' {
  if (c.total > 0 && c.feitos === c.total) return 'resumo';
  return c.feitos > 0 ? 'continuar' : 'comecar';
}

/** "3 de 7 feitos" ("1 de 1 feito"). */
export const textoDosFeitos = (c: { feitos: number; total: number }): string =>
  `${c.feitos} de ${c.total} ${c.total === 1 ? 'feito' : 'feitos'}`;

/** "3 de 7 feitos hoje" ou, em outro dia, "3 de 7 feitos em 14/10". */
export const textoDosFeitosNoDia = (c: { feitos: number; total: number }, data: string, hoje: string): string =>
  `${textoDosFeitos(c)} ${data === hoje ? 'hoje' : `em ${dataCurta(data)}`}`;

/** "Faltam 4" na lista; "Faltaram 2" no fim do passo a passo. */
export const textoDoQueFalta = (n: number): string => (n === 1 ? 'Falta 1' : `Faltam ${n}`);
export const textoDoQueFaltou = (n: number): string => (n === 1 ? 'Faltou 1' : `Faltaram ${n}`);

/** Embaixo da caixa do dia: "hoje", "qua" ou, no dia com ✓ (que ocupa o lugar do número), "ter 22". */
export function legendaDoDia(data: string, hoje: string, comNumero: boolean): string {
  if (data === hoje) return 'hoje';
  const dia = NOMES_DOS_DIAS[diaDaSemanaIso(data) % 7];
  return comNumero ? `${dia} ${Number(data.slice(8))}` : dia;
}

/** Versão da mobilidade cujas orientações o aluno já viu neste aparelho (na primeira vez elas vêm abertas). */
export const chaveDasOrientacoesVistas = (usuarioId: string) => `treinos:${usuarioId}:orientacoesDaMobilidade`;

/** Altura aproximada do bloco na lista (px): serve só para repartir as colunas do computador, nada é medido. */
export const alturaDoBloco = (itens: readonly { prescricao: string | null; observacao?: string | null }[], recolhido: boolean): number =>
  (recolhido ? 58 : itens.reduce((soma, i) => soma + 65 + (i.prescricao?.trim() ? 27 : 0) + (i.observacao?.trim() ? 68 : 0), 62));
