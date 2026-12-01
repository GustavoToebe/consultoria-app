/**
 * Textos e contagens da importação de cobranças (destino `cobrancas`, R1128-C54). O servidor casa o aluno, converte o valor
 * (reais → centavos) e a data e decide cada linha; aqui só se conta e se escreve o que ele devolveu.
 */

/** Rota da aba Cobranças do Financeiro, para o atalho do resultado. */
export const CAMINHO_DAS_COBRANCAS = { pathname: '/treinador/financeiro', params: { aba: 'cobrancas' } } as const;

/** O que a etapa 2 diz no lugar de "Quem já está cadastrado": a chave e a regra das cobranças são fixas. */
export const COMO_O_ALUNO_E_RECONHECIDO =
  'Cada linha vira uma cobrança avulsa de um aluno que já existe: o app procura pelo e-mail e, se não achar, pelo CPF, só entre os alunos ativos. Nenhuma cobrança que já existe é alterada, e confirmar o mesmo arquivo de novo não repete as cobranças.';

/** `naoCasaram` vem da API da prévia (campo novo; ausente = 0). */
export interface PreviaDeCobrancas {
  linhas: number; novos: number; ignorados: number; comErro: number; naoCasaram?: number;
}

export interface ContagensDaPrevia {
  /** Linhas boas: o aluno casou e a linha vira cobrança (ou já foi importada antes). */
  casaram: number;
  naoCasaram: number;
  /** O aluno casou, mas outro campo da linha tem erro (valor, vencimento, situação…). */
  comOutroErro: number;
}

/** As três contagens da prévia: casaram, não casaram e com outro erro; somam o total de linhas. */
export function contagensDaPrevia(previa: PreviaDeCobrancas): ContagensDaPrevia {
  const comErro = Math.max(0, previa.comErro);
  const naoCasaram = Math.min(comErro, Math.max(0, previa.naoCasaram ?? 0));
  return { casaram: Math.max(0, previa.linhas - comErro), naoCasaram, comOutroErro: comErro - naoCasaram };
}

const cobrancas = (n: number) => `${n} ${n === 1 ? 'cobrança' : 'cobranças'}`;
const linhas = (n: number) => `${n} ${n === 1 ? 'linha' : 'linhas'}`;

/** "Ao confirmar, a importação vai criar 12 cobranças. 2 já foram importadas antes e ficam como estão." */
export function textoDaPreviaDeCobrancas(previa: { novos: number; ignorados: number }): string {
  const acao = previa.novos > 0 ? `Ao confirmar, a importação vai criar ${cobrancas(previa.novos)}.` : 'Ao confirmar, nenhuma cobrança será criada.';
  const ja = previa.ignorados > 0
    ? ` ${previa.ignorados === 1 ? '1 já foi importada antes e fica como está' : `${previa.ignorados} já foram importadas antes e ficam como estão`}.`
    : '';
  return acao + ja;
}

/** "12 cobranças criadas, 3 linhas não importadas." (e as já importadas antes, quando houver). */
export function textoDoResultadoDeCobrancas(r: { novos: number; ignorados: number; comErro: number }): string {
  const partes = [`${cobrancas(r.novos)} ${r.novos === 1 ? 'criada' : 'criadas'}`];
  if (r.ignorados > 0) partes.push(`${r.ignorados} ${r.ignorados === 1 ? 'já importada antes' : 'já importadas antes'}`);
  if (r.comErro > 0) partes.push(`${linhas(r.comErro)} não ${r.comErro === 1 ? 'importada' : 'importadas'}`);
  return `${partes.join(', ')}.`;
}
