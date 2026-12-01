/**
 * Textos e contagens da importação de cobranças (destino `cobrancas`, R1128-C54). O servidor casa o aluno, converte o valor
 * (reais → centavos) e a data e decide cada linha; aqui só se conta e se escreve o que ele devolveu.
 */

/** Rota da aba Cobranças do Financeiro, para o atalho do resultado. */
export const CAMINHO_DAS_COBRANCAS = { pathname: '/treinador/financeiro', params: { aba: 'cobrancas' } } as const;

/** O que a etapa 2 diz no lugar de "Quem já está cadastrado": a chave e a regra das cobranças são fixas. */
export const COMO_O_ALUNO_E_RECONHECIDO =
  'Cada linha vira uma cobrança avulsa de um aluno que já existe: o app procura pelo e-mail e pelo CPF, só entre os alunos ativos. Nenhuma cobrança que já existe é alterada, e a mesma cobrança (aluno, valor e vencimento) enviada de novo, mesmo em outro arquivo, não se repete.';

/** Campos só da prévia das cobranças (novos na API; ausentes = 0 e falso). */
export interface PreviaDeCobrancas {
  linhas: number; novos: number; ignorados: number; comErro: number; naoCasaram?: number;
  abertas?: number; pagas?: number; abertasVencidas?: number; abertasNaJanelaDeLembrete?: number; pausaAutomaticaLigada?: boolean;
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

const abertas = (n: number) => `${n} ${n === 1 ? 'aberta' : 'abertas'}`;
const pagas = (n: number) => `${n} ${n === 1 ? 'paga' : 'pagas'}`;

/** "Ao confirmar, a importação vai criar 12 cobranças (10 abertas e 2 pagas). 2 já foram importadas antes e ficam como estão." */
export function textoDaPreviaDeCobrancas(previa: { novos: number; ignorados: number; abertas?: number; pagas?: number }): string {
  const divisao = previa.abertas !== undefined && previa.pagas !== undefined && previa.novos > 0
    ? ` (${abertas(previa.abertas)} e ${pagas(previa.pagas)})` : '';
  const acao = previa.novos > 0 ? `Ao confirmar, a importação vai criar ${cobrancas(previa.novos)}${divisao}.` : 'Ao confirmar, nenhuma cobrança será criada.';
  const ja = previa.ignorados > 0
    ? ` ${previa.ignorados === 1 ? '1 já foi importada antes e fica como está' : `${previa.ignorados} já foram importadas antes e ficam como estão`}.`
    : '';
  return acao + ja;
}

/**
 * O que das abertas a criar entra nos lembretes por e-mail (vencidas e as que vencem de 32 dias atrás a 15 dias à frente) e, com a
 * pausa automática ligada, o aviso de que podem pausar o acesso do aluno; nulo quando nenhuma aberta cai ali.
 */
export function avisoDosLembretes(previa: PreviaDeCobrancas): string | null {
  const vencidas = previa.abertasVencidas ?? 0;
  const naJanela = previa.abertasNaJanelaDeLembrete ?? 0;
  if (vencidas === 0 && naJanela === 0) return null;
  const partes: string[] = [];
  if (vencidas > 0) partes.push(`${abertas(vencidas)} já ${vencidas === 1 ? 'vencida' : 'vencidas'}`);
  if (naJanela > 0) partes.push(`${naJanela} dentro da janela dos lembretes (de 32 dias vencidas a 15 dias antes de vencer)`);
  const efeito = previa.pausaAutomaticaLigada
    ? 'podem gerar lembrete por e-mail ao aluno e, como a pausa automática está ligada, pausar o acesso dele ao app'
    : 'podem gerar lembrete por e-mail ao aluno';
  return `${partes.join('; ')}: ${efeito}.`;
}

/** "12 cobranças criadas, 3 linhas não importadas." (e as já importadas antes, quando houver). */
export function textoDoResultadoDeCobrancas(r: { novos: number; ignorados: number; comErro: number }): string {
  const partes = [`${cobrancas(r.novos)} ${r.novos === 1 ? 'criada' : 'criadas'}`];
  if (r.ignorados > 0) partes.push(`${r.ignorados} ${r.ignorados === 1 ? 'já importada antes' : 'já importadas antes'}`);
  if (r.comErro > 0) partes.push(`${linhas(r.comErro)} não ${r.comErro === 1 ? 'importada' : 'importadas'}`);
  return `${partes.join(', ')}.`;
}
