import type { Carga, Esforco } from '../api/tipos';
import { faixaPreenchida, textoDaCargaPadrao, textoDoEsforcoPadrao } from './metodologia';
import { textoDosPercentuais, type FaixaDePercentual } from './percentuais';

/**
 * Textos do editor do tipo de série na metodologia (11/12): o resumo da prescrição padrão ("Séries novas: 3–5 reps · 85%
 * da WS"), o selo do cabeçalho recolhido e o resultado de cada linha da tabela de percentuais por quantidade. Só leitura do
 * que está em edição: nada é gravado nem validado aqui. As faixas saem com travessão ("85–90%", "10–15 reps"), como os
 * selos das séries na prescrição.
 */

type PrescricaoPadrao = {
  repeticoes: { min: number | null; max: number | null } | null;
  cargaPadrao: Carga | null;
  esforcoPadrao: Esforco | null;
};

/** "10 a 15" → "10–15" e "85% a 90%" → "85–90%" (o mesmo formato dos selos da prescrição). */
const comTravessao = (texto: string) => texto.replace(/(\d+(?:,\d+)?)(%?) a (\d+(?:,\d+)?)\2/g, '$1–$3$2');

function partes(t: PrescricaoPadrao, nomeDaWs: string | null | undefined, semCarga: string): string[] {
  const reps = faixaPreenchida(t.repeticoes?.min, t.repeticoes?.max);
  const nenhuma = !t.cargaPadrao || t.cargaPadrao.modo === 'NENHUMA';
  return [reps ? `${reps} reps` : '', nenhuma ? semCarga : textoDaCargaPadrao(t.cargaPadrao, nomeDaWs), textoDoEsforcoPadrao(t.esforcoPadrao)].filter(Boolean);
}

/**
 * O que as séries novas deste tipo recebem, ao vivo: "3–5 reps · 85% da WS · 2 RIR"; sem carga, "10–15 reps · sem
 * sugestão de carga". Campo incompleto (repetição sem a máxima, percentual sem o mínimo, kg vazio) fica de fora.
 */
export function resumoDaPrescricaoPadrao(t: PrescricaoPadrao, nomeDaWs: string | null | undefined): string {
  return comTravessao(partes(t, nomeDaWs, 'sem sugestão de carga').join(' · '));
}

/** O mesmo resumo no selo do cabeçalho recolhido, sem o "sem sugestão de carga" ("10–15 reps"); `null` sem nada preenchido. */
export function seloDaPrescricaoPadrao(t: PrescricaoPadrao, nomeDaWs: string | null | undefined): string | null {
  return comTravessao(partes(t, nomeDaWs, '').join(' · ')) || null;
}

/**
 * O resultado de uma linha da regra de percentuais por quantidade: "50% · 70% · 85–90% da WS" (máximo vazio = percentual
 * único). Linhas com todas as faixas iguais aparecem uma vez só, como na prescrição; nenhuma faixa preenchida = "—".
 */
export function resultadoDaRegra(faixas: readonly FaixaDePercentual[], nomeDaWs: string | null | undefined): string {
  if (!faixas.some((f) => f.min != null)) return '—';
  const texto = comTravessao(textoDosPercentuais(faixas));
  return nomeDaWs ? `${texto} da ${nomeDaWs}` : texto;
}

const dentro = (v: number | null | undefined, min: number, max: number) => v != null && Number.isFinite(v) && v >= min && v <= max;

/**
 * Quais células da linha estão fora da regra que `problemasDaMetodologia` cobra na linha inteira (de 1 a 200%, máximo vazio
 * ou maior ou igual ao mínimo): a tela marca a célula, e a mensagem continua a da validação.
 */
export function celulasInvalidasDaRegra(faixas: readonly FaixaDePercentual[]): boolean[] {
  return faixas.map((f) => !dentro(f.min, 1, 200) || (f.max != null && !dentro(f.max, f.min!, 200)));
}
