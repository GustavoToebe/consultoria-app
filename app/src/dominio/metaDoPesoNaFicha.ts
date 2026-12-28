import type { MetaDoPeso, RegistroPeso } from '../api/tipos';
import { numeroDaTela, SEM_DADO } from './formatos';
import { pesoComCasas } from './variacaoDoPeso';

/**
 * Meta do peso nos campos da Marca e da ficha (plano cor-da-variacao-do-peso, D1, D2 e D4). Na leitura, meta do aluno
 * nula ou ausente = padrão da consultoria. No PUT da ficha, ausente ou `null` não mexe: "Padrão" vai sempre como
 * `PADRAO_DA_CONSULTORIA` (nunca `null`, senão a troca para o padrão não grava).
 */
export type OpcaoDaMeta = MetaDoPeso | 'PADRAO';

export const OPCOES_DA_META: { valor: MetaDoPeso; rotulo: string }[] = [
  { valor: 'REDUZIR', rotulo: 'Reduzir' },
  { valor: 'AUMENTAR', rotulo: 'Aumentar' },
  { valor: 'SEM_META', rotulo: 'Sem meta' },
];

export const OPCOES_DA_META_DO_ALUNO: { valor: OpcaoDaMeta; rotulo: string }[] = [
  { valor: 'PADRAO', rotulo: 'Padrão da consultoria' },
  ...OPCOES_DA_META,
];

/** As opções do campo da ficha com o padrão dito: "Padrão da consultoria (Reduzir)"; sem ele carregado, só "Padrão da consultoria". */
export function opcoesDaMetaDoAluno(padrao: MetaDoPeso | null | undefined): typeof OPCOES_DA_META_DO_ALUNO {
  const qual = OPCOES_DA_META.find((o) => o.valor === padrao)?.rotulo;
  return qual ? OPCOES_DA_META_DO_ALUNO.map((o) => (o.valor === 'PADRAO' ? { ...o, rotulo: `${o.rotulo} (${qual})` } : o)) : OPCOES_DA_META_DO_ALUNO;
}

/** A opção do campo da ficha a partir da meta lida do aluno. */
export function opcaoDaMeta(lida: MetaDoPeso | null | undefined): OpcaoDaMeta {
  return lida ?? 'PADRAO';
}

/** O valor do PUT da ficha a partir da opção escolhida. */
export function metaParaEnvio(opcao: OpcaoDaMeta): MetaDoPeso | 'PADRAO_DA_CONSULTORIA' {
  return opcao === 'PADRAO' ? 'PADRAO_DA_CONSULTORIA' : opcao;
}

/** O que a ficha mostra em leitura: o rótulo da meta do aluno ou "Padrão da consultoria". */
export function textoDaMeta(lida: MetaDoPeso | null | undefined): string {
  return OPCOES_DA_META_DO_ALUNO.find((o) => o.valor === opcaoDaMeta(lida))?.rotulo ?? 'Padrão da consultoria';
}

/**
 * A linha que explica as cores (D4), a partir da meta efetiva que veio na lista de pesos. Sem meta ou `SEM_META`, nada
 * é pintado e a linha não aparece.
 */
export function linhaDaMeta(meta: MetaDoPeso | null | undefined, quem: 'equipe' | 'aluno'): string | null {
  if (meta !== 'REDUZIR' && meta !== 'AUMENTAR') return null;
  if (quem === 'aluno') return 'Verde: no caminho da sua meta';
  return `Cores pela meta: ${meta === 'REDUZIR' ? 'reduzir' : 'aumentar'} o peso`;
}

/**
 * "Meta: 70,0 kg · faltam 2,5 kg": só a diferença entre o registro mais recente e a meta em kg; sem meta, nulo. "Faltam" só
 * quando o peso está do lado que a direção da meta diz; senão (passou, direção que não bate ou `SEM_META`) diz quanto está
 * acima ou abaixo, sem afirmar que a meta foi atingida.
 */
export function linhaDaMetaEmKg(metaKg: number | null | undefined, registros: readonly RegistroPeso[]): string | null {
  if (metaKg === null || metaKg === undefined) return null;
  const meta = `Meta: ${pesoComCasas(metaKg)} kg`;
  const ultimo = registros.reduce<RegistroPeso | undefined>((a, r) => (!a || r.data > a.data ? r : a), undefined);
  if (!ultimo) return `${meta} · faltam ${SEM_DADO}`;
  const acima = Math.round((ultimo.pesoKg - metaKg) * 100) / 100;
  if (acima === 0) return `${meta} · na meta`;
  const diferenca = Math.abs(acima);
  const kg = `${pesoComCasas(diferenca)} kg`;
  const falta = ultimo.metaDoPeso === (acima > 0 ? 'REDUZIR' : 'AUMENTAR');
  return `${meta} · ${falta ? `${diferenca < 2 ? 'falta' : 'faltam'} ${kg}` : `${kg} ${acima > 0 ? 'acima' : 'abaixo'} da meta`}`;
}

/** Do campo para o PUT da ficha: vazio apaga (`''`); texto que não é número vai como está, e a API responde 422 no campo. */
export function metaEmKgParaEnvio(texto: string): string {
  const n = numeroDaTela(texto);
  return n === null ? '' : n === undefined ? texto : String(n);
}
