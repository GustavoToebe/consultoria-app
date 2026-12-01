import { espacarUnidades } from './complementosDoAluno';

/**
 * A dose da Suplementação e da "Medicação e ergogênicos" para o aluno (rodada 2 do APK, 01/12). A dose é texto livre do
 * treinador ("10.000 ui (2 caps de 5.000 ui)"); só para mostrar, ela vira a dose principal ("10.000 UI"), no destaque das
 * quantidades da dieta, e o detalhe que estava no parêntese do fim ("2 cápsulas de 5.000 UI"), numa linha menor embaixo.
 * O que está gravado não muda e nada é calculado.
 */
export interface DoseNaTela {
  /** Vazia quando o treinador não escreveu dose (a tela mostra "—"). */
  principal: string;
  detalhe: string | null;
}

// Palavra inteira sem lookbehind (Hermes): o grupo 1 é o que vem antes (começo ou algo que não é letra).
const UI = /(^|[^A-Za-zÀ-ÿ])ui(?=$|[^A-Za-zÀ-ÿ])/gi;
const CAPS = /(^|[^A-Za-zÀ-ÿ])(caps?)(?=$|[^A-Za-zÀ-ÿ])/gi;
// Número logo antes da palavra ("1 cap", "11 caps", "1,5 caps"): o número inteiro, nunca só o último dígito.
const NUMERO_NO_FIM = /(?:^|[^\d.,])(\d+(?:[.,]\d+)*)\s*$/;

/** "ui" em qualquer caixa vira "UI" (palavra inteira); "mg", "g", "mcg", "ml" e os números ficam como estão. */
export function padronizarUnidades(texto: string): string {
  return texto.replace(UI, (_tudo, antes: string) => `${antes}UI`);
}

/** "cap"/"caps" (palavra inteira) por extenso: "1 cap" → "1 cápsula", "2 caps" → "2 cápsulas"; "capsula" e "capacete" ficam. */
export function capsulasPorExtenso(texto: string): string {
  return texto.replace(CAPS, (_tudo, antes: string, palavra: string, inicio: number, todo: string) => {
    const numero = NUMERO_NO_FIM.exec(todo.slice(0, inicio + antes.length))?.[1];
    const singular = numero !== undefined ? numero === '1' : palavra.toLowerCase() === 'cap';
    const extenso = singular ? 'cápsula' : 'cápsulas';
    return `${antes}${palavra[0] === 'C' ? 'C' + extenso.slice(1) : extenso}`;
  });
}

/**
 * Separa a dose do detalhe: só o par de parênteses que fecha o texto vira detalhe (o par casado pela profundidade a partir
 * do ")" final: "1 g (manhã) (2 caps)" → "1 g (manhã)" + "2 caps"; "1 g (2 caps (500 mg))" → "1 g" + "2 caps (500 mg)").
 * Parênteses desbalanceados no texto, sem parênteses, parêntese que não está no fim, só parênteses ou parêntese vazio:
 * tudo fica na dose.
 */
export function separarDose(dose: string | null | undefined): DoseNaTela {
  const texto = (dose ?? '').trim();
  const inteira = { principal: texto, detalhe: null };
  if (!texto.endsWith(')')) return inteira;
  let profundidade = 0;
  for (const c of texto) {
    if (c === '(') profundidade++;
    else if (c === ')' && --profundidade < 0) return inteira;
  }
  if (profundidade !== 0) return inteira;
  let abre = -1;
  for (let i = texto.length - 1; i >= 0; i--) {
    if (texto[i] === ')') profundidade++;
    else if (texto[i] === '(' && --profundidade === 0) { abre = i; break; }
  }
  const principal = texto.slice(0, abre).trim();
  const detalhe = texto.slice(abre + 1, -1).trim();
  return principal && detalhe ? { principal, detalhe } : inteira;
}

/** A dose pronta para a tela e para o PDF: espaço entre número e unidade, "UI" e, só no detalhe, "cápsulas" por extenso. */
export function doseNaTela(dose: string | null | undefined): DoseNaTela {
  const { principal, detalhe } = separarDose(dose);
  return {
    principal: padronizarUnidades(espacarUnidades(principal)),
    detalhe: detalhe ? capsulasPorExtenso(padronizarUnidades(espacarUnidades(detalhe))) : null,
  };
}

/**
 * Até quantos caracteres a dose principal vai na caixinha com borda: acima disso (uma frase do treinador sem parêntese, como
 * "1 comprimido em jejum, meia hora antes do café"), ela vira texto comum abaixo do nome, que quebra entre palavras, porque
 * a caixinha nunca quebra linha. 22 cabem numa linha em 360 px com a linha inteira.
 * shortcut: conta caracteres, não mede o texto; com o tamanho de texto EXTRA uma dose perto do limite pode quebrar na
 * caixinha. Trocar por medida (onLayout) se aparecer caso real.
 */
export const LIMITE_DA_CAIXINHA = 22;

/** Vazia também vai na caixinha (com o "—"). */
export function cabeNaCaixinha(principal: string): boolean {
  return principal.length <= LIMITE_DA_CAIXINHA;
}

/** O que o leitor de tela ouve no item: "Nome, dose D, E" (E é o detalhe, quando há), sem repetir o que se vê. */
export function leituraDoComplemento(nome: string, dose: DoseNaTela): string {
  return [nome.trim() || 'Sem nome', `dose ${dose.principal || 'não informada'}`, dose.detalhe].filter(Boolean).join(', ');
}
