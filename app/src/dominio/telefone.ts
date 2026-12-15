import { formatarTelefone, somenteDigitos, telefoneValido } from '@plataforma/web';

import { paisPeloPrefixo, paisPorDdi, paisPorIso } from './paises';

/**
 * Telefone com país (contrato combinado com a API e o CRM). Brasil é a regra de sempre, `(45) 99810-8716` ou
 * `(45) 3222-1111`, e o +55 na frente é aceito e normalizado. Outro país é `+DDI nacional`, com UM espaço depois do DDI
 * (`+351 912345678`), só dígitos, de 8 a 15 dígitos contando o DDI (E.164), até 17 caracteres. Sem o espaço também vale:
 * o DDI sai da tabela pelo maior prefixo e, desconhecido, o valor fica como veio. A máscara do Brasil continua a do
 * `@plataforma/web`. Número nunca vai para log nem para mensagem de erro.
 */

export const ERRO_DO_TELEFONE = 'Telefone inválido. Informe o DDD e o número.';
export const ERRO_DO_TELEFONE_DE_FORA = 'Telefone inválido. Informe o código do país e o número, como +351 912345678.';

const E164_MIN = 8;
const E164_MAX = 15;
const MAXIMO_DE_CARACTERES = 17;

/** O 55 na frente sai quando sobram 10 ou 11 dígitos (o mesmo `semPais` do `@plataforma/web`). */
const semO55 = (d: string) => ((d.length === 12 || d.length === 13) && d.startsWith('55') ? d.slice(2) : d);

/** Começa com "+" e não é o +55: telefone de outro país. */
function deFora(valor: string): boolean {
  const t = valor.trim();
  return t.startsWith('+') && !somenteDigitos(t).startsWith('55');
}

/**
 * País e número nacional (só dígitos). Sem "+" ou com +55 é o Brasil. Com o espaço, o DDI é o que vem antes dele; sem, o
 * maior prefixo conhecido. DDI desconhecido: `iso` nulo e `nacional` com o valor como veio.
 */
export function separarTelefone(valor: string | null | undefined): { iso: string | null; nacional: string } {
  const t = (valor ?? '').trim();
  if (!t.startsWith('+')) return { iso: 'BR', nacional: semO55(somenteDigitos(t)) };
  const corpo = t.slice(1).trimStart();
  const espaco = corpo.search(/\s/);
  const pais = espaco < 0 ? paisPeloPrefixo(somenteDigitos(corpo)) : paisPorDdi(somenteDigitos(corpo.slice(0, espaco)));
  if (!pais) return { iso: null, nacional: t };
  const nacional = espaco < 0 ? somenteDigitos(corpo).slice(pais.ddi.length) : somenteDigitos(corpo.slice(espaco));
  return { iso: pais.iso, nacional };
}

/** Máscara do número nacional: Brasil a de sempre; os outros, só dígitos até fechar 15 com o DDI. */
export function mascaraPorPais(iso: string, digitos: string): string {
  if (iso === 'BR') return formatarTelefone(digitos);
  const ddi = paisPorIso(iso)?.ddi ?? '';
  return somenteDigitos(digitos).slice(0, Math.max(0, E164_MAX - ddi.length));
}

/** O telefone como a API guarda: Brasil `(45) 99999-8888`; outro país `+351 912345678`. Sem número = vazio. */
export function montarTelefone(iso: string, nacional: string): string {
  const pais = paisPorIso(iso);
  if (!pais) return nacional;
  const numero = mascaraPorPais(iso, nacional);
  if (iso === 'BR' || !numero) return numero;
  return `+${pais.ddi} ${numero}`;
}

/**
 * Máscara do campo enquanto digita, num campo só. Sem "+" é exatamente a do Brasil de sempre; +55 completo vira o
 * formato do Brasil; outro país com DDI conhecido e número vira `+DDI nacional`. No meio da digitação (DDI incompleto,
 * desconhecido ou o +55 ainda curto) fica o "+", os dígitos e um espaço, se a pessoa o pôs.
 */
export function formatarTelefoneComPais(valor: string): string {
  const t = valor.trimStart(); // o espaço do fim fica: é o que a pessoa acabou de digitar depois do DDI
  if (!t.startsWith('+')) return formatarTelefone(valor);
  const d = somenteDigitos(t);
  if (d.startsWith('55') && d.length >= 12) return formatarTelefone(d.slice(0, 13));
  const { iso, nacional } = separarTelefone(t);
  if (iso && iso !== 'BR' && somenteDigitos(nacional)) return montarTelefone(iso, nacional);
  const corpo = t.slice(1).trimStart();
  const espaco = corpo.search(/\s/);
  const digitado = espaco < 0 ? somenteDigitos(corpo) : `${somenteDigitos(corpo.slice(0, espaco))} ${somenteDigitos(corpo.slice(espaco))}`;
  return `+${digitado}`.slice(0, MAXIMO_DE_CARACTERES);
}

/** Vazio é válido (campo opcional). Brasil: DDD e número válidos (`telefoneValido`). Outro país: 8 a 15 dígitos com o DDI. */
export function erroDoTelefonePais(valor: string | null | undefined): string | undefined {
  const t = (valor ?? '').trim();
  if (!t) return undefined;
  if (!deFora(t)) return telefoneValido(t) ? undefined : ERRO_DO_TELEFONE;
  const d = somenteDigitos(t);
  // Estrito como o contrato: "+", dígitos e no máximo um espaço depois do DDI (a máscara do campo já entrega assim).
  const ok = /^\+\d+( \d+)?$/.test(t) && t.length <= MAXIMO_DE_CARACTERES && d.length >= E164_MIN && d.length <= E164_MAX;
  return ok ? undefined : ERRO_DO_TELEFONE_DE_FORA;
}

/**
 * O número no formato do `wa.me`, só dígitos. Outro país: os dígitos com o DDI (8 a 15). Brasil (como a API grava,
 * `(45) 99999-8888`, ou com +55): 10 ou 11 dígitos sem o 55, devolvidos com o 55 na frente. Fora disso, `null`.
 */
export function numeroDoWhatsApp(telefone: string | null | undefined): string | null {
  if (!telefone) return null;
  const d = somenteDigitos(telefone);
  if (deFora(telefone)) return d.length >= E164_MIN && d.length <= E164_MAX ? d : null;
  const nacional = semO55(d);
  return nacional.length === 10 || nacional.length === 11 ? `55${nacional}` : null;
}

/** `https://wa.me/<número>`, com `?text=` quando há mensagem. Aberto fora do app, sem token. Sem número válido = `null`. */
export function linkDoWhatsApp(telefone: string | null | undefined, mensagem?: string | null): string | null {
  const numero = numeroDoWhatsApp(telefone);
  if (!numero) return null;
  return mensagem?.trim() ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}` : `https://wa.me/${numero}`;
}
